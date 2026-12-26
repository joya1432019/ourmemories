import { BrandMark } from "./BrandMark";

/**
 * Art-directed hero photograph behind landing and sign-in pages:
 * - Mobile portrait (<768px) uses the original vertical beach photo so both people stay centered.
 * - Desktop landscape (>=768px) uses the seamless 16:9 outpaint with the couple in the right third.
 */
export function EntryScene({ children }: { children: React.ReactNode }) {
  return (
    <div className="on-dark relative isolate flex min-h-dvh flex-col overflow-hidden bg-[#0d0914] text-ink">
      <div className="absolute inset-0 -z-10">
        <picture className="block size-full">
          <source
            media="(max-width: 767px)"
            srcSet="/images/hero-backdrop-mobile.jpg"
          />
          <img
            src="/images/hero-backdrop.jpg"
            alt=""
            fetchPriority="high"
            className="slow-drift size-full object-cover object-[center_64%] md:object-[center_60%]"
          />
        </picture>
        <div className="absolute inset-0 bg-linear-to-t from-[#0d0914]/88 via-[#150d24]/30 to-[#120b20]/22 md:bg-linear-to-r md:from-[#0d0914]/84 md:via-[#150d24]/34 md:to-transparent" />
      </div>
      <p className="flex items-center gap-3 px-6 pt-[max(1.75rem,env(safe-area-inset-top))] font-serif text-xl tracking-tight sm:px-12 sm:pt-10">
        <BrandMark />
        Our Memories
      </p>
      <main className="page-in flex flex-1 flex-col justify-end px-6 pb-[max(3rem,env(safe-area-inset-bottom))] pt-24 sm:px-12 md:justify-center md:pb-24">
        {children}
      </main>
    </div>
  );
}
