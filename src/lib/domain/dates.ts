/**
 * Business-date helpers. All "days" are calendar days in the configured application
 * timezone (Settings.timezone). Dates exchanged with forms use the ISO "yyyy-MM-dd" form.
 */
import { TZDate } from "@date-fns/tz";
import { addDays, differenceInCalendarDays, format, isValid, parse } from "date-fns";

export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Parses "yyyy-MM-dd" strictly; returns null for impossible dates such as 2025-02-30. */
export function parseIsoDate(value: string): { y: number; m: number; d: number } | null {
  if (!ISO_DATE.test(value)) return null;
  const parsed = parse(value, "yyyy-MM-dd", new Date(2000, 0, 1));
  if (!isValid(parsed) || format(parsed, "yyyy-MM-dd") !== value) return null;
  return { y: parsed.getFullYear(), m: parsed.getMonth() + 1, d: parsed.getDate() };
}

/** Business date ("yyyy-MM-dd") of an instant in the given timezone. */
export function businessDate(instant: Date, tz: string): string {
  return format(new TZDate(instant.getTime(), tz), "yyyy-MM-dd");
}

export function todayBusinessDate(tz: string, now: Date = new Date()): string {
  return businessDate(now, tz);
}

/** Start (inclusive) and end (exclusive) instants of a business day. */
export function businessDayRange(date: string, tz: string): { start: Date; end: Date } {
  const p = parseIsoDate(date);
  if (!p) throw new Error(`Invalid date: ${date}`);
  const start = new TZDate(p.y, p.m - 1, p.d, 0, 0, 0, 0, tz);
  const end = new TZDate(p.y, p.m - 1, p.d + 1, 0, 0, 0, 0, tz);
  return { start: new Date(start.getTime()), end: new Date(end.getTime()) };
}

export function shiftBusinessDate(date: string, days: number): string {
  const p = parseIsoDate(date);
  if (!p) throw new Error(`Invalid date: ${date}`);
  return format(addDays(new Date(p.y, p.m - 1, p.d), days), "yyyy-MM-dd");
}

/** Whole calendar days from business date `from` to business date `to` (to - from). */
export function daysBetweenBusinessDates(from: string, to: string): number {
  const a = parseIsoDate(from);
  const b = parseIsoDate(to);
  if (!a || !b) throw new Error("Invalid date");
  return differenceInCalendarDays(new Date(b.y, b.m - 1, b.d), new Date(a.y, a.m - 1, a.d));
}

/**
 * Converts a business date entered in a form to the instant stored for a transaction:
 * today → the current instant; a past date → 12:00 local time on that date
 * (well inside the business day, so reports place it on the right day).
 */
export function transactionInstant(date: string, tz: string, now: Date = new Date()): Date {
  if (date === todayBusinessDate(tz, now)) return now;
  const p = parseIsoDate(date);
  if (!p) throw new Error(`Invalid date: ${date}`);
  return new Date(new TZDate(p.y, p.m - 1, p.d, 12, 0, 0, 0, tz).getTime());
}

/** An expiry DATE means "usable through that date": the unit expires at the end of it. */
export function expiryInstant(date: string, tz: string): Date {
  return businessDayRange(date, tz).end;
}

/** The last business date on which a unit is usable (inverse of expiryInstant). */
export function expiryBusinessDate(expiresAt: Date, tz: string): string {
  return businessDate(new Date(expiresAt.getTime() - 1), tz);
}

/** Date-only values (e.g. date of birth) are stored as UTC midnight. */
export function dateOnlyToUtc(date: string): Date {
  const p = parseIsoDate(date);
  if (!p) throw new Error(`Invalid date: ${date}`);
  return new Date(Date.UTC(p.y, p.m - 1, p.d));
}

export function utcToDateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

/** Completed years between a date-only birth date and a business date. */
export function ageOn(dateOfBirth: string, onDate: string): number {
  const b = parseIsoDate(dateOfBirth);
  const t = parseIsoDate(onDate);
  if (!b || !t) throw new Error("Invalid date");
  let age = t.y - b.y;
  if (t.m < b.m || (t.m === b.m && t.d < b.d)) age -= 1;
  return age;
}

export function formatDisplayDate(instant: Date, tz: string): string {
  return format(new TZDate(instant.getTime(), tz), "dd MMM yyyy");
}

export function formatDisplayDateTime(instant: Date, tz: string): string {
  return format(new TZDate(instant.getTime(), tz), "dd MMM yyyy, HH:mm");
}

export function formatBusinessDate(date: string): string {
  const p = parseIsoDate(date);
  if (!p) return date;
  return format(new Date(p.y, p.m - 1, p.d), "dd MMM yyyy");
}
