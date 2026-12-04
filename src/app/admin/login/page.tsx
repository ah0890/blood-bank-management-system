import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Droplet } from "lucide-react";
import { Card } from "@/components/ui/primitives";
import { getCurrentActor } from "@/server/auth/dal";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Staff sign in", robots: { index: false } };

export default async function LoginPage({ searchParams }: PageProps<"/admin/login">) {
  if (await getCurrentActor()) redirect("/admin");
  const { next } = await searchParams;
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-xl bg-brand-800 text-white">
            <Droplet className="size-6" aria-hidden />
          </span>
          <h1 className="mt-4 text-xl font-semibold">Blood Bank staff sign in</h1>
          <p className="mt-1 text-sm text-ink-subtle">Authorised personnel only. Activity is audited.</p>
        </div>
        <Card className="p-6">
          <LoginForm next={typeof next === "string" ? next : undefined} />
        </Card>
        <p className="text-center text-sm">
          <Link href="/" className="text-ink-subtle hover:text-ink hover:underline">← Back to the public donor finder</Link>
        </p>
      </div>
    </div>
  );
}
