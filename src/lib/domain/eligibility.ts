/**
 * Donor eligibility — an APPLICATION rule (minimum interval + age range), not a
 * substitute for clinical screening or local medical regulations.
 */
import {
  ageOn,
  businessDate,
  daysBetweenBusinessDates,
  shiftBusinessDate,
  todayBusinessDate,
  utcToDateOnly,
} from "./dates";

export type EligibilityPolicy = {
  donationIntervalDays: number;
  minDonorAge: number;
  maxDonorAge: number;
  timezone: string;
};

export type EligibilityReason = "RECENT_DONATION" | "UNDER_AGE" | "OVER_AGE";

export type Eligibility = {
  eligible: boolean;
  reasons: EligibilityReason[];
  daysSinceLastDonation: number | null;
  /** Business date (yyyy-MM-dd) from which the interval rule is satisfied, if currently not. */
  nextEligibleDate: string | null;
  age: number;
};

export function evaluateEligibility(
  donor: { lastDonationAt: Date | null; dateOfBirth: Date },
  policy: EligibilityPolicy,
  now: Date = new Date(),
): Eligibility {
  const today = todayBusinessDate(policy.timezone, now);
  const reasons: EligibilityReason[] = [];
  let daysSince: number | null = null;
  let nextEligibleDate: string | null = null;

  if (donor.lastDonationAt) {
    const last = businessDate(donor.lastDonationAt, policy.timezone);
    daysSince = daysBetweenBusinessDates(last, today);
    if (daysSince < policy.donationIntervalDays) {
      reasons.push("RECENT_DONATION");
      nextEligibleDate = shiftBusinessDate(last, policy.donationIntervalDays);
    }
  }

  const age = ageOn(utcToDateOnly(donor.dateOfBirth), today);
  if (age < policy.minDonorAge) reasons.push("UNDER_AGE");
  if (age > policy.maxDonorAge) reasons.push("OVER_AGE");

  return { eligible: reasons.length === 0, reasons, daysSinceLastDonation: daysSince, nextEligibleDate, age };
}

export const ELIGIBILITY_REASON_LABEL: Record<EligibilityReason, string> = {
  RECENT_DONATION: "Donated too recently",
  UNDER_AGE: "Below minimum age",
  OVER_AGE: "Above maximum age",
};

/**
 * Database-filter bounds equivalent to evaluateEligibility, for pre-filtering in SQL.
 * Results must still be re-checked with evaluateEligibility.
 *  - lastDonationBefore: lastDonationAt must be NULL or strictly before this instant
 *  - dobOnOrBefore / dobAfter: UTC-midnight date-of-birth bounds
 */
export function eligibilityDbBounds(policy: EligibilityPolicy, now: Date = new Date()) {
  const today = todayBusinessDate(policy.timezone, now);
  // Eligible iff lastBusinessDate <= today - interval, i.e. lastDonationAt < start of (today - interval + 1).
  const firstIneligibleDate = shiftBusinessDate(today, -policy.donationIntervalDays + 1);
  const [ty, tm, td] = today.split("-").map(Number);
  const dobOnOrBefore = new Date(Date.UTC(ty - policy.minDonorAge, tm - 1, td));
  const dobAfter = new Date(Date.UTC(ty - policy.maxDonorAge - 1, tm - 1, td));
  return { firstIneligibleDate, dobOnOrBefore, dobAfter };
}
