"use client";

import { useActionState, useState } from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import { Checkbox, Field, Input, Select, Textarea, describedBy } from "@/components/ui/form";
import { FormMessage, SubmitButton, useSubmissionKey } from "@/components/ui/client";
import { Alert, Button, ButtonLink, Card, CardHeader } from "@/components/ui/primitives";
import { BLOOD_GROUPS, bloodGroupLabel, COMPONENTS, COMPONENT_LABEL, type BloodComponent } from "@/lib/domain/blood";
import { shiftBusinessDate, parseIsoDate } from "@/lib/domain/dates";
import { MAX_UNITS_PER_DONATION } from "@/lib/validation/donation";
import { recordDonationAction, type DonationFormState } from "@/app/admin/(protected)/donations/actions";

type Policy = Record<BloodComponent, { shelfLifeDays: number; defaultVolumeMl: number | null }>;
type Row = { key: number; component: string; expiryDate: string; volumeMl: string; expiryTouched: boolean };

export function DonationForm({
  donor,
  today,
  policies,
  eligibilityProblem,
}: {
  donor: { id: string; name: string; bloodGroup: string };
  today: string;
  policies: Policy;
  eligibilityProblem: string | null;
}) {
  const [state, action] = useActionState<DonationFormState, FormData>(recordDonationAction, null);
  const submissionKey = useSubmissionKey();
  const fe = state && !state.ok ? state.fieldErrors : undefined;
  const values = state?.values;

  const defaultExpiry = (component: string, date: string) => {
    const p = policies[component as BloodComponent];
    return p && parseIsoDate(date) ? shiftBusinessDate(date, p.shelfLifeDays) : "";
  };

  const [donationDate, setDonationDate] = useState(values?.donationDate || today);
  const [rows, setRows] = useState<Row[]>(() =>
    values?.units?.length
      ? values.units.map((u, i) => ({ key: i, ...u, expiryTouched: true }))
      : [{ key: 0, component: "WHOLE_BLOOD", expiryDate: defaultExpiry("WHOLE_BLOOD", today), volumeMl: "", expiryTouched: false }],
  );
  const [nextKey, setNextKey] = useState(rows.length);

  const update = (key: number, patch: Partial<Row>) =>
    setRows((rs) =>
      rs.map((r) => {
        if (r.key !== key) return r;
        const next = { ...r, ...patch };
        if (patch.component && !r.expiryTouched) next.expiryDate = defaultExpiry(patch.component, donationDate);
        return next;
      }),
    );

  const onDateChange = (d: string) => {
    setDonationDate(d);
    setRows((rs) => rs.map((r) => (r.expiryTouched ? r : { ...r, expiryDate: defaultExpiry(r.component, d) })));
  };

  return (
    <form action={action} className="space-y-6" noValidate>
      <input type="hidden" name="submissionKey" value={submissionKey} />
      <input type="hidden" name="donorId" value={donor.id} />
      <FormMessage state={state} />

      {eligibilityProblem ? (
        <Alert tone="warning" title="Donor is not eligible under the application rules">
          {eligibilityProblem} Record this donation only if a qualified clinician approved it, using the override below.
        </Alert>
      ) : null}

      <Card>
        <CardHeader title="Donation" />
        <div className="grid gap-4 p-5 sm:grid-cols-3">
          <Field id="bloodGroup" label="Confirm blood group" required hint={`Registered: ${bloodGroupLabel(donor.bloodGroup as never)}`} error={fe?.bloodGroup}>
            <Select id="bloodGroup" name="bloodGroup" defaultValue={values?.bloodGroup || donor.bloodGroup} required {...describedBy("bloodGroup", fe?.bloodGroup, true)}>
              {BLOOD_GROUPS.map((g) => (
                <option key={g} value={g}>{bloodGroupLabel(g)}</option>
              ))}
            </Select>
          </Field>
          <Field id="donationDate" label="Donation date" required error={fe?.donationDate}>
            <Input id="donationDate" name="donationDate" type="date" max={today} value={donationDate} onChange={(e) => onDateChange(e.target.value)} required {...describedBy("donationDate", fe?.donationDate)} />
          </Field>
          <Field id="notes" label="Notes" className="sm:col-span-3" error={fe?.notes}>
            <Textarea id="notes" name="notes" rows={2} defaultValue={values?.notes} {...describedBy("notes", fe?.notes)} />
          </Field>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Collected units"
          description="One row per bag. Expiry defaults to the component's configured shelf life — adjust it to match the bag label."
          action={
            rows.length < MAX_UNITS_PER_DONATION ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setRows((rs) => [...rs, { key: nextKey, component: "PLASMA", expiryDate: defaultExpiry("PLASMA", donationDate), volumeMl: "", expiryTouched: false }]);
                  setNextKey((k) => k + 1);
                }}
              >
                <Plus className="size-4" aria-hidden /> Add unit
              </Button>
            ) : null
          }
        />
        <div className="space-y-4 p-5">
          {fe?.units ? <p className="text-sm font-medium text-danger-700">{fe.units.join(" ")}</p> : null}
          {rows.map((r, i) => {
            const id = (f: string) => `units-${r.key}-${f}`;
            const err = (f: string) => fe?.[`units.${i}.${f}`];
            return (
              <fieldset key={r.key} className="grid gap-3 rounded-[var(--radius-control)] border border-line p-4 sm:grid-cols-[1fr_1fr_8rem_auto] sm:items-start">
                <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-ink-subtle">Unit {i + 1}</legend>
                <Field id={id("component")} label="Component" required error={err("component")}>
                  <Select id={id("component")} name={`units.${i}.component`} value={r.component} onChange={(e) => update(r.key, { component: e.target.value })}>
                    {COMPONENTS.map((c) => (
                      <option key={c} value={c}>{COMPONENT_LABEL[c]}</option>
                    ))}
                  </Select>
                </Field>
                <Field id={id("expiry")} label="Expiry date" required hint={`Max ${policies[r.component as BloodComponent]?.shelfLifeDays ?? "?"} days`} error={err("expiryDate")}>
                  <Input
                    id={id("expiry")}
                    type="date"
                    name={`units.${i}.expiryDate`}
                    value={r.expiryDate}
                    onChange={(e) => update(r.key, { expiryDate: e.target.value, expiryTouched: true })}
                    {...describedBy(id("expiry"), err("expiryDate"), true)}
                  />
                </Field>
                <Field id={id("volume")} label="Volume (ml)" error={err("volumeMl")}>
                  <Input
                    id={id("volume")}
                    name={`units.${i}.volumeMl`}
                    inputMode="numeric"
                    placeholder={String(policies[r.component as BloodComponent]?.defaultVolumeMl ?? "")}
                    value={r.volumeMl}
                    onChange={(e) => update(r.key, { volumeMl: e.target.value })}
                    {...describedBy(id("volume"), err("volumeMl"))}
                  />
                </Field>
                <div className="sm:pt-7">
                  <Button variant="ghost" size="sm" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))} disabled={rows.length === 1} aria-label={`Remove unit ${i + 1}`}>
                    <Trash2 className="size-4" aria-hidden />
                  </Button>
                </div>
              </fieldset>
            );
          })}
        </div>
      </Card>

      {eligibilityProblem || fe?.overrideEligibility ? (
        <Card className="space-y-4 p-5">
          <Checkbox
            id="overrideEligibility"
            name="overrideEligibility"
            label="Override the eligibility rule"
            description="Audited. Use only when a qualified clinician has approved this donation."
            defaultChecked={values?.overrideEligibility === "on"}
          />
          <Field id="overrideReason" label="Override reason" error={fe?.overrideReason}>
            <Input id="overrideReason" name="overrideReason" defaultValue={values?.overrideReason} {...describedBy("overrideReason", fe?.overrideReason)} />
          </Field>
        </Card>
      ) : null}

      <div className="flex flex-wrap justify-end gap-3">
        <ButtonLink href={`/admin/donors/${donor.id}`} variant="secondary">Cancel</ButtonLink>
        <SubmitButton pendingLabel="Saving donation…" disabled={!submissionKey}>
          <Save className="size-4" aria-hidden /> Save donation
        </SubmitButton>
      </div>
    </form>
  );
}
