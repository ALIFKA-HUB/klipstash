import { memo, type ReactElement } from 'react'

interface BrandMarkProps {
  size?: number
}

/** Clipped Card / Subtle K mark matching docs/brand/klipstash-logo-mark.jpg. */
export const BrandMark = memo(function BrandMark({ size = 26 }: BrandMarkProps): ReactElement {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="15"
        fill="#141416"
        stroke="#2E2E35"
        strokeWidth="2"
      />
      <rect x="16" y="18" width="9" height="28" rx="1.2" fill="#E8E6E1" />
      <path d="M29 28L39 18H48L34 32L48 46H39L29 36V28Z" fill="#E09132" />
    </svg>
  )
})
