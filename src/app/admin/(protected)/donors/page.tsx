import type { Metadata } from "next";
import Link from "next/link";
import { Search, UserPlus, Users } from "lucide-react";
import { Alert, BloodGroupPill, ButtonLink, Card, EmptyState, PageHeader, TableWrap, Td, Th, buttonClass } from "@/components/ui/primitives";
import { Input, Select } from "@/components/ui/form";
import { Pagination, parsePage, str } from "@/components/ui/pagination";
import { AvailabilityBadge, ConsentBadge, EligibilityBadge } from "@/components/admin/badges";
import { requireActorOrRedirect } from "@/server/auth/dal";
import { listDonors, type DonorListFilters } from "@/server/services/donors";
import { BLOOD_GROUPS, bloodGroupLabel } from "@/lib/domain/blood";
import { formatDisplayDate } from "@/lib/domain/dates";
import { formatPhoneForDisplay } from "@/lib/domain/phone";

export const metadata: Metadata = { title: "Donors" };

function pick<T extends string>(v: string | undefined, allowed: readonly T[]): T | undefined {
  return allowed.includes(v as T) ? (v as T) : undefined;
}

export default async function DonorsPage({ searchParams }: PageProps<"/admin/donors">) {
  await requireActorOrRedirect();
  const sp = await searchParams;
  const filters: DonorListFilters = {
    q: str(sp.q),
    bloodGroup: str(sp.group),
    city: str(sp.city),
    availability: pick(str(sp.availability), ["available", "unavailable"] as const),
    eligibility: pick(str(sp.eligibility), ["eligible", "ineligible"] as const),
    consent: pick(str(sp.consent), ["yes", "no"] as const),
    archived: pick(str(sp.archived), ["only", "include"] as const),
    sort: pick(str(sp.sort), ["name", "recent", "lastDonation"] as const),
    page: parsePage(sp.page),
  };
  const { rows, total, page, pageSize, settings } = await listDonors(filters);
  const params = {
    q: filters.q,
    group: filters.bloodGroup,
    city: filters.city,
    availability: filters.availability,
    eligibility: filters.eligibility,
    consent: filters.consent,
    archived: filters.archived,
    sort: filters.sort,
  };
  const hasFilters = Object.values(params).some(Boolean);

  return (
    <>
      <PageHeader
        title="Donors"
        description={`Central donor registry. Eligibility uses the current ${settings.donationIntervalDays}-day minimum interval and the ${settings.minDonorAge}–${settings.maxDonorAge} age range.`}
        actions={
          <ButtonLink href="/admin/donors/new">
            <UserPlus className="size-4" aria-hidden /> Register donor
          </ButtonLink>
        }
      />
      {sp.deleted ? <Alert tone="success" className="mb-4" live>Donor deleted.</Alert> : null}

      <Card>
        <form method="get" className="grid gap-3 border-b border-line p-4 sm:grid-cols-2 lg:grid-cols-4" role="search" aria-label="Filter donors">
          <div className="space-y-1.5 sm:col-span-2">
            <label htmlFor="q" className="block text-sm font-medium">Search</label>
            <Input id="q" name="q" defaultValue={filters.q} placeholder="Name, phone, city or area" />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="group" className="block text-sm font-medium">Blood group</label>
            <Select id="group" name="group" defaultValue={filters.bloodGroup ?? ""}>
              <option value="">All groups</option>
              {BLOOD_GROUPS.map((g) => (
                <option key={g} value={g}>{bloodGroupLabel(g)}</option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="city" className="block text-sm font-medium">City</label>
            <Input id="city" name="city" defaultValue={filters.city} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="eligibility" className="block text-sm font-medium">Eligibility</label>
            <Select id="eligibility" name="eligibility" defaultValue={filters.eligibility ?? ""}>
              <option value="">Any</option>
              <option value="eligible">Eligible now</option>
              <option value="ineligible">Not eligible</option>
            </Select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="availability" className="block text-sm font-medium">Availability</label>
            <Select id="availability" name="availability" defaultValue={filters.availability ?? ""}>
              <option value="">Any</option>
              <option value="available">Available</option>
              <option value="unavailable">Unavailable</option>
            </Select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="consent" className="block text-sm font-medium">Public consent</label>
            <Select id="consent" name="consent" defaultValue={filters.consent ?? ""}>
              <option value="">Any</option>
              <option value="yes">Consented</option>
              <option value="no">Not consented</option>
            </Select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="sort" className="block text-sm font-medium">Sort by</label>
            <Select id="sort" name="sort" defaultValue={filters.sort ?? "name"}>
              <option value="name">Name (A–Z)</option>
              <option value="recent">Recently registered</option>
              <option value="lastDonation">Last donation</option>
            </Select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="archived" className="block text-sm font-medium">Archived</label>
            <Select id="archived" name="archived" defaultValue={filters.archived ?? ""}>
              <option value="">Hide archived</option>
              <option value="include">Include archived</option>
              <option value="only">Archived only</option>
            </Select>
          </div>
          <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-1">
            <button type="submit" className={buttonClass("primary")}>
              <Search className="size-4" aria-hidden /> Apply
            </button>
            {hasFilters ? (
              <Link href="/admin/donors" className={buttonClass("ghost")}>Clear</Link>
            ) : null}
          </div>
        </form>

        {rows.length === 0 ? (
          <EmptyState
            icon={<Users className="size-6" aria-hidden />}
            title={hasFilters ? "No donors match these filters" : "No donors registered yet"}
            action={!hasFilters ? <ButtonLink href="/admin/donors/new">Register the first donor</ButtonLink> : undefined}
          />
        ) : (
          <TableWrap label="Donors">
            <thead>
              <tr>
                <Th>Donor</Th>
                <Th>Group</Th>
                <Th>Location</Th>
                <Th>Last donation</Th>
                <Th className="text-right">Donations</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((d) => (
                <tr key={d.id} className="hover:bg-canvas/60">
                  <Td>
                    <Link href={`/admin/donors/${d.id}`} className="font-medium text-ink hover:text-brand-700 hover:underline">
                      {d.fullName}
                    </Link>
                    <div className="text-xs text-ink-subtle">{formatPhoneForDisplay(d.phone)}</div>
                  </Td>
                  <Td><BloodGroupPill label={bloodGroupLabel(d.bloodGroup)} size="sm" /></Td>
                  <Td>
                    <div>{d.area}</div>
                    <div className="text-xs text-ink-subtle">{d.city}</div>
                  </Td>
                  <Td className="whitespace-nowrap">{d.lastDonationAt ? formatDisplayDate(d.lastDonationAt, settings.timezone) : <span className="text-ink-subtle">Never</span>}</Td>
                  <Td className="text-right tabular-nums">{d.totalDonations}</Td>
                  <Td>
                    <div className="flex flex-wrap gap-1">
                      {d.archivedAt ? <span className="text-xs font-medium text-ink-subtle">Archived</span> : (
                        <>
                          <EligibilityBadge eligibility={d.eligibility} />
                          <AvailabilityBadge available={d.isAvailable} />
                          <ConsentBadge consent={d.publicConsent} />
                        </>
                      )}
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
        <Pagination page={page} pageSize={pageSize} total={total} basePath="/admin/donors" params={params} />
      </Card>
    </>
  );
}
