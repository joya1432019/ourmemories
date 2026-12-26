import { cn } from "@/lib/format";

export function BrandMark({
  className,
  size = 28,
}: {
  className?: string;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("shrink-0", className)}
      aria-hidden="true"
    >
      <circle
        cx="14.5"
        cy="18"
        r="9.25"
        stroke="#C9A96E"
        strokeWidth="1.25"
        strokeOpacity="0.92"
      />
      <circle
        cx="21.5"
        cy="18"
        r="9.25"
        stroke="#F6EFE8"
        strokeWidth="1.15"
        strokeOpacity="0.65"
      />
      <circle cx="18" cy="18" r="1.4" fill="#C9A96E" fillOpacity="0.9" />
    </svg>
  );
}
