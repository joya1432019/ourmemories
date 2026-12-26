import { BrandMark } from "./BrandMark";

/** The luminous purple twilight photograph behind the landing and sign-in pages. */
export function EntryScene({ children }: { children: React.ReactNode }) {
  return (
    <div className="on-dark relative isolate flex min-h-dvh flex-col overflow-hidden bg-[#0d0914] text-ink">
      <div className="absolute inset-0 -z-10">
        <img
          src="/images/hero-backdrop.jpg"
          alt=""
          fetchPriority="high"
          className="slow-drift size-full object-cover object-[76%_62%] sm:object-[center_60%]"
        />
        <div className="absolute inset-0 bg-linear-to-t from-[#0d0914]/90 via-[#150d24]/38 to-[#120b20]/28 md:bg-linear-to-r md:from-[#0d0914]/84 md:via-[#150d24]/34 md:to-transparent" />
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
