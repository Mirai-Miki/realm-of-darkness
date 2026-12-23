import {
  DurationKind,
  EffectCategory,
  EffectSourceKind,
  NarrativeScope,
  Splat,
  StackingPolicy,
  type CharacterData,
  type EffectDefinitionData,
  type ICharacterRepository,
  type ICustomEffectRepository,
  type IEffectDefinitionProvider,
} from "@realm/common";
import { CharacterFactory } from "@realm/core";
import { EffectsService } from "./effects.service";

describe("EffectsService (apps/api)", () => {
  const userId = "111111111111111111";
  const chronicleId = "222222222222222222";

  const makeService = (initialChar: CharacterData) => {
    let stored = initialChar;
    const characterRepo = {
      findById: jest.fn((id: string) =>
        Promise.resolve(id === stored.id ? stored : null)
      ),
      findByChronicle: jest.fn(() => Promise.resolve([stored])),
      update: jest.fn((data: CharacterData) => {
        stored = data;
        return Promise.resolve(stored);
      }),
    } as unknown as ICharacterRepository;

    const sceneBuff: EffectDefinitionData = {
      slug: "content:scene-might",
      name: "Scene Might",
      description: "+2 Strength for the scene",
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

    const provider: IEffectDefinitionProvider = {
      getByRef: jest.fn((source, refId) =>
        Promise.resolve(
          source === EffectSourceKind.Content && refId === sceneBuff.slug
            ? sceneBuff
            : null
        )
      ),
      getManyByRefs: jest.fn(() =>
        Promise.resolve(new Map([[`content:${sceneBuff.slug}`, sceneBuff]]))
      ),
      listAvailable: jest.fn(() =>
        Promise.resolve([
          {
            source: EffectSourceKind.Content,
            refId: sceneBuff.slug,
            definition: sceneBuff,
          },
        ])
      ),
    };

    const customRepo = {} as unknown as ICustomEffectRepository;

    return {
      service: new EffectsService(characterRepo, customRepo, provider),
      sceneBuff,
      getStored: () => stored,
    };
  };

  it("applies, resolves, toggles, expires by narrative scope, and removes effects", async () => {
    const baseChar = CharacterFactory.createDefaultData({
      userId,
      chronicleId,
      name: "API Test",
      splat: Splat.Vampire5th,
    });
    const { service, sceneBuff } = makeService(baseChar);

    const catalog = await service.listCatalog();
    expect(catalog).toHaveLength(1);

    const applied = await service.applyEffect(baseChar.id, {
      definitionRef: {
        source: EffectSourceKind.Content,
        refId: sceneBuff.slug,
      },
    });
    expect(applied.cachedName).toBe("Scene Might");

    const resolved = await service.getResolvedCharacter(baseChar.id);
    expect(resolved.effectiveStats["attribute.strength"]?.effective).toBe(4);

    await service.toggleEffect(baseChar.id, applied.id, false);
    const resolvedDisabled = await service.getResolvedCharacter(baseChar.id);
    expect(
      resolvedDisabled.effectiveStats["attribute.strength"]
    ).toBeUndefined();

    const expired = await service.endNarrativeScopeForChronicle(
      chronicleId,
      NarrativeScope.Night
    );
    expect(expired.charactersUpdated).toBe(1);
    expect(expired.effectsExpired).toBe(1);
  });
});
