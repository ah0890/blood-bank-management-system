import { z } from "zod";
import { BLOOD_GROUPS, COMPONENTS, type BloodComponent, type BloodGroup } from "@/lib/domain/blood";
import { parseIsoDate } from "@/lib/domain/dates";
import { normalizePhone } from "@/lib/domain/phone";

/** Treats "" / null / undefined from forms as undefined. */
export const emptyToUndefined = (v: unknown) => (v === "" || v === null || v === undefined ? undefined : v);

export const optionalText = (max: number, label: string) =>
  z.preprocess(
    (v) => (typeof v === "string" ? v.trim() || undefined : emptyToUndefined(v)),
    z.string().max(max, `${label} must be at most ${max} characters.`).optional(),
  );

export const requiredText = (min: number, max: number, label: string) =>
  z
    .string({ error: `${label} is required.` })
    .trim()
    .min(min, min <= 1 ? `${label} is required.` : `${label} must be at least ${min} characters.`)
    .max(max, `${label} must be at most ${max} characters.`);

/** Checkbox values from FormData ("on") or booleans. */
export const checkbox = z.preprocess((v) => v === true || v === "on" || v === "true" || v === "1", z.boolean());

export const bloodGroupSchema = z.enum(BLOOD_GROUPS as [BloodGroup, ...BloodGroup[]], { error: "Select a valid blood group." });
export const componentSchema = z.enum(COMPONENTS as [BloodComponent, ...BloodComponent[]], { error: "Select a valid component." });

export const isoDate = (label: string) =>
  z.string({ error: `${label} is required.` }).trim().refine((v) => parseIsoDate(v) !== null, `${label} must be a valid date.`);

export const phoneSchema = (label: string) =>
  z
    .string({ error: `${label} is required.` })
    .trim()
    .min(1, `${label} is required.`)
    .transform((v, ctx) => {
      const n = normalizePhone(v);
      if (!n) {
        ctx.addIssue({ code: "custom", message: `${label} must be in international format, e.g. +92 300 1234567.` });
        return z.NEVER;
      }
      return n;
    });

export const optionalPhoneSchema = (label: string) =>
  z.preprocess((v) => (typeof v === "string" ? v.trim() || undefined : emptyToUndefined(v)), phoneSchema(label).optional());

export const optionalNumber = (min: number, max: number, label: string) =>
  z.preprocess(
    (v) => (typeof v === "string" ? (v.trim() === "" ? undefined : Number(v)) : emptyToUndefined(v)),
    z
      .number({ error: `${label} must be a number.` })
      .refine(Number.isFinite, `${label} must be a number.`)
      .min(min, `${label} must be between ${min} and ${max}.`)
      .max(max, `${label} must be between ${min} and ${max}.`)
      .optional(),
  );

export const positiveInt = (min: number, max: number, label: string) =>
  z.coerce
    .number({ error: `${label} must be a number.` })
    .int(`${label} must be a whole number.`)
    .min(min, `${label} must be at least ${min}.`)
    .max(max, `${label} must be at most ${max}.`);

export const submissionKeySchema = z.string().uuid("This form has expired. Please reload the page and try again.");
