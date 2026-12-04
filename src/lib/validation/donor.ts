import { z } from "zod";
import {
  bloodGroupSchema,
  checkbox,
  emptyToUndefined,
  isoDate,
  optionalNumber,
  optionalPhoneSchema,
  optionalText,
  phoneSchema,
  requiredText,
} from "./common";

export const GENDERS = ["MALE", "FEMALE", "OTHER", "UNDISCLOSED"] as const;
export const GENDER_LABEL: Record<(typeof GENDERS)[number], string> = {
  MALE: "Male",
  FEMALE: "Female",
  OTHER: "Other",
  UNDISCLOSED: "Prefer not to say",
};

export const CONSENT_TEXT =
  "I agree to allow my name, blood group, general locality, phone number, and WhatsApp number (if provided) to be displayed to people searching for blood donors.";

export const donorSchema = z
  .object({
    fullName: requiredText(2, 100, "Full name"),
    publicDisplayName: optionalText(60, "Public display name"),
    bloodGroup: bloodGroupSchema,
    gender: z.preprocess(emptyToUndefined, z.enum(GENDERS, { error: "Select a valid gender." }).optional()),
    dateOfBirth: isoDate("Date of birth"),
    phone: phoneSchema("Phone number"),
    whatsapp: optionalPhoneSchema("WhatsApp number"),
    email: z.preprocess(
      (v) => (typeof v === "string" ? v.trim().toLowerCase() || undefined : emptyToUndefined(v)),
      z.string().email("Enter a valid e-mail address.").max(254).optional(),
    ),
    city: requiredText(2, 60, "City"),
    area: requiredText(2, 80, "Area / locality"),
    address: optionalText(300, "Address"),
    latitude: optionalNumber(-90, 90, "Latitude"),
    longitude: optionalNumber(-180, 180, "Longitude"),
    medicalNotes: optionalText(2000, "Medical notes"),
    isAvailable: checkbox,
    publicConsent: checkbox,
    bloodGroupCorrectionReason: optionalText(300, "Correction reason"),
  })
  .superRefine((v, ctx) => {
    if ((v.latitude === undefined) !== (v.longitude === undefined)) {
      ctx.addIssue({ code: "custom", path: ["longitude"], message: "Enter both latitude and longitude, or neither." });
    }
    const dob = v.dateOfBirth;
    const year = Number(dob.slice(0, 4));
    const thisYear = new Date().getFullYear();
    if (year < thisYear - 100 || dob > new Date().toISOString().slice(0, 10)) {
      ctx.addIssue({ code: "custom", path: ["dateOfBirth"], message: "Enter a realistic date of birth." });
    }
  });

export type DonorInput = z.output<typeof donorSchema>;

export const DONOR_FORM_FIELDS = [
  "fullName",
  "publicDisplayName",
  "bloodGroup",
  "gender",
  "dateOfBirth",
  "phone",
  "whatsapp",
  "email",
  "city",
  "area",
  "address",
  "latitude",
  "longitude",
  "medicalNotes",
  "isAvailable",
  "publicConsent",
  "bloodGroupCorrectionReason",
] as const;
