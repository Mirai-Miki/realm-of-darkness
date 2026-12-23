import { Emojis } from "@realm/assets";
import type { EmojiName } from "@realm/assets";
import type {
  ConsumableTrackerData,
  CounterTrackerData,
  DamageTracker5thData,
  HealthTracker20thData,
  Humanity5thData,
  WillpowerTracker20thData,
} from "@realm/common";
import { resolveEmoji } from "./emoji-resolver.util";

/**
 * Renders a 5th Edition damage tracker (Health or Willpower) using authentic custom tracker box emojis.
 *
 * Replicates legacy box styling:
 * - Aggravated: Red box (`[X]`)
 * - Superficial: Yellow box (`[/]`)
 * - Undamaged: Green box (`[ ]` empty box)
 * - Touching boxes (no spaces) with braille space `\u2800` every 5 boxes.
 * - Contextual impairment or torpor/breakdown callouts.
 *
 * @param tracker - The 5th Edition damage tracker data (`total`, `superficial`, `aggravated`)
 * @param type - Tracker type (`"health"` or `"willpower"`) for contextual alert messages
 * @returns Formatted emoji box bar followed by clear count and status callout
 */
export function formatDamageTracker5th(
  tracker: DamageTracker5thData,
  type: "health" | "willpower" = "health"
): string {
  const healthy = Math.max(
    0,
    tracker.total - tracker.superficial - tracker.aggravated
  );
  const empty = resolveEmoji(Emojis.Tracker.Health.Default.Green);
  const yellow = resolveEmoji(Emojis.Tracker.Health.Default.Yellow);
  const red = resolveEmoji(Emojis.Tracker.Health.Default.Red);

  let bar = "";
  let agg = tracker.aggravated;
  let sup = tracker.superficial;

  for (let i = 0; i < tracker.total; i++) {
    if (i === 5 || i === 10 || i === 15) {
      bar += "⠀";
    }
    if (agg > 0) {
      bar += red;
      agg--;
    } else if (sup > 0) {
      bar += yellow;
      sup--;
    } else {
      bar += empty;
    }
  }

  let status = "";
  if (tracker.aggravated >= tracker.total) {
    status =
      type === "health"
        ? "\n↳ 💀 **Torpor / Incapacitated / Dead**"
        : "\n↳ 💥 **Mental Breakdown**";
  } else if (tracker.superficial + tracker.aggravated >= tracker.total) {
    status =
      type === "health"
        ? "\n↳ ⚠️ **Impaired (-2 to physical pools)**"
        : "\n↳ ⚠️ **Impaired (-2 to mental/social pools)**";
  }

  return `${bar}⠀*(${healthy}/${tracker.total} clear | ${tracker.superficial} Sup | ${tracker.aggravated} Agg)*${status}`;
}

/**
 * Renders a 20th Anniversary / CofD health tracker using authentic custom tracker box emojis.
 *
 * Replicates legacy 20th Edition health styling:
 * - Aggravated: Purple box (`[*]`)
 * - Lethal: Red box (`[X]`)
 * - Bashing: Yellow box (`[/]`)
 * - Undamaged: Green box (`[ ]` empty box)
 * - Touching boxes grouped by pairs (`\u2800` every 2 boxes).
 * - Appends wound penalty status (Bruised, Hurt -1, Injured -1, Wounded -2, etc.).
 *
 * @param tracker - The 20th Edition health tracker data (`total`, `bashing`, `lethal`, `aggravated`)
 * @returns Formatted emoji box bar followed by clear count and wound penalty
 */
export function formatHealthTracker20th(
  tracker: HealthTracker20thData
): string {
  const healthy = Math.max(
    0,
    tracker.total - tracker.bashing - tracker.lethal - tracker.aggravated
  );
  const empty = resolveEmoji(Emojis.Tracker.Health.Default.Green);
  const yellow = resolveEmoji(Emojis.Tracker.Health.Default.Yellow);
  const red = resolveEmoji(Emojis.Tracker.Health.Default.Red);
  const purple = resolveEmoji(Emojis.Tracker.Health.Default.Purple);

  let bar = "";
  let agg = tracker.aggravated;
  let lethal = tracker.lethal;
  let bashing = tracker.bashing;

  for (let i = 0; i < tracker.total; i++) {
    if (i !== 0 && i % 2 === 0) {
      bar += "⠀";
    }
    if (agg > 0) {
      bar += purple;
      agg--;
    } else if (lethal > 0) {
      bar += red;
      lethal--;
    } else if (bashing > 0) {
      bar += yellow;
      bashing--;
    } else {
      bar += empty;
    }
  }

  const woundLevels = [
    "Clear (0)",
    "Bruised (0)",
    "Hurt (-1)",
    "Injured (-1)",
    "Wounded (-2)",
    "Mauled (-2)",
    "Crippled (-5)",
    "Incapacitated",
  ] as const;

  const totalDamage = tracker.bashing + tracker.lethal + tracker.aggravated;
  let woundIndex = 0;
  if (totalDamage > 0) {
    if (totalDamage <= tracker.total - 7) {
      woundIndex = 1;
    } else {
      woundIndex = Math.min(7, totalDamage - (tracker.total - 7));
    }
  }

  const status = `\n↳ 🩺 **Status:** ${woundLevels[woundIndex]}`;

  return `${bar}⠀*(${healthy}/${tracker.total} clear | ${tracker.bashing}B / ${tracker.lethal}L / ${tracker.aggravated}A)*${status}`;
}

