"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { motion } from "motion/react";
import { AlertCircle, ArrowLeft, Eye, EyeOff, Lock } from "lucide-react";
import { BrandMark } from "./BrandMark";

export function LoginForm() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!username.trim() || !password) {
      setError("Please enter both your username and password.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim(),
          password,
          rememberMe,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Invalid username or password.");
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Unable to reach the server. Please check your connection.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-obsidian px-4 py-12">
      <div className="film-grain" aria-hidden="true" />
      {/* Ambient blurred photography background */}
      <div className="pointer-events-none absolute inset-0">
        <img
          src="/images/hero-backdrop.jpg"
          alt=""
          className="h-full w-full scale-105 object-cover opacity-28 blur-sm"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-obsidian/80 via-[#0e090c]/88 to-obsidian" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 w-full max-w-md"
      >
        <Link
          href="/"
          className="mb-7 inline-flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-stone-warm transition hover:text-cream"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Our Memories
        </Link>

        <div className="glass-panel-gold rounded-3xl p-8 shadow-2xl sm:p-10">
          <div className="flex flex-col items-center text-center">
            <BrandMark size={38} />
            <h1 className="mt-5 font-display text-4xl font-light tracking-wide text-cream">
              Welcome Home
            </h1>
            <p className="mt-2 text-sm text-cream-muted">
              Sign in with your private account to access our shared library.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-8 space-y-5" noValidate>
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-muted/35 bg-burgundy-deep/80 px-4 py-3 text-xs leading-relaxed text-rose-soft"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </motion.div>
            )}

            <div>
              <label
                htmlFor="username"
                className="mb-2 block text-[11px] font-medium uppercase tracking-[0.18em] text-cream-muted"
              >
                Username
              </label>
              <input
                id="username"
                name="username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter your username"
                className="input-editorial w-full rounded-xl px-4 py-3 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-2 block text-[11px] font-medium uppercase tracking-[0.18em] text-cream-muted"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="input-editorial w-full rounded-xl py-3 pl-4 pr-11 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-stone-warm transition hover:text-cream"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 text-xs text-cream-muted select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-4 w-4 rounded border-cream/20 bg-obsidian accent-gold"
              />
              <span>Keep me signed in for 30 days on this device</span>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="btn-primary mt-2 flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-medium tracking-wide"
            >
              <Lock className="h-4 w-4 text-gold-soft" />
              <span>{loading ? "Verifying..." : "Sign In"}</span>
            </button>
          </form>

          <p className="mt-7 border-t border-cream/8 pt-5 text-center text-[11px] leading-relaxed text-stone-warm">
            Access is restricted to two owner-provisioned accounts. Public
            registration is permanently disabled.
          </p>
        </div>
      </motion.div>
    </div>
  );
}
