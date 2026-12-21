/**
 * Barcode normalisation.
 *
 * The same product can be scanned or stored as UPC-A (12 digits), EAN-13
 * (13 digits), GTIN-14, EAN-8 or the compressed UPC-E, with or without leading
 * zeros. If we stored whatever the scanner returned, one product would end up
 * with several rows and lookups would miss. So every barcode is turned into a
 * single canonical form, GTIN-14 (14 digits, zero-padded), before it is saved
 * or looked up.
 */

/** GS1 check digit for the digits *without* the final check digit. */
export function gtinCheckDigit(body: string): number {
  let sum = 0;
  // Weights alternate 3,1,3,1... starting from the rightmost digit of the body.
  for (let i = 0; i < body.length; i++) {
    const digit = body.charCodeAt(body.length - 1 - i) - 48;
    sum += digit * (i % 2 === 0 ? 3 : 1);
  }
  return (10 - (sum % 10)) % 10;
}

export function isValidGtin(code: string): boolean {
  if (!/^\d+$/.test(code) || ![8, 12, 13, 14].includes(code.length)) return false;
  return gtinCheckDigit(code.slice(0, -1)) === Number(code[code.length - 1]);
}

/**
 * Expand an 8-digit UPC-E code (number system 0 or 1) to its 12-digit UPC-A.
 * Returns null if the input is not UPC-E shaped.
 */
export function expandUpcE(code: string): string | null {
  if (!/^[01]\d{7}$/.test(code)) return null;
  const ns = code[0];
  const d = code.slice(1, 7);
  const check = code[7];
  const last = d[5];
  let body: string;
  if (last === '0' || last === '1' || last === '2') {
    body = d[0] + d[1] + last + '0000' + d[2] + d[3] + d[4];
  } else if (last === '3') {
    body = d[0] + d[1] + d[2] + '00000' + d[3] + d[4];
  } else if (last === '4') {
    body = d[0] + d[1] + d[2] + d[3] + '00000' + d[4];
  } else {
    body = d[0] + d[1] + d[2] + d[3] + d[4] + '0000' + last;
  }
  return ns + body + check;
}

/**
 * Turn any scanned or typed barcode into canonical GTIN-14.
 * Returns null when the code is not a valid retail barcode.
 */
export function normalizeBarcode(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 0) return null;

  if (digits.length === 8) {
    // 8 digits is either EAN-8 or UPC-E. Prefer EAN-8 when its check digit is valid.
    if (isValidGtin(digits)) return digits.padStart(14, '0');
    const upcA = expandUpcE(digits);
    return upcA && isValidGtin(upcA) ? upcA.padStart(14, '0') : null;
  }

  if (digits.length < 8 || digits.length > 14) return null;

  // Codes of 9-11 digits are usually UPC-A/EAN-13 that lost leading zeros
  // (spreadsheets do this). Pad to 12 and validate.
  const padded = digits.length < 12 ? digits.padStart(12, '0') : digits;
  if (!isValidGtin(padded)) return null;
  return padded.padStart(14, '0');
}

/**
 * Forms to try when asking an outside database (e.g. Open Food Facts) about a
 * canonical GTIN-14, most likely first: EAN-13, then UPC-A, then EAN-8.
 */
export function lookupVariants(gtin14: string): string[] {
  const variants = [gtin14.slice(1)]; // EAN-13
  if (gtin14.startsWith('00')) variants.push(gtin14.slice(2)); // UPC-A
  if (gtin14.startsWith('000000')) variants.push(gtin14.slice(6)); // EAN-8
  return variants;
}
