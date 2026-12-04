import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ClipboardPlus, Droplet, Pencil } from "lucide-react";
import { Alert, Badge, BloodGroupPill, ButtonLink, Card, CardHeader, EmptyState, PageHeader, TableWrap, Td, Th } from "@/components/ui/primitives";
import { AvailabilityBadge, ConsentBadge, EligibilityBadge, UnitStatusBadge } from "@/components/admin/badges";
import { DonorDangerActions, DonorStatusActions } from "@/components/admin/donor-actions";
import { requireActorOrRedirect } from "@/server/auth/dal";
import { getDonor } from "@/server/services/donors";
import { bloodGroupLabel, COMPONENT_SHORT_LABEL } from "@/lib/domain/blood";
import { formatDisplayDate, formatDisplayDateTime, utcToDateOnly, formatBusinessDate } from "@/lib/domain/dates";
import { formatPhoneForDisplay } from "@/lib/domain/phone";
import { GENDER_LABEL } from "@/lib/validation/donor";

export const metadata: Metadata = { title: "Donor profile" };

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-3 gap-3 py-2.5 text-sm">
      <dt className="text-ink-subtle">{label}</dt>
      <dd className="col-span-2 min-w-0 break-words text-ink">{children}</dd>
    </div>
  );
}

export default async function DonorPage({ params, searchParams }: PageProps<"/admin/donors/[id]">) {
  const actor = await requireActorOrRedirect();
  const { id } = await params;
  const sp = await searchParams;
  const result = await getDonor(id);
  if (!result) notFound();
  const { donor: d, eligibility, totalDonations, settings } = result;
  const tz = settings.timezone;
  const archived = !!d.archivedAt;

  return (
    <>
      <PageHeader
        title={d.fullName}
        breadcrumbs={[{ label: "Donors", href: "/admin/donors" }, { label: d.fullName }]}
        actions={
          archived ? null : (
            <>
              <ButtonLink href={`/admin/donations/new?donor=${d.id}`} variant="secondary">
                <ClipboardPlus className="size-4" aria-hidden /> Record donation
              </ButtonLink>
              <ButtonLink href={`/admin/donors/${d.id}/edit`}>
                <Pencil className="size-4" aria-hidden /> Edit
              </ButtonLink>
            </>
          )
        }
      />
      {sp.saved ? <Alert tone="success" className="mb-4" live>Donor saved.</Alert> : null}
      {archived ? (
        <Alert tone="warning" className="mb-4" title="Archived donor">
          Archived on {formatDisplayDate(d.archivedAt!, tz)}. This donor is hidden from staff lists and never appears in public search.
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-1">
          <Card className="p-5">
            <div className="flex items-center gap-4">
              <BloodGroupPill label={bloodGroupLabel(d.bloodGroup)} size="lg" />
              <div className="space-y-1.5">
                <EligibilityBadge eligibility={eligibility} detailed />
                <div className="flex flex-wrap gap-1">
                  <AvailabilityBadge available={d.isAvailable} />
                  <ConsentBadge consent={d.publicConsent} />
                </div>
              </div>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4 text-sm">
              <div>
                <dt className="text-ink-subtle">Total donations</dt>
                <dd className="text-xl font-semibold tabular-nums">{totalDonations}</dd>
              </div>
              <div>
                <dt className="text-ink-subtle">Last donation</dt>
                <dd className="font-medium">{d.lastDonationAt ? formatDisplayDate(d.lastDonationAt, tz) : "Never"}</dd>
              </div>
              <div>
                <dt className="text-ink-subtle">Age</dt>
                <dd className="font-medium">{eligibility.age}</dd>
              </div>
              <div>
                <dt className="text-ink-subtle">Days since donation</dt>
                <dd className="font-medium">{eligibility.daysSinceLastDonation ?? "—"}</dd>
              </div>
            </dl>
            <p className="mt-4 text-xs text-ink-subtle">
              Eligibility is an application rule ({settings.donationIntervalDays}-day interval, age {settings.minDonorAge}–{settings.maxDonorAge}) and
              does not replace clinical screening on the day of donation.
            </p>
          </Card>

          {!archived ? (
            <Card>
              <CardHeader title="Availability & public visibility" description="Public search shows a donor only when available, eligible and consented." />
              <div className="p-5">
                <DonorStatusActions id={d.id} isAvailable={d.isAvailable} publicConsent={d.publicConsent} />
                <p className="mt-3 text-xs text-ink-subtle">
                  {d.consentGivenAt ? `Consent recorded ${formatDisplayDateTime(d.consentGivenAt, tz)}. ` : ""}
                  {d.consentWithdrawnAt ? `Consent withdrawn ${formatDisplayDateTime(d.consentWithdrawnAt, tz)}.` : ""}
                </p>
              </div>
            </Card>
          ) : null}

          <Card>
            <CardHeader title="Record management" />
            <div className="p-5">
              <DonorDangerActions id={d.id} archived={archived} canDelete={d.donations.length === 0} isAdmin={actor.role === "ADMIN"} />
            </div>
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Details" />
            <dl className="divide-y divide-line px-5">
              <Row label="Public display name">{d.publicDisplayName ?? <span className="text-ink-subtle">Uses full name</span>}</Row>
              <Row label="Gender">{d.gender ? GENDER_LABEL[d.gender] : "—"}</Row>
              <Row label="Date of birth">{formatBusinessDate(utcToDateOnly(d.dateOfBirth))}</Row>
              <Row label="Phone">{formatPhoneForDisplay(d.phone)}</Row>
              <Row label="WhatsApp">{d.whatsapp ? formatPhoneForDisplay(d.whatsapp) : "—"}</Row>
              <Row label="E-mail">{d.email ?? "—"}</Row>
              <Row label="Location">{d.area}, {d.city}</Row>
              <Row label="Address (private)">{d.address ?? "—"}</Row>
              <Row label="Coordinates (private)">{d.latitude !== null && d.longitude !== null ? `${d.latitude}, ${d.longitude}` : "Not recorded"}</Row>
              <Row label="Medical notes (restricted)">{d.medicalNotes ? <span className="whitespace-pre-wrap">{d.medicalNotes}</span> : "—"}</Row>
              <Row label="Registered">{formatDisplayDateTime(d.createdAt, tz)}{d.createdBy ? ` by ${d.createdBy.name}` : ""}</Row>
              <Row label="Last updated">{formatDisplayDateTime(d.updatedAt, tz)}</Row>
            </dl>
          </Card>

          <Card>
            <CardHeader title="Donation history" description={`${d.donations.length} record(s)`} />
            {d.donations.length === 0 ? (
              <EmptyState icon={<Droplet className="size-6" aria-hidden />} title="No donations recorded" />
            ) : (
              <TableWrap label="Donation history">
                <thead>
                  <tr>
                    <Th>Date</Th>
                    <Th>Reference</Th>
                    <Th>Group</Th>
                    <Th className="text-right">Units</Th>
                    <Th>Bags</Th>
                    <Th>Status</Th>
                  </tr>
                </thead>
                <tbody>
                  {d.donations.map((don) => (
                    <tr key={don.id}>
                      <Td className="whitespace-nowrap">{formatDisplayDate(don.donatedAt, tz)}</Td>
                      <Td>
                        <Link href={`/admin/donations/${don.id}`} className="font-mono text-xs text-brand-700 hover:underline">{don.reference}</Link>
                        {don.notes ? <div className="mt-0.5 max-w-56 truncate text-xs text-ink-subtle" title={don.notes}>{don.notes}</div> : null}
                      </Td>
                      <Td>{bloodGroupLabel(don.bloodGroup)}</Td>
                      <Td className="text-right tabular-nums">{don.units.length}</Td>
                      <Td>
                        <ul className="space-y-1">
                          {don.units.map((u) => (
                            <li key={u.id} className="flex flex-wrap items-center gap-1.5 text-xs">
                              <Link href={`/admin/inventory/${u.id}`} className="font-mono text-brand-700 hover:underline">{u.bagId}</Link>
                              <span className="text-ink-subtle">{COMPONENT_SHORT_LABEL[u.component]}</span>
                              <UnitStatusBadge status={u.status} />
                            </li>
                          ))}
                        </ul>
                      </Td>
                      <Td>{don.status === "COMPLETED" ? <Badge tone="success">Completed</Badge> : <Badge tone="warning">Voided</Badge>}</Td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
