import {
  ChronicleGame,
  DiceRollerType,
  H5Choice,
  H5ResultType,
  Splat,
  V5DamageType,
  resolveDiceRollerFromGame,
} from "@realm/common";
import {
  Changeling20th,
  CharacterFactory,
  CodDiceService,
  H5DiceService,
  V5DiceService,
  Vampire20th,
  Vampire5th,
  W5DiceService,
  Werewolf5th,
  Wod20DiceService,
  calculateWoundPenalty20th,
  getBloodSurgeDice,
  getMendAmount,
} from "../src";

class DeterministicV5DiceService extends V5DiceService {
  private readonly seq: number[];
  private idx = 0;

  constructor(seq: number[]) {
    super();
    this.seq = seq;
  }

  protected override generateDice(amount = 1): number[] {
    return Array.from(
      { length: amount },
      () => this.seq[this.idx++ % this.seq.length] ?? 6
    );
  }
}

class DeterministicW5DiceService extends W5DiceService {
  private readonly seq: number[];
  private idx = 0;

  constructor(seq: number[]) {
    super();
    this.seq = seq;
  }

  protected override generateDice(amount = 1): number[] {
    return Array.from(
      { length: amount },
      () => this.seq[this.idx++ % this.seq.length] ?? 6
    );
  }
}

class DeterministicH5DiceService extends H5DiceService {
  private readonly seq: number[];
  private idx = 0;

  constructor(seq: number[]) {
    super();
    this.seq = seq;
  }

  protected override generateDice(amount = 1): number[] {
    return Array.from(
      { length: amount },
      () => this.seq[this.idx++ % this.seq.length] ?? 6
    );
  }
}

class DeterministicWod20DiceService extends Wod20DiceService {
  private readonly seq: number[];
  private idx = 0;

  constructor(seq: number[]) {
    super();
    this.seq = seq;
  }

  protected override generateDice(amount = 1): number[] {
    return Array.from(
      { length: amount },
      () => this.seq[this.idx++ % this.seq.length] ?? 6
    );
  }
}

