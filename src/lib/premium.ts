/**
 * Premium channel offer (phase P2). Every number shown in the offer comes from here, and all of it is real:
 * - the launch price (US$3) holds until LAUNCH_ENDS or until the launch slots are taken, whichever comes first;
 *   after that new members pay the regular price (US$10);
 * - whoever joins at the launch price keeps it while they renew every month.
 * Slots taken come from paid subscriptions once payments exist (phase P3); until then none are taken.
 * The button stays hidden unless NEXT_PUBLIC_PREMIUM_ENABLED is exactly "true", so the offer is not shown before people
 * can actually pay.
 */
export const PREMIUM_ENABLED = process.env.NEXT_PUBLIC_PREMIUM_ENABLED === "true";

export const PREMIUM = {
  regularUsd: 10,
  launchUsd: 3,
  /** 31 Jan 2027, 23:59:59 in Argentina (UTC−3). */
  launchEnds: "2027-02-01T02:59:59Z",
  launchSlots: 100,
  /** Paid launch memberships so far (phase P3 reads the real count). */
  launchTaken: 0,
} as const;

export interface Offer {
  launch: boolean;
  priceUsd: number;
  regularUsd: number;
  discountPct: number;
  slotsLeft: number;
  endsAt: number;
}

export function offerAt(now: number, taken: number = PREMIUM.launchTaken): Offer {
  const endsAt = Date.parse(PREMIUM.launchEnds);
  const slotsLeft = Math.max(0, PREMIUM.launchSlots - taken);
  const launch = now < endsAt && slotsLeft > 0;
  return {
    launch,
    priceUsd: launch ? PREMIUM.launchUsd : PREMIUM.regularUsd,
    regularUsd: PREMIUM.regularUsd,
    discountPct: Math.round((1 - PREMIUM.launchUsd / PREMIUM.regularUsd) * 100),
    slotsLeft,
    endsAt,
  };
}

/** Telegram usernames: 5–32 characters, letters, digits and underscores, starting with a letter. */
export function normalizeTelegramUser(input: string): string | null {
  const u = input.trim().replace(/^@/, "").replace(/^https?:\/\/t\.me\//i, "");
  return /^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(u) && !u.endsWith("_") ? u : null;
}
