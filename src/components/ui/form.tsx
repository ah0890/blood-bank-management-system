import type { ComponentProps, ReactNode } from "react";
import { cn } from "./primitives";

const CONTROL =
  "block w-full rounded-[var(--radius-control)] border border-line-strong bg-surface px-3 text-sm text-ink shadow-sm " +
  "placeholder:text-ink-subtle/80 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20 " +
  "disabled:cursor-not-allowed disabled:bg-canvas disabled:text-ink-subtle aria-[invalid=true]:border-danger-600";

export function Field({
  id,
  label,
  hint,
  error,
  required,
  children,
  className,
}: {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: string[] | string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const errors = Array.isArray(error) ? error : error ? [error] : [];
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
        {required ? <span className="ml-0.5 text-danger-600" aria-hidden>*</span> : null}
      </label>
      {children}
      {hint && !errors.length ? <p id={`${id}-hint`} className="text-xs text-ink-subtle">{hint}</p> : null}
      {errors.length ? (
        <p id={`${id}-error`} className="text-xs font-medium text-danger-700">
          {errors.join(" ")}
        </p>
      ) : null}
    </div>
  );
}

/** aria wiring for a control inside <Field>. */
export function describedBy(id: string, error?: string[] | string, hint?: boolean) {
  const hasError = Array.isArray(error) ? error.length > 0 : !!error;
  return {
    "aria-invalid": hasError || undefined,
    "aria-describedby": hasError ? `${id}-error` : hint ? `${id}-hint` : undefined,
  } as const;
}

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(CONTROL, "h-10", className)} {...props} />;
}

export function Select({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <select className={cn(CONTROL, "h-10 pr-8", className)} {...props}>
      {children}
    </select>
  );
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(CONTROL, "min-h-20 py-2", className)} {...props} />;
}

export function Checkbox({ label, description, id, ...props }: ComponentProps<"input"> & { id: string; label: ReactNode; description?: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <input
        id={id}
        type="checkbox"
        className="mt-0.5 size-4 shrink-0 rounded border-line-strong accent-brand-800"
        aria-describedby={description ? `${id}-desc` : undefined}
        {...props}
      />
      <div className="text-sm">
        <label htmlFor={id} className="font-medium text-ink">{label}</label>
        {description ? <p id={`${id}-desc`} className="mt-0.5 text-ink-subtle">{description}</p> : null}
      </div>
    </div>
  );
}
