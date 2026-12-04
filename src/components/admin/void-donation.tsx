"use client";

import { useActionState } from "react";
import { Ban } from "lucide-react";
import { ConfirmDialog, DialogCancelButton, FormMessage, SubmitButton } from "@/components/ui/client";
import { Field, Input } from "@/components/ui/form";
import { voidDonationAction } from "@/app/admin/(protected)/donations/actions";
import type { ActionResult } from "@/server/errors";

export function VoidDonationButton({ id }: { id: string }) {
  const [state, action] = useActionState<ActionResult | null, FormData>(voidDonationAction, null);
  return (
    <div className="space-y-2">
      <FormMessage state={state} />
      <ConfirmDialog
        triggerVariant="danger"
        triggerSize="md"
        trigger={<><Ban className="size-4" aria-hidden /> Void donation</>}
        title="Void this donation?"
        description="Use only for donations recorded in error. Its in-stock bags will be discarded through the inventory ledger. The record is kept and marked as voided."
      >
        <form action={action} className="space-y-4">
          <input type="hidden" name="id" value={id} />
          <Field id="void-reason" label="Reason" required>
            <Input id="void-reason" name="reason" required minLength={5} />
          </Field>
          <div className="flex justify-end gap-2">
            <DialogCancelButton />
            <SubmitButton variant="danger" pendingLabel="Voiding…">Void donation</SubmitButton>
          </div>
        </form>
      </ConfirmDialog>
    </div>
  );
}
