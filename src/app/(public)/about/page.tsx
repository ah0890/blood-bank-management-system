import type { Metadata } from "next";
import { Card } from "@/components/ui/primitives";

export const metadata: Metadata = { title: "About" };

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <h1 className="text-2xl font-semibold tracking-tight">About this service</h1>
      <Card className="space-y-4 p-6 text-sm leading-relaxed text-ink-muted">
        <p>
          The Blood Donor Finder is run by the blood bank to help patients and their attendants reach voluntary donors
          quickly. Blood bank staff maintain the donor registry, record donations and manage the blood stock.
        </p>
        <h2 className="text-base font-semibold text-ink">Who appears in search results?</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Donors who have given explicit consent to be contacted by the public.</li>
          <li>Donors who have marked themselves as available.</li>
          <li>
            Donors who are currently eligible under the blood bank&apos;s minimum interval between donations. This is an
            administrative rule only — donors are always medically screened before donating.
          </li>
        </ul>
        <h2 className="text-base font-semibold text-ink">What we never show</h2>
        <p>
          Home addresses, exact locations, dates of birth, e-mail addresses, medical notes and donation histories are never
          shown publicly. Distances are rounded.
        </p>
        <h2 className="text-base font-semibold text-ink">Important</h2>
        <p>
          This is an administrative and donor-discovery tool, not a clinical decision system. Qualified medical personnel
          remain responsible for donor screening, testing, crossmatching and every transfusion decision.
        </p>
      </Card>
    </div>
  );
}
