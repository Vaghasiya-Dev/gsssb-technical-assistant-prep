import { VerifyEmail } from "@/components/auth/VerifyEmail";

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  return (
    <main className="auth-page">
      <div className="auth-decoration auth-decoration-one" />
      <div className="auth-decoration auth-decoration-two" />
      <div className="relative z-10 flex min-h-screen items-center justify-center px-4 py-10">
        <VerifyEmail token={token ?? ""} />
      </div>
    </main>
  );
}
