import Link from "next/link";
import { HeartHandshake, MapPin, Phone, Search, ShieldCheck } from "lucide-react";
import { BLOOD_GROUPS, bloodGroupLabel } from "@/lib/domain/blood";
import { ButtonLink, Card } from "@/components/ui/primitives";

export default function HomePage() {
  return (
    <>
      <section className="bg-gradient-to-b from-brand-900 to-brand-800 text-white">
        <div className="mx-auto max-w-5xl px-4 py-12 sm:py-16">
          <p className="text-sm font-medium text-brand-200">Need blood urgently?</p>
          <h1 className="mt-2 max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">
            Find voluntary blood donors near you — quickly and for free.
          </h1>
          <p className="mt-3 max-w-2xl text-brand-100">
            Choose the blood group the patient needs and your city. We show donors who are available, currently
            eligible to donate, and who have agreed to be contacted.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <ButtonLink href="/find-donors" size="lg" variant="secondary" className="border-transparent text-brand-900">
              <Search className="size-5" aria-hidden /> Find blood donors
            </ButtonLink>
            <ButtonLink href="/help" size="lg" variant="ghost" className="text-white hover:bg-white/10 hover:text-white">
              How it works
            </ButtonLink>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-10" aria-labelledby="quick-search">
        <h2 id="quick-search" className="text-lg font-semibold">Search by blood group</h2>
        <p className="mt-1 text-sm text-ink-muted">Tap the group the patient needs. You can add your city on the next screen.</p>
        <ul className="mt-4 grid grid-cols-4 gap-3 sm:grid-cols-8">
          {BLOOD_GROUPS.map((g) => (
            <li key={g}>
              <Link
                href={`/find-donors?group=${g}`}
                className="flex h-16 items-center justify-center rounded-[var(--radius-card)] border border-line bg-surface text-xl font-bold text-brand-800 shadow-[var(--shadow-card)] hover:border-brand-300 hover:bg-brand-50"
              >
                {bloodGroupLabel(g)}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="mx-auto grid max-w-5xl gap-4 px-4 pb-14 sm:grid-cols-3">
        {[
          { icon: MapPin, title: "Nearby first", text: "Donors in your area appear first. Location sharing is optional." },
          { icon: Phone, title: "Call or WhatsApp", text: "Contact donors directly with one tap. No sign-up needed." },
          { icon: ShieldCheck, title: "Consent-based", text: "Only donors who agreed to be listed are shown. Addresses stay private." },
        ].map(({ icon: Icon, title, text }) => (
          <Card key={title} className="p-5">
            <Icon className="size-6 text-brand-700" aria-hidden />
            <h3 className="mt-3 font-semibold">{title}</h3>
            <p className="mt-1 text-sm text-ink-muted">{text}</p>
          </Card>
        ))}
        <Card className="p-5 sm:col-span-3">
          <div className="flex items-start gap-3">
            <HeartHandshake className="mt-0.5 size-5 shrink-0 text-brand-700" aria-hidden />
            <p className="text-sm text-ink-muted">
              Blood-group compatibility shown on this site is preliminary. Final transfusion suitability must be confirmed by
              qualified medical staff through appropriate testing and crossmatching.
            </p>
          </div>
        </Card>
      </section>
    </>
  );
}
