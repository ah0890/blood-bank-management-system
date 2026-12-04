import "server-only";
import { z } from "zod";

export type ErrorCode =
  | "VALIDATION"
  | "NOT_FOUND"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "CONFLICT"
  | "INSUFFICIENT_STOCK"
  | "DUPLICATE_SUBMISSION"
  | "RATE_LIMITED"
  | "INTERNAL";

/** An error whose message is safe to show to the user. */
export class AppError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
    public readonly fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export type ActionResult<T = undefined> =
  | { ok: true; data: T; message?: string }
  | { ok: false; code: ErrorCode; error: string; fieldErrors?: Record<string, string[]> };

export function fieldErrorsFrom(error: z.ZodError): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    (out[key] ??= []).push(issue.message);
  }
  return out;
}

export function parseOrThrow<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    throw new AppError("VALIDATION", "Please correct the highlighted fields.", fieldErrorsFrom(parsed.error));
  }
  return parsed.data;
}

function isUniqueViolation(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { code?: string }).code === "P2002";
}

/**
 * Converts any thrown value into a safe ActionResult. Unknown errors are logged with a
 * correlation id only (no request payloads, which may contain personal data).
 */
export function toActionError(e: unknown): Extract<ActionResult, { ok: false }> {
  if (e instanceof AppError) {
    return { ok: false, code: e.code, error: e.message, fieldErrors: e.fieldErrors };
  }
  if (isBusyError(e)) {
    return { ok: false, code: "CONFLICT", error: "The system is busy processing another request. Please try again in a moment." };
  }
  if (isUniqueViolation(e)) {
    return { ok: false, code: "CONFLICT", error: "This record conflicts with an existing one. Please refresh and try again." };
  }
  const ref = Math.random().toString(36).slice(2, 10).toUpperCase();
  const err = e instanceof Error ? `${e.name}: ${e.message}` : "Unknown error";
  console.error(`[error ${ref}] ${err}`);
  return { ok: false, code: "INTERNAL", error: `Something went wrong. Please try again. (ref ${ref})` };
}

/** SQLite lock contention / transaction timeouts surfaced by Prisma. */
export function isBusyError(e: unknown): boolean {
  const code = typeof e === "object" && e !== null ? (e as { code?: string }).code : undefined;
  const msg = e instanceof Error ? e.message : "";
  return code === "P1008" || code === "P2028" || /SQLITE_BUSY|database is locked/i.test(msg);
}

export function isUniqueError(e: unknown): boolean {
  return isUniqueViolation(e);
}
