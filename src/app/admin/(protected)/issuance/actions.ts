"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireActor } from "@/server/auth/dal";
import { toActionError, type ActionResult } from "@/server/errors";
import { issueBlood, reverseIssuance } from "@/server/services/issuance";
import { ISSUANCE_FORM_FIELDS } from "@/lib/validation/issuance";

export type IssuanceFormState = (ActionResult & { values?: Record<string, string> }) | null;

export async function issueBloodAction(_prev: IssuanceFormState, fd: FormData): Promise<IssuanceFormState> {
  const values: Record<string, string> = {};
  for (const k of ISSUANCE_FORM_FIELDS) {
    const v = fd.get(k);
    if (typeof v === "string") values[k] = v.slice(0, 1000);
  }
  let result;
  try {
    const actor = await requireActor();
    result = await issueBlood(actor, { ...values, submissionKey: String(fd.get("submissionKey") ?? "").slice(0, 64) });
  } catch (e) {
    return { ...toActionError(e), values };
  }
  revalidatePath("/admin", "layout");
  redirect(`/admin/issuance/${result.issuanceId}?${result.duplicate ? "duplicate=1" : "saved=1"}`);
}

export async function reverseIssuanceAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult | null> {
  try {
    const actor = await requireActor();
    const r = await reverseIssuance(actor, String(fd.get("id") ?? "").slice(0, 64), {
      reason: String(fd.get("reason") ?? "").slice(0, 300),
      disposition: String(fd.get("disposition") ?? ""),
    });
    revalidatePath("/admin", "layout");
    return { ok: true, data: undefined, message: `Issuance reversed: ${r.returned} unit(s) returned to stock, ${r.discarded} discarded.` };
  } catch (e) {
    return toActionError(e);
  }
}
