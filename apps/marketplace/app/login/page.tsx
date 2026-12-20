import { AuthForm } from "../components/auth-form";

export default function LoginPage() {
  return (
    <main className="page identity-page">
      <AuthForm mode="login" />
    </main>
  );
}
