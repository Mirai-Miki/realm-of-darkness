import type {
  EffectAttachmentData,
  EffectDefinitionData,
  WerewolfForm,
} from "@realm/common";
import {
  ApplicationMode,
  DurationKind,
  EffectAttachmentBinding,
  EffectCategory,
  EffectSourceKind,
  EffectTargetScope,
  SheetModifierOp,
  Splat,
  StackingPolicy,
  TrackerOverflowPolicy,
  WerewolfFormSchema,
} from "@realm/common";

/**
 * Canonical source instance ID used to bind/unbind Werewolf form effects cleanly.
 */
export const W5_FORM_EFFECT_SOURCE_INSTANCE_ID = "w5:active-form";

/**
 * Built-in effect definition for the W5 Crinos war form.
 * Mirrors the official `@realm/content` MDX definition so pure domain entities
 * work seamlessly even without an external loader attached.
 */
export const W5_CRINOS_EFFECT_DEFINITION: EffectDefinitionData = {
  slug: "w5:form:crinos",
  name: "Crinos Form",
  description:
    "The towering war form grants +4 Health levels and +4 dice to Physical tests.",
  category: EffectCategory.Form,
  splats: [Splat.Werewolf5th],
  defaultDuration: { kind: DurationKind.Manual },
  stacking: StackingPolicy.IgnoreIfPresent,
  stackKey: "w5:form:crinos",
  maxStacks: 1,
  toggleable: false,
  defaultEnabled: true,
  tags: ["werewolf", "form", "crinos"],
  modifiers: [
    {
      kind: "sheet",
      slug: "crinos-health-bonus",
      label: "Crinos Form Health",
      target: "tracker.health.max",
      op: SheetModifierOp.Add,
      value: 4,
      overflowPolicy: TrackerOverflowPolicy.Keep,
      predicate: [],
      tags: ["form", "crinos"],
    },
    {
      kind: "roll",
      slug: "crinos-physical-bonus",
      label: "Crinos Form",
      selectors: ["category:physical"],
      target: "pool",
      op: "add",
      value: 4,
      applicationMode: ApplicationMode.Optional,
      priority: 20,
      predicate: [],
      tags: ["form", "crinos"],
    },
    {
      kind: "grant",
      grantType: "tag",
      target: "self:form:crinos",
      predicate: [],
    },
  ],
  triggers: [],
  sourceRef: "W5 Corebook",
};

/**
 * Werewolf Form Value Object.
 * Manages shapeshifting forms and supplies non-destructive bound effect attachments
 * (e.g. Crinos `+4` Health) instead of destructively mutating base tracker totals.
 *
 * Immutable - all state mutation operations return new instances.
 */
export class WerewolfFormVO {
  readonly form: WerewolfForm;

  constructor(form: WerewolfForm = "Homid") {
    this.form = WerewolfFormSchema.parse(form);
  }

  /**
   * True if the werewolf is currently in the towering war form (Crinos).
   */
  public get isCrinos(): boolean {
    return this.form === "Crinos";
  }

  /**
   * Health total modifier granted by the current form via the Effect Engine.
   * Crinos grants +4 total health boxes.
   */
  public get healthModifier(): number {
    return this.isCrinos ? 4 : 0;
  }

  /**
   * Returns bound effect attachments active while in the current form.
   */
  public getFormEffectAttachments(): EffectAttachmentData[] {
    if (!this.isCrinos) {
      return [];
    }
    return [
      {
        binding: EffectAttachmentBinding.Bound,
        target: EffectTargetScope.Self,
        definitionRef: {
          source: EffectSourceKind.Content,
          refId: W5_CRINOS_EFFECT_DEFINITION.slug,
        },
        inlineDefinition: W5_CRINOS_EFFECT_DEFINITION,
      },
    ];
  }

  /**
   * Shifts to a new form and calculates the resulting non-destructive health modifier delta.
   *
   * @param targetForm - The desired form to shift into
   * @returns An object containing the new `WerewolfFormVO` and the effective health delta (+4, -4, or 0)
   */
  public shift(targetForm: WerewolfForm): {
    formVO: WerewolfFormVO;
    healthDelta: number;
  } {
    const validated = WerewolfFormSchema.parse(targetForm);
    let healthDelta = 0;

    if (validated === "Crinos" && this.form !== "Crinos") {
      healthDelta = 4;
    } else if (validated !== "Crinos" && this.form === "Crinos") {
      healthDelta = -4;
    }

    return {
      formVO: new WerewolfFormVO(validated),
      healthDelta,
    };
  }
}
