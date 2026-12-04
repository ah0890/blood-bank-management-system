import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { AlertCircle, CheckCircle2, Info, TriangleAlert } from "lucide-react";

export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}

/* ---------------------------------------------------------------- Buttons */

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "success";
export type ButtonSize = "sm" | "md" | "lg";

const VARIANT: Record<ButtonVariant, string> = {
  primary: "bg-brand-800 text-white hover:bg-brand-900 shadow-sm disabled:bg-brand-800/60",
  secondary: "bg-surface text-ink border border-line-strong hover:bg-canvas shadow-sm",
  ghost: "text-ink-muted hover:bg-canvas hover:text-ink",
  danger: "bg-danger-600 text-white hover:bg-danger-700 shadow-sm disabled:bg-danger-600/60",
  success: "bg-success-600 text-white hover:bg-success-700 shadow-sm",
};
const SIZE: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-sm gap-1.5",
  md: "h-10 px-4 text-sm gap-2",
  lg: "h-12 px-5 text-base gap-2",
};

export function buttonClass(variant: ButtonVariant = "primary", size: ButtonSize = "md", extra?: string) {
  return cn(
    "inline-flex items-center justify-center rounded-[var(--radius-control)] font-medium transition-colors",
    "disabled:cursor-not-allowed disabled:opacity-70 whitespace-nowrap",
    VARIANT[variant],
    SIZE[size],
    extra,
  );
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  type = "button",
  ...props
}: ComponentProps<"button"> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return <button type={type} className={buttonClass(variant, size, className)} {...props} />;
}

export function ButtonLink({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return <Link className={buttonClass(variant, size, className)} {...props} />;
}

/* ---------------------------------------------------------------- Cards */

export function Card({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("rounded-[var(--radius-card)] border border-line bg-surface shadow-[var(--shadow-card)]", className)}
      {...props}
    />
  );
}

