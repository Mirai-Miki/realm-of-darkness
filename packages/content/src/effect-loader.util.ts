/**
 * Official static content effect loader parsing YAML frontmatter `effects:` arrays
 * (or single `effect:` objects) from `collections/mechanics/` MDX/MD files.
 *
 * Keeps documentation and executable mechanics in a single source of truth.
 *
 * @packageDocumentation
 */

import { existsSync, readdirSync, readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { EffectDefinitionDataSchema, RealmError } from "@realm/common";
import type { EffectDefinitionData } from "@realm/common";
import { extractMdxFrontmatter } from "./command-loader.util";

/**
 * Resolves the absolute directory path containing official mechanics MDX collections.
 */
function resolveMechanicsDir(customDir?: string): string {
  if (customDir) {
    return customDir;
  }

  const currentDir = dirname(fileURLToPath(import.meta.url));
  const candidateFromSrc = join(currentDir, "../collections/mechanics");
  if (existsSync(candidateFromSrc)) {
    return candidateFromSrc;
  }

  return join(currentDir, "../../collections/mechanics");
}

/**
 * Recursively collects all `.mdx` and `.md` file paths beneath `dir`.
 */
function collectMarkdownFiles(dir: string): string[] {
  if (!existsSync(dir)) {
    return [];
  }

  const files: string[] = [];
  const entries = readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectMarkdownFiles(fullPath));
    } else if (
      entry.isFile() &&
      (entry.name.endsWith(".mdx") || entry.name.endsWith(".md"))
    ) {
      files.push(fullPath);
    }
  }
  return files;
}

/**
 * Extracts and validates any `effects:` array or single `effect:` object from
 * raw MDX/MD frontmatter. Files without frontmatter or without effect blocks return `[]`.
 *
 * @param mdxContent - Raw MDX/MD file contents
 * @param sourceName - Filename or path used for diagnostic errors
 * @returns Validated `EffectDefinitionData` list declared in the document
 * @throws {RealmError} If an `effects` or `effect` block exists but fails schema validation
 */
export function parseEffectsFromMdx(
  mdxContent: string,
  sourceName = "unknown.mdx"
): EffectDefinitionData[] {
  const normalized = mdxContent.replace(/\r\n/g, "\n");
  // Many reference `.md` files (e.g. clan lore) do not carry YAML frontmatter yet; skip them cleanly.
  if (!/^---\n[\s\S]*?\n---/.test(normalized)) {
    return [];
  }

  const frontmatter = extractMdxFrontmatter(normalized);
  const rawList: unknown[] = [];

  if (Array.isArray(frontmatter.effects)) {
    const effectsList: unknown[] = frontmatter.effects;
    rawList.push(...effectsList);
  } else if (frontmatter.effects !== undefined) {
    throw new RealmError(
      `Invalid 'effects' frontmatter in ${sourceName}: expected an array`,
      {
        fields: { file: sourceName },
      }
    );
  }

  if (frontmatter.effect !== undefined) {
    rawList.push(frontmatter.effect);
  }

  return rawList.map((raw, idx) => {
    const parsed = EffectDefinitionDataSchema.safeParse(raw);
    if (!parsed.success) {
      throw new RealmError(
        `Invalid effect definition #${idx + 1} in ${sourceName}`,
        {
          fields: {
            file: sourceName,
            error: parsed.error.message,
          },
        }
      );
    }
    return parsed.data;
  });
}

/**
 * Recursively scans `collections/mechanics/` and loads every official
 * `EffectDefinitionData` indexed by canonical `slug`.
 *
 * @param customDir - Optional override directory path (useful in tests)
 * @returns Immutable map of `slug -> EffectDefinitionData`
 * @throws {RealmError} If duplicate slugs or invalid schemas are detected
 */
export function loadAllStaticEffects(
  customDir?: string
): Map<string, EffectDefinitionData> {
  const dir = resolveMechanicsDir(customDir);
  const files = collectMarkdownFiles(dir);
  const index = new Map<string, EffectDefinitionData>();

  for (const filePath of files) {
    const raw = readFileSync(filePath, "utf-8");
    const defs = parseEffectsFromMdx(raw, filePath);
    for (const def of defs) {
      if (index.has(def.slug)) {
        throw new RealmError(`Duplicate static effect slug '${def.slug}'`, {
          fields: { slug: def.slug, file: filePath },
        });
      }
      index.set(def.slug, def);
    }
  }

  return index;
}
