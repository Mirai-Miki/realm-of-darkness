import {
  ActiveEffectInstanceDataSchema,
  ApplicationMode,
  CustomEffectRecordDataSchema,
  CustomEffectScope,
  DurationKind,
  EffectAttachmentBinding,
  EffectAttachmentDataSchema,
  EffectCategory,
  EffectDefinitionDataSchema,
  EffectOriginKind,
  EffectPredicateSchema,
  EffectSourceKind,
  EffectTargetScope,
  RollContextDataSchema,
  SheetModifierOp,
  Splat,
  StackingPolicy,
  TrackerOverflowPolicy,
  TriggerEventType,
} from "../src";

describe("Effect System Schemas (@realm/common)", () => {
  const validId = "123456789012345678";
  const validChronicleId = "222222222222222222";
  const validUserId = "333333333333333333";

  it("validates nested recursive predicates including comparisons", () => {
    const predicate = {
      and: [
        "self:form:crinos",
        { not: "self:impaired" },
        {
          or: [{ gte: ["@stat.hunger", 3] }, { eq: ["@stat.bloodPotency", 2] }],
        },
      ],
    };

    const parsed = EffectPredicateSchema.parse(predicate);
    expect(parsed).toEqual(predicate);
  });

  it("validates a complete EffectDefinitionData with all 4 modifier kinds", () => {
    const def = EffectDefinitionDataSchema.parse({
      slug: "v5:power:prowess",
      name: "Prowess",
      description: "Adds Potence rating to Strength-based feats.",
      category: EffectCategory.Power,
      splats: [Splat.Vampire5th],
      defaultDuration: { kind: DurationKind.Rounds, rounds: "@trigger.margin" },
      stacking: StackingPolicy.Refresh,
      toggleable: true,
      defaultEnabled: true,
      tags: ["potence", "physical"],
      modifiers: [
        {
          kind: "sheet",
          target: "attribute.strength",
          op: SheetModifierOp.Add,
          value: 1,
          overflowPolicy: TrackerOverflowPolicy.Keep,
        },
        {
          kind: "roll",
          selectors: ["trait:skill.brawl"],
          target: "pool",
          value: "@stat.bloodPotency",
          applicationMode: ApplicationMode.Auto,
        },
        {
          kind: "grant",
          grantType: "tag",
          target: "self:power:prowess",
        },
        {
          kind: "suppress",
          targetTagOrSlug: "system:wound-penalty",
        },
      ],
      triggers: [
        {
          event: TriggerEventType.RollCritical,
          minMargin: 2,
          action: {
            type: "apply_effect",
            effectRefId: "v5:condition:empowered",
            sourceKind: EffectSourceKind.Content,
            target: EffectTargetScope.Self,
          },
        },
      ],
    });

    expect(def.modifiers).toHaveLength(4);
    expect(def.triggers).toHaveLength(1);
    expect(def.maxStacks).toBe(1);
  });

  it("validates EffectAttachmentData and requires definitionRef or inlineDefinition", () => {
    const valid = EffectAttachmentDataSchema.parse({
      binding: EffectAttachmentBinding.Bound,
      target: EffectTargetScope.Self,
      definitionRef: {
        source: EffectSourceKind.Content,
        refId: "v5:merit:beautiful",
      },
    });
    expect(valid.binding).toBe("bound");

    expect(() =>
      EffectAttachmentDataSchema.parse({
        binding: EffectAttachmentBinding.OnActivate,
        target: EffectTargetScope.Other,
      })
    ).toThrow(/definitionRef or inlineDefinition/);
  });

  it("validates ActiveEffectInstanceData with defaults and trigger context values", () => {
    const instance = ActiveEffectInstanceDataSchema.parse({
      id: validId,
      definitionRef: {
        source: EffectSourceKind.Custom,
        refId: validChronicleId,
      },
      cachedName: "Blood Curse",
      duration: {
        kind: DurationKind.Rounds,
        totalRounds: 3,
        remainingRounds: 3,
      },
      origin: {
        kind: EffectOriginKind.Power,
        binding: EffectAttachmentBinding.OnActivate,
        sourceName: "Custom Ritual",
      },
      contextValues: { margin: 3, successes: 5 },
      appliedAt: "2026-12-23T02:00:00.000Z",
    });

    expect(instance.enabled).toBe(true);
    expect(instance.stacks).toBe(1);
    expect(instance.contextValues.margin).toBe(3);
  });

  it("validates RollContextData and CustomEffectRecordData", () => {
    const rollCtx = RollContextDataSchema.parse({
      rollerType: "v5",
      traits: ["strength", "brawl"],
    });
    expect(rollCtx.rollKind).toBe("standard");

    const customRecord = CustomEffectRecordDataSchema.parse({
      id: validId,
      slug: "homebrew:shadow-veil",
      scope: CustomEffectScope.Chronicle,
      chronicleId: validChronicleId,
      creatorUserId: validUserId,
      definition: {
        slug: "homebrew:shadow-veil",
        name: "Shadow Veil",
      },
    });
    expect(customRecord.scope).toBe("chronicle");
  });
});
