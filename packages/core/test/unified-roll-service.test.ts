import {
  DiceRollerType,
  Splat,
  WerewolfForm,
  generateSnowflake,
} from "@realm/common";
import {
  CharacterFactory,
  SpecialRollService,
  UnifiedRollService,
} from "../src";

describe("UnifiedRollService & SpecialRollService", () => {
  const userId = generateSnowflake();

  describe("UnifiedRollService", () => {
    const service = new UnifiedRollService();

    it("should execute V5 pool roll and return structured outcome", () => {
      const res = service.roll({
        rollerType: DiceRollerType.V5,
        effectivePool: 6,
        secondaryDice: 2,
        difficulty: 3,
      });

      expect(res.rollerType).toBe(DiceRollerType.V5);
      expect(res.normalDice).toHaveLength(4);
      expect(res.secondaryDice).toHaveLength(2);
      expect(typeof res.successes).toBe("number");
      expect(typeof res.margin).toBe("number");
      expect(typeof res.resultType).toBe("string");
    });

    it("should execute W5 pool roll with Rage dice", () => {
      const res = service.roll({
        rollerType: DiceRollerType.W5,
        effectivePool: 5,
        secondaryDice: 2,
        difficulty: 2,
      });

      expect(res.rollerType).toBe(DiceRollerType.W5);
      expect(res.normalDice).toHaveLength(3);
      expect(res.secondaryDice).toHaveLength(2);
      expect(res.canRageWillpowerReroll).toBeDefined();
    });

    it("should execute H5 pool roll with Despair dice", () => {
      const res = service.roll({
        rollerType: DiceRollerType.H5,
        effectivePool: 4,
        secondaryDice: 1,
        difficulty: 2,
      });

      expect(res.rollerType).toBe(DiceRollerType.H5);
      expect(res.normalDice).toHaveLength(3);
      expect(res.secondaryDice).toHaveLength(1);
    });

    it("should execute WoD20 and CofD rolls", () => {
      const wodRes = service.roll({
        rollerType: DiceRollerType.Wod20,
        effectivePool: 6,
        secondaryDice: 0,
        difficulty: 6,
      });
      expect(wodRes.rollerType).toBe(DiceRollerType.Wod20);
      expect(wodRes.normalDice).toHaveLength(6);

      const codRes = service.roll({
        rollerType: DiceRollerType.Cod,
        effectivePool: 5,
        secondaryDice: 0,
        difficulty: 8,
      });
      expect(codRes.rollerType).toBe(DiceRollerType.Cod);
      expect(codRes.normalDice.length).toBeGreaterThanOrEqual(5);
    });

    it("should perform rerolls with before/after differential arrays", () => {
      const rerollRes = service.reroll({
        rollerType: DiceRollerType.V5,
        normalDice: [2, 3, 8],
        secondaryDice: [1],
        difficulty: 2,
        selectedNormalIndices: [0, 1],
      });

      expect(rerollRes.originalSelectedNormal).toEqual([2, 3]);
      expect(rerollRes.newSelectedNormal).toHaveLength(2);
      expect(rerollRes.newNormalDice).toHaveLength(3);
      expect(rerollRes.newSecondaryDice).toEqual([1]);
    });
  });

  describe("SpecialRollService", () => {
    const specialService = new SpecialRollService();

    it("should execute Rouse check on a Vampire 5th entity and mutate Hunger", () => {
      const vampireData = CharacterFactory.createDefaultData({
        userId,
        name: "Carmilla",
        splat: Splat.Vampire5th,
      });
      vampireData.hunger = 1;

      const outcome = specialService.executeRouseCheck({
        character: vampireData,
      });

      expect(outcome.rollType).toBe("rouse_check");
      expect(outcome.dice).toHaveLength(1);
      expect(outcome.updatedCharacter).toBeDefined();
      expect(typeof outcome.passed).toBe("boolean");
      expect(outcome.summary).toContain("Hunger");
    });

    it("should execute Remorse check on a Vampire 5th entity", () => {
      const vampireData = CharacterFactory.createDefaultData({
        userId,
        name: "Dracula",
        splat: Splat.Vampire5th,
      });

      const outcome = specialService.executeRemorseCheck({
        character: vampireData,
      });

      expect(outcome.rollType).toBe("remorse_check");
      expect(outcome.dice.length).toBeGreaterThanOrEqual(1);
      expect(outcome.summary).toContain("Remorse");
    });

    it("should execute Werewolf 5th Rage check and form shifts", () => {
      const werewolfData = CharacterFactory.createDefaultData({
        userId,
        name: "Fenris",
        splat: Splat.Werewolf5th,
      });
      werewolfData.rage = 3;

      const rageOutcome = specialService.executeWerewolfRage({
        character: werewolfData,
      });
      expect(rageOutcome.rollType).toBe("w5_rage_check");
      expect(rageOutcome.dice).toHaveLength(1);

      const shiftOutcome = specialService.executeWerewolfShift({
        character: werewolfData,
        targetForm: WerewolfForm.Crinos,
      });
      expect(shiftOutcome.rollType).toBe("w5_shift_form");
      expect(shiftOutcome.summary).toContain("CRINOS");
    });

    it("should execute Hunter 5th Overreach and increase Danger", () => {
      const hunterData = CharacterFactory.createDefaultData({
        userId,
        name: "Sam",
        splat: Splat.Hunter5th,
      });
      hunterData.danger = 1;

      const outcome = specialService.executeHunterOverreach({
        character: hunterData,
      });
      expect(outcome.rollType).toBe("h5_overreach");
      expect(outcome.updatedCharacter?.danger).toBe(2);
    });

    it("should generate random Resonance according to standard V5 table", () => {
      const resonance = specialService.executeResonance();
      expect(resonance.die).toBeGreaterThanOrEqual(1);
      expect(resonance.die).toBeLessThanOrEqual(10);
      expect(resonance.resonance).toBeDefined();
      expect(resonance.description).toBeDefined();
    });
  });
});
