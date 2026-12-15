"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApiError } from "@/lib/api";
import { isSafeNext } from "@/lib/auth";
import { useAuth } from "./AuthProvider";

const fieldClass =
  "h-11 w-full rounded-control border border-border bg-background px-3 text-base text-foreground outline-none transition-colors focus:border-accent focus-visible:ring-2 focus-visible:ring-focus sm:h-10 sm:text-sm";

export function LoginForm({ next }: { next?: string }) {
  const { login } = useAuth();
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setPending(true);
    try {
      await login(username, password);
      const target = next ?? "/";
      router.replace(isSafeNext(target) ? target : "/");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setError(
          "Invalid username or password. Check your details and try again.",
        );
      } else if (err instanceof ApiError && err.status === 0) {
        setError(
          "Could not reach the server. Check your connection and try again.",
        );
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("Could not sign in. Try again.");
      }
      setPending(false);
    }
  }

  return (
    <div className="mx-auto grid w-full max-w-5xl flex-1 content-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-16 lg:py-24">
      <div className="max-w-lg">
        <p className="text-sm font-semibold tracking-tight text-foreground">
          TGMon
        </p>
        <h1 className="mt-6 text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl">
          Your video library.
        </h1>
        <p className="mt-4 max-w-md text-base leading-relaxed text-muted">
          Sign in to browse, rate, and watch the videos saved to your library.
        </p>
      </div>

      <div className="w-full border-t border-border pt-8 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0">
        <h2 className="text-lg font-semibold tracking-tight">Sign in</h2>
        <form className="mt-6 flex flex-col gap-5" onSubmit={onSubmit}>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="username" className="text-sm text-muted">
              Username
            </label>
            <input
              id="username"
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "login-error" : undefined}
              className={fieldClass}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="password" className="text-sm text-muted">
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
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "login-error" : undefined}
                className={`${fieldClass} pr-16`}
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                title={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute inset-y-0 right-0 rounded-control px-3 text-xs text-muted outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-focus"
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>
          {error ? (
            <p
              id="login-error"
              className="text-sm text-danger"
              role="alert"
            >
              {error}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={pending}
            className="mt-1 inline-flex h-11 items-center justify-center rounded-control bg-accent px-4 text-sm font-medium text-accent-fg outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-60"
          >
            {pending ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}
