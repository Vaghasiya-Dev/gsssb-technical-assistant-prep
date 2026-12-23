import { AuthForm } from "@/components/auth/AuthForm";

export default function LoginPage() {
  return <AuthPage><AuthForm mode="login" /></AuthPage>;
}

function AuthPage({ children }: { children: React.ReactNode }) {
  return (
    <main className="auth-page">
      <div className="auth-decoration auth-decoration-one" />
      <div className="auth-decoration auth-decoration-two" />
      <div className="relative z-10 flex min-h-screen items-center justify-center px-4 py-10">
        {children}
      </div>
    </main>
  );
}
