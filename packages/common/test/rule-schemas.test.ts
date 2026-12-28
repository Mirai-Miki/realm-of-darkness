import {
  ClanCompulsion,
  Compulsion,
  CustomEffectScope,
  CustomRuleRecordDataSchema,
  ErrataNoteSchema,
  GameEdition,
  RuleCatalogSummarySchema,
  RuleDefinitionDataSchema,
  RuleDurationDataSchema,
  RuleDurationKind,
  RuleKind,
  RuleOriginKind,
  RulePopoverPayloadSchema,
  RuleSlugSchema,
  SourceCitationSchema,
  Splat,
  V5AdvantageCategory,
  V5BaneVariant,
  V5ClanClassification,
  V5CompulsionScope,
  V5CostKind,
  V5DisciplineCategory,
  V5MasqueradeThreat,
  V5ResonanceType,
} from "../src";

/**
 * Shared baseline fields reused across rule schema test fixtures.
 */
function baseFields(overrides: Record<string, unknown> = {}) {
  return {
    slug: "v5:clan:toreador",
    name: "Toreador",
    summary: "Aesthetes and cultural stewards bound by a fixation on beauty.",
    edition: GameEdition.Fifth,
    splats: [Splat.Vampire5th],
    tags: ["camarilla"],
    sources: [{ book: "Core Book", page: 90, pageEnd: 93 }],
    ...overrides,
  };
}

