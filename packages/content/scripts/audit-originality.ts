/**
 * Local copyright & citation auditor for `@realm/content`.
 *
 * Uses Node's built-in `node:sqlite` (`DatabaseSync`, Node >= 22.5) to read
 * `.cache/oracle/db/<edition>.db` (never `better-sqlite3`). Skips cleanly with
 * a notice if no local Oracle SQLite databases are present (e.g., cloud CI).
 *
 * Checks for every rule file under `packages/content/data/rules/`:
 * 1. Every cited `(book, page)` (and `pageEnd` when provided) exists in the
 *    matching edition's Oracle DB.
 * 2. Prose shares zero >=12 consecutive normalized words verbatim with cited
 *    sourcebook pages (excluding a small curated whitelist of mechanical phrases).
 */

import { existsSync } from "fs";
import { dirname, join } from "path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "url";
import type { GameEdition } from "@realm/common";
import { renderMdxToMarkdown } from "../src/mdx-ast.util";
import { loadAllRules } from "../src/rule-loader.util";

const NGRAM_SIZE = 12;

/**
 * Curated whitelist of unavoidable short mechanical phrasing patterns that may
 * legitimately match sourcebook tables or rule definitions verbatim.
 */
const ALLOWED_MECHANICAL_PHRASES = new Set<string>([
  "one rouse check",
  "two rouse checks",
  "superficial health damage",
  "aggravated health damage",
  "superficial willpower damage",
  "aggravated willpower damage",
  "add their bane severity",
  "subtract their bane severity",
]);

interface OracleBookRow {
  id: number;
  title: string;
  filename: string;
  system: string;
}

interface OraclePageRow {
  printed_page: number | null;
  pdf_page: number;
  content_md: string;
}

interface AuditIssue {
  file: string;
  slug: string;
  kind: "missing-citation" | "verbatim-overlap";
  detail: string;
}

const scriptDir = dirname(fileURLToPath(import.meta.url));
const packageRoot = join(scriptDir, "..");
const repoRoot = join(packageRoot, "../..");
const oracleDbDir = join(repoRoot, ".cache/oracle/db");

/**
 * Normalizes text into lowercase alphanumeric word tokens for n-gram comparison.
 */
