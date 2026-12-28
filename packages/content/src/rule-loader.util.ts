/**
 * Strict YAML 1.2 + Zod + AST rule loader for atomic `.mdx` files under
 * `packages/content/data/rules/`.
 *
 * Re-exports graph validation helpers from `rule-graph.util.ts` so callers
 * can import the complete 4-gate loader API from one module.
 *
 * @packageDocumentation
 */

import { existsSync, readdirSync, readFileSync } from "fs";
import { basename, dirname, join } from "path";
import { fileURLToPath } from "url";
import { RealmError, RuleDefinitionDataSchema } from "@realm/common";
import type { RuleSlug } from "@realm/common";
import { parse as parseYaml } from "yaml";
import { validateMdxAst } from "./mdx-ast.util";
import { collectRelatedRuleSlugs, validateRuleGraph } from "./rule-graph.util";
import type { ParsedRuleFile } from "./rule-graph.util";

export { collectRelatedRuleSlugs, validateRuleGraph };
export type { ParsedRuleFile };

/** Kebab-case pattern enforced on all rule `.mdx` filenames (sans `.mdx`). */
const KEBAB_CASE_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Resolves the absolute directory path containing atomic rule MDX files.
 *
 * @param customDir - Optional override directory path (useful in tests)
 * @returns Absolute path to `packages/content/data/rules`
 */
export function resolveRulesDir(customDir?: string): string {
  if (customDir) return customDir;

  const currentDir = dirname(fileURLToPath(import.meta.url));
  const candidateFromSrc = join(currentDir, "../data/rules");
  if (existsSync(candidateFromSrc)) {
    return candidateFromSrc;
  }
  return join(currentDir, "../../data/rules");
}

/**
 * Parses YAML frontmatter using strict YAML 1.2 core schema rules.
 * Rejects duplicate keys, unquoted `@`/`-@` tokens, and YAML 1.1 coercions.
 *
 * @param mdxContent - Raw MDX file contents
 * @param sourceName - Identifier or filename for diagnostic error messages
 * @returns Parsed plain YAML object
 * @throws {RealmError} If frontmatter is missing, malformed, or not an object
 */
export function parseStrictYamlFrontmatter(
  mdxContent: string,
  sourceName = "unknown.mdx"
): Record<string, unknown> {
  const normalized = mdxContent.replace(/\r\n/g, "\n");
  const match = normalized.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
  if (!match || !match[1]) {
    throw new RealmError(
      `Rule MDX file is missing valid YAML frontmatter: ${sourceName}`,
      { fields: { file: sourceName } }
    );
  }

  let parsed: unknown;
  try {
    parsed = parseYaml(match[1], {
      schema: "core",
      strict: true,
      uniqueKeys: true,
    });
  } catch (error) {
    throw new RealmError(`Strict YAML 1.2 parse failed in ${sourceName}`, {
      fields: {
        file: sourceName,
        error: error instanceof Error ? error.message : String(error),
      },
    });
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new RealmError(
      `Rule MDX frontmatter must be a YAML mapping object in ${sourceName}`,
      { fields: { file: sourceName } }
    );
  }

  return parsed as Record<string, unknown>;
}

/**
 * Verifies strict file ↔ slug correspondence for a rule file path on disk.
 */
function assertFileSlugInvariant(filePath: string, slug: RuleSlug): void {
  const fileName = basename(filePath);
  if (!fileName.endsWith(".mdx")) {
    throw new RealmError(`Rule file must use '.mdx' extension: ${filePath}`, {
      fields: { file: filePath, slug },
    });
  }

  const stem = fileName.slice(0, -4);
  if (!KEBAB_CASE_REGEX.test(stem)) {
    throw new RealmError(
      `Rule filename must be lowercase kebab-case: '${fileName}'`,
      { fields: { file: filePath, slug } }
    );
  }

  const segments = slug.split(":");
  const expectedStem = segments[segments.length - 1];
  if (stem !== expectedStem) {
    throw new RealmError(
      `Rule file/slug mismatch: '${fileName}' does not match slug '${slug}' (expected stem '${expectedStem}')`,
      { fields: { file: filePath, slug, fileStem: stem, expectedStem } }
    );
  }

  if (segments.length === 4) {
    const parentDir = basename(dirname(filePath));
    const expectedParent = segments[2];
    if (parentDir !== expectedParent) {
      throw new RealmError(
        `Rule parent directory/slug mismatch: '${parentDir}/' does not match 3rd segment of '${slug}' (expected '${expectedParent}/')`,
        { fields: { file: filePath, slug, parentDir, expectedParent } }
      );
    }
  }
}