/**
 * Renders a 5th Edition Humanity & Stains tracker (10 boxes) using authentic custom tracker emojis.
 *
 * Replicates legacy Humanity layout:
 * - Humanity: Red filled dot (`Dots.Filled3`)
 * - Undamaged: Black dot (`Misc.BlackDot`)
 * - Stains: Stain box (`Humanity.Default.Stain`)
 * - Touching dots with braille space `\u2800` at box 5.
 * - Degeneration warning when stains overflow into Humanity.
 *
 * @param humanity - The Humanity tracker data (`total`, `stains`)
 * @returns 10-box emoji bar showing filled Humanity, empty boxes, and Stains from the right
 */
export function formatHumanityTracker5th(humanity: Humanity5thData): string {
  const filledIcon = resolveEmoji(Emojis.Tracker.Dots.Filled3);
  const undamagedIcon = resolveEmoji(Emojis.Misc.BlackDot);
  const stainIcon = resolveEmoji(Emojis.Tracker.Humanity.Default.Stain);

  let bar = "";
  let totalLeft = humanity.total;
  let undamagedLeft = Math.max(0, 10 - humanity.total - humanity.stains);

  for (let i = 0; i < 10; i++) {
    if (i === 5) {
      bar += "⠀";
    }
    if (totalLeft > 0) {
      bar += filledIcon;
      totalLeft--;
    } else if (undamagedLeft > 0) {
      bar += undamagedIcon;
      undamagedLeft--;
    } else {
      bar += stainIcon;
    }
  }

  let warning = "";
  if (humanity.stains > 10 - humanity.total) {
    const overflow = humanity.stains - (10 - humanity.total);
    warning = `\n↳ ⚠️ **Degeneration Risk:** ${overflow} Stains overflow into Humanity! Remorse check required at session end.`;
  }

  return `${bar}⠀*(${humanity.total}/10, ${humanity.stains} Stains)*${warning}`;
}

/**
 * Renders a dot rating (such as Attributes, Skills, Hunger, Rage, Desperation) using authentic custom dot emojis.
 *
 * - Filled: `Emojis.Tracker.Dots.Filled3` (or theme dot)
 * - Empty: `Emojis.Tracker.Dots.Empty` (authentic sheet empty circle)
 * - Braille space `\u2800` every 5 dots.
 *
 * @param current - Current filled rating
 * @param max - Maximum dot capacity (defaults to 5)
 * @param filledHash - Optional custom filled emoji hash (defaults to `Dots.Filled3`)
 * @returns Dot emoji sequence
 */
export function formatDotRating(
  current: number,
  max = 5,
  filledHash: EmojiName = Emojis.Tracker.Dots.Filled3
): string {
  const safeCurrent = Math.max(0, Math.min(max, current));
  const filledIcon = resolveEmoji(filledHash);
  const emptyIcon = resolveEmoji(Emojis.Tracker.Dots.Empty);

  let str = "";
  for (let i = 0; i < max; i++) {
    if (i !== 0 && i % 5 === 0) {
      str += "⠀";
    }
    str += i < safeCurrent ? filledIcon : emptyIcon;
  }

  return str;
}

/**
 * Renders a 20th Anniversary consumable pool tracker (e.g. Blood Pool, Quintessence, Glamour).
 *
 * @param tracker - Consumable tracker data (`current`, `total`)
 * @returns Emoji dot sequence and numeric ratio
 */
export function formatConsumableTracker(
  tracker: ConsumableTrackerData
): string {
  const displayMax = Math.min(tracker.total, 10);
  const displayFilled = Math.min(tracker.current, displayMax);
  const filledIcon = resolveEmoji(Emojis.Tracker.Dots.Filled3);
  const emptyIcon = resolveEmoji(Emojis.Tracker.Dots.Empty);

  let bar = "";
  for (let i = 0; i < displayMax; i++) {
    if (i !== 0 && i % 5 === 0) {
      bar += "⠀";
    }
    bar += i < displayFilled ? filledIcon : emptyIcon;
  }

  return `${bar}⠀*(${tracker.current}/${tracker.total})*`;
}

/**
 * Renders a 20th Anniversary permanent/temporary counter tracker (e.g. Willpower, Banality, Nightmare).
 *
 * @param tracker - Counter tracker data (`permanent`, `temporary`) or Willpower tracker (`total`, `current`)
 * @param max - Maximum tracker rating (defaults to 10)
 * @returns Formatted permanent dot line and temporary box line
 */
export function formatCounterTracker(
  tracker: CounterTrackerData | WillpowerTracker20thData,
  max = 10
): string {
  const perm = "permanent" in tracker ? tracker.permanent : tracker.total;
  const temp = "temporary" in tracker ? tracker.temporary : tracker.current;
  const permDots = formatDotRating(perm, max);
  const filledIcon = resolveEmoji(Emojis.Tracker.Dots.Filled3);
  const emptyIcon = resolveEmoji(Emojis.Tracker.Dots.Empty);
  const tempFilled = Math.max(0, Math.min(max, temp));

  let tempBoxes = "";
  for (let i = 0; i < max; i++) {
    if (i !== 0 && i % 5 === 0) {
      tempBoxes += "⠀";
    }
    tempBoxes += i < tempFilled ? filledIcon : emptyIcon;
  }

  return `Permanent: ${permDots} *(${perm}/${max})*\nTemporary: ${tempBoxes} *(${temp}/${max})*`;
}
