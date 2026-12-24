---
name: sourcebook-oracle
description: Search and retrieve official TTRPG rules, lore, and mechanics from sourcebook PDFs in notes/books/. Use this whenever implementing or verifying game systems, dice mechanics, traits, gifts, disciplines, clans, or auspices, ensuring strict edition isolation between 5th Edition (V5, W5, H5), 20th Anniversary (V20, W20, M20, C20, Wr20, DtF), and Chronicles of Darkness (CoD, VtR, WtF, MtA, CtL, HtV).
---

# Sourcebook Oracle (`@realm/oracle`)

The Sourcebook Oracle lives in `apps/oracle/` as a first-class, edition-isolated monorepo app backed by **IBM Docling (`TableFormerMode.ACCURATE`)**, **external-content SQLite FTS5 (Porter stemming)**, **`sqlite-vec` (`BAAI/bge-base-en-v1.5`)**, **`Xenova/ms-marco-MiniLM-L-6-v2`**, and automatic **system-scoped `[ERRATA ALERT]`** injection.

---

## Critical Edition Isolation Policy

Every query **must** specify `edition` (`"5th"`, `"20th"`, or `"cod"`). Each edition is physically stored in its own SQLite database (`.cache/oracle/db/<edition>.db`), making cross-edition contamination impossible while keeping shared lore across games **within the same edition** intact:

- **`5th` (`.cache/oracle/db/5th.db`)**: `v5`, `w5`, `h5` — d10 success pools (6–10), critical pairs of 10s (+2), Hunger/Rage/Desperation dice, Bestial failures, Messy criticals, Brutal outcomes, Rouse/Rage checks.
- **`20th` (`.cache/oracle/db/20th.db`)**: `v20`, `w20`, `m20`, `c20`, `wr20`, `dtf` — variable Target Number difficulty, 1s cancel successes, botches, Willpower for guaranteed successes.
- **`cod` (`.cache/oracle/db/cod.db`)**: `cod`, `vtr`, `wtf`, `mta`, `ctl`, `htv` — 8/9/10-again rolls, exceptional success at 5+.

Use:
- `system="v5"` when strictly isolating **game-specific mechanics** (e.g., Blood Potency, Rouse Checks).
- `prefer_system="v5"` when researching **shared intra-edition lore** (e.g., Second Inquisition across V5/W5/H5) so V5 ranks first without hiding W5/H5 context.

> [!CAUTION]
> **ALWAYS respect `[ERRATA ALERT]` banners.**
> Whenever a tool response includes an `[ERRATA ALERT]`, immediately call `oracle_check_errata` or `oracle_read_pages` on the cited errata/Companion page before implementing the rule. Never code pre-errata 2018 mechanics when an official update supersedes them.

---

## Preferred Workflow: MCP Server Tools

When the `sourcebook-oracle` MCP server is connected (auto-loaded by `.agents/plugins/sourcebook-oracle/`), prefer these typed tools:

| Tool | Purpose |
| :--- | :--- |
| `oracle_search` | Hybrid FTS5 + vector + cross-encoder reranked search with `edition` required, optional `system` / `prefer_system` / `mechanics_only` / `per_book`. |
| `oracle_sections` | Discover chapters and sections across books with true hierarchical printed page spans (`pp. start–end`). |
| `oracle_read_section` | Read a full contiguous section across page boundaries with pagination (`max_pages`, `page_offset`), `other_matches` disambiguation, and `[ERRATA ALERT]`. |
| `oracle_read_pages` | Read a specific printed page or page range (defaults to **printed** book numbering so `(see p. 301)` resolves directly). |
| `oracle_lookup_tables` | Retrieve intact TableFormer GitHub-Flavored Markdown tables (Blood Potency, Weapon Ratings, XP Costs, Forms) with optional `system`, `prefer_system`, and `mechanics_only`. |
| `oracle_check_errata` | Query official errata & rules-update links by `edition`, `system`, `query`, or `printed_page`. |
| `oracle_render_page` | Render any page to PNG inside `.cache/oracle/rendered/` for visual inspection via `read_file` when verifying charts, dot ratings, or diagrams. |
| `oracle_toc` | Inspect a book's hierarchical table of contents. |
| `oracle_catalog` | List indexed books, roles, page offsets, and table counts in an edition. |
| `oracle_stats` | Inspect index health, DB sizes, book counts, and coverage metrics across editions (`edition` optional). |

---

## CLI Fallback & Book Ingestion Commands

Run from the monorepo root via `pnpm`:

```powershell
# Hybrid search (shared 5th-edition lore, preferring V5)
pnpm oracle search "Second Inquisition" --edition 5th --prefer-system v5

# Strict mechanics lookup (V5 only, skip story modules)
pnpm oracle search "Rouse Check" --edition 5th --system v5 --mechanics-only

# Lookup intact Markdown tables
pnpm oracle tables "Blood Potency" --edition 5th --system v5

# Read full contiguous section
pnpm oracle read-section --edition 5th --system w5 --book "Corebook" --section "Rage Dice"

# Read by PRINTED page number
pnpm oracle page --edition 5th --system w5 --book "Corebook" --page 133

# Check official errata
pnpm oracle errata --edition 5th --system v5 --page 213

# Render PNG for visual ground-truth check via read_file
pnpm oracle render-page --edition 5th --system v5 --book "Core Book" --page 216

# Add newly dropped PDFs incrementally (Docling GPU extracts ONLY new/changed PDFs)
pnpm oracle:ingest --edition 5th

# Fast rebuild from cached Stage-1 JSON without re-running Docling
pnpm oracle:reindex --edition 5th

# View DB health & coverage metrics
pnpm oracle:stats
```

---

## Standard Citation Format (Printed Page Numbers)

Always cite **printed book page numbers** (never raw PDF indices) in JSDoc headers, tests, and docs:

```typescript
/**
 * Resolves a W5 Rage Check.
 *
 * Citation: [W5 Corebook, Chapter Five: Rules, p. 133]
 * - 1d10 rolled vs Difficulty 6.
 * - Failure (1-5) reduces Rage by 1.
 */
```
