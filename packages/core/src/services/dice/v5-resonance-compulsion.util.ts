import { Compulsion, V5ResonanceType, V5TemperamentType } from "@realm/common";
import type {
  V5CompulsionDice,
  V5CompulsionResult,
  V5ResonanceDice,
  V5ResonanceResult,
} from "@realm/common";

/**
 * Resonance metadata mapping each Resonance type to its aligned Disciplines and emotions.
 */
export const RESONANCE_DETAILS: Record<
  V5ResonanceType,
  { disciplines: string; emotions: string }
> = {
  [V5ResonanceType.Choleric]: {
    disciplines: "Potence, Celerity",
    emotions: "Angry, violent, bullying, passionate, envious",
  },
  [V5ResonanceType.Melancholy]: {
    disciplines: "Fortitude, Obfuscate",
    emotions: "Sad, scared, intellectual, depressed, grounded",
  },
  [V5ResonanceType.Phlegmatic]: {
    disciplines: "Auspex, Dominate",
    emotions: "Lazy, apathetic, calm, controlling, sentimental",
  },
  [V5ResonanceType.Sanguine]: {
    disciplines: "Blood Sorcery, Presence",
    emotions: "Horny, happy, addicted, active, flighty, enthusiastic",
  },
  [V5ResonanceType.Animal]: {
    disciplines: "Animalism, Protean",
    emotions: "No emotion, primal instinct",
  },
  [V5ResonanceType.Empty]: {
    disciplines: "Oblivion",
    emotions: "No emotion, hollow void",
  },
};

/**
 * Standard Compulsion descriptions per V5 Corebook p.208-210.
 */
export const COMPULSION_DESCRIPTIONS: Record<string, string> = {
  [Compulsion.Hunger]:
    "The vampire becomes obsessed with slaking their Hunger and suffers a two-dice penalty to all actions that do not directly lead to feeding until they slake at least 1 Hunger (p.208).",
  [Compulsion.Dominance]:
    "The Beast demands supremacy. The vampire may not use teamwork and suffers a two-dice penalty to actions not aimed at besting or dominating a rival until they succeed in an opposed roll (p.209).",
  [Compulsion.Harm]:
    "The vampire is driven to inflict physical, social, or mental pain. All actions not immediately resulting in harm suffer a two-dice penalty until a target takes damage or loses a contest (p.209).",
  [Compulsion.Paranoia]:
    "The vampire perceives threats everywhere. They suffer a two-dice penalty to all rolls other than suspiciously escaping or defending until they reach safety or the scene ends (p.209).",
};

/**
 * Clan-specific Compulsions and descriptions per V5 Corebook & Companions.
 */
export const CLAN_COMPULSIONS: Record<
  string,
  { name: string; description: string }
> = {
  banu_haqim: {
    name: "Judgment",
    description:
      "Urged to punish anyone seen transgressing against their creed, taking blood from a guilty party (p.210).",
  },
  brujah: {
    name: "Rebellion",
    description:
      "Takes a stand against whatever or whomever they see as the status quo in the situation (p.210).",
  },
  gangrel: {
    name: "Feral Impulses",
    description:
      "Regresses to an animalistic state; suffers a three-dice penalty to Manipulation and Intelligence rolls for one scene (p.210).",
  },
  hecata: {
    name: "Morbidity",
    description:
      "Driven to study death, illness, or decay in their immediate surroundings before acting on anything else.",
  },
  lasombra: {
    name: "Ruthlessness",
    description:
      "Failure is not an option; any failure causes a two-dice penalty to all actions until succeeding without any assistance (p.210).",
  },
  malkavian: {
    name: "Delusion",
    description:
      "Overcome by delusion or acute sensory distortion; suffers a two-dice penalty to pools relying on Composure or Resolve (p.210).",
  },
  ministry: {
    name: "Transgression",
    description:
      "Urged to entice another into an act of corruption, indulgence, or taboo transgression (p.210).",
  },
  nosferatu: {
    name: "Cryptophilia",
    description:
      "Driven to discover hidden lore, secrets, or secrets of another; refuses to leave until uncovering something unknown (p.210).",
  },
  ravnos: {
    name: "Doomed Dare",
    description:
      "Drawn to take dangerous risks; suffers a two-dice penalty to any action that does not involve risk or defiance of danger.",
  },
  salubri: {
    name: "Affective Empathy",
    description:
      "Feels another's suffering acutely; suffers penalties to act aggressively or ignore distress.",
  },
  toreador: {
    name: "Obsession",
    description:
      "Enraptured by beauty or aesthetic perfection; unable to divert attention or act without immense focus (p.210).",
  },
  tremere: {
    name: "Perfectionism",
    description:
      "Driven to execute tasks with flawless precision; takes penalties unless acting with calculated care (p.210).",
  },
  tzimisce: {
    name: "Covetousness",
    description:
      "Possessive obsession; cannot bear to part with or share a possession, person, or territory (p.210).",
  },
  ventrue: {
    name: "Arrogance",
    description:
      "Must command and demand obedience; suffers a two-dice penalty to all actions until someone follows their orders (p.210).",
  },
};

