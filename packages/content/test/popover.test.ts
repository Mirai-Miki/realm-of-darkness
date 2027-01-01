import { RulePopoverMode, RulePopoverPayloadSchema } from "@realm/common";
import {
  formatRuleDotRange,
  formatRuleDots,
  formatRuleLabel,
  formatSourceCitation,
  formatV5Cost,
  getRuleKindLabel,
  StaticRuleDefinitionProvider,
} from "../src";

describe("Rule popover preview builder and shared formatters", () => {
  const provider = new StaticRuleDefinitionProvider();

  it("builds full-mode popovers for atomic traits without Sources headings", async () => {
    const strength = await provider.getPopover("5th:attribute:strength");
    expect(strength).not.toBeNull();
    expect(strength?.preview.mode).toBe(RulePopoverMode.Full);
    expect(strength?.preview.truncated).toBe(false);
    expect(strength?.preview.kindLabel).toBe("Attribute");
    expect(strength?.preview.badges).toContain("Physical");
    expect(strength?.preview.bodyMarkdown).toContain("## Ratings");
    expect(strength?.preview.bodyMarkdown).toContain("dots:1");
    expect(strength?.preview.bodyMarkdown).not.toMatch(/^## Sources\b/m);
    expect(strength?.preview.bodyMarkdown).not.toMatch(/^## Overview\b/m);
    expect(strength?.preview.sourceLabel).toContain("Core Book, p. 155");

    const brawl = await provider.getPopover("5th:skill:brawl");
    expect(brawl).not.toBeNull();
    expect(brawl?.preview.mode).toBe(RulePopoverMode.Full);
    expect(brawl?.preview.truncated).toBe(false);
    expect(brawl?.preview.kindLabel).toBe("Skill");
    expect(brawl?.preview.badges).toContain("Physical");
    expect(brawl?.preview.bodyMarkdown).toContain("## Ratings");
    expect(brawl?.preview.bodyMarkdown).not.toMatch(/^## Sources\b/m);

    const fleetness = await provider.getPopover("v5:power:celerity:fleetness");
    expect(fleetness).not.toBeNull();
    expect(fleetness?.preview.mode).toBe(RulePopoverMode.Full);
    expect(fleetness?.preview.truncated).toBe(false);
    expect(fleetness?.preview.badges).toContain("Level 2");
    expect(fleetness?.preview.badges).toContain("1 Rouse Check");
    expect(fleetness?.preview.facts).toEqual([
      { label: "Discipline", value: "Celerity" },
    ]);
    expect(fleetness?.preview.bodyMarkdown).toContain("## System");
    expect(fleetness?.preview.bodyMarkdown).not.toMatch(/^## Sources\b/m);

    const alleycat = await provider.getPopover("v5:predator-type:alleycat");
    expect(alleycat).not.toBeNull();
    expect(alleycat?.preview.mode).toBe(RulePopoverMode.Full);
    expect(alleycat?.preview.truncated).toBe(false);
    expect(alleycat?.preview.badges).toContain("Strength + Brawl");
    expect(alleycat?.preview.bodyMarkdown).toContain("## System");
    expect(alleycat?.preview.bodyMarkdown).not.toMatch(/^## Sources\b/m);
  });

  it("builds summary-mode popovers with Overview only and resolved facts", async () => {
    const humanity = await provider.getPopover("v5:rule:humanity-and-remorse");
    expect(humanity).not.toBeNull();
    expect(humanity?.preview.mode).toBe(RulePopoverMode.Summary);
    expect(humanity?.preview.truncated).toBe(true);
    expect(humanity?.preview.bodyMarkdown).toContain("Humanity tracks");
    expect(humanity?.preview.bodyMarkdown).not.toContain("## System");
    expect(humanity?.preview.bodyMarkdown).not.toContain(
      "Corrected Humanity Table"
    );
    expect(humanity?.preview.bodyMarkdown).not.toMatch(/^## Sources\b/m);

    const celerity = await provider.getPopover("v5:discipline:celerity");
    expect(celerity).not.toBeNull();
    expect(celerity?.preview.mode).toBe(RulePopoverMode.Summary);
    expect(celerity?.preview.truncated).toBe(true);
    expect(celerity?.preview.badges).toEqual(["Physical", "Medium Threat"]);
    expect(celerity?.preview.facts).toEqual([
      { label: "Resonance", value: "Choleric" },
      { label: "Clans", value: "Banu Haqim, Brujah, Toreador" },
    ]);
    expect(celerity?.preview.bodyMarkdown).not.toContain("## Characteristics");

    const brujah = await provider.getPopover("v5:clan:brujah");
    expect(brujah).not.toBeNull();
    expect(brujah?.preview.mode).toBe(RulePopoverMode.Summary);
    expect(brujah?.preview.truncated).toBe(true);
    expect(brujah?.preview.facts).toEqual([
      { label: "Disciplines", value: "Celerity, Potence, Presence" },
      { label: "Primary Bane", value: "Violent Temper" },
      { label: "Compulsion", value: "Rebellion" },
    ]);
    expect(brujah?.preview.bodyMarkdown).not.toContain("In-Clan Disciplines");

    const helena = await provider.getPopover(
      "v5:loresheet:descendant-of-helena"
    );
    expect(helena).not.toBeNull();
    expect(helena?.preview.mode).toBe(RulePopoverMode.Summary);
    expect(helena?.preview.truncated).toBe(true);
    expect(helena?.preview.facts).toEqual([
      { label: "Clans", value: "Toreador" },
      { label: "Tiers", value: "1–5 dots" },
    ]);
    expect(helena?.preview.bodyMarkdown).not.toContain("## Tiers");
  });

  it("validates every compiled rule popover without leaking ## Sources", async () => {
    const summaries = await provider.listCatalog();
    expect(summaries.length).toBeGreaterThan(700);

    for (const summary of summaries) {
      const popover = await provider.getPopover(summary.slug);
      expect(popover).not.toBeNull();
      const parsed = RulePopoverPayloadSchema.parse(popover);
      expect(parsed.preview.bodyMarkdown).not.toMatch(/^## Sources\b/m);
      expect(parsed.preview.sourceLabel.length).toBeGreaterThan(0);
    }
  });

  it("formats shared mechanical labels consistently", () => {
    expect(getRuleKindLabel("5th:attribute")).toBe("Attribute");
    expect(formatRuleDots(3)).toBe("•••");
    expect(formatRuleDotRange([1, 2, 3])).toBe("1–3 dots");
    expect(formatRuleDotRange([1, 3])).toBe("1, 3 dots");
    expect(
      formatV5Cost({
        kind: "rouse",
        rouseChecks: 1,
        stainOnRouseFailure: true,
      })
    ).toBe("1 Rouse Check · Stain risk");
    expect(
      formatSourceCitation({ book: "Core Book", page: 90, pageEnd: 93 })
    ).toBe("Core Book, pp. 90–93");
    expect(formatRuleLabel("predator-type")).toBe("Predator Type");
  });
});