describe("Rule Definition Schemas (@realm/common)", () => {
  const validId = "123456789012345678";
  const validChronicleId = "222222222222222222";
  const validUserId = "333333333333333333";

  describe("positive validation for every RuleKind", () => {
    it("validates v5:clan for a standard clan, Caitiff, and Thin-Blood", () => {
      const toreador = RuleDefinitionDataSchema.parse({
        ...baseFields(),
        kind: RuleKind.V5Clan,
        mechanics: {
          classification: V5ClanClassification.Clan,
          nicknames: ["Divas", "Clan of the Rose"],
          disciplines: [
            "v5:discipline:auspex",
            "v5:discipline:celerity",
            "v5:discipline:presence",
          ],
          primaryBane: "v5:bane:aesthetic-fixation",
          variantBanes: ["v5:bane:agonizing-empathy"],
          compulsion: "v5:compulsion:obsession",
        },
      });
      expect(toreador.kind).toBe(RuleKind.V5Clan);
      expect(toreador.effects).toEqual([]);
      expect(toreador.effectAttachments).toEqual([]);

      const caitiff = RuleDefinitionDataSchema.parse({
        ...baseFields({ slug: "v5:clan:caitiff", name: "Caitiff" }),
        kind: RuleKind.V5Clan,
        mechanics: {
          classification: V5ClanClassification.Caitiff,
          disciplines: [],
          xpMultiplierOverride: 6,
        },
      });
      expect(caitiff.kind).toBe(RuleKind.V5Clan);

      const thinBlood = RuleDefinitionDataSchema.parse({
        ...baseFields({ slug: "v5:clan:thin-blood", name: "Thin-Blood" }),
        kind: RuleKind.V5Clan,
        mechanics: {
          classification: V5ClanClassification.ThinBlood,
          disciplines: ["v5:discipline:thin-blood-alchemy"],
        },
      });
      expect(thinBlood.kind).toBe(RuleKind.V5Clan);
    });

    it("validates v5:bane", () => {
      const parsed = RuleDefinitionDataSchema.parse({
        ...baseFields({
          slug: "v5:bane:aesthetic-fixation",
          name: "Aesthetic Fixation",
        }),
        kind: RuleKind.V5Bane,
        mechanics: {
          clan: "v5:clan:toreador",
          variant: V5BaneVariant.Primary,
          scalesWithBaneSeverity: true,
        },
      });
      expect(parsed.kind).toBe(RuleKind.V5Bane);
    });

    it("validates v5:compulsion for universal and clan scopes", () => {
      const universal = RuleDefinitionDataSchema.parse({
        ...baseFields({ slug: "v5:compulsion:hunger", name: "Hunger" }),
        kind: RuleKind.V5Compulsion,
        mechanics: {
          scope: V5CompulsionScope.Universal,
          compulsionKey: Compulsion.Hunger,
          penaltyDice: 2,
        },
      });
      expect(universal.kind).toBe(RuleKind.V5Compulsion);

      const clan = RuleDefinitionDataSchema.parse({
        ...baseFields({ slug: "v5:compulsion:obsession", name: "Obsession" }),
        kind: RuleKind.V5Compulsion,
        mechanics: {
          scope: V5CompulsionScope.Clan,
          clan: "v5:clan:toreador",
          compulsionKey: ClanCompulsion.Obsession,
          penaltyDice: 2,
        },
      });
      expect(clan.kind).toBe(RuleKind.V5Compulsion);
    });

    it("validates v5:discipline", () => {
      const parsed = RuleDefinitionDataSchema.parse({
        ...baseFields({ slug: "v5:discipline:oblivion", name: "Oblivion" }),
        kind: RuleKind.V5Discipline,
        mechanics: {
          category: V5DisciplineCategory.Sorcery,
          resonance: [V5ResonanceType.Melancholy],
          masqueradeThreat: V5MasqueradeThreat.High,
          clans: ["v5:clan:lasombra", "v5:clan:hecata"],
        },
      });
      expect(parsed.kind).toBe(RuleKind.V5Discipline);
    });

    it("validates v5:power including amalgam and Oblivion stainOnRouseFailure", () => {
      const parsed = RuleDefinitionDataSchema.parse({
        ...baseFields({
          slug: "v5:power:oblivion:arms-of-ahriman",
          name: "Arms of Ahriman",
        }),
        kind: RuleKind.V5Power,
        mechanics: {
          discipline: "v5:discipline:oblivion",
          level: 2,
          passive: false,
          amalgam: {
            discipline: "v5:discipline:potence",
            level: 2,
          },
          prerequisites: ["v5:power:oblivion:shadow-cloak"],
          cost: {
            kind: V5CostKind.Rouse,
            rouseChecks: 1,
            stainOnRouseFailure: true,
          },
          dicePools: [
            {
              attacker: ["Wits", "Oblivion"],
              defender: ["Resolve", "Composure"],
              difficulty: 3,
              note: "Contest to restrain a resisting target.",
            },
          ],
          duration: {
            kind: RuleDurationKind.Scene,
            label: "One scene",
          },
        },
      });
      expect(parsed.kind).toBe(RuleKind.V5Power);
    });

    it("validates v5:ritual", () => {
      const parsed = RuleDefinitionDataSchema.parse({
        ...baseFields({
          slug: "v5:ritual:blood-sorcery:blood-walk",
          name: "Blood Walk",
        }),
        kind: RuleKind.V5Ritual,
        mechanics: {
          discipline: "v5:discipline:blood-sorcery",
          level: 1,
          cost: { kind: V5CostKind.Rouse, rouseChecks: 1 },
          ingredients: ["A small sample of the target's vitae"],
          process: "Study the vessel over a slow boil for an hour.",
          duration: { kind: RuleDurationKind.Instant, label: "Instant" },
        },
      });
      expect(parsed.kind).toBe(RuleKind.V5Ritual);
    });

    it("validates v5:ceremony with prerequisitePower and stainOnRouseFailure", () => {
      const parsed = RuleDefinitionDataSchema.parse({
        ...baseFields({
          slug: "v5:ceremony:oblivion:gift-of-false-life",
          name: "Gift of False Life",
        }),
        kind: RuleKind.V5Ceremony,
        mechanics: {
          discipline: "v5:discipline:oblivion",
          level: 1,
          prerequisitePower: "v5:power:oblivion:ashes-to-ashes",
          cost: {
            kind: V5CostKind.Rouse,
            rouseChecks: 1,
            stainOnRouseFailure: true,
          },
          ingredients: ["Salt", "Fresh corpse"],
          duration: { kind: RuleDurationKind.Night, label: "One night" },
        },
      });
      expect(parsed.kind).toBe(RuleKind.V5Ceremony);
    });

    it("validates v5:formula with counterfeitPower", () => {
      const parsed = RuleDefinitionDataSchema.parse({
        ...baseFields({
          slug: "v5:formula:thin-blood-alchemy:counterfeit-fleetness",
          name: "Counterfeit Fleetness",
        }),
        kind: RuleKind.V5Formula,
        mechanics: {
          discipline: "v5:discipline:thin-blood-alchemy",
          level: 3,
          counterfeitPower: "v5:power:celerity:fleetness",
          cost: {
            kind: V5CostKind.Variable,
            rouseChecks: 1,
            note: "Requires matching resonance vitae.",
          },
          ingredients: ["Choleric mortal blood"],
          duration: { kind: RuleDurationKind.Scene, label: "One scene" },
        },
      });
      expect(parsed.kind).toBe(RuleKind.V5Formula);
    });

    it("validates v5:predator-type", () => {
      const parsed = RuleDefinitionDataSchema.parse({
        ...baseFields({
          slug: "v5:predator-type:alleycat",
          name: "Alleycat",
        }),
        kind: RuleKind.V5PredatorType,
        mechanics: {
          huntingPool: {
            attacker: ["Strength", "Brawl"],
          },
          disciplineChoices: [
            "v5:discipline:celerity",
            "v5:discipline:potence",
          ],
          specialtyChoices: ["Intimidation (Stickups)"],
          humanityDelta: -1,
          bloodPotencyDelta: 0,
          grantsAdvantages: [{ slug: "v5:background:contacts", dots: 3 }],
          grantsFlaws: [{ slug: "v5:flaw:enemy", dots: 2 }],
        },
      });
      expect(parsed.kind).toBe(RuleKind.V5PredatorType);
    });

    it("validates v5:merit, v5:flaw, and v5:background", () => {
      const merit = RuleDefinitionDataSchema.parse({
        ...baseFields({ slug: "v5:merit:looks-beautiful", name: "Beautiful" }),
        kind: RuleKind.V5Merit,
        mechanics: {
          category: V5AdvantageCategory.Merit,
          group: "Looks",
          dots: [2],
          mutuallyExclusiveWith: ["v5:flaw:looks-ugly"],
        },
      });
      expect(merit.kind).toBe(RuleKind.V5Merit);

      const flaw = RuleDefinitionDataSchema.parse({
        ...baseFields({
          slug: "v5:flaw:thin-blood-day-drinker",
          name: "Baby Teeth",
        }),
        kind: RuleKind.V5Flaw,
        mechanics: {
          category: V5AdvantageCategory.Flaw,
          dots: [1],
          thinBloodOnly: true,
        },
      });
      expect(flaw.kind).toBe(RuleKind.V5Flaw);

      const background = RuleDefinitionDataSchema.parse({
        ...baseFields({ slug: "v5:background:haven", name: "Haven" }),
        kind: RuleKind.V5Background,
        mechanics: {
          category: V5AdvantageCategory.Background,
          dots: [1, 2, 3],
          repeatable: true,
        },
      });
      expect(background.kind).toBe(RuleKind.V5Background);
    });

    it("validates v5:loresheet and v5:loresheet-tier", () => {
      const loresheet = RuleDefinitionDataSchema.parse({
        ...baseFields({
          slug: "v5:loresheet:descendant-of-helena",
          name: "Descendant of Helena",
        }),
        kind: RuleKind.V5Loresheet,
        mechanics: {
          clans: ["v5:clan:toreador"],
          tiers: [
            "v5:loresheet-tier:descendant-of-helena:tier-1",
            "v5:loresheet-tier:descendant-of-helena:tier-2",
            "v5:loresheet-tier:descendant-of-helena:tier-3",
            "v5:loresheet-tier:descendant-of-helena:tier-4",
            "v5:loresheet-tier:descendant-of-helena:tier-5",
          ],
        },
      });
      expect(loresheet.kind).toBe(RuleKind.V5Loresheet);

      const tier = RuleDefinitionDataSchema.parse({
        ...baseFields({
          slug: "v5:loresheet-tier:descendant-of-helena:tier-1",
          name: "Skin-Deep",
        }),
        kind: RuleKind.V5LoresheetTier,
        mechanics: {
          loresheet: "v5:loresheet:descendant-of-helena",
          level: 1,
          cost: { kind: V5CostKind.Free },
          duration: { kind: RuleDurationKind.Permanent, label: "Permanent" },
        },
      });
      expect(tier.kind).toBe(RuleKind.V5LoresheetTier);
    });

    it("validates rule:system and rule:effect with explicit and defaulted mechanics", () => {
      const systemRule = RuleDefinitionDataSchema.parse({
        ...baseFields({
          slug: "v5:rule:blood-potency",
          name: "Blood Potency",
          errata: [
            {
              source: "Core Errata V5 2.0",
              date: "2020-12",
              page: 2,
              summary: "Clarified blood surge scaling at mid-tier potency.",
            },
          ],
        }),
        kind: RuleKind.RuleSystem,
        mechanics: {
          topic: "hunger",
          dicePools: [{ attacker: ["Resolve", "Composure"], difficulty: 2 }],
          relatedRules: ["v5:effect:blood-surge"],
        },
      });
      expect(systemRule.kind).toBe(RuleKind.RuleSystem);

      const bloodSurge = RuleDefinitionDataSchema.parse({
        ...baseFields({
          slug: "v5:effect:blood-surge",
          name: "Blood Surge",
        }),
        kind: RuleKind.RuleEffect,
      });
      expect(bloodSurge.kind).toBe(RuleKind.RuleEffect);

      const crinosForm = RuleDefinitionDataSchema.parse({
        ...baseFields({
          slug: "w5:effect:crinos-form",
          name: "Crinos Form",
          splats: [Splat.Werewolf5th],
        }),
        kind: RuleKind.RuleEffect,
        mechanics: {
          topic: "shapeshifting",
          relatedRules: [],
        },
      });
      expect(crinosForm.kind).toBe(RuleKind.RuleEffect);

      const woundPenalty = RuleDefinitionDataSchema.parse({
        ...baseFields({
          slug: "shared:effect:wound-penalty",
          name: "Wound Penalty",
          splats: [Splat.Vampire5th, Splat.Werewolf5th],
        }),
        kind: RuleKind.RuleEffect,
      });
      expect(woundPenalty.kind).toBe(RuleKind.RuleEffect);
    });

    it("validates every RuleDurationKind branch", () => {
      const kinds = Object.values(RuleDurationKind);
      for (const kind of kinds) {
        const parsed = RuleDurationDataSchema.parse({
          kind,
          label: `Label for ${kind}`,
        });
        expect(parsed.kind).toBe(kind);
      }
    });

    it("validates popover, catalog summary, and custom rule record payloads", () => {
      const definition = RuleDefinitionDataSchema.parse({
        ...baseFields({
          slug: "v5:effect:blood-surge",
          name: "Blood Surge",
        }),
        kind: RuleKind.RuleEffect,
      });

      const summary = RuleCatalogSummarySchema.parse({
        slug: definition.slug,
        kind: definition.kind,
        origin: RuleOriginKind.Official,
        name: definition.name,
        summary: definition.summary,
        edition: definition.edition,
        splats: definition.splats,
        tags: definition.tags,
        sources: definition.sources,
      });
      expect(summary.origin).toBe(RuleOriginKind.Official);

      const popover = RulePopoverPayloadSchema.parse({
        origin: RuleOriginKind.Official,
        definition,
        bodyMarkdown: "## System\nGain bonus dice on one roll.",
        relatedSlugs: ["v5:rule:blood-potency"],
      });
      expect(popover.definition.slug).toBe("v5:effect:blood-surge");

      const customRecord = CustomRuleRecordDataSchema.parse({
        id: validId,
        slug: definition.slug,
        kind: definition.kind,
        edition: definition.edition,
        scope: CustomEffectScope.Chronicle,
        chronicleId: validChronicleId,
        creatorUserId: validUserId,
        splats: definition.splats,
        data: definition,
        bodyMarkdown: "## Overview\nCustom table rule.",
      });
      expect(customRecord.scope).toBe(CustomEffectScope.Chronicle);
    });
  });

  describe("negative strict-type validation", () => {
    it("rejects string level where integer is required", () => {
      const result = RuleDefinitionDataSchema.safeParse({
        ...baseFields({
          slug: "v5:power:celerity:fleetness",
          name: "Fleetness",
        }),
        kind: RuleKind.V5Power,
        mechanics: {
          discipline: "v5:discipline:celerity",
          level: "two",
          cost: { kind: V5CostKind.Rouse, rouseChecks: 1 },
          duration: { kind: RuleDurationKind.Scene, label: "One scene" },
        },
      });
      expect(result.success).toBe(false);
    });

    it("rejects negative and zero rouseChecks values", () => {
      for (const badRouse of [-1, 0]) {
        const result = RuleDefinitionDataSchema.safeParse({
          ...baseFields({
            slug: "v5:power:celerity:fleetness",
            name: "Fleetness",
          }),
          kind: RuleKind.V5Power,
          mechanics: {
            discipline: "v5:discipline:celerity",
            level: 2,
            cost: { kind: V5CostKind.Rouse, rouseChecks: badRouse },
            duration: { kind: RuleDurationKind.Scene, label: "One scene" },
          },
        });
        expect(result.success).toBe(false);
      }
    });

    it("rejects unknown keys such as sidebar and typoed rouseCheck", () => {
      const withSidebar = RuleDefinitionDataSchema.safeParse({
        ...baseFields({
          slug: "v5:effect:blood-surge",
          name: "Blood Surge",
          sidebar: { label: "Forbidden" },
        }),
        kind: RuleKind.RuleEffect,
      });
      expect(withSidebar.success).toBe(false);

      const withTypoCost = RuleDefinitionDataSchema.safeParse({
        ...baseFields({
          slug: "v5:power:celerity:fleetness",
          name: "Fleetness",
        }),
        kind: RuleKind.V5Power,
        mechanics: {
          discipline: "v5:discipline:celerity",
          level: 2,
          cost: { kind: V5CostKind.Rouse, rouseCheck: 1 },
          duration: { kind: RuleDurationKind.Scene, label: "One scene" },
        },
      });
      expect(withTypoCost.success).toBe(false);

      const withUnknownSourceKey = SourceCitationSchema.safeParse({
        book: "Core Book",
        page: 90,
        chapter: "Clans",
      });
      expect(withUnknownSourceKey.success).toBe(false);

      const withUnknownErrataKey = ErrataNoteSchema.safeParse({
        source: "Core Errata V5 2.0",
        summary: "Updated wording.",
        extra: true,
      });
      expect(withUnknownErrataKey.success).toBe(false);
    });

    it("rejects invalid enum values", () => {
      const badKind = RuleDefinitionDataSchema.safeParse({
        ...baseFields(),
        kind: "v5:invalid-kind",
        mechanics: {},
      });
      expect(badKind.success).toBe(false);

      const badEdition = RuleDefinitionDataSchema.safeParse({
        ...baseFields({ edition: "4th" }),
        kind: RuleKind.RuleEffect,
      });
      expect(badEdition.success).toBe(false);

      const badSplat = RuleDefinitionDataSchema.safeParse({
        ...baseFields({ splats: ["unknown-splat"] }),
        kind: RuleKind.RuleEffect,
      });
      expect(badSplat.success).toBe(false);

      const badClassification = RuleDefinitionDataSchema.safeParse({
        ...baseFields(),
        kind: RuleKind.V5Clan,
        mechanics: {
          classification: "bloodline",
          disciplines: [],
        },
      });
      expect(badClassification.success).toBe(false);
    });

    it("rejects malformed slugs (uppercase, underscore, 2-segment, 5-segment)", () => {
      const invalidSlugs = [
        "V5:clan:toreador",
        "v5:clan:thin_blood",
        "v5:toreador",
        "v5:power:celerity:fleetness:extra",
        "v5::toreador",
      ];

      for (const slug of invalidSlugs) {
        expect(RuleSlugSchema.safeParse(slug).success).toBe(false);
      }
    });

    it("rejects empty sources and empty splats arrays", () => {
      const emptySources = RuleDefinitionDataSchema.safeParse({
        ...baseFields({ sources: [] }),
        kind: RuleKind.RuleEffect,
      });
      expect(emptySources.success).toBe(false);

      const emptySplats = RuleDefinitionDataSchema.safeParse({
        ...baseFields({ splats: [] }),
        kind: RuleKind.RuleEffect,
      });
      expect(emptySplats.success).toBe(false);
    });

    it("rejects inverted page ranges, mismatched advantage category, bad tier count, and >3 clan disciplines", () => {
      expect(
        SourceCitationSchema.safeParse({
          book: "Core Book",
          page: 100,
          pageEnd: 90,
        }).success
      ).toBe(false);

      expect(
        RuleDefinitionDataSchema.safeParse({
          ...baseFields({ slug: "v5:merit:bad", name: "Bad Merit" }),
          kind: RuleKind.V5Merit,
          mechanics: {
            category: V5AdvantageCategory.Flaw,
            dots: [1],
          },
        }).success
      ).toBe(false);

      expect(
        RuleDefinitionDataSchema.safeParse({
          ...baseFields({ slug: "v5:loresheet:short", name: "Short Sheet" }),
          kind: RuleKind.V5Loresheet,
          mechanics: {
            tiers: [
              "v5:loresheet-tier:short:tier-1",
              "v5:loresheet-tier:short:tier-2",
            ],
          },
        }).success
      ).toBe(false);

      expect(
        RuleDefinitionDataSchema.safeParse({
          ...baseFields({ slug: "v5:clan:too-many", name: "Too Many" }),
          kind: RuleKind.V5Clan,
          mechanics: {
            classification: V5ClanClassification.Clan,
            disciplines: [
              "v5:discipline:auspex",
              "v5:discipline:celerity",
              "v5:discipline:presence",
              "v5:discipline:dominate",
            ],
          },
        }).success
      ).toBe(false);
    });

    it("rejects custom rule records whose top-level metadata drifts from data", () => {
      const definition = RuleDefinitionDataSchema.parse({
        ...baseFields({
          slug: "v5:effect:blood-surge",
          name: "Blood Surge",
        }),
        kind: RuleKind.RuleEffect,
      });

      const mismatched = CustomRuleRecordDataSchema.safeParse({
        id: validId,
        slug: "v5:effect:other-slug",
        kind: definition.kind,
        edition: definition.edition,
        scope: CustomEffectScope.User,
        creatorUserId: validUserId,
        splats: definition.splats,
        data: definition,
      });
      expect(mismatched.success).toBe(false);
    });
  });
});
