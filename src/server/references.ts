import { randomInt } from "node:crypto";

// Crockford-style alphabet without ambiguous characters (no I, L, O, U).
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export function randomCode(length = 6): string {
  let out = "";
  for (let i = 0; i < length; i++) out += ALPHABET[randomInt(ALPHABET.length)];
  return out;
}

/** e.g. DON-20261204-7K3QXM. Uniqueness is enforced by DB unique constraints (with retry). */
export function makeReference(prefix: "DON" | "ISS" | "BAG", businessDate: string, length = 6): string {
  return `${prefix}-${businessDate.replace(/-/g, "")}-${randomCode(length)}`;
}
