"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { CheckCircle2, Info, LocateFixed, MapPin, MessageCircle, Phone, Search, ShieldAlert, X } from "lucide-react";
import { searchDonorsAction, type SearchState } from "@/app/(public)/find-donors/actions";
import { Alert, Badge, buttonClass, Card, cn } from "@/components/ui/primitives";
import { Input } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/client";
import { BLOOD_GROUPS, bloodGroupLabel, type BloodGroup } from "@/lib/domain/blood";
import type { PublicDonor, PublicSearchResult } from "@/server/services/public-search";

type GeoState =
  | { status: "idle" }
  | { status: "locating" }
  | { status: "ready"; latitude: number; longitude: number }
  | { status: "error"; message: string };

const GEO_ERRORS: Record<number, string> = {
  1: "Location permission was denied. You can still search by city and area.",
  2: "Your location is not available right now. Please search by city and area.",
  3: "Finding your location took too long. Please try again or search by city and area.",
};

/** ~110 m precision is plenty for ranking by distance and avoids sending a precise position. */
const round3 = (n: number) => Math.round(n * 1000) / 1000;

export function DonorFinder({ initialGroup, cities, disclaimer }: { initialGroup: BloodGroup | ""; cities: string[]; disclaimer: string }) {
  const [state, action] = useActionState<SearchState, FormData>(searchDonorsAction, null);
  const [group, setGroup] = useState<BloodGroup | "">(initialGroup);
  const [city, setCity] = useState("");
  const [area, setArea] = useState("");
  const [geo, setGeo] = useState<GeoState>({ status: "idle" });
  const resultsRef = useRef<HTMLHeadingElement>(null);
  const fieldErrors = state && !state.ok ? state.fieldErrors : undefined;

  useEffect(() => {
    if (state) resultsRef.current?.focus();
  }, [state]);

  // Geolocation is requested ONLY from this click handler — never on page load.
  function locate() {
    if (typeof navigator === "undefined" || !("geolocation" in navigator) || !window.isSecureContext) {
      setGeo({ status: "error", message: "Location is not available in this browser. Please search by city and area." });
      return;
    }
    setGeo({ status: "locating" });
    navigator.geolocation.getCurrentPosition(
      (pos) => setGeo({ status: "ready", latitude: round3(pos.coords.latitude), longitude: round3(pos.coords.longitude) }),
      (err) => setGeo({ status: "error", message: GEO_ERRORS[err.code] ?? GEO_ERRORS[2] }),
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 300_000 },
    );
  }

  return (
    <>
      <Card className="mt-6 p-4 sm:p-6">
        <form action={action} aria-label="Find blood donors" className="space-y-5" noValidate>
          <fieldset aria-describedby={fieldErrors?.bloodGroup ? "bloodGroup-error" : undefined}>
            <legend className="text-sm font-semibold text-ink">
              Blood group the patient needs <span className="text-danger-600" aria-hidden>*</span>
            </legend>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {BLOOD_GROUPS.map((g) => (
                <label
                  key={g}
                  className={cn(
                    "flex h-14 cursor-pointer items-center justify-center rounded-[var(--radius-control)] border text-lg font-bold transition-colors",
                    "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-600",
                    group === g ? "border-brand-800 bg-brand-800 text-white" : "border-line-strong bg-surface text-brand-800 hover:border-brand-300 hover:bg-brand-50",
                  )}
                >
                  <input type="radio" name="bloodGroup" value={g} checked={group === g} onChange={() => setGroup(g)} className="sr-only" required />
                  {bloodGroupLabel(g)}
                </label>
              ))}
            </div>
            {fieldErrors?.bloodGroup ? <p id="bloodGroup-error" className="mt-1.5 text-xs font-medium text-danger-700">{fieldErrors.bloodGroup.join(" ")}</p> : null}
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="city" className="block text-sm font-semibold text-ink">City</label>
              <Input
                id="city"
                name="city"
                list="city-options"
                autoComplete="address-level2"
                maxLength={80}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                aria-invalid={fieldErrors?.city ? true : undefined}
                aria-describedby={fieldErrors?.city ? "city-error" : "city-hint"}
                className="h-12 text-base"
              />
              <datalist id="city-options">{cities.map((c) => <option key={c} value={c} />)}</datalist>
              {fieldErrors?.city ? (
                <p id="city-error" className="text-xs font-medium text-danger-700">{fieldErrors.city.join(" ")}</p>
              ) : (
                <p id="city-hint" className="text-xs text-ink-subtle">Required unless you share your location.</p>
              )}
            </div>
            <div className="space-y-1.5">
              <label htmlFor="area" className="block text-sm font-semibold text-ink">Area or locality <span className="font-normal text-ink-subtle">(optional)</span></label>
              <Input id="area" name="area" maxLength={80} value={area} onChange={(e) => setArea(e.target.value)} placeholder="e.g. Gulberg" className="h-12 text-base" />
            </div>
          </div>

          <div className="rounded-[var(--radius-control)] border border-line bg-canvas/60 p-3">
            {geo.status === "ready" ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-sm font-medium text-success-700">
                  <CheckCircle2 className="size-4" aria-hidden /> Using your current location to sort donors by distance.
                </p>
                <button type="button" onClick={() => setGeo({ status: "idle" })} className={buttonClass("ghost", "sm")}>
                  <X className="size-4" aria-hidden /> Stop using location
                </button>
                <input type="hidden" name="latitude" value={geo.latitude} />
                <input type="hidden" name="longitude" value={geo.longitude} />
              </div>
            ) : (
              <>
                <button type="button" onClick={locate} disabled={geo.status === "locating"} className={buttonClass("secondary", "md", "w-full sm:w-auto")}>
                  <LocateFixed className={cn("size-4", geo.status === "locating" && "animate-pulse")} aria-hidden />
                  {geo.status === "locating" ? "Finding your location…" : "Use my current location"}
                </button>
                <p className="mt-2 text-xs text-ink-subtle">
                  Optional. Your browser will ask for permission. Your location is used only for this search, to show the
                  nearest donors first. It is not saved.
                </p>
                {geo.status === "error" ? <p role="status" className="mt-2 text-sm font-medium text-warning-700">{geo.message}</p> : null}
              </>
            )}
          </div>

          <SubmitButton size="lg" pendingLabel="Searching…" className="w-full">
            <Search className="size-5" aria-hidden /> Search donors
          </SubmitButton>
        </form>
      </Card>

      <p className="mt-4 flex gap-2 rounded-[var(--radius-control)] border border-warning-500/40 bg-warning-50 p-3 text-sm text-ink" id="compat-disclaimer">
        <ShieldAlert className="mt-0.5 size-4 shrink-0 text-warning-700" aria-hidden />
        <span>{disclaimer}</span>
      </p>

      <section aria-live="polite" className="mt-6">
        {state && !state.ok && !state.fieldErrors ? (
          <h2 ref={resultsRef} tabIndex={-1} className="sr-only">Search problem</h2>
        ) : null}
        {state && !state.ok ? <Alert tone={state.code === "RATE_LIMITED" ? "warning" : "danger"}>{state.error}</Alert> : null}
        {state?.ok ? <Results result={state.data} headingRef={resultsRef} /> : null}
      </section>
    </>
  );
}

