import { existsSync, readdirSync, readFileSync } from "fs";
import { dirname, join, relative } from "path";
import { fileURLToPath } from "url";

const TEST_DIR = dirname(fileURLToPath(import.meta.url));
const CONTENT_ROOT = join(TEST_DIR, "..");
const RULES_DIR = join(CONTENT_ROOT, "data", "rules");
const LEGACY_COLLECTIONS_DIR = join(CONTENT_ROOT, "collections");

/** Lowercase kebab-case filename stem pattern (without `.mdx`). */
const KEBAB_CASE_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Patterns prohibited inside individual rule `.mdx` files. */
const DARK_PACK_PATTERNS = [
  /dark\s+pack/i,
  /portions\s+of\s+the\s+materials\s+are\s+the\s+copyrights/i,
  /trademarks?\s+of\s+paradox\s+interactive/i,
  /white\s+wolf\s+entertainment/i,
];

/**
 * Recursively collects all file paths under a directory in deterministic order.
 */
function walkFiles(dir: string): string[] {
  const results: string[] = [];
  const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name)
  );
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(fullPath));
    } else if (entry.isFile()) {
      results.push(fullPath);
    }
  }
  return results;
}

/**
 * Splits a normalized MDX document into its raw YAML frontmatter and body text.
 */
function splitFrontmatter(content: string): {
  frontmatter: string;
  body: string;
} {
  const normalized = content.replace(/\r\n/g, "\n");
  const match = normalized.match(/^---\n([\s\S]*?)\n---(?:\n([\s\S]*))?$/);
  if (!match) {
    return { frontmatter: "", body: normalized };
  }
  return { frontmatter: match[1] ?? "", body: match[2] ?? "" };
}

/**
 * Strips fenced code blocks so literal examples do not trigger line checks.
 */
function stripFencedCodeBlocks(markdown: string): string {
  return markdown.replace(/```[\s\S]*?```/g, "");
}

describe("Rule Content Hygiene (@realm/content)", () => {
  const allFiles = existsSync(RULES_DIR) ? walkFiles(RULES_DIR) : [];

  it("removes legacy collections/ directory completely", () => {
    expect(existsSync(LEGACY_COLLECTIONS_DIR)).toBe(false);
  });

  it("contains only lowercase kebab-case .mdx files under data/rules/", () => {
    expect(allFiles.length).toBeGreaterThan(0);

    for (const filePath of allFiles) {
      const rel = relative(RULES_DIR, filePath);
      expect({ file: rel, endsWithMdx: filePath.endsWith(".mdx") }).toEqual({
        file: rel,
        endsWithMdx: true,
      });

      const fileName = rel.split(/[\\/]/).pop() ?? "";
      const stem = fileName.slice(0, -4);
      expect({ file: rel, kebabCase: KEBAB_CASE_REGEX.test(stem) }).toEqual({
        file: rel,
        kebabCase: true,
      });
    }
  });

  it("enforces zero H1 headings, zero import/export, zero sidebar frontmatter, and zero Dark Pack notices", () => {
    for (const filePath of allFiles) {
      const rel = relative(RULES_DIR, filePath);
      const raw = readFileSync(filePath, "utf-8");
      const { frontmatter, body } = splitFrontmatter(raw);
      const bodyWithoutFences = stripFencedCodeBlocks(body);

      // Reject Starlight/Astro `sidebar:` frontmatter keys.
      expect({
        file: rel,
        hasSidebar: /^\s*sidebar\s*:/m.test(frontmatter),
      }).toEqual({
        file: rel,
        hasSidebar: false,
      });

      // Reject `#` H1 headings in MDX bodies.
      expect({
        file: rel,
        hasH1: /^#(?!#)\s+/m.test(bodyWithoutFences),
      }).toEqual({
        file: rel,
        hasH1: false,
      });

      // Reject ESM `import` / `export` statements inside MDX bodies.
      expect({
        file: rel,
        hasEsm: /^(?:import|export)\s+/m.test(bodyWithoutFences),
      }).toEqual({
        file: rel,
        hasEsm: false,
      });

      // Website-only attribution rule: no Dark Pack badges or disclaimers in rule MDX.
      for (const pattern of DARK_PACK_PATTERNS) {
        expect({
          file: rel,
          pattern: pattern.source,
          matched: pattern.test(raw),
        }).toEqual({
          file: rel,
          pattern: pattern.source,
          matched: false,
        });
      }
    }
  });
});
