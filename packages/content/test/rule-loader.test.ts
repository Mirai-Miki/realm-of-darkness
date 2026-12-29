import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { RuleOriginKind } from "@realm/common";
import {
  StaticRuleDefinitionProvider,
  buildRulePopover,
  getRuleBySlug,
  loadAllRules,
  parseRuleMdx,
} from "../src";

/** Builds a valid atomic V5 power MDX fixture with overridable YAML lines. */
function makePowerMdx(overrides: {
  slug?: string;
  level?: string;
  rouseChecks?: string;
  extraFrontmatter?: string;
  effectSlug?: string;
  modifierValue?: string;
}): string {
  const slug = overrides.slug ?? "v5:power:celerity:test-power";
  const level = overrides.level ?? "2";
  const rouseChecks = overrides.rouseChecks ?? "1";
  const extraFrontmatter = overrides.extraFrontmatter
    ? `${overrides.extraFrontmatter}\n`
    : "";
  const effectSlug = overrides.effectSlug ?? `${slug}:active`;
  const modifierValue = overrides.modifierValue ?? '"@derived.baneSeverity"';

  return `---
slug: ${slug}
kind: v5:power
name: Test Power
summary: Temporary fixture power for strict loader tests.
edition: 5th
splats:
  - vampire5th
tags:
  - test
sources:
  - book: Core Book
    page: 253
${extraFrontmatter}mechanics:
  discipline: v5:discipline:celerity
  level: ${level}
  passive: false
  cost:
    kind: rouse
    rouseChecks: ${rouseChecks}
  dicePools: []
  duration:
    kind: scene
    label: One scene
effects:
  - slug: ${effectSlug}
    name: Test Power Effect
    description: Temporary effect for testing.
    category: power
    splats:
      - vampire5th
    defaultDuration:
      kind: narrative
      scope: scene
    stacking: refresh
    toggleable: true
    defaultEnabled: true
    modifiers:
      - kind: roll
        slug: test-power-mod
        label: Test Power Mod
        selectors:
          - action:dodge
        target: pool
        op: add
        value: ${modifierValue}
        applicationMode: optional
        priority: 20
---

## Overview

A Level {frontmatter.mechanics.level} test power.

## System

- **Cost:** <CostDisplay cost={frontmatter.mechanics.cost} />
`;
}