/**
 * Parses and validates a single atomic rule `.mdx` document (Gates 1, 2, and 3).
 *
 * @param mdxContent - Raw `.mdx` string contents
 * @param sourceName - Source file path or identifier used in error messages
 * @param options - Optional validation controls
 * @returns Validated `ParsedRuleFile` containing strict DTO, raw body, and `<RuleLink>` refs
 * @throws {RealmError} If YAML 1.2 parsing, Zod validation, AST validation, or file↔slug checks fail
 */
export function parseRuleMdx(
  mdxContent: string,
  sourceName = "unknown.mdx",
  options: { checkFileSlug?: boolean } = {}
): ParsedRuleFile {
  const rawFrontmatter = parseStrictYamlFrontmatter(mdxContent, sourceName);
  const parsed = RuleDefinitionDataSchema.safeParse(rawFrontmatter);
  if (!parsed.success) {
    throw new RealmError(`Invalid rule frontmatter schema in ${sourceName}`, {
      fields: {
        file: sourceName,
        error: parsed.error.message,
      },
    });
  }

  const definition = parsed.data;
  if (options.checkFileSlug) {
    assertFileSlugInvariant(sourceName, definition.slug);
  }

  const astResult = validateMdxAst(mdxContent, definition, sourceName);

  return {
    filePath: sourceName,
    definition,
    rawBody: astResult.body,
    ruleLinks: astResult.ruleLinks,
  };
}

/**
 * Recursively collects all rule `.mdx` files beneath `dir`, rejecting non-`.mdx` files.
 */
function collectRuleFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];

  const files: string[] = [];
  const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectRuleFiles(fullPath));
    } else if (entry.isFile()) {
      if (!entry.name.endsWith(".mdx")) {
        throw new RealmError(
          `Unexpected non-.mdx file in rules directory: ${fullPath}`,
          { fields: { file: fullPath } }
        );
      }
      files.push(fullPath);
    }
  }
  return files;
}

/**
 * Recursively loads, parses, and validates all atomic rule `.mdx` files under
 * `data/rules/` (or `customDir`), enforcing all 4 build-time validation gates.
 *
 * @param customDir - Optional override rules directory for testing
 * @returns Map keyed by canonical `RuleSlug` to validated `ParsedRuleFile`
 * @throws {RealmError} If any file fails parsing, schema, AST, uniqueness, or graph validation
 */
export function loadAllRules(
  customDir?: string
): Map<RuleSlug, ParsedRuleFile> {
  const dir = resolveRulesDir(customDir);
  const files = collectRuleFiles(dir);
  const parsed: ParsedRuleFile[] = files.map((filePath) => {
    const raw = readFileSync(filePath, "utf-8");
    return parseRuleMdx(raw, filePath, { checkFileSlug: true });
  });

  validateRuleGraph(parsed);

  const index = new Map<RuleSlug, ParsedRuleFile>();
  for (const entry of parsed) {
    index.set(entry.definition.slug, entry);
  }
  return index;
}

/**
 * Loads and retrieves a single validated rule entry by canonical slug.
 *
 * @param slug - Canonical lowercase colon-separated rule slug
 * @param customDir - Optional override rules directory for testing
 * @returns The matching `ParsedRuleFile`, or `null` if not present
 */
export function getRuleBySlug(
  slug: RuleSlug,
  customDir?: string
): ParsedRuleFile | null {
  return loadAllRules(customDir).get(slug) ?? null;
}
