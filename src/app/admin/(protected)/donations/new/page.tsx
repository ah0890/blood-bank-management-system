import type { Metadata } from "next";
import Link from "next/link";
import { Search, Users } from "lucide-react";
import { BloodGroupPill, Card, CardHeader, EmptyState, PageHeader, buttonClass, Alert } from "@/components/ui/primitives";
import { Input } from "@/components/ui/form";
import { str } from "@/components/ui/pagination";
import { DonationForm } from "@/components/admin/donation-form";
import { EligibilityBadge } from "@/components/admin/badges";
import { requireActorOrRedirect } from "@/server/auth/dal";
import { getDonor, listDonors } from "@/server/services/donors";
import { bloodGroupLabel } from "@/lib/domain/blood";
import { todayBusinessDate } from "@/lib/domain/dates";
import { ELIGIBILITY_REASON_LABEL } from "@/lib/domain/eligibility";
import { formatPhoneForDisplay } from "@/lib/domain/phone";

export const metadata: Metadata = { title: "Record donation" };

export default async function NewDonationPage({ searchParams }: PageProps<"/admin/donations/new">) {
  await requireActorOrRedirect();
  const sp = await searchParams;
  const donorId = str(sp.donor);
  const q = str(sp.q);
  const selected = donorId ? await getDonor(donorId) : null;
  const breadcrumbs = [{ label: "Donations", href: "/admin/donations" }, { label: "Record" }];

  if (selected && !selected.donor.archivedAt) {
    const { donor, eligibility, settings } = selected;
    const problem = eligibility.eligible
      ? null
      : `${eligibility.reasons.map((r) => ELIGIBILITY_REASON_LABEL[r]).join(", ")}${eligibility.nextEligibleDate ? ` (eligible from ${eligibility.nextEligibleDate})` : ""}.`;
    return (
      <>
        <PageHeader title="Record donation" breadcrumbs={breadcrumbs} />
        <Card className="mb-6 flex flex-wrap items-center gap-4 p-4">
          <BloodGroupPill label={bloodGroupLabel(donor.bloodGroup)} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{donor.fullName}</p>
            <p className="text-sm text-ink-subtle">{formatPhoneForDisplay(donor.phone)} · {donor.area}, {donor.city}</p>
          </div>
          <EligibilityBadge eligibility={eligibility} detailed />
          <Link href="/admin/donations/new" className={buttonClass("ghost", "sm")}>Change donor</Link>
        </Card>
        <DonationForm
          donor={{ id: donor.id, name: donor.fullName, bloodGroup: donor.bloodGroup }}
          today={todayBusinessDate(settings.timezone)}
          policies={settings.componentPolicies}
          eligibilityProblem={problem}
        />
      </>
    );
  }

  const results = q ? await listDonors({ q, page: 1 }) : null;
  return (
    <>
      <PageHeader title="Record donation" breadcrumbs={breadcrumbs} description="Find the donor first. New donors must be registered before their donation is recorded." />
      {selected?.donor.archivedAt ? <Alert tone="warning" className="mb-4">That donor is archived and cannot donate.</Alert> : null}
      <Card>
        <CardHeader title="Select donor" />
        <form method="get" className="flex flex-wrap items-end gap-3 p-4" role="search" aria-label="Find donor">
          <div className="min-w-64 flex-1 space-y-1.5">
            <label htmlFor="q" className="block text-sm font-medium">Name, phone, city or area</label>
            <Input id="q" name="q" defaultValue={q} autoFocus />
          </div>
          <button type="submit" className={buttonClass("primary")}><Search className="size-4" aria-hidden /> Search</button>
          <Link href="/admin/donors/new" className={buttonClass("secondary")}>Register new donor</Link>
        </form>
        {results ? (
          results.rows.length === 0 ? (
            <EmptyState icon={<Users className="size-6" aria-hidden />} title="No matching donors" />
          ) : (
            <ul className="divide-y divide-line border-t border-line">
              {results.rows.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <BloodGroupPill label={bloodGroupLabel(d.bloodGroup)} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{d.fullName}</p>
                    <p className="text-xs text-ink-subtle">{formatPhoneForDisplay(d.phone)} · {d.area}, {d.city}</p>
                  </div>
                  <EligibilityBadge eligibility={d.eligibility} />
                  <Link href={`/admin/donations/new?donor=${d.id}`} className={buttonClass("secondary", "sm")}>Select</Link>
                </li>
              ))}
            </ul>
          )
        ) : null}
      </Card>
    </>
  );
}
