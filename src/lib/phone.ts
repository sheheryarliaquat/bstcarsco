// Phone numbers from any country.
//
// Accepts international numbers ("+92 333 5670646", "0092 333 5670646",
// "+1 (415) 555-0100") and local numbers without a country code ("07700 900000").
// Spaces, dashes, dots and brackets are allowed while typing and removed when saved.

/** Digits with an optional leading "+", e.g. "+923335670646". "00" at the start becomes "+". */
export function normalizePhone(input: string): string {
  const trimmed = input.trim();
  const plus = trimmed.startsWith("+") || trimmed.startsWith("00");
  const digits = trimmed.replace(/\D/g, "").replace(/^00/, "");
  return plus ? `+${digits}` : digits;
}

/** 7–15 digits (the international maximum), only phone-like characters. */
export function isValidPhone(input: string): boolean {
  const trimmed = input.trim();
  if (!/^\+?[\d\s().\-]+$/.test(trimmed)) return false;
  const digits = normalizePhone(trimmed).replace(/^\+/, "");
  return digits.length >= 7 && digits.length <= 15;
}

export const PHONE_HINT = "Enter a valid phone number, with country code if outside the UK (e.g. +92 333 1234567)";
