/**
 * NestJS service exposing source-agnostic effect catalog queries, resolved
 * character sheet projections, active effect mutations, narrative expiry
 * cascades, and custom homebrew effect CRUD.
 *
 * @packageDocumentation
 */

import { Injectable, NotFoundException } from "@nestjs/common";
import {
  CustomEffectScope,
  EffectSourceKind,
  type ActiveEffectInstanceData,
  type CharacterData,
  type CreateCustomEffectInput,
  type CustomEffectRecordData,
  type EffectCatalogEntry,
  type EffectCatalogFilter,
  type EffectDefinitionData,
  type EffectDefinitionRefData,
  type EffectDiagnosticData,
  type EffectDurationSpecData,
  type EffectiveNumericValueData,
  type ICharacterRepository,
  type ICustomEffectRepository,
  type IEffectDefinitionProvider,
  type NarrativeScope,
  type Snowflake,
  type UpdateCustomEffectInput,
} from "@realm/common";
import { StaticContentEffectProvider } from "@realm/content";
import {
  CharacterFactory,
  CompositeEffectDefinitionProvider,
  EffectLifecycleService,
  EffectResolutionEngine,
} from "@realm/core";
import {
  CharacterRepository,
  CustomEffectRepository,
  DatabaseEffectDefinitionProvider,
} from "@realm/repositories";

/**
 * Serialized JSON-friendly representation of a `ResolvedCharacterSheet`.
 */
export interface SerializedResolvedSheet {
  base: CharacterData;
  effectiveStats: Record<string, EffectiveNumericValueData>;
  effectiveTags: string[];
  suppressedTargets: string[];
  grantedSpecialties: Record<string, readonly string[]>;
  diagnostics: readonly EffectDiagnosticData[];
}

/**
 * Input payload for attaching an active effect to a character via API.
 */
export interface ApplyCharacterEffectInput {
  definitionRef?: EffectDefinitionRefData;
  inlineDefinition?: EffectDefinitionData;
  durationOverride?: EffectDurationSpecData;
  enabled?: boolean;
  notes?: string;
}

/**
 * Service coordinating `@realm/core`'s pure effect engine with static content
 * and PostgreSQL repositories.
 */
@Injectable()
export class EffectsService {
  private readonly characterRepo: ICharacterRepository;
  private readonly customEffectRepo: ICustomEffectRepository;
  private readonly definitionProvider: IEffectDefinitionProvider;
  private readonly resolutionEngine = new EffectResolutionEngine();
  private readonly lifecycleService = new EffectLifecycleService();

  /**
   * Initializes the effects service with optional injected collaborators for unit testing.
   */
  constructor(
    characterRepo?: ICharacterRepository,
    customEffectRepo?: ICustomEffectRepository,
    definitionProvider?: IEffectDefinitionProvider
  ) {
    this.characterRepo = characterRepo ?? new CharacterRepository();
    this.customEffectRepo = customEffectRepo ?? new CustomEffectRepository();
    this.definitionProvider =
      definitionProvider ??
      new CompositeEffectDefinitionProvider([
        new DatabaseEffectDefinitionProvider(this.customEffectRepo),
        new StaticContentEffectProvider(),
      ]);
  }

  /**
   * Lists accessible official and custom effect definitions matching optional filters.
   */
  public async listCatalog(
    filter: EffectCatalogFilter = {}
  ): Promise<EffectCatalogEntry[]> {
    return this.definitionProvider.listAvailable(filter);
  }

  /**
   * Loads a character and resolves its non-destructive effective sheet with full audit traces.
   */
  public async getResolvedCharacter(
    characterId: Snowflake
  ): Promise<SerializedResolvedSheet> {
    const character = await this.requireCharacter(characterId);
    const activeEffects = character.activeEffects ?? [];

    const refs = activeEffects
      .filter((e) => e.definitionRef && !e.inlineDefinition)
      .map((e) => e.definitionRef!);

    const defs =
      refs.length > 0
        ? await this.definitionProvider.getManyByRefs(refs, {
            chronicleId: character.chronicleId,
            userId: character.userId,
          })
        : new Map<string, EffectDefinitionData>();

    const resolved = this.resolutionEngine.resolve(character, defs);

    const effectiveStats: Record<string, EffectiveNumericValueData> = {};
    for (const [path, val] of resolved.effectiveStats.entries()) {
      effectiveStats[path] = val;
    }

    const grantedSpecialties: Record<string, readonly string[]> = {};
    for (const [skill, specs] of resolved.grantedSpecialties.entries()) {
      grantedSpecialties[skill] = specs;
    }

    return {
      base: resolved.base,
      effectiveStats,
      effectiveTags: [...resolved.effectiveTags],
      suppressedTargets: [...resolved.suppressedTargets],
      grantedSpecialties,
      diagnostics: resolved.diagnostics,
    };
  }

