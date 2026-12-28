import { RuleKind } from "@realm/common";
import type { RuleDefinitionData, RuleSlug } from "@realm/common";
import { loadAllRules, validateRuleGraph } from "../src";
import type { ParsedRuleFile } from "../src";

/** Wraps a validated rule definition into a synthetic `ParsedRuleFile`. */
function makeEntry(
  definition: RuleDefinitionData,
  ruleLinks: RuleSlug[] = []
): ParsedRuleFile {
  return {
    filePath: `${definition.slug}.mdx`,
    definition,
    rawBody: "## Overview\n\nFixture entry.",
    ruleLinks,
  };
}

describe("Rule Graph Validator (@realm/content)", () => {
  it("validates the real data/rules/ graph with zero errors", () => {
    const rules = Array.from(loadAllRules().values());
    expect(rules.length).toBeGreaterThanOrEqual(17);
    expect(() => validateRuleGraph(rules)).not.toThrow();
  });

  it("allows bidirectional parent↔child links without false-positive cycles", () => {
    const rules = loadAllRules();

    const toreador = rules.get("v5:clan:toreador");
    const aestheticFixation = rules.get("v5:bane:aesthetic-fixation");
    expect(toreador?.definition.kind).toBe(RuleKind.V5Clan);
    expect(aestheticFixation?.definition.kind).toBe(RuleKind.V5Bane);
    if (
      toreador?.definition.kind === RuleKind.V5Clan &&
      aestheticFixation?.definition.kind === RuleKind.V5Bane
    ) {
      expect(toreador.definition.mechanics.primaryBane).toBe(
        "v5:bane:aesthetic-fixation"
      );
      expect(aestheticFixation.definition.mechanics.clan).toBe(
        "v5:clan:toreador"
      );
    }

    const helena = rules.get("v5:loresheet:descendant-of-helena");
    const tier1 = rules.get("v5:loresheet-tier:descendant-of-helena:tier-1");
    expect(helena?.definition.kind).toBe(RuleKind.V5Loresheet);
    expect(tier1?.definition.kind).toBe(RuleKind.V5LoresheetTier);
    if (
      helena?.definition.kind === RuleKind.V5Loresheet &&
      tier1?.definition.kind === RuleKind.V5LoresheetTier
    ) {
      expect(helena.definition.mechanics.tiers).toContain(
        "v5:loresheet-tier:descendant-of-helena:tier-1"
      );
      expect(tier1.definition.mechanics.loresheet).toBe(
        "v5:loresheet:descendant-of-helena"
      );
    }

    expect(() => validateRuleGraph(Array.from(rules.values()))).not.toThrow();
  });

  it("rejects cross-edition references (e.g. v5 clan referencing a 20th edition slug)", () => {
    const v20Target = makeEntry({
      slug: "v20:system:old-rule",
      kind: RuleKind.RuleSystem,
      name: "Old V20 Rule",
      summary: "Synthetic 20th edition rule.",
      edition: "20th",
      splats: ["vampire20th"],
      tags: [],
      sources: [{ book: "V20 Core Rulebook", page: 100 }],
      effects: [],
      effectAttachments: [],
      mechanics: { dicePools: [], relatedRules: [] },
    });

    const v5ClanWithCrossEditionLink = makeEntry(
      {
        slug: "v5:clan:test-clan",
        kind: RuleKind.V5Clan,
        name: "Test Clan",
        summary: "Synthetic V5 clan.",
        edition: "5th",
        splats: ["vampire5th"],
        tags: [],
        sources: [{ book: "Core Book", page: 90 }],
        effects: [],
        effectAttachments: [],
        mechanics: {
          classification: "clan",
          nicknames: [],
          disciplines: [],
          variantBanes: [],
        },
      },
      ["v20:system:old-rule"]
    );

    expect(() =>
      validateRuleGraph([v5ClanWithCrossEditionLink, v20Target])
    ).toThrow(/Cross-edition rule reference/i);
  });

  it("rejects circular prerequisite dependency cycles across powers", () => {
    const discipline = makeEntry({
      slug: "v5:discipline:celerity",
      kind: RuleKind.V5Discipline,
      name: "Celerity",
      summary: "Synthetic discipline.",
      edition: "5th",
      splats: ["vampire5th"],
      tags: [],
      sources: [{ book: "Core Book", page: 252 }],
      effects: [],
      effectAttachments: [],
      mechanics: {
        category: "physical",
        resonance: ["Choleric"],
        masqueradeThreat: "high",
        clans: [],
      },
    });

    const powerA = makeEntry({
      slug: "v5:power:celerity:alpha",
      kind: RuleKind.V5Power,
      name: "Alpha",
      summary: "Depends on Beta.",
      edition: "5th",
      splats: ["vampire5th"],
      tags: [],
      sources: [{ book: "Core Book", page: 253 }],
      effects: [],
      effectAttachments: [],
      mechanics: {
        discipline: "v5:discipline:celerity",
        level: 2,
        passive: false,
        prerequisites: ["v5:power:celerity:beta"],
        cost: { kind: "free" },
        dicePools: [],
        duration: { kind: "instant", label: "Instant" },
      },
    });

    const powerB = makeEntry({
      slug: "v5:power:celerity:beta",
      kind: RuleKind.V5Power,
      name: "Beta",
      summary: "Depends on Alpha.",
      edition: "5th",
      splats: ["vampire5th"],
      tags: [],
      sources: [{ book: "Core Book", page: 253 }],
      effects: [],
      effectAttachments: [],
      mechanics: {
        discipline: "v5:discipline:celerity",
        level: 3,
        passive: false,
        prerequisites: ["v5:power:celerity:alpha"],
        cost: { kind: "free" },
        dicePools: [],
        duration: { kind: "instant", label: "Instant" },
      },
    });

    expect(() => validateRuleGraph([discipline, powerA, powerB])).toThrow(
      /Circular rule dependency detected/i
    );
  });
});
