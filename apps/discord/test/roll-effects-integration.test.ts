import {
  ApplicationMode,
  DiceRollerType,
  DurationKind,
  EffectCategory,
  EffectSourceKind,
  Splat,
  StackingPolicy,
  generateSnowflake,
  type CharacterData,
  type EffectDefinitionData,
  type ICharacterRepository,
} from "@realm/common";
import {
  CharacterFactory,
  EffectLifecycleService,
  EffectResolutionEngine,
  UnifiedRollService,
} from "@realm/core";
import {
  applyEffectivePoolAdjustment,
  applyPostRollEffects,
  evaluateRollEffects,
} from "../src/features/dice/actions/roll-effects.util";
import { RollSessionStateDataSchema } from "../src/features/dice/roll-session.definitions";
import {
  CharacterEffectsComponent,
  CharacterTraitsComponent,
  renderEngine,
} from "../src/ui";
import { CharacterEffectsRecipe } from "../src/features/character/character.recipes";

describe("Discord Roll & Character Effects Integration", () => {
  const userId = "111111111111111111";
  const lifecycle = new EffectLifecycleService();
  const engine = new EffectResolutionEngine();

  const createV5Character = (): CharacterData =>
    CharacterFactory.createDefaultData({
      userId,
      name: "Helena",
      splat: Splat.Vampire5th,
    });

  it("applies auto modifiers by default and respects caller excluded/included overrides", async () => {
    const autoDef: EffectDefinitionData = {
      slug: "test:auto-might",
      name: "Potent Strike",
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
          kind: "roll",
          slug: "potent-strike",
          label: "Potent Strike",
          selectors: ["trait:skill.brawl"],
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

    const optDef: EffectDefinitionData = {
      ...autoDef,
      slug: "test:opt-bane",
      name: "Aesthetic Fixation",
      category: EffectCategory.Bane,
      modifiers: [
        {
          kind: "roll",
          slug: "aesthetic-fixation",
          label: "Aesthetic Fixation",
          selectors: ["trait:skill.brawl"],
          target: "pool",
          op: "add",
          value: -2,
          applicationMode: ApplicationMode.Optional,
          priority: 20,
          predicate: [],
          tags: [],
        },
      ],
    };

    const autoApplied = lifecycle.applyEffect([], autoDef, {
      storeInline: true,
    });
    const optApplied = lifecycle.applyEffect(
      autoApplied.activeEffects,
      optDef,
      { storeInline: true }
    );

    const char: CharacterData = {
      ...createV5Character(),
      activeEffects: optApplied.activeEffects,
    };

    const defaultState = RollSessionStateDataSchema.parse({
      characterId: char.id,
      rollerName: char.name,
      rollerType: DiceRollerType.V5,
      selectedTraits: ["strength", "brawl"],
    });

    const evalDefault = await evaluateRollEffects(defaultState, char);
    expect(evalDefault.rollEval?.poolDelta).toBe(2);
    expect(evalDefault.rollEval?.availableOptionalModifiers).toHaveLength(1);
    expect(
      applyEffectivePoolAdjustment(
        defaultState,
        char,
        4,
        evalDefault.traits,
        evalDefault.resolvedSheet,
        evalDefault.rollEval
      )
    ).toBe(6);

    const overrideState = RollSessionStateDataSchema.parse({
      characterId: char.id,
      rollerName: char.name,
      rollerType: DiceRollerType.V5,
      selectedTraits: ["strength", "brawl"],
      excludedEffectIds: [autoApplied.instance.id],
      includedEffectIds: [optApplied.instance.id],
    });

    const evalOverride = await evaluateRollEffects(overrideState, char);
    expect(evalOverride.rollEval?.poolDelta).toBe(-2);
    expect(evalOverride.rollEval?.excludedModifiers).toHaveLength(1);
    expect(
      applyEffectivePoolAdjustment(
        overrideState,
        char,
        4,
        evalOverride.traits,
        evalOverride.resolvedSheet,
        evalOverride.rollEval
      )
    ).toBe(2);
  });

  it("auto-consumes single-use Blood Surge after a roll and persists updated character", async () => {
    const bloodSurgeDef: EffectDefinitionData = {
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
          priority: 15,
          predicate: [],
          tags: [],
        },
      ],
      triggers: [],
    };

    const applied = lifecycle.applyEffect([], bloodSurgeDef, {
      storeInline: true,
      definitionRef: {
        source: EffectSourceKind.Content,
        refId: "v5:effect:blood-surge",
      },
    });

    const char: CharacterData = {
      ...createV5Character(),
      activeEffects: applied.activeEffects,
    };

    const state = RollSessionStateDataSchema.parse({
      characterId: char.id,
      rollerName: char.name,
      rollerType: DiceRollerType.V5,
      selectedTraits: ["strength", "brawl"],
    });

    const evaluated = await evaluateRollEffects(state, char);
    const rollResult = new UnifiedRollService().roll({
      rollerType: DiceRollerType.V5,
      effectivePool: 4,
      secondaryDice: 1,
      difficulty: 1,
    });

    const mockUpdate = jest.fn(async (data: CharacterData) => data);
    const mockRepo = {
      update: mockUpdate,
    } as unknown as ICharacterRepository;

    const post = await applyPostRollEffects({
      rollResult,
      state,
      character: char,
      resolvedSheet: evaluated.resolvedSheet!,
      rollEval: evaluated.rollEval!,
      traits: evaluated.traits,
      characterRepo: mockRepo,
    });

    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(post.character.activeEffects).toHaveLength(0);
    expect(post.effectNotes.join(" ")).toContain("Blood Surge");
  });

  it("renders CharacterEffectsRecipe and CharacterTraitsComponent with resolved deltas", () => {
    const strBuff: EffectDefinitionData = {
      slug: "test:str-2",
      name: "Might of Caine",
      description: "",
      category: EffectCategory.Buff,
      defaultDuration: { kind: DurationKind.Permanent },
      stacking: StackingPolicy.Refresh,
      maxStacks: 1,
      toggleable: true,
      defaultEnabled: true,
      tags: [],
      modifiers: [
        {
          kind: "sheet",
          target: "attribute.strength",
          op: "add",
          value: 2,
          predicate: [],
          tags: [],
        },
      ],
      triggers: [],
    };

    const applied = lifecycle.applyEffect([], strBuff, { storeInline: true });
    const char: CharacterData = {
      ...createV5Character(),
      activeEffects: applied.activeEffects,
    };

    const resolvedSheet = engine.resolve(char);
    const traitsComponent = CharacterTraitsComponent({
      character: char,
      resolvedSheet,
    });
    const traitsJson = JSON.stringify(traitsComponent);
    expect(traitsJson).toContain("2 → 4");

    const sessionId = generateSnowflake();
    const effectsFragment = CharacterEffectsComponent({
      handlerId: "character",
      sessionId,
      character: char,
    });
    expect(JSON.stringify(effectsFragment)).toContain("Might of Caine");

    const envelope = renderEngine.build(CharacterEffectsRecipe, {
      sessionId,
      character: char,
    });
    expect(envelope.kind).toBe("message");
    if (envelope.kind !== "modal") {
      expect(envelope.primary.ephemeral).toBe(true);
      expect(envelope.primary.components.length).toBeGreaterThan(0);
    }
  });
});
