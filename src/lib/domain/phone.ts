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

/** "+923001234567" → "+92 300 1234567" style grouping for readability (display only). */
export function formatPhoneForDisplay(e164: string): string {
  if (!isE164(e164)) return e164;
  const digits = e164.slice(1);
  if (digits.length <= 7) return e164;
  const tail = digits.slice(-7);
  const head = digits.slice(0, -7);
  const cc = head.length > 3 ? head.slice(0, 2) : head.slice(0, Math.max(1, head.length - 3));
  const mid = head.slice(cc.length);
  return `+${cc}${mid ? ` ${mid}` : ""} ${tail}`;
}
