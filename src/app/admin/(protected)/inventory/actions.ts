"use server";

import { revalidatePath } from "next/cache";
import { requireActor } from "@/server/auth/dal";
import { toActionError, type ActionResult } from "@/server/errors";
import { changeUnitStatus, type UnitAction } from "@/server/services/inventory";

const ACTIONS: UnitAction[] = ["reserve", "unreserve", "discard"];
const MESSAGES: Record<UnitAction, string> = {
  reserve: "Unit reserved.",
  unreserve: "Reservation released — unit is available again.",
  discard: "Unit discarded and removed from stock.",
};

export async function unitStatusAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult | null> {
  try {
    const actor = await requireActor();
    const action = String(fd.get("action")) as UnitAction;
    if (!ACTIONS.includes(action)) return { ok: false, code: "VALIDATION", error: "Unknown action." };
    const id = String(fd.get("id") ?? "").slice(0, 64);
    const reason = typeof fd.get("reason") === "string" ? String(fd.get("reason")).slice(0, 300) : undefined;
    await changeUnitStatus(actor, id, action, reason);
    revalidatePath("/admin", "layout");
    return { ok: true, data: undefined, message: MESSAGES[action] };
  } catch (e) {
    return toActionError(e);
  }
}