/**
 * Computes a V5 Blood Resonance roll.
 *
 * @param diceService - Dice service used to generate d10s
 * @param rollD10 - Callback producing random d10 results
 * @param input - Optional override params
 * @returns Result with resonance, temperament, disciplines, and emotions
 */
export function rollResonance(
  rollD10: (amount?: number) => number[],
  input: Partial<V5ResonanceDice> = {}
): V5ResonanceResult {
  let temperament = input.temperament;
  let temperamentDie: number | undefined;

  if (!temperament) {
    const [rolledTemp] = rollD10(1);
    temperamentDie = rolledTemp ?? 1;
    if (temperamentDie <= 5) {
      temperament = input.minTemperament
        ? V5TemperamentType.Fleeting
        : V5TemperamentType.Negligible;
    } else if (temperamentDie <= 8) {
      temperament = V5TemperamentType.Fleeting;
    } else {
      const [acuteCheck] = rollD10(1);
      temperament =
        (acuteCheck ?? 1) >= 9
          ? V5TemperamentType.Acute
          : V5TemperamentType.Intense;
    }
  }

  let resonance = input.resonance;
  let resonanceDie: number | undefined;

  if (!resonance) {
    const [rolledRes] = rollD10(1);
    resonanceDie = rolledRes ?? 1;
    if (resonanceDie <= 3) {
      resonance = V5ResonanceType.Phlegmatic;
    } else if (resonanceDie <= 6) {
      resonance = V5ResonanceType.Melancholy;
    } else if (resonanceDie <= 8) {
      resonance = V5ResonanceType.Choleric;
    } else {
      resonance = V5ResonanceType.Sanguine;
    }
  }

  const details = RESONANCE_DETAILS[resonance];
  const bonusNote =
    temperament === V5TemperamentType.Intense ||
    temperament === V5TemperamentType.Acute
      ? " (+1 die to matching Disciplines)"
      : "";

  return {
    resonanceDie,
    temperamentDie,
    resonance,
    temperament,
    disciplines: `${details.disciplines}${bonusNote}`,
    emotions: details.emotions,
  };
}

/**
 * Computes a V5 Compulsion roll (1d10).
 *
 * @param rollD10 - Callback producing random d10 results
 * @param input - Optional clan identifier for Clan Compulsion
 * @returns Result with compulsion name and rulebook description
 */
export function rollCompulsion(
  rollD10: (amount?: number) => number[],
  input: Partial<V5CompulsionDice> = {}
): V5CompulsionResult {
  const [rolled] = rollD10(1);
  const die = rolled ?? 1;

  if (die <= 3) {
    return {
      die,
      compulsion: Compulsion.Hunger,
      description: COMPULSION_DESCRIPTIONS[Compulsion.Hunger] ?? "",
      isClanCompulsion: false,
    };
  }
  if (die <= 5) {
    return {
      die,
      compulsion: Compulsion.Dominance,
      description: COMPULSION_DESCRIPTIONS[Compulsion.Dominance] ?? "",
      isClanCompulsion: false,
    };
  }
  if (die <= 7) {
    return {
      die,
      compulsion: Compulsion.Harm,
      description: COMPULSION_DESCRIPTIONS[Compulsion.Harm] ?? "",
      isClanCompulsion: false,
    };
  }
  if (die <= 9) {
    return {
      die,
      compulsion: Compulsion.Paranoia,
      description: COMPULSION_DESCRIPTIONS[Compulsion.Paranoia] ?? "",
      isClanCompulsion: false,
    };
  }

  const normalizedClan = input.clan?.toLowerCase().trim().replace(/\s+/g, "_");
  const clanCompulsion = normalizedClan
    ? CLAN_COMPULSIONS[normalizedClan]
    : undefined;

  if (clanCompulsion) {
    return {
      die,
      compulsion: `Clan Compulsion: ${clanCompulsion.name}`,
      description: clanCompulsion.description,
      isClanCompulsion: true,
    };
  }

  return {
    die,
    compulsion: "Clan Compulsion",
    description:
      "Rolled 10: Apply your Vampire Clan's unique Compulsion (or Storyteller's choice for Caitiff/Thin-Bloods, p.210).",
    isClanCompulsion: true,
  };
}
