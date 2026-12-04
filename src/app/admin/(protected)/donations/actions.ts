"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireActor } from "@/server/auth/dal";
import { toActionError, type ActionResult } from "@/server/errors";
import { recordDonation, voidDonation } from "@/server/services/donations";
import { MAX_UNITS_PER_DONATION } from "@/lib/validation/donation";

export type DonationFormValues = {
  bloodGroup?: string;
  donationDate?: string;
  notes?: string;
  overrideEligibility?: string;
  overrideReason?: string;
  units: { component: string; expiryDate: string; volumeMl: string }[];
};
export type DonationFormState = (ActionResult & { values?: DonationFormValues }) | null;

const s = (v: FormDataEntryValue | null, max = 1000) => (typeof v === "string" ? v.slice(0, max) : "");

export async function recordDonationAction(_prev: DonationFormState, fd: FormData): Promise<DonationFormState> {
  const units: DonationFormValues["units"] = [];
  for (let i = 0; i < MAX_UNITS_PER_DONATION + 1; i++) {
    if (!fd.has(`units.${i}.component`)) continue;
    units.push({ component: s(fd.get(`units.${i}.component`), 20), expiryDate: s(fd.get(`units.${i}.expiryDate`), 10), volumeMl: s(fd.get(`units.${i}.volumeMl`), 6) });
  }
  const values: DonationFormValues = {
    bloodGroup: s(fd.get("bloodGroup"), 10),
    donationDate: s(fd.get("donationDate"), 10),
    notes: s(fd.get("notes")),
    overrideEligibility: s(fd.get("overrideEligibility"), 3),
    overrideReason: s(fd.get("overrideReason"), 300),
    units,
  };
  let result;
  try {
    const actor = await requireActor();
    result = await recordDonation(actor, { ...values, submissionKey: s(fd.get("submissionKey"), 64), donorId: s(fd.get("donorId"), 64) });
  } catch (e) {
    return { ...toActionError(e), values };
  }
  revalidatePath("/admin", "layout");
  redirect(`/admin/donations/${result.donationId}?${result.duplicate ? "duplicate=1" : "saved=1"}`);
}

export async function voidDonationAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult | null> {
  try {
    const actor = await requireActor();
    await voidDonation(actor, s(fd.get("id"), 64), s(fd.get("reason"), 300));
    revalidatePath("/admin", "layout");
    return { ok: true, data: undefined, message: "Donation voided. Its in-stock units were discarded." };
  } catch (e) {
    return toActionError(e);
  }
}