function Results({ result, headingRef }: { result: PublicSearchResult; headingRef: React.RefObject<HTMLHeadingElement | null> }) {
  const exact = result.donors.filter((d) => d.matchType === "EXACT").length;
  return (
    <div>
      <h2 ref={headingRef} tabIndex={-1} className="text-lg font-semibold outline-none">
        {result.donors.length === 0
          ? `No donors found for ${result.requestedLabel}`
          : `${result.donors.length} donor${result.donors.length === 1 ? "" : "s"} found for ${result.requestedLabel}`}
      </h2>
      <p className="mt-1 text-sm text-ink-muted">
        Donor groups that can give red cells to a {result.requestedLabel} patient:{" "}
        {result.compatibleGroups.map((g, i) => (
          <span key={g.group}>
            {i > 0 ? ", " : ""}
            <strong className="font-semibold text-ink">{g.label}</strong>
            {g.matchType === "EXACT" ? " (exact)" : ""}
          </span>
        ))}
        . Exact matches are listed first{exact && exact < result.donors.length ? `, then compatible groups` : ""}.
      </p>
      {!result.usedLocation && result.donors.length > 0 ? (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-subtle">
          <Info className="size-3.5" aria-hidden /> Distances could not be calculated because your location was not shared. Donors in your area are shown first.
        </p>
      ) : null}

      {result.donors.length === 0 ? (
        <Card className="mt-4 p-5 text-sm text-ink-muted">
          <p>No available, eligible donors who agreed to be contacted matched this search.</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Try again without an area, or check the city spelling.</li>
            <li>Use your current location to include nearby areas.</li>
            <li>Contact your nearest hospital or blood bank directly.</li>
          </ul>
        </Card>
      ) : (
        <ul className="mt-4 space-y-3">
          {result.donors.map((d, i) => <DonorCard key={i} donor={d} />)}
        </ul>
      )}
      {result.truncated ? (
        <p className="mt-3 text-sm text-ink-muted">Showing the first {result.limit} donors. Add an area to narrow your search.</p>
      ) : null}
    </div>
  );
}

function distanceLabel(d: PublicDonor) {
  if (d.distanceKm === null) return null;
  return d.distanceKm < 1 ? "Under 1 km away" : `About ${d.distanceKm} km away`;
}

function DonorCard({ donor: d }: { donor: PublicDonor }) {
  const distance = distanceLabel(d);
  return (
    <li>
      <Card className="p-4">
        <div className="flex items-start gap-3">
          <span
            className={cn(
              "grid size-12 shrink-0 place-items-center rounded-full text-base font-bold",
              d.matchType === "EXACT" ? "bg-brand-800 text-white" : "bg-brand-50 text-brand-800 ring-1 ring-brand-200",
            )}
            aria-label={`Blood group ${d.bloodGroupLabel}`}
          >
            {d.bloodGroupLabel}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold text-ink">{d.displayName}</h3>
              {d.matchType === "EXACT" ? <Badge tone="brand">Exact match</Badge> : <Badge tone="info">Compatible match</Badge>}
            </div>
            <p className="mt-1 flex items-center gap-1 text-sm text-ink-muted">
              <MapPin className="size-3.5 shrink-0" aria-hidden />
              <span>{d.area}, {d.city}</span>
              {distance ? <span className="text-ink-subtle">· {distance}</span> : null}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Badge tone="success">Available</Badge>
              <Badge tone="success">Eligible to donate</Badge>
            </div>
            <p className="mt-2 text-sm font-medium tabular-nums text-ink">{d.phoneDisplay}</p>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <a href={d.telHref} className={buttonClass("primary", "md", "w-full")}>
            <Phone className="size-4" aria-hidden /> Call
          </a>
          {d.whatsappHref ? (
            <a href={d.whatsappHref} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary", "md", "w-full border-success-600/40 text-success-700")}>
              <MessageCircle className="size-4" aria-hidden /> WhatsApp
            </a>
          ) : (
            <span className="flex items-center justify-center text-center text-xs text-ink-subtle">No WhatsApp number shared</span>
          )}
        </div>
      </Card>
    </li>
  );
}
