/**
 * Immutable Value Object wrapper around `ActiveEffectInstanceData`.
 *
 * Refactored from the legacy prototype stub to align strictly with the
 * canonical `@realm/common` Zod-validated effect contracts.
 *
 * @packageDocumentation
 */

import type {
  ActiveEffectDurationStateData,
  ActiveEffectInstanceData,
  ActiveEffectOriginData,
  ActiveEffectOverridesData,
  EffectDefinitionData,
  EffectDefinitionRefData,
  Snowflake,
} from "@realm/common";
import {
  ActiveEffectInstanceDataSchema,
  DurationKind,
  EffectOriginKind,
  generateSnowflake,
} from "@realm/common";

/**
 * Input properties for constructing a new `ActiveEffectVO`.
 */
export interface ActiveEffectVOProps {
  id?: Snowflake;
  definitionRef?: EffectDefinitionRefData;
  inlineDefinition?: EffectDefinitionData;
  overrides?: ActiveEffectOverridesData;
  cachedName: string;
  enabled?: boolean;
  stacks?: number;
  duration?: ActiveEffectDurationStateData;
  origin?: Partial<ActiveEffectOriginData>;
  contextValues?: Record<string, number>;
  appliedAt?: string;
  notes?: string;
}

/**
 * Immutable domain value object representing a single active effect instance on a character.
 */
export class ActiveEffectVO {
  private readonly data: ActiveEffectInstanceData;

  /**
   * Creates an immutable `ActiveEffectVO` validated against `ActiveEffectInstanceDataSchema`.
   *
   * @param props - Active effect instance fields
   */
  constructor(props: ActiveEffectVOProps) {
    this.data = ActiveEffectInstanceDataSchema.parse({
      id: props.id ?? generateSnowflake(),
      definitionRef: props.definitionRef,
      inlineDefinition: props.inlineDefinition,
      overrides: props.overrides,
      cachedName: props.cachedName,
      enabled: props.enabled ?? true,
      stacks: props.stacks ?? 1,
      duration: props.duration ?? { kind: DurationKind.Manual },
      origin: {
        kind: props.origin?.kind ?? EffectOriginKind.Manual,
        binding: props.origin?.binding,
        sourceId: props.origin?.sourceId,
        sourceInstanceId: props.origin?.sourceInstanceId,
        sourceName: props.origin?.sourceName,
        appliedByUserId: props.origin?.appliedByUserId,
      },
      contextValues: props.contextValues ?? {},
      appliedAt: props.appliedAt ?? new Date().toISOString(),
      notes: props.notes,
    });
  }

  get id(): Snowflake {
    return this.data.id;
  }

  get cachedName(): string {
    return this.data.cachedName;
  }

  get enabled(): boolean {
    return this.data.enabled;
  }

  get stacks(): number {
    return this.data.stacks;
  }

  get duration(): ActiveEffectDurationStateData {
    return this.data.duration;
  }

  get origin(): ActiveEffectOriginData {
    return this.data.origin;
  }

  /**
   * Returns a new `ActiveEffectVO` with `enabled` toggled or explicitly set.
   */
  public toggle(enabled?: boolean): ActiveEffectVO {
    return new ActiveEffectVO({
      ...this.data,
      enabled: enabled ?? !this.data.enabled,
    });
  }

  /**
   * Returns a new `ActiveEffectVO` with updated stack count (clamped 1..20).
   */
  public withStacks(stacks: number): ActiveEffectVO {
    return new ActiveEffectVO({
      ...this.data,
      stacks: Math.max(1, Math.min(20, Math.floor(stacks))),
    });
  }

  /**
   * Decrements a `rounds`-based duration by 1, returning the updated VO and expiry flag.
   */
  public decrementRound(): { effect: ActiveEffectVO; expired: boolean } {
    if (this.data.duration.kind !== DurationKind.Rounds) {
      return { effect: this, expired: false };
    }
    const nextRemaining = Math.max(0, this.data.duration.remainingRounds - 1);
    return {
      effect: new ActiveEffectVO({
        ...this.data,
        duration: { ...this.data.duration, remainingRounds: nextRemaining },
      }),
      expired: nextRemaining === 0,
    };
  }

  /**
   * Decrements a `uses`-based duration by 1, returning the updated VO and expiry flag.
   */
  public decrementUse(): { effect: ActiveEffectVO; expired: boolean } {
    if (this.data.duration.kind !== DurationKind.Uses) {
      return { effect: this, expired: false };
    }
    const nextRemaining = Math.max(0, this.data.duration.remainingUses - 1);
    return {
      effect: new ActiveEffectVO({
        ...this.data,
        duration: { ...this.data.duration, remainingUses: nextRemaining },
      }),
      expired: nextRemaining === 0,
    };
  }

  /**
   * Serializes the value object to a plain `ActiveEffectInstanceData` DTO.
   */
  public toData(): ActiveEffectInstanceData {
    return { ...this.data };
  }

  /**
   * Factory helper mirroring the repository value object pattern.
   */
  public static create(props: ActiveEffectVOProps): ActiveEffectVO {
    return new ActiveEffectVO(props);
  }
}