describe("Core Dice Services & Character Entity Rolling Domain Logic", () => {
  describe("ChronicleGame -> DiceRollerType Resolution", () => {
    it("should map each ChronicleGame to its corresponding DiceRollerType", () => {
      expect(resolveDiceRollerFromGame(ChronicleGame.Vampire5th)).toBe(
        DiceRollerType.V5
      );
      expect(resolveDiceRollerFromGame(ChronicleGame.Werewolf5th)).toBe(
        DiceRollerType.W5
      );
      expect(resolveDiceRollerFromGame(ChronicleGame.Hunter5th)).toBe(
        DiceRollerType.H5
      );
      expect(resolveDiceRollerFromGame(ChronicleGame.Vampire20th)).toBe(
        DiceRollerType.Wod20
      );
      expect(resolveDiceRollerFromGame(ChronicleGame.Cod)).toBe(
        DiceRollerType.Cod
      );
    });
  });

  describe("V5DiceService", () => {
    it("should calculate Blood Surge and Mend amounts from Blood Potency", () => {
      expect(getBloodSurgeDice(0)).toBe(1);
      expect(getBloodSurgeDice(1)).toBe(2);
      expect(getBloodSurgeDice(3)).toBe(3);
      expect(getBloodSurgeDice(9)).toBe(6);

      expect(getMendAmount(1)).toBe(1);
      expect(getMendAmount(2)).toBe(2);
      expect(getMendAmount(6)).toBe(3);
    });

    it("should evaluate V5 rolls, Messy Criticals, and Willpower Rerolls deterministically", () => {
      // 1 normal die (10), 2 hunger dice (10, 2), then reroll die (8)
      const service = new DeterministicV5DiceService([10, 10, 2, 8]);

      const messy = service.roll({
        pool: 3,
        hunger: 2,
        difficulty: 2,
        specialty: false,
      });
      expect(messy.messyCritical).toBe(true);
      expect(messy.successes).toBe(4);
      expect(messy.canReroll).toBe(true);

      const rerolled = service.reroll({
        diceIndices: [0],
        originalRoll: messy,
      });
      expect(rerolled.canReroll).toBe(false);
      expect(rerolled.rerollHistory).toHaveLength(1);
    });

    it("should execute Rouse, Remorse, Frenzy, Wake, Mend, Resonance, and Compulsion rolls", () => {
      const service = new DeterministicV5DiceService([7, 8, 9]);

      const rouse = service.rouseCheck({ reroll: true });
      expect(rouse.passed).toBe(true);
      expect(rouse.hungerGained).toBe(0);

      const remorse = service.remorseCheck({
        humanity: 7,
        stains: 2,
      });
      expect(remorse.passed).toBe(true);
      expect(remorse.newHumanity).toBe(7);

      const frenzy = service.frenzyCheck({
        undamagedWillpower: 4,
        humanity: 6,
        difficulty: 2,
        modifier: 0,
      });
      expect(frenzy.successes).toBe(6);

      const wake = service.wakeCheck({
        currentHunger: 1,
        humanity: 8,
        resolve: 3,
        composure: 2,
        healAgg: false,
        blushOfLife: true,
        healWillpower: true,
      });
      expect(wake.wakeRouse.passed).toBe(true);
      expect(wake.willpowerHealed).toBe(3);

      const mend = service.healSuperficialCheck({
        damageType: V5DamageType.Health,
        bloodPotency: 2,
        currentHunger: 1,
      });
      expect(mend.healAmount).toBe(2);

      const resonance = service.resonanceRoll({});
      expect(resonance.resonance).toBeDefined();
      expect(resonance.temperament).toBeDefined();

      const compulsion = service.compulsionRoll({});
      expect(compulsion.compulsion).toBeDefined();
      expect(compulsion.description.length).toBeGreaterThan(5);
    });
  });

  describe("W5DiceService", () => {
    it("should detect Brutal Outcomes on 2+ Rage dice showing 1-2, apply Brutal Gain (+4), and support Rage checks", () => {
      // 1 normal die (7), 2 rage dice (1, 2) -> Brutal Outcome!
      const service = new DeterministicW5DiceService([7, 1, 2, 7, 4]);

      const roll = service.roll({
        pool: 3,
        rage: 2,
        difficulty: 2,
        specialty: false,
      });
      expect(roll.brutalOutcome).toBe(true);
      expect(roll.brutalCount).toBe(2);

      const boosted = service.applyBrutalGain(roll);
      expect(boosted.brutalGainApplied).toBe(true);
      expect(boosted.successes).toBe(roll.successes + 4);

      const singleRage = service.rageCheck({ reroll: false });
      expect(singleRage.passed).toBe(true);

      const doubleRage = service.doubleRageCheck({ reroll: false });
      expect(doubleRage.firstDie).toBeDefined();
      expect(doubleRage.secondDie).toBeDefined();
    });
  });

  describe("H5DiceService", () => {
    it("should trigger ChooseYourFate when roll succeeds with a Desperation 1 and resolve Overreach vs Despair", () => {
      // 2 normal dice (8, 9), 1 desperation die (1)
      const service = new DeterministicH5DiceService([8, 9, 1]);

      const roll = service.roll({
        pool: 2,
        desperation: 1,
        difficulty: 2,
        specialty: false,
      });
      expect(roll.resultType).toBe(H5ResultType.ChooseYourFate);

      const overreach = service.resolveChoice(roll, H5Choice.Overreach);
      expect(overreach.overreach).toBe(true);
      expect(overreach.resultType).toBe(H5ResultType.Overreach);

      const despair = service.resolveChoice(roll, H5Choice.Despair);
      expect(despair.despair).toBe(true);
      expect(despair.successes).toBe(0);
      expect(despair.resultType).toBe(H5ResultType.Despair);
    });
  });

  describe("Wod20DiceService, CodDiceService & GeneralRoll", () => {
    it("should calculate 20th wound penalties, roll initiative, and roll CofD / General dice", () => {
      expect(
        calculateWoundPenalty20th({
          total: 7,
          bashing: 0,
          lethal: 0,
          aggravated: 0,
        }).penalty
      ).toBe(0);
      expect(
        calculateWoundPenalty20th({
          total: 7,
          bashing: 2,
          lethal: 0,
          aggravated: 0,
        }).penalty
      ).toBe(-1);
      expect(
        calculateWoundPenalty20th({
          total: 7,
          bashing: 4,
          lethal: 0,
          aggravated: 0,
        }).penalty
      ).toBe(-2);
      expect(
        calculateWoundPenalty20th({
          total: 7,
          bashing: 6,
          lethal: 0,
          aggravated: 0,
        }).penalty
      ).toBe(-5);

      const wod20 = new DeterministicWod20DiceService([8]);
      const init = wod20.rollInitiative({ dexPlusWits: 6, modifier: -1 });
      expect(init.total).toBe(13);

      const cod = new CodDiceService();
      const codRes = cod.roll({
        pool: 3,
        bonus: 0,
        penalty: 0,
        targetNumber: 8,
        rerollThreshold: 10,
        rote: false,
        willpower: false,
        specialty: false,
      });
      expect(codRes.allDice.length).toBeGreaterThanOrEqual(3);

      const genRes = wod20.generalRoll({
        diceSets: [{ amount: 2, sides: 20 }],
        modifier: 3,
      });
      expect(genRes.total).toBe(19);
    });
  });

  describe("Character Entity Domain Rolling & Pool Methods", () => {
    const userId = "111111111111111111";

    it("should build trait pools and execute domain rolls on Vampire5th", () => {
      const v5Data = CharacterFactory.createDefaultData({
        userId,
        name: "Lucian",
        splat: Splat.Vampire5th,
      });
      const v5 = CharacterFactory.create(v5Data) as Vampire5th;

      expect(
        v5.buildTraitPool({
          attribute: "strength",
          skill: "brawl",
          modifier: 2,
        }).pool
      ).toBeGreaterThanOrEqual(3);

      const failDice = new DeterministicV5DiceService([2]);
      const passDice = new DeterministicV5DiceService([8]);

      const rouse = v5.performRouseCheck(failDice, false);
      expect(rouse.check.passed).toBe(false);
      expect(v5.hunger).toBe(2);

      v5.takeHealthDamage({ superficial: 2 });
      const mend = v5.performMendSuperficial(passDice);
      expect(mend.healAmount).toBeGreaterThanOrEqual(1);

      v5.takeStains(2);
      const remorse = v5.performRemorseCheck(passDice);
      expect(remorse.passed).toBe(true);
      expect(v5.humanity.stains).toBe(0);

      const frenzy = v5.performFrenzyCheck(passDice, 2);
      expect(frenzy.successes).toBeGreaterThanOrEqual(2);

      const wake = v5.performWakeRoll(passDice, {
        blushOfLife: true,
        healWillpower: true,
      });
      expect(wake.wakeRouse.passed).toBe(true);
    });

    it("should execute Rage checks on Werewolf5th and Initiative/Nightmare on Vampire20th & Changeling20th", () => {
      const w5Data = CharacterFactory.createDefaultData({
        userId,
        name: "Ragnar",
        splat: Splat.Werewolf5th,
      });
      const w5 = CharacterFactory.create(w5Data) as Werewolf5th;
      const failW5 = new DeterministicW5DiceService([3]);
      const rageRes = w5.performRageCheck(failW5, false);
      expect(rageRes.check.passed).toBe(false);
      expect(w5.rage).toBe(1);

      const v20Data = CharacterFactory.createDefaultData({
        userId,
        name: "Gratiano",
        splat: Splat.Vampire20th,
      });
      const v20 = CharacterFactory.create(v20Data) as Vampire20th;
      const wod20 = new DeterministicWod20DiceService([7]);
      expect(v20.rollInitiative(wod20, 0).total).toBeGreaterThan(7);

      const c20Data = CharacterFactory.createDefaultData({
        userId,
        name: "Puck",
        splat: Splat.Changeling20th,
      });
      const c20 = CharacterFactory.create(c20Data) as Changeling20th;
      const gained = c20.applyNightmareRoll([10, 4, 10]);
      expect(gained).toBe(2);
      expect(c20.nightmare.temporary).toBe(2);
    });
  });
});
