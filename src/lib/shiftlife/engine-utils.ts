/** Same behavior as src/lib/utils.ts's uid()/clamp(), duplicated here so the
 * engine modules have zero external dependencies and can be unit-tested with
 * plain `node --experimental-strip-types --test`, no bundler or npm install
 * required. */

export function uid(prefix = "id"): string {
  const core =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${core}`;
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

/**
 * The ONE place the payroll OT block is defined. Overtime is paid as a single
 * full block after the shift (strict factory rule). The attendance engine, the
 * salary engine, the store and the UI all import this — never hard-code 120.
 */
export const OT_BLOCK_MINUTES = 120;
