"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { ThemeToggle } from "@/components/theme/ThemeToggle";

type AuthMode = "login" | "register" | "forgot" | "reset";

export function AuthForm({ mode, token }: { mode: AuthMode; token?: string }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [identity, setIdentity] = useState("");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    const form = new FormData(event.currentTarget);
    const payload: Record<string, string | boolean> = Object.fromEntries(
      Array.from(form.entries()).map(([key, value]) => [key, String(value)]),
    );
    if (mode === "login") payload.rememberMe = form.get("rememberMe") === "true";
    if (mode === "reset" && token) payload.token = token;

    const endpoint = {
      login: "/api/auth/login",
      register: "/api/auth/register",
      forgot: "/api/auth/forgot-password",
      reset: "/api/auth/reset-password",
    }[mode];

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = (await response.json()) as {
        error?: string;
        message?: string;
        redirectTo?: string;
      };
      if (!response.ok) {
        setError(result.error ?? "The request could not be completed.");
        return;
      }
      if (mode === "login" || mode === "reset" && result.redirectTo) {
        router.push(result.redirectTo ?? "/dashboard");
        router.refresh();
        return;
      }
      setMessage(result.message ?? "Request completed.");
      if (mode === "register" && typeof payload.email === "string") setIdentity(payload.email);
    } catch {
      setError("Unable to reach the server. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const resendVerification = async () => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identity }),
      });
      const result = (await response.json()) as { error?: string; message?: string };
      if (!response.ok) setError(result.error ?? "Unable to resend verification.");
      else setMessage(result.message ?? "Verification request sent.");
    } catch {
      setError("Unable to reach the server. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const title = {
    login: "Welcome back",
    register: "Create your account",
    forgot: "Reset your password",
    reset: "Choose a new password",
  }[mode];
  const subtitle = {
    login: "Pick up where you left off and keep your preparation on track.",
    register: "Create a private study space for your GSSSB preparation.",
    forgot: "We’ll send a secure password reset link to your email.",
    reset: "Use a strong password with at least 10 characters.",
  }[mode];

  return (
    <div className="w-full max-w-md">
      <div className="mb-9 flex items-center justify-between gap-3">
        <Link href="/" className="inline-flex items-center gap-3">
          <span className="brand-mark">G</span>
          <span className="text-sm font-bold tracking-tight text-slate-900">
            GSSSB <span className="text-indigo-600">Study Tracker</span>
          </span>
        </Link>
        <ThemeToggle />
      </div>
      <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-xl shadow-slate-200/50 sm:p-9">
        <p className="eyebrow">YOUR PREPARATION, ORGANIZED</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950">
          {title}
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">{subtitle}</p>

        <form className="mt-7 space-y-4" onSubmit={submit}>
          {mode === "register" && (
            <>
              <Field label="Full name" name="fullName" autoComplete="name" />
              <Field
                label="Username"
                name="username"
                autoComplete="username"
                hint="Letters, numbers, and underscores."
              />
            </>
          )}
          {mode === "login" && (
            <Field
              label="Email or username"
              name="identity"
              autoComplete="username"
              onChange={setIdentity}
            />
          )}
          {(mode === "register" || mode === "forgot") && (
            <Field
              label="Email address"
              name={mode === "forgot" ? "email" : "email"}
              type="email"
              autoComplete="email"
            />
          )}
          {mode === "login" && (
            <>
              <Field
                label="Password"
                name="password"
                type="password"
                autoComplete="current-password"
              />
              <label className="flex items-center gap-2 text-xs text-slate-500">
                <input type="checkbox" name="rememberMe" value="true" className="accent-indigo-600" />
                Keep me signed in for 30 days
              </label>
            </>
          )}
          {(mode === "register" || mode === "reset") && (
            <>
              <Field
                label="Password"
                name="password"
                type="password"
                autoComplete={mode === "register" ? "new-password" : "new-password"}
                hint="At least 10 characters."
              />
              <Field
                label="Confirm password"
                name="confirmPassword"
                type="password"
                autoComplete="new-password"
              />
            </>
          )}

          {error && (
            <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {error}
            </p>
          )}
          {message && (
            <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              {message}
            </p>
          )}

          <button type="submit" className="button-primary w-full" disabled={busy}>
            {busy
              ? "Please wait…"
              : {
                  login: "Sign in",
                  register: "Create account",
                  forgot: "Send reset link",
                  reset: "Update password",
                }[mode]}
          </button>
        </form>

        {mode === "login" && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
            <Link href="/forgot-password" className="font-medium text-indigo-600 hover:text-indigo-700">
              Forgot password?
            </Link>
            <button
              className="text-slate-500 hover:text-slate-800"
              type="button"
              onClick={resendVerification}
              disabled={!identity || busy}
            >
              Resend verification
            </button>
          </div>
        )}
        <div className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-500">
          {mode === "login" ? (
            <>
              New to the tracker?{" "}
              <Link href="/register" className="font-semibold text-indigo-600">
                Create an account
              </Link>
            </>
          ) : mode === "register" ? (
            <>
              Already registered?{" "}
              <Link href="/login" className="font-semibold text-indigo-600">
                Sign in
              </Link>
            </>
          ) : (
            <Link href="/login" className="font-semibold text-indigo-600">
              Back to sign in
            </Link>
          )}
        </div>
      </div>
      <p className="mt-5 text-center text-xs text-slate-400">
        Your personal study records stay private by default.
      </p>
    </div>
  );
}

function Field({
  label,
  name,
  type = "text",
  autoComplete,
  hint,
  onChange,
}: {
  label: string;
  name: string;
  type?: string;
  autoComplete?: string;
  hint?: string;
  onChange?: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>
      <input
        className="form-input"
        name={name}
        type={type}
        autoComplete={autoComplete}
        required
        minLength={type === "password" ? 10 : undefined}
        maxLength={name === "password" || name === "confirmPassword" ? 128 : undefined}
        onChange={(event) => onChange?.(event.target.value)}
      />
      {hint && <span className="mt-1 block text-xs text-slate-400">{hint}</span>}
    </label>
  );
}
