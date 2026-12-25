import { AuthForm } from "../components/auth-form";
import { AuthShell } from "../components/auth-shell";

export default function VerifyPage() {
  return (
    <AuthShell>
      <AuthForm mode="verify" />
    </AuthShell>
  );
}
