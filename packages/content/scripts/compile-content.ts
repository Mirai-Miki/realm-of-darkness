/**
 * Build-time content compiler executing all 4 strict validation gates on
 * `packages/content/data/rules/` and emitting sharded, pre-interpolated JSON
 * bundles under `dist/generated/`:
 * - `5th.json`
 * - `20th.json`
 * - `cod.json`
 * - `effects.json`
 * - `search-index.json`
 *
 * Exits with a non-zero status code immediately on any validation failure.
 */

import { mkdirSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { GameEdition, RuleOriginKind } from "@realm/common";
import type {
  EffectDefinitionData,
  RuleCatalogSummary,
  RuleSlug,
} from "@realm/common";
import { renderMdxToMarkdown } from "../src/mdx-ast.util";
import { collectRelatedRuleSlugs, loadAllRules } from "../src/rule-loader.util";
import type { CompiledRuleRecord } from "../src/static-rule.provider";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const packageRoot = join(scriptDir, "..");
const outDir = join(packageRoot, "dist/generated");

function main(): void {
  const rules = loadAllRules();
  const resolveRuleName = (slug: RuleSlug): string | undefined =>
    rules.get(slug)?.definition.name;

  const byEdition: Record<GameEdition, CompiledRuleRecord[]> = {
    [GameEdition.Fifth]: [],
    [GameEdition.Twentieth]: [],
    [GameEdition.Cod]: [],
  };
  const effects: EffectDefinitionData[] = [];
  const searchIndex: RuleCatalogSummary[] = [];

  for (const [, parsed] of rules.entries()) {
    const bodyMarkdown = renderMdxToMarkdown(
      parsed.rawBody,
      parsed.definition,
      parsed.filePath,
      { resolveRuleName, linkFormat: "rule-uri" }
    );

    const record: CompiledRuleRecord = {
      definition: parsed.definition,
      bodyMarkdown,
      relatedSlugs: collectRelatedRuleSlugs(parsed),
    };

    byEdition[parsed.definition.edition].push(record);
    effects.push(...parsed.definition.effects);
    searchIndex.push({
      slug: parsed.definition.slug,
      kind: parsed.definition.kind,
      origin: RuleOriginKind.Official,
      name: parsed.definition.name,
      summary: parsed.definition.summary,
      edition: parsed.definition.edition,
      splats: parsed.definition.splats,
      tags: parsed.definition.tags,
      sources: parsed.definition.sources,
    });
  }

  mkdirSync(outDir, { recursive: true });

  for (const edition of [
    GameEdition.Fifth,
    GameEdition.Twentieth,
    GameEdition.Cod,
  ]) {
    writeFileSync(
      join(outDir, `${edition}.json`),
      JSON.stringify(byEdition[edition], null, 2),
      "utf-8"
    );
  }

  writeFileSync(
    join(outDir, "effects.json"),
    JSON.stringify(effects, null, 2),
    "utf-8"
  );
  writeFileSync(
    join(outDir, "search-index.json"),
    JSON.stringify(searchIndex, null, 2),
    "utf-8"
  );

  // eslint-disable-next-line no-console
  console.log(
    `[compile-content] Compiled ${rules.size} rules (5th: ${byEdition[GameEdition.Fifth].length}, 20th: ${byEdition[GameEdition.Twentieth].length}, cod: ${byEdition[GameEdition.Cod].length}) and ${effects.length} effects -> dist/generated/`
  );
}

main();
