"use client";

import { useActionState, useState } from "react";
import { LocateFixed, Save } from "lucide-react";
import { Checkbox, Field, Input, Select, Textarea, describedBy } from "@/components/ui/form";
import { FormMessage, SubmitButton } from "@/components/ui/client";
import { Alert, Button, ButtonLink, Card, CardHeader } from "@/components/ui/primitives";
import { BLOOD_GROUPS, bloodGroupLabel } from "@/lib/domain/blood";
import { CONSENT_TEXT, GENDERS, GENDER_LABEL } from "@/lib/validation/donor";
import { saveDonorAction, type DonorFormState } from "@/app/admin/(protected)/donors/actions";

export type DonorFormInitial = Partial<Record<string, string>> & { id?: string };

export function DonorForm({ initial, isAdmin }: { initial?: DonorFormInitial; isAdmin: boolean }) {
  const [state, action] = useActionState<DonorFormState, FormData>(saveDonorAction, null);
  const v = (k: string) => state?.values?.[k] ?? initial?.[k] ?? "";
  const fe = state && !state.ok ? state.fieldErrors : undefined;
  const editing = !!initial?.id;
  const [group, setGroup] = useState(initial?.bloodGroup ?? "");
  const [coords, setCoords] = useState<{ lat: string; lng: string } | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const groupChanged = editing && group !== (initial?.bloodGroup ?? "");

  const useLocation = () => {
    setGeoError(null);
    if (!("geolocation" in navigator)) return setGeoError("Location is not supported by this browser.");
    navigator.geolocation.getCurrentPosition(
      (p) => setCoords({ lat: p.coords.latitude.toFixed(5), lng: p.coords.longitude.toFixed(5) }),
      () => setGeoError("Location could not be obtained. Enter coordinates manually or leave them blank."),
      { enableHighAccuracy: false, timeout: 10000 },
    );
  };

  // key forces inputs to pick up echoed values after a failed submit (React resets forms after actions).
  const formKey = JSON.stringify(state?.values ?? {});

  return (
    <form action={action} className="space-y-6" noValidate key={formKey}>
      {editing ? <input type="hidden" name="id" value={initial?.id} /> : null}
      <FormMessage state={state} />

      <Card>
        <CardHeader title="Identity" />
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <Field id="fullName" label="Full name" required error={fe?.fullName}>
            <Input id="fullName" name="fullName" defaultValue={v("fullName")} autoComplete="off" required {...describedBy("fullName", fe?.fullName)} />
          </Field>
          <Field id="publicDisplayName" label="Public display name" hint="Optional. Shown publicly instead of the full name, if the donor prefers." error={fe?.publicDisplayName}>
            <Input id="publicDisplayName" name="publicDisplayName" defaultValue={v("publicDisplayName")} {...describedBy("publicDisplayName", fe?.publicDisplayName, true)} />
          </Field>
          <Field id="bloodGroup" label="Blood group" required error={fe?.bloodGroup}>
            <Select
              id="bloodGroup"
              name="bloodGroup"
              defaultValue={v("bloodGroup")}
              onChange={(e) => setGroup(e.target.value)}
              disabled={editing && !isAdmin}
              required
              {...describedBy("bloodGroup", fe?.bloodGroup)}
            >
              <option value="" disabled>Select…</option>
              {BLOOD_GROUPS.map((g) => (
                <option key={g} value={g}>{bloodGroupLabel(g)}</option>
              ))}
            </Select>
            {editing && !isAdmin ? <input type="hidden" name="bloodGroup" value={initial?.bloodGroup} /> : null}
          </Field>
          <Field id="gender" label="Gender" error={fe?.gender}>
            <Select id="gender" name="gender" defaultValue={v("gender")} {...describedBy("gender", fe?.gender)}>
              <option value="">Not specified</option>
              {GENDERS.map((g) => (
                <option key={g} value={g}>{GENDER_LABEL[g]}</option>
              ))}
            </Select>
          </Field>
          <Field id="dateOfBirth" label="Date of birth" required hint="Used to check the donor age range." error={fe?.dateOfBirth}>
            <Input id="dateOfBirth" name="dateOfBirth" type="date" defaultValue={v("dateOfBirth")} required {...describedBy("dateOfBirth", fe?.dateOfBirth, true)} />
          </Field>
          {groupChanged ? (
            <div className="sm:col-span-2 space-y-3">
              <Alert tone="warning" title="Blood group correction">
                Changing a registered blood group is an audited correction. Existing donation and inventory records keep the
                group recorded at the time. Verify the laboratory result before saving.
              </Alert>
              <Field id="bloodGroupCorrectionReason" label="Reason for correction" required error={fe?.bloodGroupCorrectionReason}>
                <Input id="bloodGroupCorrectionReason" name="bloodGroupCorrectionReason" defaultValue={v("bloodGroupCorrectionReason")} {...describedBy("bloodGroupCorrectionReason", fe?.bloodGroupCorrectionReason)} />
              </Field>
            </div>
          ) : null}
        </div>
      </Card>

      <Card>
        <CardHeader title="Contact" description="Phone numbers must include the country code, e.g. +92 300 1234567." />
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <Field id="phone" label="Phone number" required error={fe?.phone}>
            <Input id="phone" name="phone" type="tel" inputMode="tel" placeholder="+92 300 1234567" defaultValue={v("phone")} required {...describedBy("phone", fe?.phone)} />
          </Field>
          <Field id="whatsapp" label="WhatsApp number" hint="Optional. Leave blank if the donor does not use WhatsApp." error={fe?.whatsapp}>
            <Input id="whatsapp" name="whatsapp" type="tel" inputMode="tel" placeholder="+92 300 1234567" defaultValue={v("whatsapp")} {...describedBy("whatsapp", fe?.whatsapp, true)} />
          </Field>
          <Field id="email" label="E-mail" error={fe?.email}>
            <Input id="email" name="email" type="email" defaultValue={v("email")} {...describedBy("email", fe?.email)} />
          </Field>
        </div>
      </Card>

      <Card>
        <CardHeader title="Location" description="City and area are used for matching. The full address and coordinates are never shown publicly." />
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <Field id="city" label="City" required error={fe?.city}>
            <Input id="city" name="city" defaultValue={v("city")} required {...describedBy("city", fe?.city)} />
          </Field>
          <Field id="area" label="Area / locality" required error={fe?.area}>
            <Input id="area" name="area" defaultValue={v("area")} required {...describedBy("area", fe?.area)} />
          </Field>
          <Field id="address" label="Full address (private)" className="sm:col-span-2" error={fe?.address}>
            <Textarea id="address" name="address" defaultValue={v("address")} rows={2} {...describedBy("address", fe?.address)} />
          </Field>
          <Field id="latitude" label="Latitude (private)" error={fe?.latitude}>
            <Input id="latitude" name="latitude" inputMode="decimal" defaultValue={coords?.lat ?? v("latitude")} key={`lat-${coords?.lat}`} {...describedBy("latitude", fe?.latitude)} />
          </Field>
          <Field id="longitude" label="Longitude (private)" error={fe?.longitude}>
            <Input id="longitude" name="longitude" inputMode="decimal" defaultValue={coords?.lng ?? v("longitude")} key={`lng-${coords?.lng}`} {...describedBy("longitude", fe?.longitude)} />
          </Field>
          <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
            <Button variant="secondary" size="sm" onClick={useLocation}>
              <LocateFixed className="size-4" aria-hidden /> Use this device&apos;s location
            </Button>
            <span className="text-xs text-ink-subtle">Optional — enables distance-based ranking. Only use with the donor&apos;s agreement.</span>
            {geoError ? <p className="w-full text-xs text-danger-700" role="alert">{geoError}</p> : null}
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader title="Status, consent & notes" />
        <div className="space-y-5 p-5">
          <Checkbox id="isAvailable" name="isAvailable" label="Available to donate" description="Unavailable donors never appear in public searches." defaultChecked={state?.values ? state.values.isAvailable === "on" : initial ? initial.isAvailable === "on" : true} />
          <div className="rounded-[var(--radius-control)] border border-line bg-canvas/50 p-4">
            <Checkbox
              id="publicConsent"
              name="publicConsent"
              label="Public contact consent"
              description={
                <>
                  <span className="block italic">&ldquo;{CONSENT_TEXT}&rdquo;</span>
                  <span className="mt-1 block">
                    Tick only if the donor has explicitly agreed to this statement. Their details are used only for donor
                    matching — never for marketing — and consent can be withdrawn at any time.
                  </span>
                </>
              }
              defaultChecked={state?.values ? state.values.publicConsent === "on" : initial?.publicConsent === "on"}
            />
          </div>
          <Field id="medicalNotes" label="Medical notes (restricted)" hint="Visible to signed-in staff only. Never shown publicly or included in exports." error={fe?.medicalNotes}>
            <Textarea id="medicalNotes" name="medicalNotes" defaultValue={v("medicalNotes")} rows={3} {...describedBy("medicalNotes", fe?.medicalNotes, true)} />
          </Field>
        </div>
      </Card>

      <div className="flex flex-wrap justify-end gap-3">
        <ButtonLink href={editing ? `/admin/donors/${initial?.id}` : "/admin/donors"} variant="secondary">Cancel</ButtonLink>
        <SubmitButton pendingLabel="Saving…">
          <Save className="size-4" aria-hidden /> {editing ? "Save changes" : "Register donor"}
        </SubmitButton>
      </div>
    </form>
  );
}
