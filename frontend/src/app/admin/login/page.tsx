import AuthForm from "@/src/components/account/AuthForm";
import Logo from "@/src/components/ui/Logo";

export default function AdminLoginPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-5 py-10">
      <div className="mb-10"><Logo /></div>
      <AuthForm mode="login" admin />
    </main>
  );
}