  /**
   * Applies a static, custom, or inline effect to a character and persists the change.
   */
  public async applyEffect(
    characterId: Snowflake,
    input: ApplyCharacterEffectInput
  ): Promise<ActiveEffectInstanceData> {
    const character = await this.requireCharacter(characterId);
    const definition =
      input.inlineDefinition ??
      (input.definitionRef
        ? await this.definitionProvider.getByRef(
            input.definitionRef.source,
            input.definitionRef.refId,
            {
              chronicleId: character.chronicleId,
              userId: character.userId,
            }
          )
        : null);

    if (!definition) {
      throw new NotFoundException("Referenced effect definition not found");
    }

    const applied = this.lifecycleService.applyEffect(
      character.activeEffects ?? [],
      definition,
      {
        definitionRef:
          input.definitionRef ??
          (input.inlineDefinition
            ? undefined
            : { source: EffectSourceKind.Inline, refId: definition.slug }),
        storeInline: Boolean(input.inlineDefinition),
        durationOverride: input.durationOverride,
        enabled: input.enabled,
        notes: input.notes,
      }
    );

    const entity = CharacterFactory.create(character);
    entity.setActiveEffects(applied.activeEffects);
    await this.characterRepo.update(entity.toData());

    return applied.instance;
  }

  /**
   * Toggles or explicitly sets an active effect's `enabled` flag.
   */
  public async toggleEffect(
    characterId: Snowflake,
    effectId: Snowflake,
    enabled?: boolean
  ): Promise<ActiveEffectInstanceData[]> {
    const character = await this.requireCharacter(characterId);
    const nextEffects = this.lifecycleService.toggleEffect(
      character.activeEffects ?? [],
      effectId,
      enabled
    );
    const entity = CharacterFactory.create(character);
    entity.setActiveEffects(nextEffects);
    await this.characterRepo.update(entity.toData());
    return nextEffects;
  }

  /**
   * Removes an active effect instance from a character sheet.
   */
  public async removeEffect(
    characterId: Snowflake,
    effectId: Snowflake
  ): Promise<void> {
    const character = await this.requireCharacter(characterId);
    const nextEffects = this.lifecycleService.removeEffect(
      character.activeEffects ?? [],
      effectId
    );
    const entity = CharacterFactory.create(character);
    entity.setActiveEffects(nextEffects);
    await this.characterRepo.update(entity.toData());
  }

  /**
   * Expires all narrative-scoped effects up to `scope` across every character in a chronicle.
   */
  public async endNarrativeScopeForChronicle(
    chronicleId: Snowflake,
    scope: NarrativeScope
  ): Promise<{ charactersUpdated: number; effectsExpired: number }> {
    const characters = await this.characterRepo.findByChronicle(chronicleId);
    let charactersUpdated = 0;
    let effectsExpired = 0;

    for (const character of characters) {
      const current = character.activeEffects ?? [];
      if (current.length === 0) continue;

      const result = this.lifecycleService.endNarrativeScope(current, scope);
      if (result.expired.length > 0) {
        const entity = CharacterFactory.create(character);
        entity.setActiveEffects(result.activeEffects);
        await this.characterRepo.update(entity.toData());
        charactersUpdated++;
        effectsExpired += result.expired.length;
      }
    }

    return { charactersUpdated, effectsExpired };
  }

  /**
   * Lists custom effect definitions scoped to a chronicle or user.
   */
  public async listCustomEffects(params: {
    chronicleId?: Snowflake;
    userId?: Snowflake;
  }): Promise<CustomEffectRecordData[]> {
    const seen = new Set<string>();
    const results: CustomEffectRecordData[] = [];

    if (params.chronicleId) {
      for (const rec of await this.customEffectRepo.findByChronicle(
        params.chronicleId
      )) {
        if (!seen.has(rec.id)) {
          seen.add(rec.id);
          results.push(rec);
        }
      }
    }
    if (params.userId) {
      for (const rec of await this.customEffectRepo.findByUser(params.userId)) {
        if (!seen.has(rec.id)) {
          seen.add(rec.id);
          results.push(rec);
        }
      }
    }
    return results;
  }

  /**
   * Creates a custom homebrew effect definition record.
   */
  public async createCustomEffect(
    input: CreateCustomEffectInput
  ): Promise<CustomEffectRecordData> {
    return this.customEffectRepo.create({
      ...input,
      scope: input.scope ?? CustomEffectScope.Chronicle,
    });
  }

  /**
   * Updates an existing custom homebrew effect definition record.
   */
  public async updateCustomEffect(
    input: UpdateCustomEffectInput
  ): Promise<CustomEffectRecordData> {
    return this.customEffectRepo.update(input);
  }

  /**
   * Deletes a custom homebrew effect definition record.
   */
  public async deleteCustomEffect(id: Snowflake): Promise<void> {
    return this.customEffectRepo.delete(id);
  }

  private async requireCharacter(
    characterId: Snowflake
  ): Promise<CharacterData> {
    const character = await this.characterRepo.findById(characterId);
    if (!character) {
      throw new NotFoundException(`Character ${characterId} not found`);
    }
    return character;
  }
}
