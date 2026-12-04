import { z } from "zod";
import { bloodGroupSchema, checkbox, componentSchema, isoDate, optionalText, submissionKeySchema } from "./common";

export const MAX_UNITS_PER_DONATION = 4;

export const donationUnitSchema = z.object({
  component: componentSchema,
  expiryDate: isoDate("Expiry date"),
  volumeMl: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? undefined : Number(v)),
    z.number({ error: "Volume must be a number." }).int("Volume must be a whole number.").min(10, "Volume must be at least 10 ml.").max(1000, "Volume must be at most 1000 ml.").optional(),
  ),
});

export const donationSchema = z
  .object({
    submissionKey: submissionKeySchema,
    donorId: z.string().min(1, "Select a donor.").max(64),
    bloodGroup: bloodGroupSchema,
    donationDate: isoDate("Donation date"),
    notes: optionalText(1000, "Notes"),
    units: z.array(donationUnitSchema).min(1, "Add at least one collected unit.").max(MAX_UNITS_PER_DONATION, `At most ${MAX_UNITS_PER_DONATION} units per donation.`),
    overrideEligibility: checkbox,
    overrideReason: optionalText(300, "Override reason"),
  })
  .superRefine((v, ctx) => {
    if (v.overrideEligibility && (!v.overrideReason || v.overrideReason.length < 5)) {
      ctx.addIssue({ code: "custom", path: ["overrideReason"], message: "Explain why the eligibility rule is being overridden." });
    }
  });

export type DonationInput = z.output<typeof donationSchema>;