describe("Strict Rule Loader (@realm/content)", () => {
  it("loads all V5 rules, 2-segment category overviews, and embedded-effect rule owners cleanly", () => {
    const rules = loadAllRules();

    const expectedSlugs = [
      // Stage 0 V5 vertical slice (14 files)
      "v5:clan:toreador",
      "v5:bane:aesthetic-fixation",
      "v5:bane:agonizing-empathy",
      "v5:compulsion:obsession",
      "v5:discipline:auspex",
      "v5:discipline:celerity",
      "v5:discipline:presence",
      "v5:power:celerity:fleetness",
      "v5:loresheet:descendant-of-helena",
      "v5:loresheet-tier:descendant-of-helena:tier-1",
      "v5:loresheet-tier:descendant-of-helena:tier-2",
      "v5:loresheet-tier:descendant-of-helena:tier-3",
      "v5:loresheet-tier:descendant-of-helena:tier-4",
      "v5:loresheet-tier:descendant-of-helena:tier-5",
      // 2-segment category overviews (8 files)
      "5th:attributes",
      "5th:skills",
      "v5:clans",
      "v5:disciplines",
      "v5:predator-types",
      "v5:advantages-and-flaws",
      "v5:loresheets",
      "v5:coterie",
      // Rule owners hosting embedded V5 system effects
      "v5:rule:gifts-of-the-blood",
      "v5:rule:frenzy",
      "v5:rule:resonance",
    ] as const;

    for (const slug of expectedSlugs) {
      expect(rules.has(slug)).toBe(true);
    }
    expect(rules.size).toBeGreaterThanOrEqual(expectedSlugs.length);

    // Standalone effect rule pages are no longer valid entries.
    expect(rules.has("v5:effect:blood-surge")).toBe(false);
    expect(rules.has("w5:effect:crinos-form")).toBe(false);
    expect(rules.has("wod20:effect:wound-penalty")).toBe(false);

    const fleetness = getRuleBySlug("v5:power:celerity:fleetness");
    expect(fleetness?.definition.name).toBe("Fleetness");
    expect(getRuleBySlug("v5:power:celerity:non-existent")).toBeNull();
  });

  it("serves validated entries and popovers via StaticRuleDefinitionProvider", async () => {
    const provider = new StaticRuleDefinitionProvider();
    const toreador = await provider.getBySlug("v5:clan:toreador");
    expect(toreador).not.toBeNull();
    if (!toreador) return;
    expect(toreador.origin).toBe(RuleOriginKind.Official);

    const popover = buildRulePopover(toreador);
    expect(popover.origin).toBe(RuleOriginKind.Official);
    expect(popover.relatedSlugs).toContain("v5:bane:aesthetic-fixation");
    expect(popover.relatedSlugs).not.toContain("v5:clan:toreador");
  });

  it("rejects file↔slug mismatches (filename stem and 4-segment parent directory)", () => {
    const validPower = makePowerMdx({
      slug: "v5:power:celerity:test-power",
    });

    // Wrong filename stem
    expect(() =>
      parseRuleMdx(validPower, "powers/celerity/wrong-name.mdx", {
        checkFileSlug: true,
      })
    ).toThrow(/file\/slug mismatch/i);

    // Wrong parent directory for 4-segment slug
    expect(() =>
      parseRuleMdx(validPower, "powers/auspex/test-power.mdx", {
        checkFileSlug: true,
      })
    ).toThrow(/parent directory\/slug mismatch/i);

    // Non-kebab-case filename
    expect(() =>
      parseRuleMdx(validPower, "powers/celerity/Test_Power.mdx", {
        checkFileSlug: true,
      })
    ).toThrow(/lowercase kebab-case/i);

    // Non-.mdx extension
    expect(() =>
      parseRuleMdx(validPower, "powers/celerity/test-power.md", {
        checkFileSlug: true,
      })
    ).toThrow(/\.mdx/i);
  });

  it("rejects duplicate rule slugs and duplicate embedded effect slugs", () => {
    const disciplineMdx = `---
slug: v5:discipline:celerity
kind: v5:discipline
name: Celerity
summary: Supernatural speed.
edition: 5th
splats:
  - vampire5th
tags: []
sources:
  - book: Core Book
    page: 252
mechanics:
  category: physical
  resonance:
    - Choleric
  masqueradeThreat: high
  clans: []
---

## Overview

Supernatural speed.
`;

    const dupRuleDir = mkdtempSync(join(tmpdir(), "realm-dup-rule-"));
    try {
      const dirA = join(dupRuleDir, "a", "celerity");
      const dirB = join(dupRuleDir, "b", "celerity");
      mkdirSync(dirA, { recursive: true });
      mkdirSync(dirB, { recursive: true });
      writeFileSync(join(dupRuleDir, "celerity.mdx"), disciplineMdx, "utf-8");
      const power = makePowerMdx({ slug: "v5:power:celerity:dup-power" });
      writeFileSync(join(dirA, "dup-power.mdx"), power, "utf-8");
      writeFileSync(join(dirB, "dup-power.mdx"), power, "utf-8");

      expect(() => loadAllRules(dupRuleDir)).toThrow(/Duplicate rule slug/i);
    } finally {
      rmSync(dupRuleDir, { recursive: true, force: true });
    }

    const dupEffectDir = mkdtempSync(join(tmpdir(), "realm-dup-effect-"));
    try {
      const powerDir = join(dupEffectDir, "celerity");
      mkdirSync(powerDir, { recursive: true });
      writeFileSync(join(dupEffectDir, "celerity.mdx"), disciplineMdx, "utf-8");
      writeFileSync(
        join(powerDir, "power-a.mdx"),
        makePowerMdx({
          slug: "v5:power:celerity:power-a",
          effectSlug: "v5:effect:shared-collision",
        }),
        "utf-8"
      );
      writeFileSync(
        join(powerDir, "power-b.mdx"),
        makePowerMdx({
          slug: "v5:power:celerity:power-b",
          effectSlug: "v5:effect:shared-collision",
        }),
        "utf-8"
      );

      expect(() => loadAllRules(dupEffectDir)).toThrow(
        /Duplicate embedded effect slug/i
      );
    } finally {
      rmSync(dupEffectDir, { recursive: true, force: true });
    }
  });

  describe("strict YAML 1.2 & Zod negative fixtures", () => {
    it("rejects string where integer is required (level: 'two')", () => {
      const bad = makePowerMdx({ level: '"two"' });
      expect(() => parseRuleMdx(bad, "test-power.mdx")).toThrow(
        /Invalid rule frontmatter schema/i
      );
    });

    it("rejects negative Rouse Check count (rouseChecks: -1)", () => {
      const bad = makePowerMdx({ rouseChecks: "-1" });
      expect(() => parseRuleMdx(bad, "test-power.mdx")).toThrow(
        /Invalid rule frontmatter schema/i
      );
    });

    it("rejects unknown/typoed frontmatter keys (rouseCheck: 1 and Starlight sidebar:)", () => {
      const badTypoKey = makePowerMdx({}).replace(
        "rouseChecks: 1",
        "rouseChecks: 1\n    rouseCheck: 1"
      );
      expect(() => parseRuleMdx(badTypoKey, "test-power.mdx")).toThrow(
        /Invalid rule frontmatter schema/i
      );

      const badSidebar = makePowerMdx({
        extraFrontmatter: "sidebar:\n  order: 1",
      });
      expect(() => parseRuleMdx(badSidebar, "test-power.mdx")).toThrow(
        /Invalid rule frontmatter schema/i
      );
    });

    it("rejects unquoted @ YAML scalar value (value: @derived.baneSeverity)", () => {
      const badUnquotedAt = makePowerMdx({
        modifierValue: "@derived.baneSeverity",
      });
      expect(() => parseRuleMdx(badUnquotedAt, "test-power.mdx")).toThrow(
        /Strict YAML 1\.2 parse failed/i
      );
    });
  });
});
