"use client";

import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { Alert, Button, buttonClass, type ButtonSize, type ButtonVariant } from "./primitives";

/** Submit button that disables itself while the enclosing form is pending (prevents double submits). */
export function SubmitButton({
  children,
  pendingLabel,
  variant = "primary",
  size = "md",
  className,
  disabled,
  name,
  value,
}: {
  children: ReactNode;
  pendingLabel?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  disabled?: boolean;
  name?: string;
  value?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      name={name}
      value={value}
      disabled={pending || disabled}
      aria-disabled={pending || disabled}
      className={buttonClass(variant, size, className)}
    >
      {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
      {pending && pendingLabel ? pendingLabel : children}
    </button>
  );
}

type FormState = { ok: boolean; error?: string; message?: string } | null | undefined;

/** Renders the outcome of a server action in an aria-live region. */
export function FormMessage({ state }: { state: FormState }) {
  if (!state) return null;
  if (state.ok && state.message) return <Alert tone="success" live>{state.message}</Alert>;
  if (!state.ok && state.error) return <Alert tone="danger">{state.error}</Alert>;
  return null;
}

/**
 * Accessible confirmation dialog built on the native <dialog> element (focus trapping and
 * Escape handling come from the browser). The trigger opens it; `children` render the
 * confirm form, which can call useCloseDialog() after a successful action.
 */
export function ConfirmDialog({
  trigger,
  triggerVariant = "secondary",
  triggerSize = "sm",
  title,
  description,
  children,
}: {
  trigger: ReactNode;
  triggerVariant?: ButtonVariant;
  triggerSize?: ButtonSize;
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();
  const close = useCallback(() => ref.current?.close(), []);
  return (
    <DialogContext.Provider value={close}>
      <Button variant={triggerVariant} size={triggerSize} onClick={() => ref.current?.showModal()}>
        {trigger}
      </Button>
      <dialog
        ref={ref}
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-[var(--radius-card)] border border-line bg-surface p-0 text-ink shadow-[var(--shadow-raised)]"
        onClick={(e) => {
          if (e.target === ref.current) close();
        }}
      >
        <div className="space-y-4 p-5">
          <div>
            <h2 id={titleId} className="text-lg font-semibold">{title}</h2>
            {description ? <div id={descId} className="mt-1 text-sm text-ink-muted">{description}</div> : null}
          </div>
          {children}
        </div>
      </dialog>
    </DialogContext.Provider>
  );
}

const DialogContext = createContext<() => void>(() => {});

/** Closes the nearest ConfirmDialog (use in event handlers / effects only). */
export function useCloseDialog() {
  return useContext(DialogContext);
}

export function DialogCancelButton({ children = "Cancel" }: { children?: ReactNode }) {
  const close = useCloseDialog();
  return (
    <Button variant="secondary" onClick={close}>
      {children}
    </Button>
  );
}

/** Stable idempotency key for one form instance; regenerated after a successful submit. */
export function useSubmissionKey(resetOn?: unknown): string {
  const [key, setKey] = useState("");
  useEffect(() => {
    // Generated on the client after mount so each rendered form gets a unique key.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setKey(crypto.randomUUID());
  }, [resetOn]);
  return key;
}
