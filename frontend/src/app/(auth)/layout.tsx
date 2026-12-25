import Link from "next/link";
import Logo from "@/src/components/ui/Logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.05fr]">
      <aside className="relative hidden overflow-hidden bg-sidebar p-12 text-white leaf-pattern lg:flex lg:flex-col">
        <Logo light />
        <div className="mt-auto max-w-md">
          <h2 className="text-5xl font-semibold leading-[1.05]">Live green. Live kind.</h2>
          <p className="mt-5 text-white/70">One marketplace for vegan food, beauty, home and more, from independent Indian brands.</p>
        </div>
        <Link href="/" className="mt-10 text-sm font-semibold text-accent hover:underline">Back to the store</Link>
      </aside>
      <main className="flex flex-col items-center justify-center px-5 py-10 sm:px-10">
        <div className="mb-8 self-start lg:hidden"><Logo /></div>
        {children}
      </main>
    </div>
  );
}
