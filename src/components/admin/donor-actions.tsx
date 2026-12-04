"use client";

import { useActionState, useEffect } from "react";
import { Archive, ArchiveRestore, Eye, EyeOff, Trash2, UserCheck, UserX } from "lucide-react";
import { ConfirmDialog, DialogCancelButton, FormMessage, SubmitButton, useCloseDialog } from "@/components/ui/client";
import { Checkbox, Field, Input } from "@/components/ui/form";
import {
  archiveDonorAction,
  deleteDonorAction,
  restoreDonorAction,
  setAvailabilityAction,
  setConsentAction,
  type SimpleState,
} from "@/app/admin/(protected)/donors/actions";
import { CONSENT_TEXT } from "@/lib/validation/donor";

function CloseOnSuccess({ state }: { state: SimpleState }) {
  const close = useCloseDialog();
  useEffect(() => {
    if (state?.ok) close();
  }, [state, close]);
  return null;
}

export function DonorStatusActions({ id, isAvailable, publicConsent }: { id: string; isAvailable: boolean; publicConsent: boolean }) {
  const [availState, availAction] = useActionState<SimpleState, FormData>(setAvailabilityAction, null);
  const [consentState, consentAction] = useActionState<SimpleState, FormData>(setConsentAction, null);
  return (
    <div className="space-y-3">
      <FormMessage state={availState} />
      <FormMessage state={consentState} />
      <div className="flex flex-wrap gap-2">
        <form action={availAction}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="value" value={String(!isAvailable)} />
          <SubmitButton variant="secondary" size="sm" pendingLabel="Saving…">
            {isAvailable ? <UserX className="size-4" aria-hidden /> : <UserCheck className="size-4" aria-hidden />}
            {isAvailable ? "Mark unavailable" : "Mark available"}
          </SubmitButton>
        </form>

        {publicConsent ? (
          <ConfirmDialog
            trigger={<><EyeOff className="size-4" aria-hidden /> Withdraw public consent</>}
            title="Withdraw public contact consent?"
            description="The donor will be removed from all public donor searches immediately. Their record and history are kept."
          >
            <form action={consentAction} className="flex justify-end gap-2">
              <CloseOnSuccess state={consentState} />
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="value" value="false" />
              <DialogCancelButton />
              <SubmitButton variant="danger" pendingLabel="Withdrawing…">Withdraw consent</SubmitButton>
            </form>
          </ConfirmDialog>
        ) : (
          <ConfirmDialog
            trigger={<><Eye className="size-4" aria-hidden /> Record public consent</>}
            title="Record public contact consent"
            description="Only continue if the donor has explicitly agreed to the statement below."
          >
            <form action={consentAction} className="space-y-4">
              <CloseOnSuccess state={consentState} />
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="value" value="true" />
              <Checkbox id={`confirmConsent-${id}`} name="confirmConsent" label="The donor agreed to:" description={<span className="italic">&ldquo;{CONSENT_TEXT}&rdquo;</span>} required />
              <div className="flex justify-end gap-2">
                <DialogCancelButton />
                <SubmitButton pendingLabel="Saving…">Record consent</SubmitButton>
              </div>
            </form>
          </ConfirmDialog>
        )}
      </div>
    </div>
  );
}

export function DonorDangerActions({ id, archived, canDelete, isAdmin }: { id: string; archived: boolean; canDelete: boolean; isAdmin: boolean }) {
  const [archiveState, archiveAction] = useActionState<SimpleState, FormData>(archiveDonorAction, null);
  const [restoreState, restoreAction] = useActionState<SimpleState, FormData>(restoreDonorAction, null);
  const [deleteState, deleteAction] = useActionState<SimpleState, FormData>(deleteDonorAction, null);
  return (
    <div className="space-y-3">
      <FormMessage state={archiveState} />
      <FormMessage state={restoreState} />
      <FormMessage state={deleteState} />
      <div className="flex flex-wrap gap-2">
        {archived ? (
          isAdmin ? (
            <form action={restoreAction}>
              <input type="hidden" name="id" value={id} />
              <SubmitButton variant="secondary" size="sm" pendingLabel="Restoring…">
                <ArchiveRestore className="size-4" aria-hidden /> Restore donor
              </SubmitButton>
            </form>
          ) : null
        ) : (
          <ConfirmDialog
            trigger={<><Archive className="size-4" aria-hidden /> Archive donor</>}
            title="Archive this donor?"
            description="Use this when a donor asks to be removed or should no longer be contacted. The donor is hidden from lists and public search, consent is withdrawn, and history is preserved."
          >
            <form action={archiveAction} className="space-y-4">
              <CloseOnSuccess state={archiveState} />
              <input type="hidden" name="id" value={id} />
              <Field id={`reason-${id}`} label="Reason" required>
                <Input id={`reason-${id}`} name="reason" required minLength={3} maxLength={300} placeholder="e.g. Donor requested removal" />
              </Field>
              <div className="flex justify-end gap-2">
                <DialogCancelButton />
                <SubmitButton variant="danger" pendingLabel="Archiving…">Archive donor</SubmitButton>
              </div>
            </form>
          </ConfirmDialog>
        )}
        {isAdmin && canDelete ? (
          <ConfirmDialog
            triggerVariant="danger"
            trigger={<><Trash2 className="size-4" aria-hidden /> Delete permanently</>}
            title="Permanently delete this donor?"
            description="This donor has no donation records. The record will be removed permanently (the audit log keeps a note of the deletion). This cannot be undone."
          >
            <form action={deleteAction} className="flex justify-end gap-2">
              <input type="hidden" name="id" value={id} />
              <DialogCancelButton />
              <SubmitButton variant="danger" pendingLabel="Deleting…">Delete permanently</SubmitButton>
            </form>
          </ConfirmDialog>
        ) : null}
      </div>
    </div>
  );
}
