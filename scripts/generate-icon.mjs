import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { deflateSync } from 'node:zlib'

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
    }
  }
  return (c ^ 0xffffffff) >>> 0
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length, 0)
  const typeBuf = Buffer.from(type, 'ascii')
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0)
  return Buffer.concat([len, typeBuf, data, crc])
}

function inRoundedRect(x, y, rx, ry, rw, rh, r) {
  if (x < rx || x > rx + rw || y < ry || y > ry + rh) return false
  const cx = Math.max(rx + r, Math.min(x, rx + rw - r))
  const cy = Math.max(ry + r, Math.min(y, ry + rh - r))
  const dx = x - cx
  const dy = y - cy
  return dx * dx + dy * dy <= r * r
}

function pointInPoly(px, py, poly) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi
    if (intersect) inside = !inside
  }
  return inside
}

/**
 * Renders the Clipped Card / Subtle K brand mark at `size x size` RGBA PNG
 * using 4x4 supersampled anti-aliasing and premultiplied alpha averaging.
 */
function createBrandIconPng(size = 256) {
  const raw = Buffer.alloc(size * (size * 4 + 1))
  const scale = size / 64

  // Exact BrandMark geometry (64x64 viewBox) matching docs/brand/klipstash-logo-mark.jpg
  const outerPad = 2 * scale
  const outerSize = 60 * scale
  const outerRadius = 15 * scale
  const strokeWidth = Math.max(1, scale)
  const innerPad = outerPad + strokeWidth
  const innerSize = size - innerPad * 2
  const innerRadius = Math.max(0, outerRadius - strokeWidth)

  const leftBar = {
    x: 16 * scale,
    y: 18 * scale,
    w: 9 * scale,
    h: 28 * scale,
    r: 1.2 * scale
  }

  // Symmetrical 45-degree Muted Amber (#E09132) right clip wedge
  const amberWedge = [
    [29, 28],
    [39, 18],
    [48, 18],
    [34, 32],
    [48, 46],
    [39, 46],
    [29, 36]
  ].map(([nx, ny]) => [nx * scale, ny * scale])

  const SS = 4
  const totalSamples = SS * SS

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1)
    raw[rowStart] = 0
    for (let x = 0; x < size; x++) {
      let sumAlpha = 0
      let sumR = 0
      let sumG = 0
      let sumB = 0

      for (let sy = 0; sy < SS; sy++) {
        const py = y + (sy + 0.5) / SS
        for (let sx = 0; sx < SS; sx++) {
          const px = x + (sx + 0.5) / SS

          if (!inRoundedRect(px, py, outerPad, outerPad, outerSize, outerSize, outerRadius)) {
            continue
          }

          let sr
          let sg
          let sb

          if (!inRoundedRect(px, py, innerPad, innerPad, innerSize, innerSize, innerRadius)) {
            // Hairline border #2E2E35
            sr = 46
            sg = 46
            sb = 53
          } else if (
            inRoundedRect(px, py, leftBar.x, leftBar.y, leftBar.w, leftBar.h, leftBar.r)
          ) {
            // Left Warm Off-White (#E8E6E1) card monolith
            sr = 232
            sg = 230
            sb = 225
          } else if (pointInPoly(px, py, amberWedge)) {
            // Right Muted Amber (#E09132) diagonal clip wedge
            sr = 224
            sg = 145
            sb = 50
          } else {
            // Warm Charcoal (#141416) canvas
            sr = 20
            sg = 20
            sb = 22
          }

          sumAlpha += 255
          sumR += sr
          sumG += sg
          sumB += sb
        }
      }

      const idx = rowStart + 1 + x * 4
      const outA = Math.round(sumAlpha / totalSamples)
      if (outA === 0) {
        raw[idx] = 0
        raw[idx + 1] = 0
        raw[idx + 2] = 0
        raw[idx + 3] = 0
      } else {
        const sampleCount = sumAlpha / 255
        raw[idx] = Math.min(255, Math.round(sumR / sampleCount))
        raw[idx + 1] = Math.min(255, Math.round(sumG / sampleCount))
        raw[idx + 2] = Math.min(255, Math.round(sumB / sampleCount))
        raw[idx + 3] = outA
      }
    }
  }

  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0))
  ])
}

/**
 * Packages multiple PNG frames into a Windows .ico container.
 */
function createMultiSizeIco(frames) {
  const headerSize = 6
  const dirEntrySize = 16
  const header = Buffer.alloc(headerSize)
  header.writeUInt16LE(0, 0) // Reserved
  header.writeUInt16LE(1, 2) // Icon type
  header.writeUInt16LE(frames.length, 4)

  const dirEntries = []
  let offset = headerSize + dirEntrySize * frames.length

  for (const { size, png } of frames) {
    const entry = Buffer.alloc(dirEntrySize)
    entry.writeUInt8(size >= 256 ? 0 : size, 0)
    entry.writeUInt8(size >= 256 ? 0 : size, 1)
    entry.writeUInt8(0, 2) // Color palette count (0 for >=8bpp)
    entry.writeUInt8(0, 3) // Reserved
    entry.writeUInt16LE(1, 4) // Color planes
    entry.writeUInt16LE(32, 6) // Bits per pixel
    entry.writeUInt32LE(png.length, 8)
    entry.writeUInt32LE(offset, 12)
    dirEntries.push(entry)
    offset += png.length
  }

  return Buffer.concat([header, ...dirEntries, ...frames.map((f) => f.png)])
}

const sizes = [16, 32, 48, 256]
const frames = sizes.map((size) => ({ size, png: createBrandIconPng(size) }))
const png256 = frames.find((f) => f.size === 256).png
const icoBuf = createMultiSizeIco(frames)

const pngOutPath = resolve('resources/icon.png')
const icoOutPath = resolve('resources/icon.ico')
mkdirSync(dirname(pngOutPath), { recursive: true })
writeFileSync(pngOutPath, png256)
writeFileSync(icoOutPath, icoBuf)

console.log(`Generated ${pngOutPath} (${png256.byteLength} bytes)`)
console.log(`Generated ${icoOutPath} (${icoBuf.byteLength} bytes, sizes: ${sizes.join(', ')})`)
