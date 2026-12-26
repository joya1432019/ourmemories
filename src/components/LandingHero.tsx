import Link from "next/link";
import { EntryScene } from "./EntryScene";

export function LandingHero() {
  return (
    <EntryScene>
      <h1 className="t-display max-w-xl">Everywhere we’ve been, kept in one place.</h1>
      <p className="mt-6 max-w-sm text-base text-ink-2">
        Our photos and videos, in their original quality. Only the two of us have a key.
      </p>
      <Link href="/login" className="btn btn-primary mt-9 min-h-12 self-start px-7">
        Sign in
      </Link>
    </EntryScene>
  );
}
