/**
 * Phone numbers are stored in E.164 (+<country><number>, 8–15 digits).
 * Country codes are never guessed: input must start with "+" or the international "00" prefix.
 */
const E164 = /^\+[1-9]\d{7,14}$/;

export function normalizePhone(input: string | null | undefined): string | null {
  if (!input) return null;
  let v = input.trim().replace(/[\s\-(). ]/g, "");
  if (v.startsWith("00")) v = `+${v.slice(2)}`;
  return E164.test(v) ? v : null;
}

export function isE164(value: string): boolean {
  return E164.test(value);
}

export function telHref(e164: string): string | null {
  return isE164(e164) ? `tel:${e164}` : null;
}

export function whatsappMessage(bloodGroupLabel: string, place: string): string {
  return `Hello, I found your contact through a blood donor search. I am looking for ${bloodGroupLabel} blood in ${place}. Would you be available to help? Thank you.`;
}

/** https://wa.me/<digits>?text=<encoded> — returns null when the number is not valid E.164. */
export function whatsappHref(e164: string, message: string): string | null {
  if (!isE164(e164)) return null;
  return `https://wa.me/${e164.slice(1)}?text=${encodeURIComponent(message)}`;
}

/**
 * Country calling codes recognised for display grouping. ITU codes are prefix-free, so a match is
 * unambiguous; numbers from other countries are shown without guessing where the code ends.
 */
const KNOWN_COUNTRY_CODES = ["1", "7", "20", "27", "33", "34", "39", "44", "49", "60", "61", "62", "63", "65", "66", "81", "82", "86", "90", "91", "92", "93", "94", "880", "960", "961", "962", "964", "965", "966", "968", "971", "973", "974", "977"];

/** "+923001234567" → "+92 300 1234567" (display only; stored/linked values stay E.164). */
export function formatPhoneForDisplay(e164: string): string {
  if (!isE164(e164)) return e164;
  const digits = e164.slice(1);
  const cc = KNOWN_COUNTRY_CODES.find((c) => digits.startsWith(c));
  const tail = digits.slice(-7);
  if (!cc) return `+${digits.slice(0, -7)} ${tail}`;
  const mid = digits.slice(cc.length, -7);
  return `+${cc}${mid ? ` ${mid}` : ""} ${tail}`;
}
