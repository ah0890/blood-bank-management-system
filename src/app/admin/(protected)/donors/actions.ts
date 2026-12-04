"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireActor } from "@/server/auth/dal";
import { toActionError, type ActionResult } from "@/server/errors";
import {
  archiveDonor,
  createDonor,
  deleteDonor,
  restoreDonor,
  setDonorAvailability,
  setDonorConsent,
  updateDonor,
} from "@/server/services/donors";
import { DONOR_FORM_FIELDS } from "@/lib/validation/donor";

export type DonorFormState = (ActionResult & { values?: Record<string, string> }) | null;

function formValues(fd: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of DONOR_FORM_FIELDS) {
    const v = fd.get(k);
    if (typeof v === "string") out[k] = v.slice(0, 2000);
  }
  return out;
}

export async function saveDonorAction(_prev: DonorFormState, fd: FormData): Promise<DonorFormState> {
  const values = formValues(fd);
  const id = fd.get("id");
  let donorId: string;
  try {
    const actor = await requireActor();
    const donor = typeof id === "string" && id ? await updateDonor(actor, id, values) : await createDonor(actor, values);
    donorId = donor.id;
  } catch (e) {
    return { ...toActionError(e), values };
  }
  revalidatePath("/admin", "layout");
  redirect(`/admin/donors/${donorId}?saved=1`);
}

export type SimpleState = ActionResult | null;

function idFrom(fd: FormData): string {
  const id = fd.get("id");
  return typeof id === "string" ? id.slice(0, 64) : "";
}

export async function setAvailabilityAction(_prev: SimpleState, fd: FormData): Promise<SimpleState> {
  try {
    const actor = await requireActor();
    const available = fd.get("value") === "true";
    await setDonorAvailability(actor, idFrom(fd), available);
    revalidatePath("/admin", "layout");
    return { ok: true, data: undefined, message: available ? "Donor marked as available." : "Donor marked as unavailable." };
  } catch (e) {
    return toActionError(e);
  }
}

export async function setConsentAction(_prev: SimpleState, fd: FormData): Promise<SimpleState> {
  try {
    const actor = await requireActor();
    const consent = fd.get("value") === "true";
    if (consent && fd.get("confirmConsent") !== "on") {
      return { ok: false, code: "VALIDATION", error: "Confirm that the donor has explicitly agreed to public contact sharing." };
    }
    await setDonorConsent(actor, idFrom(fd), consent);
    revalidatePath("/admin", "layout");
    return {
      ok: true,
      data: undefined,
      message: consent ? "Public contact consent recorded." : "Consent withdrawn — the donor no longer appears in public searches.",
    };
  } catch (e) {
    return toActionError(e);
  }
}

export async function archiveDonorAction(_prev: SimpleState, fd: FormData): Promise<SimpleState> {
  try {
    const actor = await requireActor();
    await archiveDonor(actor, idFrom(fd), String(fd.get("reason") ?? "").slice(0, 300));
    revalidatePath("/admin", "layout");
    return { ok: true, data: undefined, message: "Donor archived and removed from public search." };
  } catch (e) {
    return toActionError(e);
  }
}

export async function restoreDonorAction(_prev: SimpleState, fd: FormData): Promise<SimpleState> {
  try {
    const actor = await requireActor();
    await restoreDonor(actor, idFrom(fd));
    revalidatePath("/admin", "layout");
    return { ok: true, data: undefined, message: "Donor restored. Public consent must be recorded again if the donor agrees." };
  } catch (e) {
    return toActionError(e);
  }
}

export async function deleteDonorAction(_prev: SimpleState, fd: FormData): Promise<SimpleState> {
  try {
    const actor = await requireActor();
    await deleteDonor(actor, idFrom(fd));
  } catch (e) {
    return toActionError(e);
  }
  revalidatePath("/admin", "layout");
  redirect("/admin/donors?deleted=1");
}
