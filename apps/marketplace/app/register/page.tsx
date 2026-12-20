import { AuthForm } from "../components/auth-form";

export default function RegisterPage() {
  return (
    <main className="page identity-page">
      <AuthForm mode="register" />
    </main>
  );
}
