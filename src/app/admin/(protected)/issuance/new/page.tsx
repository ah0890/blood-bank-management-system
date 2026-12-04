import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/primitives";
import { IssuanceForm } from "@/components/admin/issuance-form";
import { requireActorOrRedirect } from "@/server/auth/dal";
import { getSettings } from "@/server/services/settings";
import { expireDueUnits } from "@/server/services/inventory";
import { issuableMatrix } from "@/server/services/issuance";
import { todayBusinessDate } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Issue blood" };

export default async function NewIssuancePage() {
  const actor = await requireActorOrRedirect();
  await expireDueUnits();
  const [settings, available] = await Promise.all([getSettings(), issuableMatrix()]);
  return (
    <>
      <PageHeader
        title="Issue blood"
        breadcrumbs={[{ label: "Blood issuance", href: "/admin/issuance" }, { label: "Issue" }]}
        description="Units are allocated automatically by First-Expiry-First-Out. Expired, reserved, discarded and used units are never allocated. Final transfusion suitability (testing and crossmatching) remains a clinical responsibility."
      />
      <IssuanceForm today={todayBusinessDate(settings.timezone)} issuedBy={`${actor.name} (${actor.email})`} available={available} />
    </>
  );
}
