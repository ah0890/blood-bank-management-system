import type { Metadata } from "next";
import { LogOut } from "lucide-react";
import { AdminShell } from "@/components/admin/admin-shell";
import { SubmitButton } from "@/components/ui/client";
import { requireActorOrRedirect } from "@/server/auth/dal";
import { logoutAction } from "./actions";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function ProtectedLayout({ children }: LayoutProps<"/admin">) {
  const actor = await requireActorOrRedirect();
  return (
    <AdminShell
      user={{ name: actor.name, email: actor.email, role: actor.role }}
      logout={
        <form action={logoutAction}>
          <SubmitButton variant="secondary" size="sm" className="w-full" pendingLabel="Signing out…">
            <LogOut className="size-4" aria-hidden /> Sign out
          </SubmitButton>
        </form>
      }
    >
      {children}
    </AdminShell>
  );
}
