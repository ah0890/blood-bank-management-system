/**
 * Standard ABO/Rh RED-CELL donor compatibility — used ONLY for preliminary public
 * donor discovery. It must not be applied to plasma or platelets, and it is never a
 * substitute for clinical assessment, testing and crossmatching.
 */
import { BLOOD_GROUPS, BloodGroup } from "./blood";

export const COMPATIBILITY_DISCLAIMER =
  "Blood-group compatibility shown here is preliminary. Final transfusion suitability must be confirmed by qualified medical staff through appropriate testing and crossmatching.";

/** Donor group → recipient groups that can receive its red cells. */
export const RED_CELL_DONOR_TO_RECIPIENTS: Record<BloodGroup, readonly BloodGroup[]> = {
  O_NEG: BLOOD_GROUPS,
  O_POS: ["O_POS", "A_POS", "B_POS", "AB_POS"],
  A_NEG: ["A_NEG", "A_POS", "AB_NEG", "AB_POS"],
  A_POS: ["A_POS", "AB_POS"],
  B_NEG: ["B_NEG", "B_POS", "AB_NEG", "AB_POS"],
  B_POS: ["B_POS", "AB_POS"],
  AB_NEG: ["AB_NEG", "AB_POS"],
  AB_POS: ["AB_POS"],
};

/**
 * Recipient perspective: which donor groups are red-cell compatible with `recipient`.
 * The exact group is always first; other compatible groups follow in a stable order
 * (same ABO first, then other non-O groups, then O; within each, the recipient's own Rh type
 * first — this conserves universal O-negative donors, e.g. A+ → A+, A-, O+, O-).
 */
export function compatibleDonorGroups(recipient: BloodGroup): BloodGroup[] {
  const donors = BLOOD_GROUPS.filter((donor) =>
    RED_CELL_DONOR_TO_RECIPIENTS[donor].includes(recipient),
  );
  const others = donors.filter((g) => g !== recipient);
  const abo = (g: BloodGroup) => g.split("_")[0];
  const rh = (g: BloodGroup) => g.split("_")[1];
  const rank = (g: BloodGroup) =>
    (abo(g) === abo(recipient) ? 0 : abo(g) === "O" ? 2 : 1) * 10 + (rh(g) === rh(recipient) ? 0 : 1);
  others.sort((a, b) => rank(a) - rank(b));
  return [recipient, ...others];
}

export type MatchType = "EXACT" | "COMPATIBLE";

export function matchTypeFor(recipient: BloodGroup, donor: BloodGroup): MatchType | null {
  if (donor === recipient) return "EXACT";
  return RED_CELL_DONOR_TO_RECIPIENTS[donor].includes(recipient) ? "COMPATIBLE" : null;
}
