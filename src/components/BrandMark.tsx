/** Two rings, overlapping. Inherits the text colour around it. */
export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      strokeWidth="1.4"
      className="shrink-0"
      aria-hidden="true"
    >
      <circle cx="13.5" cy="18" r="9.5" stroke="currentColor" />
      <circle cx="22.5" cy="18" r="9.5" className="stroke-champagne" />
    </svg>
  );
}
