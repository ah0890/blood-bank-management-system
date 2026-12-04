import "server-only";
import { z } from "zod";
import { isValidTimeZone } from "@/lib/domain/dates";

const schema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required (e.g. file:./prisma/dev.db)"),
  AUTH_SECRET: z
    .string()
    .min(32, "AUTH_SECRET must be at least 32 characters — see .env.example for how to generate one"),
  APP_TIMEZONE: z
    .string()
    .default("Asia/Karachi")
    .refine(isValidTimeZone, "APP_TIMEZONE must be a valid IANA timezone, e.g. Asia/Karachi"),
  TRUST_PROXY: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});

export type Env = z.infer<typeof schema>;

let cached: Env | null = null;

/** Validated server environment. Throws a readable configuration error on first use. */
export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid server configuration:\n${issues}`);
  }
  cached = parsed.data;
  return cached;
}
