"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { api, errorMessage } from "@/lib/api-client";
import { EntryScene } from "./EntryScene";

export function LoginForm() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [missing, setMissing] = useState({ username: false, password: false });
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const username = String(data.get("username")).trim();
    const password = String(data.get("password"));
    setError(null);
    setMissing({ username: !username, password: !password });
    if (!username || !password) {
      form.querySelector<HTMLInputElement>(username ? "[name=password]" : "[name=username]")?.focus();
      return;
    }

    setLoading(true);
    try {
      await api("/api/auth/login", {
        method: "POST",
        json: { username, password, rememberMe: data.get("remember") === "on" },
      });
      // Stay in the loading state until the next page replaces this one.
      router.replace("/dashboard");
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
      setLoading(false);
    }
  };

  return (
    <EntryScene>
      <form onSubmit={submit} noValidate className="w-full max-w-sm">
        <h1 className="t-title">Welcome back</h1>

        <div className="mt-8 space-y-5">
          <div>
            <label htmlFor="username" className="mb-1.5 block text-sm text-ink-2">
              Username
            </label>
            <input
              id="username"
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              className="field"
              aria-invalid={missing.username}
              aria-describedby="username-error"
              onChange={() => setMissing((m) => ({ ...m, username: false }))}
            />
            <p id="username-error" className="text-sm text-wine-ink">
              {missing.username && <span className="mt-1.5 block">Enter your username</span>}
            </p>
          </div>
          <div>
            <label htmlFor="password" className="mb-1.5 block text-sm text-ink-2">
              Password
            </label>
            <div className="relative">
              <input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                className="field pr-12"
                aria-invalid={missing.password}
                aria-describedby="password-error"
                onChange={() => setMissing((m) => ({ ...m, password: false }))}
              />
              <button
                type="button"
                className="icon-btn absolute right-0.5 top-1/2 -translate-y-1/2"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((v) => !v)}
              >
                {showPassword ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
              </button>
            </div>
            <p id="password-error" className="text-sm text-wine-ink">
              {missing.password && <span className="mt-1.5 block">Enter your password</span>}
            </p>
          </div>
        </div>

        <label className="mt-5 flex items-center gap-3 py-1">
          <input name="remember" type="checkbox" defaultChecked className="size-4 accent-champagne" />
          Keep me signed in for 30 days
        </label>

        {error && (
          <p role="alert" className="mt-5 rounded-lg bg-wine/70 px-4 py-3 text-on-wine">
            {error}
          </p>
        )}

        <button className="btn btn-primary mt-6 min-h-12 w-full" disabled={loading}>
          {loading && <LoaderCircle className="size-4 animate-spin" />}
          {loading ? "Signing in" : "Sign in"}
        </button>
      </form>
    </EntryScene>
  );
}
