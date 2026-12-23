import type {
  IWerewolf5th,
  W5DoubleRageCheckResult,
  W5RageCheckResult,
  Werewolf5thData,
  WerewolfForm,
} from "@realm/common";
import { EffectOriginKind, RealmError, Splat } from "@realm/common";
import { Character5th } from "./character-5th.entity";
import {
  W5_FORM_EFFECT_SOURCE_INSTANCE_ID,
  WerewolfFormVO,
} from "./value-objects/werewolf-form.vo";
import type { W5DiceService } from "../../services/dice/w5-dice.service";
import { EffectLifecycleService } from "../../services/effects/effect-lifecycle.service";

/**
 * Werewolf 5th Edition character entity.
 * Implements W5 mechanics: Rage, Harano, Hauglosk, and shapeshifting Forms.
 */
export class Werewolf5th extends Character5th implements IWerewolf5th {
  private _rage: number;
  private _harano: number;
  private _hauglosk: number;
  private _formVO: WerewolfFormVO;

  constructor(data: Werewolf5thData) {
    super(data);
    this._rage = data.rage;
    this._harano = data.harano;
    this._hauglosk = data.hauglosk;
    this._formVO = new WerewolfFormVO(data.form);
  }

  override get splat(): typeof Splat.Werewolf5th {
    return Splat.Werewolf5th;
  }

  get rage(): number {
    return this._rage;
  }

  get harano(): number {
    return this._harano;
  }

  get hauglosk(): number {
    return this._hauglosk;
  }

  get form(): WerewolfForm {
    return this._formVO.form;
  }

  public setRage(value: number): void {
    if (value < 0 || value > 5) {
      throw new RealmError("Rage must be between 0 and 5", {
        fields: { value: value.toString() },
      });
    }
    this._rage = value;
  }

  public increaseRage(amount = 1): void {
    if (amount < 0) {
      throw new RealmError("Increase amount cannot be negative", {
        fields: { amount: amount.toString() },
      });
    }
    this._rage = Math.min(5, this._rage + amount);
  }

  public decreaseRage(amount = 1): void {
    if (amount < 0) {
      throw new RealmError("Decrease amount cannot be negative", {
        fields: { amount: amount.toString() },
      });
    }
    this._rage = Math.max(0, this._rage - amount);
  }

  public setHarano(value: number): void {
    if (value < 0 || value > 5) {
      throw new RealmError("Harano must be between 0 and 5", {
        fields: { value: value.toString() },
      });
    }
    this._harano = value;
  }

  public increaseHarano(amount = 1): void {
    this.setHarano(Math.min(5, this._harano + amount));
  }

  public decreaseHarano(amount = 1): void {
    this.setHarano(Math.max(0, this._harano - amount));
  }

  public setHauglosk(value: number): void {
    if (value < 0 || value > 5) {
      throw new RealmError("Hauglosk must be between 0 and 5", {
        fields: { value: value.toString() },
      });
    }
    this._hauglosk = value;
  }

  public increaseHauglosk(amount = 1): void {
    this.setHauglosk(Math.min(5, this._hauglosk + amount));
  }

  public decreaseHauglosk(amount = 1): void {
    this.setHauglosk(Math.max(0, this._hauglosk - amount));
  }

  /**
   * Shifts into a new form, attaching or detaching the canonical bound form effect
   * (e.g. `w5:form:crinos` granting `+4` Health) non-destructively instead of
   * mutating base `health.total`.
   *
   * @param form - Target form
   */
  public setForm(form: WerewolfForm): void {
    const lifecycle = new EffectLifecycleService();
    const { formVO } = this._formVO.shift(form);
    this._formVO = formVO;

    // Detach any prior form-bound effects cleanly before applying the new form's attachments
    const detached = lifecycle.detachFeatureEffects(
      this._activeEffects,
      W5_FORM_EFFECT_SOURCE_INSTANCE_ID
    );
    const attachments = this._formVO.getFormEffectAttachments();
    this._activeEffects = lifecycle.attachFeatureEffects(
      detached.activeEffects,
      attachments,
      {
        originKind: EffectOriginKind.Form,
        sourceId: `w5:form:${this._formVO.form.toLowerCase()}`,
        sourceInstanceId: W5_FORM_EFFECT_SOURCE_INSTANCE_ID,
        sourceName: `${this._formVO.form} Form`,
      }
    );
  }

  /**
   * Performs a single W5 Rage Check and decreases Rage on failure.
   *
   * @param diceService - Core W5DiceService instance
   * @param reroll - Whether a power grants a Rage check reroll
   * @returns Check result and Rage before/after
   */
  public performRageCheck(
    diceService: W5DiceService,
    reroll = false
  ): {
    check: W5RageCheckResult;
    rageBefore: number;
    rageAfter: number;
  } {
    const rageBefore = this._rage;
    const check = diceService.rageCheck({ reroll });
    if (!check.passed) {
      this.decreaseRage(1);
    }
    return {
      check,
      rageBefore,
      rageAfter: this._rage,
    };
  }

  /**
   * Performs a W5 Double Rage Check and decreases Rage for each failed die.
   *
   * @param diceService - Core W5DiceService instance
   * @param reroll - Whether a power grants a Rage check reroll
   * @returns Double check result and Rage before/after
   */
  public performDoubleRageCheck(
    diceService: W5DiceService,
    reroll = false
  ): {
    check: W5DoubleRageCheckResult;
    rageBefore: number;
    rageAfter: number;
  } {
    const rageBefore = this._rage;
    const check = diceService.doubleRageCheck({ reroll });
    if (check.rageChanged < 0) {
      this.decreaseRage(Math.abs(check.rageChanged));
    }
    return {
      check,
      rageBefore,
      rageAfter: this._rage,
    };
  }

  override toData(): Werewolf5thData {
    return {
      ...super.toData(),
      splat: this.splat,
      rage: this._rage,
      harano: this._harano,
      hauglosk: this._hauglosk,
      form: this._formVO.form,
    };
  }
}
