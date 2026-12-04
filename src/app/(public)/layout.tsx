import Link from "next/link";
import { Droplet } from "lucide-react";

const LINKS = [
  { href: "/", label: "Home" },
  { href: "/find-donors", label: "Find Donors" },
  { href: "/about", label: "About" },
  { href: "/help", label: "Help" },
];

export default function PublicLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-3">
          <Link href="/" className="flex items-center gap-2">
            <span className="grid size-8 place-items-center rounded-lg bg-brand-800 text-white">
              <Droplet className="size-4.5" aria-hidden />
            </span>
            <span className="text-sm font-semibold sm:text-base">Blood Donor Finder</span>
          </Link>
          <nav aria-label="Site">
            <ul className="flex items-center gap-0.5 text-sm">
              {LINKS.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="rounded-md px-2.5 py-2 font-medium text-ink-muted hover:bg-canvas hover:text-ink">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </header>
      <main id="main" className="flex-1">{children}</main>
      <footer className="border-t border-line bg-surface">
        <div className="mx-auto flex max-w-5xl flex-col gap-2 px-4 py-6 text-xs text-ink-subtle sm:flex-row sm:items-center sm:justify-between">
          <p>This service helps you contact voluntary donors. It does not replace hospital or blood bank procedures.</p>
          <Link href="/admin/login" className="hover:text-ink hover:underline">Staff sign in</Link>
        </div>
      </footer>
    </div>
  );
}
