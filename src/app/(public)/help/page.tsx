import type { Metadata } from "next";
import { Card } from "@/components/ui/primitives";

export const metadata: Metadata = { title: "Help" };

export default function HelpPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <h1 className="text-2xl font-semibold tracking-tight">Help &amp; contact</h1>

      <Card className="space-y-3 p-6 text-sm leading-relaxed text-ink-muted">
        <h2 className="text-base font-semibold text-ink">Finding a donor</h2>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Open <strong>Find Donors</strong> and choose the blood group the patient needs.</li>
          <li>Enter your city (and area, if you know it). You can also tap <strong>Use my location</strong> — this is optional.</li>
          <li>Donors with the exact blood group are listed first, followed by other compatible groups.</li>
          <li>Use <strong>Call</strong> or <strong>WhatsApp</strong> to contact a donor. Please be polite — donors are volunteers.</li>
          <li>Always coordinate the donation through your hospital or blood bank, which will test and crossmatch the blood.</li>
        </ol>
      </Card>

      <Card className="space-y-3 p-6 text-sm leading-relaxed text-ink-muted">
        <h2 className="text-base font-semibold text-ink">For donors: remove your details or stop being contacted</h2>
        <p>
          You can withdraw your consent at any time. Contact the blood bank front desk or call the blood bank&apos;s published
          number and ask staff to remove you from public search or mark you as unavailable. The change takes effect
          immediately — you will not appear in any later search.
        </p>
        <p>Your contact details are used only for donor matching and are never used for marketing.</p>
      </Card>

      <Card className="space-y-3 p-6 text-sm leading-relaxed text-ink-muted">
        <h2 className="text-base font-semibold text-ink">Emergencies</h2>
        <p>
          In a medical emergency, contact the treating hospital immediately. This website is a supplementary tool and does
          not guarantee that a donor will be available.
        </p>
      </Card>
    </div>
  );
}
