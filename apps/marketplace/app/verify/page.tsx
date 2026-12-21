import { AuthForm } from "../components/auth-form";

export default function VerifyPage() {
  return (
    <main className="page identity-page">
      <AuthForm mode="verify" />
    </main>
  );
}
