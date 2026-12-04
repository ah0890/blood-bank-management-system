"use server";

import { redirect } from "next/navigation";
import { authenticate, loginSchema } from "@/server/services/auth";
import { createSession, setSessionCookie } from "@/server/auth/session";
import { fieldErrorsFrom, toActionError, type ActionResult } from "@/server/errors";
import { clientIdentifier, userAgent } from "@/server/request";

export type LoginState = (ActionResult & { email?: string }) | null;

function safeNext(value: FormDataEntryValue | null): string {
  const v = typeof value === "string" ? value : "";
  // Only same-site admin paths; blocks open redirects such as //evil.example or /\evil.
  return /^\/admin(\/[A-Za-z0-9\-_/?=&%.]*)?$/.test(v) && !v.startsWith("//") ? v : "/admin";
}

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = loginSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  const email = typeof formData.get("email") === "string" ? String(formData.get("email")).slice(0, 254) : "";
  if (!parsed.success) {
    return { ok: false, code: "VALIDATION", error: "Please enter your e-mail and password.", fieldErrors: fieldErrorsFrom(parsed.error), email };
  }
  try {
    const actor = await authenticate(parsed.data, await clientIdentifier());
    const { token, expiresAt } = await createSession(actor.id, await userAgent());
    await setSessionCookie(token, expiresAt);
  } catch (e) {
    return { ...toActionError(e), email };
  }
  redirect(safeNext(formData.get("next")));
}
