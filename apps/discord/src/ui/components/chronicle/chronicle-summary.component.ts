import { ChronicleGame, GameEdition } from "@realm/common";
import { TextBlockComponent } from "../common";
import type { ChronicleData } from "@realm/common";
import type { UIComponent } from "../../engine";

/**
 * Formats a `ChronicleGame` or `GameEdition` value into a user-friendly label.
 *
 * @param gameOrEdition - Target game line or game edition
 * @returns Human-readable label
 */
export function formatGameEditionLabel(
  gameOrEdition: ChronicleGame | GameEdition
): string {
  switch (gameOrEdition) {
    case ChronicleGame.Vampire5th:
      return "Vampire: The Masquerade 5th Edition (V5)";
    case ChronicleGame.Werewolf5th:
      return "Werewolf: The Apocalypse 5th Edition (W5)";
    case ChronicleGame.Hunter5th:
      return "Hunter: The Reckoning 5th Edition (H5)";
    case ChronicleGame.Vampire20th:
      return "Vampire: The Masquerade 20th Anniversary (V20)";
    case ChronicleGame.Werewolf20th:
      return "Werewolf: The Apocalypse 20th Anniversary (W20)";
    case ChronicleGame.Mage20th:
      return "Mage: The Ascension 20th Anniversary (M20)";
    case ChronicleGame.Changeling20th:
      return "Changeling: The Dreaming 20th Anniversary (C20)";
    case ChronicleGame.Wraith20th:
      return "Wraith: The Oblivion 20th Anniversary (Wr20)";
    case ChronicleGame.Demon20th:
      return "Demon: The Fallen (D20)";
    case ChronicleGame.Cod:
      return "Chronicles of Darkness (CofD / VtR)";
    case GameEdition.Fifth:
      return "5th Edition (V5 / W5 / H5)";
    case GameEdition.Twentieth:
      return "20th Anniversary (V20 / W20 / M20)";
    default:
      return gameOrEdition;
  }
}

/**
 * Props for `ChronicleSummaryComponent`.
 */
export interface ChronicleSummaryProps {
  /** The active chronicle record */
  activeChronicle: ChronicleData;
  /** Number of chronicles linked to this guild */
  linkedChroniclesCount: number;
  /** Number of storyteller users assigned to this chronicle */
  storytellerUsersCount: number;
}

/**
 * Renders the markdown summary text block for a chronicle's settings dashboard.
 *
 * @param props - Chronicle summary configuration
 * @returns `TextDisplayBuilder` UI node
 */
export const ChronicleSummaryComponent: UIComponent<ChronicleSummaryProps> = ({
  activeChronicle,
  linkedChroniclesCount,
  storytellerUsersCount,
}) => {
  const editionText = formatGameEditionLabel(activeChronicle.defaultGame);
  const stRolesCount = activeChronicle.storytellerRoleIds.length;

  return TextBlockComponent({
    content:
      `# 📖 Chronicle Settings — ${activeChronicle.name}\n\n` +
      `**Default Game System:** \`${editionText}\`\n` +
      `**Storyteller Roles:** ${stRolesCount} assigned\n` +
      `**Storyteller Users:** ${storytellerUsersCount} assigned\n` +
      `**Total Server Chronicles:** ${linkedChroniclesCount}\n`,
  });
};
