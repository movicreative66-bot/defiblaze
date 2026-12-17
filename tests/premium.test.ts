import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PREMIUM, normalizeTelegramUser, offerAt } from "../src/lib/premium";

describe("Premium offer", () => {
  const before = Date.parse("2027-01-15T12:00:00Z");
  it("shows the launch price until the date or the slots run out", () => {
    const o = offerAt(before, 37);
    assert.equal(o.launch, true);
    assert.equal(o.priceUsd, PREMIUM.launchUsd);
    assert.equal(o.slotsLeft, PREMIUM.launchSlots - 37);
    assert.equal(o.discountPct, 70);
    assert.equal(
      offerAt(before, PREMIUM.launchSlots).priceUsd,
      PREMIUM.regularUsd,
    );
    assert.equal(
      offerAt(Date.parse(PREMIUM.launchEnds) + 1, 0).priceUsd,
      PREMIUM.regularUsd,
    );
    assert.equal(offerAt(Date.parse("2027-02-01T02:59:58Z"), 0).launch, true);
  });
  it("accepts real Telegram usernames only", () => {
    assert.equal(normalizeTelegramUser("@Defi_Blaze"), "Defi_Blaze");
    assert.equal(normalizeTelegramUser("https://t.me/someone1"), "someone1");
    assert.equal(normalizeTelegramUser("abc"), null);
    assert.equal(normalizeTelegramUser("1abcdef"), null);
    assert.equal(normalizeTelegramUser("abcdef_"), null);
    assert.equal(normalizeTelegramUser("abc def"), null);
  });
});

describe("Premium memberships (phase P3)", async () => {
  const s = await import("../src/lib/premium-server");
  const DAY = 86_400_000;
  const jan = Date.parse("2027-01-10T12:00:00Z");
  const mar = Date.parse("2027-03-10T12:00:00Z");
  const base = {
    user: "Test_User1",
    locale: "es" as const,
    joinedAt: jan,
    launchSlot: true,
  };

  it("keeps the launch price for members who renew on time, even after the launch ends", () => {
    assert.deepEqual(s.priceFor(jan, 0, null), { priceUsd: 3, launch: true });
    assert.equal(s.priceFor(mar, 0, null).priceUsd, 10);
    const member = { ...base, priceUsd: 3, paidUntil: mar - DAY };
    assert.equal(s.priceFor(mar, 100, member).priceUsd, 3);
    const lapsed = { ...base, priceUsd: 3, paidUntil: mar - 4 * DAY };
    assert.equal(s.priceFor(mar, 100, lapsed).priceUsd, 10);
  });

  it("adds 30 days per payment and counts a launch slot once", () => {
    const first = s.applyPayment(null, {
      user: "Test_User1",
      priceUsd: 3,
      paymentId: 1,
      paidAt: jan,
      locale: "es",
    });
    assert.equal(first.sub.paidUntil, jan + 30 * DAY);
    assert.equal(first.newLaunchSlot, true);
    const early = s.applyPayment(first.sub, {
      user: "Test_User1",
      priceUsd: 3,
      paymentId: 2,
      paidAt: jan + 20 * DAY,
      locale: "es",
    });
    assert.equal(early.sub.paidUntil, jan + 60 * DAY);
    assert.equal(early.newLaunchSlot, false);
    const regular = s.applyPayment(null, {
      user: "Other_User",
      priceUsd: 10,
      paymentId: 3,
      paidAt: mar,
      locale: "en",
    });
    assert.equal(regular.newLaunchSlot, false);
    assert.equal(regular.sub.launchSlot, false);
  });

  it("reminds 3 days before the end once, and removes once after it", () => {
    const sub = { ...base, priceUsd: 3, paidUntil: mar, telegramId: 7 };
    assert.equal(s.sweepAction(sub, mar - 4 * DAY), null);
    assert.equal(s.sweepAction(sub, mar - 2 * DAY), "remind");
    assert.equal(s.sweepAction({ ...sub, remindedFor: mar }, mar - DAY), null);
    assert.equal(s.sweepAction(sub, mar + 1), "remove");
    assert.equal(s.sweepAction({ ...sub, removedFor: mar }, mar + DAY), null);
    assert.equal(
      s.sweepAction({ ...sub, telegramId: undefined }, mar + 1),
      null,
    );
  });

  it("round-trips order ids and rejects anything else", () => {
    const key = s.randomKey();
    assert.match(key, /^[A-Za-z0-9_-]{16}$/);
    assert.deepEqual(s.parseOrderId(s.buildOrderId("en", key, "Test_User1")), {
      locale: "en",
      key,
      user: "Test_User1",
    });
    assert.equal(s.parseOrderId("dbp.es.short.Test_User1"), null);
    assert.equal(s.parseOrderId("dbp.fr.abcdefghij.Test_User1"), null);
    assert.equal(s.parseOrderId(42), null);
  });

  it("checks NOWPayments signatures like their Node.js example (keys sorted, nested too)", async () => {
    const { createHmac } = await import("node:crypto");
    const body = {
      payment_status: "finished",
      order_id: "x",
      fee: { serviceFee: 0, currency: "usdttrc20" },
      payment_id: 1,
    };
    const sorted = {
      fee: { currency: "usdttrc20", serviceFee: 0 },
      order_id: "x",
      payment_id: 1,
      payment_status: "finished",
    };
    const sig = createHmac("sha512", "secret")
      .update(JSON.stringify(sorted))
      .digest("hex");
    assert.equal(await s.verifyIpn("secret", body, sig), true);
    assert.equal(await s.verifyIpn("secret", body, sig.toUpperCase()), true);
    assert.equal(await s.verifyIpn("other", body, sig), false);
    assert.equal(
      await s.verifyIpn("secret", { ...body, payment_status: "waiting" }, sig),
      false,
    );
    assert.equal(await s.verifyIpn("secret", body, null), false);
  });
});

describe("home redirect", async () => {
  const { pickLocale, onRequestGet } = await import("../functions/index");
  it("picks Spanish or English by Accept-Language, English otherwise", () => {
    assert.equal(pickLocale("es-AR,es;q=0.9,en;q=0.8"), "es");
    assert.equal(pickLocale("en-US,en;q=0.9,es;q=0.8"), "en");
    assert.equal(pickLocale("fr-FR,fr;q=0.9,es;q=0.5"), "es");
    assert.equal(pickLocale("de-DE"), "en");
    assert.equal(pickLocale(null), "en");
  });
  it("redirects / with a 302 and keeps the query string", () => {
    const res = onRequestGet({
      request: new Request("https://defiblaze.online/?premium=1", { headers: { "Accept-Language": "es-AR" } }),
    });
    assert.equal(res.status, 302);
    assert.equal(res.headers.get("Location"), "https://defiblaze.online/es/?premium=1");
    assert.equal(res.headers.get("Vary"), "Accept-Language");
  });
});
