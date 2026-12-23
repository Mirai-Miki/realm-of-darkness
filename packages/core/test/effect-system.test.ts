import {
  ApplicationMode,
  CombatTickTiming,
  DiceRollerType,
  DurationKind,
  EffectAttachmentBinding,
  EffectCategory,
  EffectDiagnosticCode,
  EffectOriginKind,
  EffectSourceKind,
  EffectTargetScope,
  NarrativeScope,
  RollRuleFlag,
  SheetModifierOp,
  Splat,
  StackingPolicy,
  TrackerOverflowPolicy,
  TriggerEventType,
  type EffectDefinitionData,
} from "@realm/common";
import {
  ActiveEffectVO,
  CharacterFactory,
  CharacterPathAdapter,
  EffectLifecycleService,
  EffectResolutionEngine,
  EffectTriggerService,
  RollModifierService,
  evaluateEffectExpression,
  evaluatePredicates,
} from "../src";

describe("Modular Character Effect Engine (@realm/core)", () => {
  const userId = "111111111111111111";
  const engine = new EffectResolutionEngine();
  const rollService = new RollModifierService();
  const lifecycle = new EffectLifecycleService();
  const triggerService = new EffectTriggerService(engine);
  const pathAdapter = new CharacterPathAdapter();

  const createV5 = (
    overrides?: Partial<ReturnType<typeof CharacterFactory.createDefaultData>>
  ) =>
    ({
      ...CharacterFactory.createDefaultData({
        userId,
        name: "Helena",
        splat: Splat.Vampire5th,
      }),
      ...overrides,
    }) as ReturnType<typeof CharacterFactory.createDefaultData>;

  const createV20 = () =>
    CharacterFactory.createDefaultData({
      userId,
      name: "Lucien",
      splat: Splat.Vampire20th,
    });

  describe("evaluateEffectExpression", () => {
    it("evaluates arithmetic precedence, functions, and @path lookups safely", () => {
      const lookup = (path: string): number => {
        const map: Record<string, number> = {
          "stat.bloodPotency": 3,
          "trigger.margin": 5,
        };
        return map[path] ?? 0;
      };

      expect(
        evaluateEffectExpression("2 + 3 * @stat.bloodPotency", lookup).value
      ).toBe(11);
      expect(
        evaluateEffectExpression("ceil(@trigger.margin / 2)", lookup).value
      ).toBe(3);
      expect(
        evaluateEffectExpression("clamp(@trigger.margin * 2, 1, 8)", lookup)
          .value
      ).toBe(8);
      expect(
        evaluateEffectExpression("-@stat.bloodPotency", lookup).value
      ).toBe(-3);
    });

    it("handles division by zero and malformed syntax without throwing", () => {
      const divZero = evaluateEffectExpression("10 / 0", () => 0);
      expect(divZero.value).toBe(0);
      expect(divZero.warning).toMatch(/Division by zero/i);

      const bad = evaluateEffectExpression("2 + (3 * 4", () => 0);
      expect(bad.value).toBe(0);
      expect(bad.warning).toBeDefined();
    });
  });

  describe("evaluatePredicates", () => {
    it("evaluates tag checks, boolean combinators, and numeric comparisons", () => {
      const ctx = {
        tags: new Set(["self:form:crinos", "category:physical"]),
        resolveValue: (p: string) => (p === "stat.hunger" ? 4 : 1),
      };

      expect(
        evaluatePredicates(
          [
            "self:form:crinos",
            { not: "self:impaired" },
            { or: ["category:social", { gte: ["@stat.hunger", 3] }] },
            { nor: ["self:despair"] },
          ],
          ctx
        )
      ).toBe(true);

      expect(evaluatePredicates([{ lt: ["@stat.hunger", 2] }], ctx)).toBe(
        false
      );
    });
  });

  describe("CharacterPathAdapter & Two-Phase Resolution", () => {
    it("modifies attributes uniformly across V5 (number) and V20 ({ rating })", () => {
      const buffDef: EffectDefinitionData = {
        slug: "test:str-buff",
        name: "Potent Might",
        description: "",
        category: EffectCategory.Buff,
        defaultDuration: { kind: DurationKind.Manual },
        stacking: StackingPolicy.Refresh,
        maxStacks: 1,
        toggleable: true,
        defaultEnabled: true,
        tags: [],
        modifiers: [
          {
            kind: "sheet",
            target: "attribute.strength",
            op: SheetModifierOp.Add,
            value: 2,
            predicate: [],
            tags: [],
          },
        ],
        triggers: [],
      };

      const v5 = createV5();
      const v5Applied = lifecycle.applyEffect([], buffDef, {
        storeInline: true,
      });
      const v5Resolved = engine.resolve({
        ...v5,
        activeEffects: v5Applied.activeEffects,
      });
      expect(
        engine.getEffectiveStatValue(v5Resolved, "attribute.strength")
      ).toBe(4);
      expect(v5Resolved.effectiveStats.get("attribute.strength")?.delta).toBe(
        2
      );

      const v20 = createV20();
      const v20Applied = lifecycle.applyEffect([], buffDef, {
        storeInline: true,
      });
      const v20Resolved = engine.resolve({
        ...v20,
        activeEffects: v20Applied.activeEffects,
      });
      expect(
        engine.getEffectiveStatValue(v20Resolved, "attribute.strength")
      ).toBe(4);
    });

    it("expands category wildcards and blocks prototype pollution in sheet.*", () => {
      const v5 = createV5();
      const physical = pathAdapter.expandTargetPaths(v5, "attribute.physical");
      expect(physical).toEqual([
        "attribute.strength",
        "attribute.dexterity",
        "attribute.stamina",
      ]);

      expect(pathAdapter.readBaseValue(v5, "sheet.__proto__.polluted")).toBe(0);
    });

    it("resolves Phase 1 Blood Potency before Phase 2 derived baneSeverity", () => {
      const bpBuff: EffectDefinitionData = {
        slug: "test:bp-surge",
        name: "Ancient Vitae",
        description: "",
        category: EffectCategory.Buff,
        defaultDuration: { kind: DurationKind.Manual },
        stacking: StackingPolicy.Refresh,
        maxStacks: 1,
        toggleable: true,
        defaultEnabled: true,
        tags: [],
        modifiers: [
          {
            kind: "sheet",
            target: "stat.bloodPotency",
            op: SheetModifierOp.Add,
            value: 3, // 0 -> 3 => Bane Severity becomes 3
            predicate: [],
            tags: [],
          },
        ],
        triggers: [],
      };

      const v5 = createV5();
      const applied = lifecycle.applyEffect([], bpBuff, { storeInline: true });
      const resolved = engine.resolve({
        ...v5,
        activeEffects: applied.activeEffects,
      });
      expect(engine.getEffectiveStatValue(resolved, "stat.bloodPotency")).toBe(
        3
      );
      expect(
        engine.getEffectiveStatValue(resolved, "derived.baneSeverity")
      ).toBe(3);
    });

    it("enforces deterministic priority, op order, and stackGroup (highest positive + lowest negative)", () => {
      const modA: EffectDefinitionData = {
        slug: "test:bonus-1",
        name: "Bonus +1",
        description: "",
        category: EffectCategory.Buff,
        defaultDuration: { kind: DurationKind.Manual },
        stacking: StackingPolicy.Stack,
        maxStacks: 1,
        toggleable: true,
        defaultEnabled: true,
        tags: [],
        modifiers: [
          {
            kind: "sheet",
            target: "attribute.strength",
            op: SheetModifierOp.Add,
            value: 1,
            stackGroup: "circumstance",
            predicate: [],
            tags: [],
          },
        ],
        triggers: [],
      };
      const modB: EffectDefinitionData = {
        ...modA,
        slug: "test:bonus-3",
        name: "Bonus +3",
        modifiers: [
          {
            kind: "sheet",
            target: "attribute.strength",
            op: SheetModifierOp.Add,
            value: 3,
            stackGroup: "circumstance",
            predicate: [],
            tags: [],
          },
        ],
      };
      const modNeg: EffectDefinitionData = {
        ...modA,
        slug: "test:penalty-1",
        name: "Penalty -1",
        modifiers: [
          {
            kind: "sheet",
            target: "attribute.strength",
            op: SheetModifierOp.Add,
            value: -1,
            stackGroup: "circumstance",
            predicate: [],
            tags: [],
          },
        ],
      };

      let list = lifecycle.applyEffect([], modA, {
        storeInline: true,
      }).activeEffects;
      list = lifecycle.applyEffect(list, modB, {
        storeInline: true,
      }).activeEffects;
      list = lifecycle.applyEffect(list, modNeg, {
        storeInline: true,
      }).activeEffects;

      const resolved = engine.resolve({ ...createV5(), activeEffects: list });
      // Base 2 + max(+1, +3)=3 + min(-1)=-1 => 4
      expect(engine.getEffectiveStatValue(resolved, "attribute.strength")).toBe(
        4
      );
    });

    it("detects circular references safely and emits diagnostic", () => {
      const a: EffectDefinitionData = {
        slug: "test:cycle-a",
        name: "Cycle A",
        description: "",
        category: EffectCategory.Custom,
        defaultDuration: { kind: DurationKind.Manual },
        stacking: StackingPolicy.Refresh,
        maxStacks: 1,
        toggleable: true,
        defaultEnabled: true,
        tags: [],
        modifiers: [
          {
            kind: "sheet",
            target: "attribute.strength",
            op: SheetModifierOp.Add,
            value: "@attribute.dexterity",
            predicate: [],
            tags: [],
          },
        ],
        triggers: [],
      };
      const b: EffectDefinitionData = {
        ...a,
        slug: "test:cycle-b",
        name: "Cycle B",
        modifiers: [
          {
            kind: "sheet",
            target: "attribute.dexterity",
            op: SheetModifierOp.Add,
            value: "@attribute.strength",
            predicate: [],
            tags: [],
          },
        ],
      };

      let list = lifecycle.applyEffect([], a, {
        storeInline: true,
      }).activeEffects;
      list = lifecycle.applyEffect(list, b, {
        storeInline: true,
      }).activeEffects;

      const resolved = engine.resolve({ ...createV5(), activeEffects: list });
      expect(
        resolved.diagnostics.some(
          (d) => d.code === EffectDiagnosticCode.CycleDetected
        )
      ).toBe(true);
    });

    it("degrades gracefully with unresolved_reference when external ref is missing", () => {
      const orphan = ActiveEffectVO.create({
        cachedName: "Deleted Homebrew",
        definitionRef: {
          source: EffectSourceKind.Custom,
          refId: "999999999999999999",
        },
      }).toData();

      const resolved = engine.resolve({
        ...createV5(),
        activeEffects: [orphan],
      });
      expect(
        resolved.diagnostics.some(
          (d) => d.code === EffectDiagnosticCode.UnresolvedReference
        )
      ).toBe(true);
    });
  });

  describe("RollModifierService (Phase 3)", () => {
    it("respects auto vs optional defaults, caller overrides, and suppress modifiers", () => {
      const autoBuff: EffectDefinitionData = {
        slug: "test:auto-brawl",
        name: "Feral Claws",
        description: "",
        category: EffectCategory.Power,
        defaultDuration: { kind: DurationKind.Manual },
        stacking: StackingPolicy.Refresh,
        maxStacks: 1,
        toggleable: true,
        defaultEnabled: true,
        tags: [],
        modifiers: [
          {
            kind: "roll",
            slug: "feral-claws",
            selectors: ["trait:skill.brawl"],
            target: "pool",
            op: "add",
            value: 2,
            applicationMode: ApplicationMode.Auto,
            priority: 10,
            predicate: [],
            tags: [],
          },
          {
            kind: "roll",
            selectors: ["roll:rouse"],
            op: "add",
            flag: RollRuleFlag.RouseReroll,
            applicationMode: ApplicationMode.Auto,
            priority: 10,
            predicate: [],
            tags: [],
          },
        ],
        triggers: [],
      };

      const optionalBane: EffectDefinitionData = {
        slug: "test:opt-bane",
        name: "Aesthetic Fixation",
        description: "",
        category: EffectCategory.Bane,
        defaultDuration: { kind: DurationKind.Permanent },
        stacking: StackingPolicy.Refresh,
        maxStacks: 1,
        toggleable: true,
        defaultEnabled: true,
        tags: ["system:wound-penalty"],
        modifiers: [
          {
            kind: "roll",
            slug: "aesthetic-fixation",
            selectors: ["trait:skill.brawl"],
            target: "pool",
            op: "add",
            value: -2,
            applicationMode: ApplicationMode.Optional,
            priority: 20,
            predicate: [],
            tags: ["system:wound-penalty"],
          },
        ],
        triggers: [],
      };

      const autoRes = lifecycle.applyEffect([], autoBuff, {
        storeInline: true,
      });
      const baneRes = lifecycle.applyEffect(
        autoRes.activeEffects,
        optionalBane,
        {
          storeInline: true,
        }
      );

      const resolved = engine.resolve({
        ...createV5(),
        activeEffects: baneRes.activeEffects,
      });

      const ctx = {
        rollerType: DiceRollerType.V5,
        rollKind: "standard",
        traits: ["strength", "brawl"],
        tags: [],
      };

      // Default: auto active (+2), optional dormant
      const evalDefault = rollService.evaluate(resolved, ctx);
      expect(evalDefault.poolDelta).toBe(2);
      expect(evalDefault.availableOptionalModifiers).toHaveLength(1);

      // Caller excludes auto and includes optional => -2
      const evalOverride = rollService.evaluate(resolved, ctx, {
        excludedEffectIds: [autoRes.instance.id],
        includedEffectIds: [baneRes.instance.id],
      });
      expect(evalOverride.poolDelta).toBe(-2);
      expect(evalOverride.excludedModifiers).toHaveLength(1);
    });
  });

  describe("Triggers, Feature Attachments, Combat Ticks & Tracker Overflow", () => {
    it("evaluates post-roll triggers, snapshots @trigger.margin, and decrements uses", () => {
      const bloodSurge: EffectDefinitionData = {
        slug: "v5:effect:blood-surge",
        name: "Blood Surge",
        description: "",
        category: EffectCategory.Buff,
        defaultDuration: {
          kind: DurationKind.Uses,
          uses: 1,
          consumeOnSelectors: ["roll:standard"],
        },
        stacking: StackingPolicy.Refresh,
        maxStacks: 1,
        toggleable: true,
        defaultEnabled: true,
        tags: [],
        modifiers: [
          {
            kind: "roll",
            selectors: ["roll:standard"],
            target: "pool",
            op: "add",
            value: 2,
            applicationMode: ApplicationMode.Auto,
            priority: 10,
            predicate: [],
            tags: [],
          },
        ],
        triggers: [],
      };

      const applied = lifecycle.applyEffect([], bloodSurge, {
        storeInline: true,
      });
      const resolved = engine.resolve({
        ...createV5(),
        activeEffects: applied.activeEffects,
      });

      const rollResult = {
        rollerType: DiceRollerType.V5,
        normalDice: [8, 9],
        secondaryDice: [],
        successes: 2,
        margin: 1,
        resultType: "success",
        canReroll: false,
        rawResult: { sides: 10, values: [8, 9] },
      };

      const plan = triggerService.evaluatePostRoll(
        rollResult,
        resolved,
        {
          rollerType: DiceRollerType.V5,
          rollKind: "standard",
          traits: ["brawl"],
          tags: [],
        },
        new Set(["all", "roll:standard"]),
        [
          {
            binding: EffectAttachmentBinding.OnTrigger,
            target: EffectTargetScope.Self,
            inlineDefinition: {
              slug: "test:margin-buff",
              name: "Adrenaline Rush",
              description: "",
              category: EffectCategory.Buff,
              defaultDuration: {
                kind: DurationKind.Rounds,
                rounds: "@trigger.margin + 1",
                tickTiming: CombatTickTiming.EndOfTurn,
              },
              stacking: StackingPolicy.Refresh,
              maxStacks: 1,
              toggleable: true,
              defaultEnabled: true,
              tags: [],
              modifiers: [],
              triggers: [],
            },
            trigger: {
              event: TriggerEventType.RollSuccess,
              minMargin: 1,
              predicate: [],
            },
          },
        ]
      );

      expect(plan.usesToDecrementIds).toEqual([applied.instance.id]);
      expect(plan.toApply).toHaveLength(1);

      const afterConsume = lifecycle.consumeRollUses(
        applied.activeEffects,
        plan.usesToDecrementIds
      );
      expect(afterConsume.expired).toHaveLength(1);
      expect(afterConsume.activeEffects).toHaveLength(0);

      const withTriggered = lifecycle.applyEffect(
        afterConsume.activeEffects,
        plan.toApply[0]!.inlineDefinition!,
        {
          storeInline: true,
          contextValues: plan.toApply[0]!.contextValues,
        }
      );
      expect(withTriggered.instance.duration).toMatchObject({
        kind: DurationKind.Rounds,
        totalRounds: 2,
        remainingRounds: 2,
      });
    });

    it("attaches and detaches bound Merit effects and supports PvP on_activate targeting", () => {
      const meritDef: EffectDefinitionData = {
        slug: "v5:merit:beautiful",
        name: "Beautiful",
        description: "",
        category: EffectCategory.Merit,
        defaultDuration: { kind: DurationKind.Permanent },
        stacking: StackingPolicy.IgnoreIfPresent,
        maxStacks: 1,
        toggleable: true,
        defaultEnabled: true,
        tags: [],
        modifiers: [],
        triggers: [],
      };

      const bound = lifecycle.attachFeatureEffects(
        [],
        [
          {
            binding: EffectAttachmentBinding.Bound,
            target: EffectTargetScope.Self,
            inlineDefinition: meritDef,
          },
        ],
        {
          originKind: EffectOriginKind.Merit,
          sourceId: "merit:beautiful",
          sourceInstanceId: "inst-merit-1",
          sourceName: "Beautiful",
        }
      );
      expect(bound).toHaveLength(1);

      const detached = lifecycle.detachFeatureEffects(bound, "inst-merit-1");
      expect(detached.activeEffects).toHaveLength(0);
      expect(detached.expired).toHaveLength(1);

      const curseDef: EffectDefinitionData = {
        ...meritDef,
        slug: "v5:power:curse",
        name: "Blood Curse",
        category: EffectCategory.Debuff,
        defaultDuration: {
          kind: DurationKind.Rounds,
          rounds: 3,
          tickTiming: CombatTickTiming.EndOfRound,
        },
      };

      const pvp = lifecycle.activateFeatureEffects(
        bound,
        [],
        [
          {
            binding: EffectAttachmentBinding.OnActivate,
            target: EffectTargetScope.Other,
            inlineDefinition: curseDef,
          },
        ],
        {
          originKind: EffectOriginKind.Power,
          sourceId: "power:curse",
          sourceName: "Blood Curse",
        }
      );
      expect(pvp.appliedToSelf).toHaveLength(0);
      expect(pvp.appliedToTarget).toHaveLength(1);
      expect(pvp.targetEffects).toHaveLength(1);
    });

    it("ticks combat rounds, cascades narrative scope expiry, and resolves tracker overflow policies", () => {
      const sceneDef: EffectDefinitionData = {
        slug: "test:scene",
        name: "Scene Buff",
        description: "",
        category: EffectCategory.Buff,
        defaultDuration: {
          kind: DurationKind.Narrative,
          scope: NarrativeScope.Scene,
        },
        stacking: StackingPolicy.Refresh,
        maxStacks: 1,
        toggleable: true,
        defaultEnabled: true,
        tags: [],
        modifiers: [],
        triggers: [],
      };
      const storyDef: EffectDefinitionData = {
        ...sceneDef,
        slug: "test:story",
        name: "Story Buff",
        defaultDuration: {
          kind: DurationKind.Narrative,
          scope: NarrativeScope.Story,
        },
      };
      let list = lifecycle.applyEffect([], sceneDef, {
        storeInline: true,
      }).activeEffects;
      list = lifecycle.applyEffect(list, storyDef, {
        storeInline: true,
      }).activeEffects;

      const afterNight = lifecycle.endNarrativeScope(
        list,
        NarrativeScope.Night
      );
      expect(afterNight.expired).toHaveLength(1);
      expect(afterNight.expired[0]?.cachedName).toBe("Scene Buff");
      expect(afterNight.activeEffects).toHaveLength(1);

      const converted = lifecycle.resolve5thTrackerOverflow(
        "health",
        { superficial: 5, aggravated: 3 },
        10,
        6,
        TrackerOverflowPolicy.ConvertToAggravated
      );
      expect(converted.aggravated).toBe(5);
      expect(converted.superficial).toBe(1);
      expect(converted.overflowEvent?.overflowAmount).toBe(2);
      expect(converted.overflowEvent?.convertedToAggravated).toBe(2);
    });
  });
});
