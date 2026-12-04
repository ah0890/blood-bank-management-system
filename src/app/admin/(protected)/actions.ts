"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/server/db";
import { writeAudit } from "@/server/audit";
import { getCurrentActor } from "@/server/auth/dal";
import { clearSessionCookie, deleteSessionByToken, SESSION_COOKIE } from "@/server/auth/session";

export async function logoutAction() {
  const actor = await getCurrentActor();
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (token) await deleteSessionByToken(token);
  await clearSessionCookie();
  if (actor) await writeAudit(db, actor, { action: "auth.logout", entityType: "AdminUser", entityId: actor.id, summary: "Signed out" });
  redirect("/admin/login");
}
