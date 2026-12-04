import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AppError } from "../errors";
import type { Actor } from "../audit";
import { SESSION_COOKIE, validateSessionToken } from "./session";

/**
 * Data Access Layer for authentication. Every protected page, server action and route
 * handler calls one of these — protection never relies on UI hiding or on proxy.ts alone.
 */
export const getCurrentActor = cache(async (): Promise<Actor | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const result = await validateSessionToken(token);
  return result?.actor ?? null;
});

/** For pages/layouts: redirects to the login page when not signed in. */
export async function requireActorOrRedirect(): Promise<Actor> {
  const actor = await getCurrentActor();
  if (!actor) redirect("/admin/login");
  return actor;
}

/** For pages restricted to administrators. */
export async function requireAdminOrRedirect(): Promise<Actor> {
  const actor = await requireActorOrRedirect();
  if (actor.role !== "ADMIN") redirect("/admin?denied=1");
  return actor;
}

/** For server actions / route handlers: throws a safe AppError. */
export async function requireActor(): Promise<Actor> {
  const actor = await getCurrentActor();
  if (!actor) throw new AppError("UNAUTHENTICATED", "Your session has expired. Please sign in again.");
  return actor;
}

export async function requireAdmin(): Promise<Actor> {
  const actor = await requireActor();
  if (actor.role !== "ADMIN") throw new AppError("FORBIDDEN", "Only administrators can perform this action.");
  return actor;
}

export function assertAdmin(actor: Actor) {
  if (actor.role !== "ADMIN") throw new AppError("FORBIDDEN", "Only administrators can perform this action.");
}
