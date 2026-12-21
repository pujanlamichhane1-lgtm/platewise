/** Parse a number typed by the user. Accepts "1,5" as well as "1.5". Returns NaN if invalid. */
export function toNumber(s: string): number {
  const trimmed = s.trim();
  if (!trimmed) return NaN;
  const n = Number(trimmed.replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
}
