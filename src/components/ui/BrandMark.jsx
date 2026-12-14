// Mercado's mark, as on the company website: pink disc, white M, white dot.
export function BrandMark({ className = 'size-8' }) {
  return (
    <svg viewBox="0 0 100 100" className={`flex-none ${className}`} aria-hidden="true">
      <circle cx="50" cy="50" r="50" fill="#E2268F" />
      <path
        d="M30 70 V44 Q30 32 41 32 Q47 32 50 39 Q53 32 59 32 Q70 32 70 44 V70"
        fill="none"
        stroke="#fff"
        strokeWidth="8.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="50" cy="61" r="5.5" fill="#fff" />
    </svg>
  )
}
