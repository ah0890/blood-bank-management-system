"use client";

import { useActionState } from "react";
import { Lock, LockOpen, Trash2 } from "lucide-react";
import { ConfirmDialog, DialogCancelButton, FormMessage, SubmitButton } from "@/components/ui/client";
import { Field, Input } from "@/components/ui/form";
import { unitStatusAction } from "@/app/admin/(protected)/inventory/actions";
import type { ActionResult } from "@/server/errors";
import type { InventoryStatus } from "@/lib/domain/blood";

export function UnitActions({ id, status }: { id: string; status: InventoryStatus }) {
  const [state, action] = useActionState<ActionResult | null, FormData>(unitStatusAction, null);
  const canDiscard = status === "AVAILABLE" || status === "RESERVED" || status === "EXPIRED";
  return (
    <div className="space-y-3">
      <FormMessage state={state} />
      <div className="flex flex-wrap gap-2">
        {status === "AVAILABLE" ? (
          <form action={action}>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="action" value="reserve" />
            <SubmitButton variant="secondary" size="sm" pendingLabel="Reserving…"><Lock className="size-4" aria-hidden /> Reserve</SubmitButton>
          </form>
        ) : null}
        {status === "RESERVED" ? (
          <form action={action}>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="action" value="unreserve" />
            <SubmitButton variant="secondary" size="sm" pendingLabel="Releasing…"><LockOpen className="size-4" aria-hidden /> Release reservation</SubmitButton>
          </form>
        ) : null}
        {canDiscard ? (
          <ConfirmDialog
            triggerVariant="danger"
            trigger={<><Trash2 className="size-4" aria-hidden /> {status === "EXPIRED" ? "Record disposal" : "Discard"}</>}
            title={status === "EXPIRED" ? "Record disposal of expired unit" : "Discard this unit?"}
            description="Discarded units are permanently removed from stock. The action is recorded in the inventory ledger and audit log."
          >
            <form action={action} className="space-y-4">
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="action" value="discard" />
              <Field id={`discard-reason-${id}`} label="Reason" required>
                <Input id={`discard-reason-${id}`} name="reason" required minLength={3} defaultValue={status === "EXPIRED" ? "Expired — disposed" : ""} />
              </Field>
              <div className="flex justify-end gap-2">
                <DialogCancelButton />
                <SubmitButton variant="danger" pendingLabel="Saving…">Confirm</SubmitButton>
              </div>
            </form>
          </ConfirmDialog>
        ) : null}
        {!canDiscard ? <p className="text-sm text-ink-subtle">No actions available for this status.</p> : null}
      </div>
    </div>
  );
}
