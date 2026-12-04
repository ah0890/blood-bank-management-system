import { randomUUID } from "node:crypto";
import type { Actor } from "@/server/audit";
import { createDonor } from "@/server/services/donors";
import { recordDonation } from "@/server/services/donations";
import { getSettings } from "@/server/services/settings";
import { shiftBusinessDate, todayBusinessDate } from "@/lib/domain/dates";

let n = 0;

export async function makeDonor(actor: Actor, over: Record<string, unknown> = {}) {
  n++;
  return createDonor(actor, {
    fullName: `Donor ${n}`,
    bloodGroup: "A_POS",
    dateOfBirth: "1990-01-01",
    phone: `+92300${String(1000000 + n).slice(-7)}`,
    city: "Lahore",
    area: "Gulberg",
    isAvailable: "on",
    ...over,
  });
}

export async function today() {
  return todayBusinessDate((await getSettings()).timezone);
}

/** Records a donation with the given units; dates are business dates relative to today. */
export async function donate(
  actor: Actor,
  donor: { id: string; bloodGroup: string },
  opts: { daysAgo?: number; units?: { component?: string; expiresInDays?: number }[]; key?: string; override?: boolean } = {},
) {
  const t = await today();
  const date = shiftBusinessDate(t, -(opts.daysAgo ?? 0));
  // Backdated donations default to plasma (365-day shelf life) so their units are still in date.
  const backdated = (opts.daysAgo ?? 0) > 0;
  const units = (opts.units ?? [{}]).map((u) => {
    const component = u.component ?? (backdated ? "PLASMA" : "WHOLE_BLOOD");
    return {
      component,
      expiryDate: u.expiresInDays !== undefined ? shiftBusinessDate(t, u.expiresInDays) : shiftBusinessDate(date, component === "PLASMA" ? 300 : 20),
    };
  });
  return recordDonation(actor, {
    submissionKey: opts.key ?? randomUUID(),
    donorId: donor.id,
    bloodGroup: donor.bloodGroup,
    donationDate: date,
    units,
    ...(opts.override ? { overrideEligibility: "on", overrideReason: "Clinician approved in test" } : {}),
  });
}
