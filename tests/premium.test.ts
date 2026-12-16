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
    assert.equal(offerAt(before, PREMIUM.launchSlots).priceUsd, PREMIUM.regularUsd);
    assert.equal(offerAt(Date.parse(PREMIUM.launchEnds) + 1, 0).priceUsd, PREMIUM.regularUsd);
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
