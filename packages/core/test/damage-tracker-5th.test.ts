import { DamageTracker5th } from "../src";
import { RealmError } from "@realm/common";

describe("DamageTracker5th — V5 Damage Conversion & Impairment Rules", () => {
  it("fills empty boxes with superficial damage first", () => {
    const tracker = new DamageTracker5th({
      total: 5,
      superficial: 0,
      aggravated: 0,
    });
    const damaged = tracker.takeSuperficial(3);

    expect(damaged.superficial).toBe(3);
    expect(damaged.aggravated).toBe(0);
    expect(damaged.totalDamage()).toBe(3);
    expect(damaged.isImpaired()).toBe(false);
  });

  it("converts superficial to aggravated 1-for-1 when superficial damage overflows open boxes", () => {
    // Total 5 boxes: 3 superficial, 1 aggravated (1 open box)
    const tracker = new DamageTracker5th({
      total: 5,
      superficial: 3,
      aggravated: 1,
    });
    // Taking 3 superficial:
    // 1st point fills the open box -> (4 superficial, 1 aggravated, full!)
    // 2nd point converts 1 superficial to aggravated -> (3 superficial, 2 aggravated)
    // 3rd point converts 1 superficial to aggravated -> (2 superficial, 3 aggravated)
    const damaged = tracker.takeSuperficial(3);

    expect(damaged.superficial).toBe(2);
    expect(damaged.aggravated).toBe(3);
    expect(damaged.totalDamage()).toBe(5);
    expect(damaged.isImpaired()).toBe(true);
  });

  it("converts 1 superficial to aggravated on voluntary spend when tracker is full (p. 128)", () => {
    // Total 5 boxes: 5 superficial, 0 aggravated (full of superficial)
    const tracker = new DamageTracker5th({
      total: 5,
      superficial: 5,
      aggravated: 0,
    });
    // Spending 1 Willpower -> 1 superficial damage
    const damaged = tracker.takeSuperficial(1);

    expect(damaged.superficial).toBe(4);
    expect(damaged.aggravated).toBe(1);
    expect(damaged.totalDamage()).toBe(5);
    expect(damaged.isImpaired()).toBe(true);
  });

  it("fills empty boxes with aggravated damage first before converting superficial", () => {
    // Total 5 boxes: 2 superficial, 1 aggravated (2 open boxes)
    const tracker = new DamageTracker5th({
      total: 5,
      superficial: 2,
      aggravated: 1,
    });
    // Taking 3 aggravated damage:
    // 2 points fill the open boxes -> (2 superficial, 3 aggravated, full!)
    // 1 point converts 1 superficial to aggravated -> (1 superficial, 4 aggravated)
    const damaged = tracker.takeAggravated(3);

    expect(damaged.superficial).toBe(1);
    expect(damaged.aggravated).toBe(4);
    expect(damaged.totalDamage()).toBe(5);
    expect(damaged.isImpaired()).toBe(true);
  });

  it("caps at total aggravated damage when incapacitated and does not exceed total", () => {
    // Total 5 boxes: 0 superficial, 5 aggravated (incapacitated)
    const tracker = new DamageTracker5th({
      total: 5,
      superficial: 0,
      aggravated: 5,
    });
    expect(tracker.isIncapacitated()).toBe(true);

    const moreSuperficial = tracker.takeSuperficial(2);
    expect(moreSuperficial.superficial).toBe(0);
    expect(moreSuperficial.aggravated).toBe(5);
    expect(moreSuperficial.isIncapacitated()).toBe(true);

    const moreAggravated = tracker.takeAggravated(3);
    expect(moreAggravated.superficial).toBe(0);
    expect(moreAggravated.aggravated).toBe(5);
    expect(moreAggravated.isIncapacitated()).toBe(true);
  });

  it("converts all remaining superficial to aggravated when massive overflow occurs", () => {
    // Total 5 boxes: 5 superficial, 0 aggravated
    const tracker = new DamageTracker5th({
      total: 5,
      superficial: 5,
      aggravated: 0,
    });
    // Taking 10 superficial damage
    const damaged = tracker.takeSuperficial(10);

    expect(damaged.superficial).toBe(0);
    expect(damaged.aggravated).toBe(5);
    expect(damaged.isIncapacitated()).toBe(true);
  });

  it("throws RealmError when taking negative damage", () => {
    const tracker = new DamageTracker5th({
      total: 5,
      superficial: 1,
      aggravated: 0,
    });
    expect(() => tracker.takeSuperficial(-1)).toThrow(RealmError);
    expect(() => tracker.takeAggravated(-1)).toThrow(RealmError);
  });

  it("heals superficial and aggravated damage correctly", () => {
    const tracker = new DamageTracker5th({
      total: 5,
      superficial: 2,
      aggravated: 2,
    });
    const healedSup = tracker.healSuperficial(1);
    expect(healedSup.superficial).toBe(1);
    expect(healedSup.aggravated).toBe(2);

    const healedAgg = tracker.healAggravated(1);
    expect(healedAgg.superficial).toBe(2);
    expect(healedAgg.aggravated).toBe(1);
  });
});
