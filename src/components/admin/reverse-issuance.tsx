"use client";

import { useActionState } from "react";
import { Undo2 } from "lucide-react";
import { ConfirmDialog, DialogCancelButton, FormMessage, SubmitButton } from "@/components/ui/client";
import { Field, Input } from "@/components/ui/form";
import { reverseIssuanceAction } from "@/app/admin/(protected)/issuance/actions";
import type { ActionResult } from "@/server/errors";

export function ReverseIssuanceButton({ id }: { id: string }) {
  const [state, action] = useActionState<ActionResult | null, FormData>(reverseIssuanceAction, null);
  return (
    <div className="space-y-2">
      <FormMessage state={state} />
      <ConfirmDialog
        triggerVariant="danger"
        triggerSize="md"
        trigger={<><Undo2 className="size-4" aria-hidden /> Reverse issuance</>}
        title="Reverse this issuance?"
        description="The issuance record is kept and marked as reversed. Choose whether the bags go back into stock (only if unused, still in date and the cold chain was maintained) or are discarded."
      >
        <form action={action} className="space-y-4">
          <input type="hidden" name="id" value={id} />
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">What happens to the units?</legend>
            <label className="flex items-start gap-2 text-sm">
              <input type="radio" name="disposition" value="RETURN" defaultChecked className="mt-1 accent-brand-800" />
              <span>Return to stock <span className="block text-ink-subtle">Expired units are discarded automatically.</span></span>
            </label>
            <label className="flex items-start gap-2 text-sm">
              <input type="radio" name="disposition" value="DISCARD" className="mt-1 accent-brand-800" />
              <span>Discard all units</span>
            </label>
          </fieldset>
          <Field id="reverse-reason" label="Reason" required>
            <Input id="reverse-reason" name="reason" required minLength={5} />
          </Field>
          <div className="flex justify-end gap-2">
            <DialogCancelButton />
            <SubmitButton variant="danger" pendingLabel="Reversing…">Reverse issuance</SubmitButton>
          </div>
        </form>
      </ConfirmDialog>
    </div>
  );
}