function tokenizeNormalized(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[*_`>#|[\](){}.,;:!?"'“”‘’—–-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter((token) => token.length > 0);
}

/**
 * Normalizes a book title or filename for case/punctuation-insensitive matching.
 */
function normalizeBookKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/\.pdf$/i, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Builds the set of all 12-word normalized n-grams present in a page's text.
 */
function buildNgramSet(text: string): Set<string> {
  const tokens = tokenizeNormalized(text);
  const ngrams = new Set<string>();
  for (let i = 0; i <= tokens.length - NGRAM_SIZE; i++) {
    const phrase = tokens.slice(i, i + NGRAM_SIZE).join(" ");
    if (!ALLOWED_MECHANICAL_PHRASES.has(phrase)) {
      ngrams.add(phrase);
    }
  }
  return ngrams;
}

/**
 * Matches a citation book name to one or more Oracle books in the edition DB.
 * Uses exact normalized title/filename match first, falling back to substring
 * matching when multiple game lines exist inside one edition DB.
 */
function matchBooks(
  books: readonly OracleBookRow[],
  citedBook: string,
  splats: readonly string[]
): OracleBookRow[] {
  const key = normalizeBookKey(citedBook);
  const exact = books.filter(
    (b) =>
      normalizeBookKey(b.title) === key || normalizeBookKey(b.filename) === key
  );
  if (exact.length <= 1) {
    return exact;
  }

  // Prefer books matching the rule's splat prefix (e.g. vampire5th -> v5) when ambiguous.
  const splatSystems = new Set(
    splats.map((s) =>
      s.startsWith("vampire5")
        ? "v5"
        : s.startsWith("werewolf5")
          ? "w5"
          : s.startsWith("hunter5")
            ? "h5"
            : s.startsWith("vampire20")
              ? "v20"
              : ""
    )
  );
  const filtered = exact.filter((b) => splatSystems.has(b.system));
  return filtered.length > 0 ? filtered : exact;
}

function main(): void {
  const editions: GameEdition[] = ["5th", "20th", "cod"];
  const dbs = new Map<
    GameEdition,
    { db: DatabaseSync; books: OracleBookRow[] }
  >();

  for (const edition of editions) {
    const dbPath = join(oracleDbDir, `${edition}.db`);
    if (!existsSync(dbPath)) {
      continue;
    }
    const db = new DatabaseSync(dbPath, { readOnly: true });
    const books = db
      .prepare("SELECT id, title, filename, system FROM books")
      .all() as unknown as OracleBookRow[];
    dbs.set(edition, { db, books });
  }

  if (dbs.size === 0) {
    // eslint-disable-next-line no-console
    console.log(
      `[audit-originality] Skipping: no local Oracle DBs found under ${oracleDbDir}`
    );
    return;
  }

  const rules = loadAllRules();
  const resolveRuleName = (slug: string): string | undefined =>
    rules.get(slug)?.definition.name;

  const issues: AuditIssue[] = [];
  let checkedCitations = 0;

  for (const [, entry] of rules.entries()) {
    const { definition, filePath, rawBody } = entry;
    const dbEntry = dbs.get(definition.edition);
    if (!dbEntry) {
      continue;
    }

    const rendered = renderMdxToMarkdown(rawBody, definition, filePath, {
      resolveRuleName,
    });
    // Exclude the ## Sources section so book titles/citations never inflate overlap checks.
    const proseWithoutSources = rendered.replace(/\n##\s+Sources[\s\S]*$/i, "");
    const proseTokens = tokenizeNormalized(proseWithoutSources);

    const citedTexts: string[] = [];
    for (const source of definition.sources) {
      const matchedBooks = matchBooks(
        dbEntry.books,
        source.book,
        definition.splats
      );
      if (matchedBooks.length === 0) {
        issues.push({
          file: filePath,
          slug: definition.slug,
          kind: "missing-citation",
          detail: `Book '${source.book}' not found in ${definition.edition}.db`,
        });
        continue;
      }

      const startPage = source.page;
      const endPage = source.pageEnd ?? source.page;
      const pageStmt = dbEntry.db.prepare(
        "SELECT printed_page, pdf_page, content_md FROM pages WHERE book_id = ? AND printed_page BETWEEN ? AND ?"
      );

      for (let p = startPage; p <= endPage; p++) {
        checkedCitations++;
        let foundPage = false;
        for (const book of matchedBooks) {
          const rows = pageStmt.all(
            book.id,
            p,
            p
          ) as unknown as OraclePageRow[];
          if (rows.length > 0) {
            foundPage = true;
            for (const row of rows) {
              citedTexts.push(row.content_md);
            }
          }
        }
        if (!foundPage) {
          issues.push({
            file: filePath,
            slug: definition.slug,
            kind: "missing-citation",
            detail: `Printed page ${p} not found for '${source.book}' in ${definition.edition}.db`,
          });
        }
      }
    }

    if (proseTokens.length >= NGRAM_SIZE && citedTexts.length > 0) {
      const sourceNgrams = new Set<string>();
      for (const text of citedTexts) {
        for (const gram of buildNgramSet(text)) {
          sourceNgrams.add(gram);
        }
      }

      const reported = new Set<string>();
      for (let i = 0; i <= proseTokens.length - NGRAM_SIZE; i++) {
        const gram = proseTokens.slice(i, i + NGRAM_SIZE).join(" ");
        if (
          !ALLOWED_MECHANICAL_PHRASES.has(gram) &&
          sourceNgrams.has(gram) &&
          !reported.has(gram)
        ) {
          reported.add(gram);
          issues.push({
            file: filePath,
            slug: definition.slug,
            kind: "verbatim-overlap",
            detail: `${NGRAM_SIZE}-word overlap: "${gram}"`,
          });
        }
      }
    }
  }

  for (const { db } of dbs.values()) {
    db.close();
  }

  if (issues.length > 0) {
    console.error(`[audit-originality] Found ${issues.length} issue(s):`);
    for (const issue of issues) {
      console.error(`  - [${issue.kind}] ${issue.slug}: ${issue.detail}`);
    }
    process.exitCode = 1;
    return;
  }

  // eslint-disable-next-line no-console
  console.log(
    `[audit-originality] OK: ${rules.size} rules verified across ${checkedCitations} cited page(s), zero issues.`
  );
}

main();
