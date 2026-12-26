"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { ArrowRight, Lock, ShieldCheck } from "lucide-react";
import { BrandMark } from "./BrandMark";

export function LandingHero() {
  return (
    <div className="relative flex min-h-dvh flex-col justify-between overflow-hidden bg-obsidian">
      <div className="film-grain" aria-hidden="true" />
      {/* Full-bleed atmospheric dusk photography */}
      <motion.div
        initial={{ scale: 1.07, opacity: 0.45 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 1.6, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none absolute inset-0"
      >
        <img
          src="/images/hero-backdrop.jpg"
          alt="Dusk silhouette overlooking calm water"
          className="ken-burns h-full w-full object-cover object-[72%_center] sm:object-center"
        />
        {/* Layered cinematic burgundy & obsidian gradients */}
        <div className="absolute inset-0 bg-gradient-to-r from-[#070506]/92 via-[#0d080a]/62 to-[#070506]/25" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#070506] via-transparent to-[#070506]/55" />
        <div
          className="absolute inset-0 opacity-40"
          style={{
            background:
              "radial-gradient(circle at 20% 80%, rgba(84, 23, 38, 0.42), transparent 55%)",
          }}
        />
      </motion.div>

      {/* Top minimal header */}
      <motion.header
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 mx-auto flex w-full max-w-7xl items-center justify-between px-6 py-7 sm:px-10"
      >
        <div className="flex items-center gap-3">
          <BrandMark size={30} />
          <span className="font-display text-xl tracking-wide text-cream sm:text-2xl">
            Our Memories
          </span>
        </div>

        <Link
          href="/login"
          className="glass-panel rounded-full px-5 py-2 text-xs font-medium uppercase tracking-[0.18em] text-cream-muted transition hover:border-gold/40 hover:text-cream"
        >
          Sign In
        </Link>
      </motion.header>

      {/* Hero typography */}
      <main className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 items-center px-6 py-16 sm:px-10">
        <div className="max-w-2xl">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
            className="inline-flex items-center gap-2 rounded-full border border-gold/30 bg-obsidian/55 px-4 py-1.5 backdrop-blur-md"
          >
            <Lock className="h-3 w-3 text-gold" />
            <span className="text-[11px] font-medium uppercase tracking-[0.22em] text-gold-soft">
              Private Two-Person Archive
            </span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.9, delay: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="mt-7 font-display text-6xl font-light leading-[0.98] tracking-tight text-cream sm:text-7xl lg:text-[5.5rem]"
          >
            Our Memories
          </motion.h1>

          <motion.div
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.85, delay: 0.42, ease: [0.22, 1, 0.36, 1] }}
            className="mt-7 h-px w-24 origin-left bg-gradient-to-r from-gold via-gold/50 to-transparent"
          />

          <motion.p
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.48, ease: [0.22, 1, 0.36, 1] }}
            className="mt-7 max-w-lg text-base font-light leading-relaxed text-cream-muted sm:text-lg"
          >
            A quiet, private digital home reserved strictly for the two of us.
            Every photograph and film stays preserved in full resolution inside
            our own private cloud vault—never shared, never public.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, delay: 0.62, ease: [0.22, 1, 0.36, 1] }}
            className="mt-10 flex flex-wrap items-center gap-4"
          >
            <Link
              href="/login"
              className="btn-primary group inline-flex items-center gap-3 rounded-full px-8 py-3.5 text-sm font-medium tracking-wide"
            >
              <span>Enter Sanctuary</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </motion.div>
        </div>
      </main>

      {/* Subtle footer */}
      <motion.footer
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.9, delay: 0.8 }}
        className="relative z-10 mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-4 border-t border-cream/8 px-6 py-6 text-xs text-stone-warm sm:px-10"
      >
        <p className="flex items-center gap-2">
          <ShieldCheck className="h-3.5 w-3.5 text-gold/80" />
          <span>Encrypted sessions · Private Google Drive storage · No public access</span>
        </p>
        <p className="font-display text-sm italic text-cream-muted/70">
          Kept privately, together.
        </p>
      </motion.footer>
    </div>
  );
}
