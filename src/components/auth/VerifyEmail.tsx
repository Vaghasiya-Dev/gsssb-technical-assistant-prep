"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export function VerifyEmail({ token }: { token: string }) {
  const router = useRouter();
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function verify() {
      if (!token) {
        setError("Verification link is missing.");
        return;
      }
      try {
        const response = await fetch("/api/auth/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        });
        const result = (await response.json()) as {
          error?: string;
          redirectTo?: string;
        };
        if (!response.ok) {
          if (active) setError(result.error ?? "Verification failed.");
          return;
        }
        router.replace(result.redirectTo ?? "/dashboard");
        router.refresh();
      } catch {
        if (active) setError("Unable to reach the server. Please try again.");
      }
    }
    void verify();
    return () => {
      active = false;
    };
  }, [router, token]);

  return (
    <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xl shadow-slate-200/50">
      <span className="brand-mark mx-auto">G</span>
      <h1 className="mt-5 text-2xl font-semibold text-slate-950">Verifying your email</h1>
      {error ? (
        <>
          <p role="alert" className="mt-3 text-sm text-rose-700">{error}</p>
          <Link className="mt-6 inline-block font-semibold text-indigo-600" href="/login">
            Return to sign in
          </Link>
        </>
      ) : (
        <p className="mt-3 text-sm text-slate-500">Please wait while we confirm your account.</p>
      )}
    </div>
  );
}
