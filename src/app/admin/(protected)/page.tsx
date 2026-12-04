import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/primitives";
import { requireActorOrRedirect } from "@/server/auth/dal";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const actor = await requireActorOrRedirect();
  return <PageHeader title={`Welcome, ${actor.name}`} description="Operational dashboard." />;
}
