import "server-only";
import { headers } from "next/headers";
import { env } from "./env";

/**
 * Best-effort client IP. X-Forwarded-For is only trusted when TRUST_PROXY=true (i.e. the app
 * runs behind a reverse proxy that overwrites it); otherwise it could be spoofed to evade
 * rate limits, so all un-proxied traffic shares the "direct" bucket key plus user agent.
 */
export async function clientIdentifier(): Promise<string> {
  const h = await headers();
  if (env().TRUST_PROXY) {
    const xff = h.get("x-forwarded-for")?.split(",")[0]?.trim();
    const real = h.get("x-real-ip")?.trim();
    if (xff || real) return (xff || real) as string;
  }
  return `direct:${(h.get("user-agent") ?? "").slice(0, 120)}`;
}

export async function userAgent(): Promise<string | null> {
  return (await headers()).get("user-agent")?.slice(0, 255) ?? null;
}
