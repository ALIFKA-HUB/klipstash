import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export function computeSha256File(filePath) {
  const bytes = readFileSync(filePath)
  return createHash('sha256').update(bytes).digest('hex')
}

export function writeChecksumsFile(filePaths, outputPath) {
  const lines = filePaths.map((fp) => `${computeSha256File(fp)}  ${basename(fp)}`)
  const content = `${lines.join('\n')}\n`
  writeFileSync(outputPath, content, 'utf8')
  return content
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href

if (isDirectRun) {
  const args = process.argv.slice(2)
  if (args.length < 2) {
    console.error('Usage: node scripts/generate-checksums.mjs <output-file> <artifact...>')
    process.exit(1)
  }
  const [outputPath, ...artifacts] = args
  writeChecksumsFile(artifacts, outputPath)
}