export function CardHeader({ title, description, action, id }: { title: ReactNode; description?: ReactNode; action?: ReactNode; id?: string }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
      <div className="min-w-0">
        <h2 id={id} className="text-base font-semibold text-ink">{title}</h2>
        {description ? <p className="mt-0.5 text-sm text-ink-subtle">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

/* ---------------------------------------------------------------- Badges */

export type Tone = "neutral" | "brand" | "success" | "warning" | "danger" | "info";
const TONE: Record<Tone, string> = {
  neutral: "bg-canvas text-ink-muted ring-line-strong",
  brand: "bg-brand-50 text-brand-800 ring-brand-200",
  success: "bg-success-50 text-success-700 ring-success-600/25",
  warning: "bg-warning-50 text-warning-700 ring-warning-500/35",
  danger: "bg-danger-50 text-danger-700 ring-danger-600/25",
  info: "bg-info-50 text-info-700 ring-info-600/25",
};

export function Badge({ tone = "neutral", className, children }: { tone?: Tone; className?: string; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset", TONE[tone], className)}>
      {children}
    </span>
  );
}

export function BloodGroupPill({ label, size = "md" }: { label: string; size?: "sm" | "md" | "lg" }) {
  const s = size === "lg" ? "h-12 min-w-12 text-lg" : size === "sm" ? "h-7 min-w-7 text-xs" : "h-9 min-w-9 text-sm";
  return (
    <span
      className={cn("inline-flex items-center justify-center rounded-lg bg-brand-800 px-1.5 font-bold tracking-tight text-white", s)}
      aria-label={`Blood group ${label}`}
    >
      {label}
    </span>
  );
}

/* ---------------------------------------------------------------- Alerts */

const ALERT_ICON = { info: Info, success: CheckCircle2, warning: TriangleAlert, danger: AlertCircle };
const ALERT_TONE = {
  info: "border-info-600/30 bg-info-50 text-info-700",
  success: "border-success-600/30 bg-success-50 text-success-700",
  warning: "border-warning-500/40 bg-warning-50 text-warning-700",
  danger: "border-danger-600/30 bg-danger-50 text-danger-700",
};

export function Alert({
  tone = "info",
  title,
  children,
  className,
  live,
}: {
  tone?: keyof typeof ALERT_TONE;
  title?: ReactNode;
  children?: ReactNode;
  className?: string;
  live?: boolean;
}) {
  const Icon = ALERT_ICON[tone];
  return (
    <div
      role={tone === "danger" ? "alert" : live ? "status" : undefined}
      className={cn("flex gap-3 rounded-[var(--radius-control)] border px-4 py-3 text-sm", ALERT_TONE[tone], className)}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0 space-y-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className="leading-relaxed">{children}</div> : null}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- Layout helpers */

export function PageHeader({
  title,
  description,
  actions,
  breadcrumbs,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  breadcrumbs?: { label: string; href?: string }[];
}) {
  return (
    <div className="mb-6 space-y-2">
      {breadcrumbs?.length ? (
        <nav aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-1 text-xs text-ink-subtle">
            {breadcrumbs.map((b, i) => (
              <li key={`${b.label}-${i}`} className="flex items-center gap-1">
                {i > 0 ? <span aria-hidden>/</span> : null}
                {b.href ? (
                  <Link href={b.href} className="hover:text-ink hover:underline">
                    {b.label}
                  </Link>
                ) : (
                  <span aria-current="page" className="text-ink-muted">{b.label}</span>
                )}
              </li>
            ))}
          </ol>
        </nav>
      ) : null}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
          {description ? <p className="mt-1 max-w-3xl text-sm text-ink-muted">{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </div>
  );
}

export function EmptyState({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      {icon ? <div className="mb-3 rounded-full bg-canvas p-3 text-ink-subtle">{icon}</div> : null}
      <p className="font-medium text-ink">{title}</p>
      {children ? <div className="mt-1 max-w-md text-sm text-ink-subtle">{children}</div> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-md bg-line/70", className)} aria-hidden />;
}

/* ---------------------------------------------------------------- Tables */

/** Tables scroll horizontally inside their card on small screens (intentional, with a visible cue). */
export function TableWrap({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div className="relative overflow-x-auto" role="region" aria-label={label} tabIndex={0}>
      <table className="w-full min-w-[640px] border-collapse text-left text-sm">{children}</table>
    </div>
  );
}

export function Th({ className, ...props }: ComponentProps<"th">) {
  return (
    <th
      scope="col"
      className={cn("border-b border-line bg-canvas/60 px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-ink-subtle", className)}
      {...props}
    />
  );
}

export function Td({ className, ...props }: ComponentProps<"td">) {
  return <td className={cn("border-b border-line px-4 py-3 align-middle text-ink", className)} {...props} />;
}

/* ---------------------------------------------------------------- Stat card */

export function StatCard({
  label,
  value,
  icon,
  tone = "neutral",
  hint,
  href,
}: {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
  tone?: Tone;
  hint?: ReactNode;
  href?: string;
}) {
  const iconTone: Record<Tone, string> = {
    neutral: "bg-canvas text-ink-muted",
    brand: "bg-brand-50 text-brand-700",
    success: "bg-success-50 text-success-700",
    warning: "bg-warning-50 text-warning-700",
    danger: "bg-danger-50 text-danger-700",
    info: "bg-info-50 text-info-700",
  };
  const body = (
    <Card className={cn("flex h-full items-start gap-4 p-4", href && "transition-shadow hover:shadow-[var(--shadow-raised)]")}>
      {icon ? <div className={cn("rounded-lg p-2.5", iconTone[tone])}>{icon}</div> : null}
      <div className="min-w-0">
        <p className="text-sm text-ink-subtle">{label}</p>
        <p className="mt-0.5 text-2xl font-semibold tabular-nums text-ink">{value}</p>
        {hint ? <p className="mt-0.5 text-xs text-ink-subtle">{hint}</p> : null}
      </div>
    </Card>
  );
  return href ? (
    <Link href={href} className="block rounded-[var(--radius-card)]">
      {body}
    </Link>
  ) : (
    body
  );
}
