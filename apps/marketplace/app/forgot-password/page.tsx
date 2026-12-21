import { AuthForm } from "../components/auth-form";

export default function ForgotPasswordPage() {
  return (
    <main className="page identity-page">
      <AuthForm mode="forgot" />
    </main>
  );
}
