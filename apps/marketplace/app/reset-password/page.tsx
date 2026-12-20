import { AuthForm } from "../components/auth-form";

export default function ResetPasswordPage() {
  return (
    <main className="page identity-page">
      <AuthForm mode="reset" />
    </main>
  );
}
