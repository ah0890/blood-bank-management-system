"use client";

import { useActionState, useState } from "react";
import { Send } from "lucide-react";
import { Field, Input, Select, Textarea, describedBy } from "@/components/ui/form";
import { FormMessage, SubmitButton, useSubmissionKey } from "@/components/ui/client";
import { Alert, ButtonLink, Card, CardHeader } from "@/components/ui/primitives";
import { BLOOD_GROUPS, bloodGroupLabel, COMPONENTS, COMPONENT_LABEL } from "@/lib/domain/blood";
import { MAX_UNITS_PER_ISSUANCE } from "@/lib/validation/issuance";
import { issueBloodAction, type IssuanceFormState } from "@/app/admin/(protected)/issuance/actions";

export function IssuanceForm({ today, issuedBy, available }: { today: string; issuedBy: string; available: { bloodGroup: string; component: string; count: number }[] }) {
  const [state, action] = useActionState<IssuanceFormState, FormData>(issueBloodAction, null);
  const submissionKey = useSubmissionKey();
  const fe = state && !state.ok ? state.fieldErrors : undefined;
  const v = (k: string, d = "") => state?.values?.[k] ?? d;
  const [group, setGroup] = useState(v("bloodGroup"));
  const [component, setComponent] = useState(v("component", "RBC"));
  const avail = group && component ? (available.find((a) => a.bloodGroup === group && a.component === component)?.count ?? 0) : null;
  const formKey = JSON.stringify(state?.values ?? {});

  return (
    <form action={action} className="space-y-6" noValidate key={formKey}>
      <input type="hidden" name="submissionKey" value={submissionKey} />
      <FormMessage state={state} />
      <Card>
        <CardHeader title="Blood required" description="Select the exact blood group and component. The system never substitutes another group automatically." />
        <div className="grid gap-4 p-5 sm:grid-cols-3">
          <Field id="bloodGroup" label="Blood group" required error={fe?.bloodGroup}>
            <Select id="bloodGroup" name="bloodGroup" defaultValue={group} onChange={(e) => setGroup(e.target.value)} required {...describedBy("bloodGroup", fe?.bloodGroup)}>
              <option value="" disabled>Select…</option>
              {BLOOD_GROUPS.map((g) => <option key={g} value={g}>{bloodGroupLabel(g)}</option>)}
            </Select>
          </Field>
          <Field id="component" label="Component" required error={fe?.component}>
            <Select id="component" name="component" defaultValue={component} onChange={(e) => setComponent(e.target.value)} required {...describedBy("component", fe?.component)}>
              {COMPONENTS.map((c) => <option key={c} value={c}>{COMPONENT_LABEL[c]}</option>)}
            </Select>
          </Field>
          <Field id="units" label="Number of units" required error={fe?.units}>
            <Input id="units" name="units" type="number" min={1} max={MAX_UNITS_PER_ISSUANCE} defaultValue={v("units", "1")} required {...describedBy("units", fe?.units)} />
          </Field>
          {avail !== null ? (
            <div className="sm:col-span-3">
              <Alert tone={avail === 0 ? "danger" : "info"} live>
                {avail === 0 ? "No issuable units of this group and component are in stock." : `${avail} issuable unit(s) in stock. Units are allocated by earliest expiry first (FEFO).`}
              </Alert>
            </div>
          ) : null}
        </div>
      </Card>
      <Card>
        <CardHeader title="Patient & request" description="Record only the information needed for traceability." />
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <Field id="patientName" label="Patient name" required error={fe?.patientName}>
            <Input id="patientName" name="patientName" defaultValue={v("patientName")} autoComplete="off" required {...describedBy("patientName", fe?.patientName)} />
          </Field>
          <Field id="hospital" label="Hospital" required error={fe?.hospital}>
            <Input id="hospital" name="hospital" defaultValue={v("hospital")} required {...describedBy("hospital", fe?.hospital)} />
          </Field>
          <Field id="issueDate" label="Issue date" required error={fe?.issueDate}>
            <Input id="issueDate" name="issueDate" type="date" max={today} defaultValue={v("issueDate", today)} required {...describedBy("issueDate", fe?.issueDate)} />
          </Field>
          <Field id="externalReference" label="Reference number" hint="Optional — e.g. the hospital requisition number." error={fe?.externalReference}>
            <Input id="externalReference" name="externalReference" defaultValue={v("externalReference")} {...describedBy("externalReference", fe?.externalReference, true)} />
          </Field>
          <Field id="purpose" label="Purpose" required className="sm:col-span-2" error={fe?.purpose}>
            <Input id="purpose" name="purpose" defaultValue={v("purpose")} placeholder="e.g. Surgery, anaemia, trauma" required {...describedBy("purpose", fe?.purpose)} />
          </Field>
          <Field id="notes" label="Notes" className="sm:col-span-2" error={fe?.notes}>
            <Textarea id="notes" name="notes" rows={2} defaultValue={v("notes")} {...describedBy("notes", fe?.notes)} />
          </Field>
          <p className="text-sm text-ink-subtle sm:col-span-2">Issued by: <span className="font-medium text-ink">{issuedBy}</span> (recorded automatically)</p>
        </div>
      </Card>
      <div className="flex flex-wrap justify-end gap-3">
        <ButtonLink href="/admin/issuance" variant="secondary">Cancel</ButtonLink>
        <SubmitButton pendingLabel="Issuing…" disabled={!submissionKey}>
          <Send className="size-4" aria-hidden /> Issue blood
        </SubmitButton>
      </div>
    </form>
  );
}
