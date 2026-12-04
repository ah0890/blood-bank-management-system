import { z } from "zod";
import { bloodGroupSchema, componentSchema, isoDate, optionalText, positiveInt, requiredText, submissionKeySchema } from "./common";

export const MAX_UNITS_PER_ISSUANCE = 10;

export const issuanceSchema = z.object({
  submissionKey: submissionKeySchema,
  patientName: requiredText(2, 100, "Patient name"),
  hospital: requiredText(2, 120, "Hospital"),
  bloodGroup: bloodGroupSchema,
  component: componentSchema,
  units: positiveInt(1, MAX_UNITS_PER_ISSUANCE, "Number of units"),
  issueDate: isoDate("Issue date"),
  purpose: requiredText(3, 200, "Purpose"),
  externalReference: optionalText(60, "Reference number"),
  notes: optionalText(1000, "Notes"),
});

export type IssuanceInput = z.output<typeof issuanceSchema>;

export const reversalSchema = z.object({
  reason: requiredText(5, 300, "Reason"),
  disposition: z.enum(["RETURN", "DISCARD"], { error: "Choose what happens to the units." }),
});

export const ISSUANCE_FORM_FIELDS = ["patientName", "hospital", "bloodGroup", "component", "units", "issueDate", "purpose", "externalReference", "notes"] as const;
