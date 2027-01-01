# `@realm/content` — Package-Local Agent Rules

These rules apply to **every AI agent and contributor** working anywhere inside `packages/content/` and supplement the root [AGENTS.md](../../AGENTS.md).

---

## Rule 1 — Strict Framework & Package Isolation

1. **`packages/content` MUST NEVER know Astro or Starlight exists.**
   - Zero `sidebar:` frontmatter keys.
   - Zero Starlight `index.mdx` landing/hub pages inside `data/`.
   - Zero `import` or `export` statements inside `.mdx` files.
   - Zero app-specific routing, layout, or UI component coupling.
2. **`@realm/common` MUST NEVER know `@realm/content` exists.**
   - Domain rule schemas live in their true `@realm/common` domain folders (e.g., `packages/common/src/character/5th-edition/v5/`, `packages/common/src/dice/`, and source-agnostic ports under `packages/common/src/rules/`). Never create a `packages/common/src/content/` silo.
   - Always reuse existing canonical enums and schemas: `GameEdition`, `Splat`, `V5ResonanceType`, `V5TemperamentType`, `Compulsion`, `ClanCompulsion`, `EffectDefinitionDataSchema`, and `EffectAttachmentDataSchema`. Zero duplication.
3. **Never import `@realm/core`, `@realm/database`, `@realm/repositories`, or `apps/*` inside `@realm/content`.**

---

## Rule 2 — Oracle-First Grounding & Strict Edition Isolation

1. **Always query `wod-sourcebook-oracle` before authoring or verifying any rule.**
   - Use `oracle_search`, `oracle_read_section`, `oracle_read_pages`, `oracle_lookup_tables`, or `oracle_render_page`.
   - Always pass explicit `edition` (`"5th"` | `"20th"` | `"cod"`) and `system` (e.g., `"v5"`, `"w5"`, `"h5"`, `"v20"`).
   - Never guess dice pools, Rouse Check counts, Amalgam levels, prerequisites, costs, durations, or page numbers from memory.
2. **Errata verification is mandatory.**
   - Run `oracle_check_errata` for every topic before authoring.
   - Whenever a response includes an `[ERRATA ALERT]` banner, read the cited errata or Companion/Players Guide page immediately and author the **updated** rule — never pre-errata 2018 mechanics.
3. **Cite printed book page numbers only.**
   - Record exact **printed** page numbers (never raw PDF indices) in `sources[]`, and document notable revisions in `errata[]`.

---

## Rule 3 — Copyright, Dark Pack & Mechanics-First Editorial Standards

1. **Dark Pack Compliance.**
   - Realm of Darkness is a free, non-commercial community project (voluntary donations/Patreon only, no paywalls) operating under Paradox Interactive's **Dark Pack Agreement**.
2. **Website-Only Attribution (CRITICAL).**
   - **NEVER** put Dark Pack badges, logos, or legal disclaimers inside individual `.mdx` files.
   - Attribution lives **strictly on the website/app shell** (e.g., `apps/codex` site footer and web application footer).
3. **Original Words Only.**
   - Write all prose descriptions and explanations freshly in concise, neutral, present-tense reference style.
   - Accurate mechanical keywords and short rule phrases (e.g., _"One Rouse Check"_, _"Bane Severity"_, _"Superficial damage"_, _"Aggravated damage"_, _"Hunger Frenzy"_, _"Bestial Failure"_, _"Messy Critical"_) are permitted.
   - Verbatim copied paragraphs, flavor vignettes, in-character quotes, and long lore histories are **strictly prohibited**.
4. **Concise Lore Budgets.**
   - Parent entities (Clans, Disciplines, Tribes, Auspices, Creeds): maximum **1–2 short paragraphs (~80–150 words)** focusing on tabletop identity and play role.
   - Atomic leaves (Powers, Banes, Compulsions, Merits, Flaws, Backgrounds, Rituals, Ceremonies, Formulae, Loresheet Tiers): **1–2 sentence Overview** + concise, bulleted mechanical **System**.
5. **Originality Audit Gate.**
   - Once Phase 2 implements `scripts/audit-originality.ts`, run `pnpm --filter @realm/content audit:originality` locally on every wave. It flags any ≥12-word verbatim overlap with cited Oracle pages and verifies every cited `(book, page)` exists in `.cache/oracle/db/<edition>.db`.

---

## Rule 4 — 100% Uniform Atomic Modularity & Slug Discipline

1. **One atomic `.mdx` file per independently usable, attachable, or hoverable mechanic.**
   - Parent entities reference child slugs; they **never** duplicate child rules or prose text.
   - This applies uniformly across every game system:
     - Clans → reference atomic Banes, Compulsion, and Disciplines.
     - Disciplines → referenced by atomic Powers (`powers/<discipline>/<power>.mdx`).
     - Loresheets → reference atomic Loresheet Tiers (`loresheet-tiers/<loresheet>/tier-1.mdx`..`tier-5.mdx`).
     - Edges → referenced by atomic Perks (`perks/<edge>/<perk>.mdx`).
   - **Background Merits & Flaws (single storage, dual surfacing):** Store Background Merits and Flaws **once** atomically under `merits/` and `flaws/` (zero duplication under `backgrounds/`). Consumer apps surface them **both** grouped alongside their parent Background under `Backgrounds` **and** at the bottom of `Merits` / `Flaws` index pages and dropdowns.
2. **Edition-shared Core Traits belong under `shared/` (never duplicated per game).**
   - Core traits shared across an edition's game lines live under `packages/content/data/rules/<edition>/shared/` with `<edition>:` slugs (e.g., 5th Edition's **9 Attributes** `5th:attribute:*` and **27 Skills** `5th:skill:*` are shared across V5, W5, and H5 — **never** `v5:attribute:*` or `v5:skill:*`).
   - Structured `ratings[]` arrays live in frontmatter so character sheets and web/Discord popovers can display rating tiers cleanly.
3. **Canonical directory layout:** `packages/content/data/rules/<edition>/<game>/<entity-type>/` (and `.../shared/<entity-type>/` for edition-shared core traits).
   - Use `.mdx` exclusively (no `.md`, no extensionless files).
   - Use strict lowercase `kebab-case` filenames (no `snake_case`, no typos, no spaces).
4. **Canonical slug grammar (ZERO URLs in `@realm/content`):**
   - `@realm/content` contains **zero hardcoded URLs or app paths** — canonical slugs only (`<RuleLink>` emits `[Label](rule:<slug>)`).
   - **2-segment category overview:** `<game>:<category>` or `<edition>:<category>` (e.g., `v5:clans`, `v5:disciplines`, `v5:predator-types`, `v5:advantages-and-flaws`, `v5:loresheets`, `v5:coterie`, `5th:attributes`, `5th:skills`) for rule-bearing overviews so API, Discord, Web, and Codex share one SSOT without redundant `:rule:` segments.
   - **3-segment edition-shared core trait:** `<edition>:<entity>:<kebab-name>` (e.g., `5th:attribute:dexterity`, `5th:skill:animal-ken`).
   - **3-segment top-level entity:** `<game>:<entity>:<kebab-name>` (e.g., `v5:clan:toreador`, `v5:bane:aesthetic-fixation`, `v5:loresheet:descendant-of-helena`).
   - **4-segment parent-scoped atomic leaf:** `<game>:<entity>:<parent-kebab>:<kebab-name>` (e.g., `v5:power:celerity:fleetness`, `v5:loresheet-tier:descendant-of-helena:tier-1`).
5. **Strict File ↔ Slug Correspondence.**
   - The `.mdx` filename (minus `.mdx`) MUST equal the final `:` segment of `slug` (e.g., `v5:clans` → `data/rules/5th/v5/clans.mdx`, `5th:attributes` → `data/rules/5th/shared/attributes.mdx`).
   - For 4-segment parent-scoped leaves, the parent folder name MUST equal the third `:` segment of `slug`.
6. **Unified Bloodlines inside Loresheets (V5 baseline):**
   - Bloodlines are specialized Loresheets unified inside `v5:loresheets` — never a separate Bloodlines page or `v5:background:bloodline` / `v5:background:loresheet` entry. `RuleKind.V5Background` holds strictly the **12 true Backgrounds**.

---

## Rule 5 — Strict Frontmatter Type Safety, YAML 1.2 & DRY Placeholders

1. **Strict YAML 1.2 parsing (`schema: "core"`, `strict: true`).**
   - Always quote YAML strings starting with `@`, `-@`, `*`, or containing `: `.
   - Never allow duplicate YAML keys or implicit YAML 1.1 booleans/numbers.
2. **Strict Zod `z.strictObject(...)` compliance.**
   - Every frontmatter key, primitive type, integer bound, enum value, and nested object must match its canonical `@realm/common` schema exactly.
   - Zero unknown or typoed keys. Putting a string where a number is expected (e.g., `level: "two"`) MUST fail the build.
3. **Body-first mechanics & dynamic frontmatter placeholders (DRY prose, NO stat boxes or `Related Entries` grids).**
   - Consumer pages **must not** render frontmatter stat boxes (`rod-meta-grid`), raw tag pills (`rod-tag-row`), or `Related Entries` footer card grids.
   - Every reader-facing mechanical fact — associated clans on Disciplines, dot ratings/repeatability on Merits/Flaws/Backgrounds, cost/duration/level/discipline/amalgam/prerequisites/ingredients on Powers/Rituals/Ceremonies/Formulae, hunting pool/grants/deltas on Predator Types, classification/nicknames on Clans, structured ratings on Attributes/Skills — **MUST** appear inside the `.mdx` body using `{frontmatter.<dot.path>}` and `<RuleLink />`.
   - Never hardcode mechanical values in Markdown prose when they live in frontmatter.
   - Reference frontmatter values dynamically via `{frontmatter.<dot.path>}` and the 6 whitelisted pure tags ONLY:
     - `<Plural>`
     - `<CostDisplay>`
     - `<DicePool>`
     - `<RuleLink>` (supports optional `label` attribute: `<RuleLink slug="..." label="..." />`)
     - `<SourceList>`
     - `<Callout>`
   - Zero `import`/`export` statements, zero arbitrary JS expressions, zero raw HTML, and zero `eval()`.
4. **Smart `<RuleLink />` hyperlink contract.**
   - **Consumer-agnostic URI emission:** `renderMdxToMarkdown` supports `linkFormat: "rule-uri"` (emits `[Label](rule:<slug>)`, used by `StaticRuleDefinitionProvider` so Codex/Web resolve `rule:` URIs to real links) and `linkFormat: "bold"` (default fallback rendering `**Label**` for plaintext/Discord consumers).
   - **Density rule:** Link the **first mention** when a rule is repeated closely; **re-link** after a long gap or in a later section/paragraph. Never wrap `<RuleLink />` in backticks or bold markers (`**...**`), never self-link, and never link headings or `## Sources`.
   - **No `Related Entries` footers:** Link related rules inline in prose via `<RuleLink slug="..." label="..." />` (or inline child entries directly on parent pages).
5. **Heading discipline & `## Sources` always last.**
   - Zero `# Title` H1 headings in `.mdx` bodies. Bodies begin at `##` (e.g., `## Overview`, `## System`, `## Sources`). Consumers control page `<h1>` titles and any heading-level shifting when inlining child entries.
   - **`## Sources` MUST ALWAYS be the last header/section** in every `.mdx` rule file and every consumer hub, index, or entity page (e.g., split trailing `## Sources` below rendered card grids or accordion lists so citations never appear mid-page).

---

## Rule 6 — Effect System Authoring (Embedded Only — NO Standalone `effects/` Pages)

1. Follow [.agents/skills/effect-system/SKILL.md](../../.agents/skills/effect-system/SKILL.md) whenever authoring `effects[]` or `effectAttachments[]` (`bound`, `on_activate`, `on_trigger`).
2. **NO standalone `effects/` directories and NO `RuleKind.RuleEffect`:** Effects are machine-readable sheet/dice definitions embedded **exclusively** inside the `effects[]` frontmatter of their owning mechanic or rule `.mdx` file (e.g., `v5:effect:blood-surge` & `v5:effect:blush-of-life` in `rules/gifts-of-the-blood.mdx`, `v5:effect:frenzy-active` in `rules/frenzy.mdx`, `v5:effect:intense-temperament` in `rules/resonance.mdx`). Never create standalone `/effects/` pages or `.mdx` files solely for an effect definition.
3. Attach executable effects **only** where mechanics genuinely alter character stats, trackers, dice rolls, rule flags, tags, or specialties. Do not fabricate speculative or broken modifiers for purely narrative effects.
4. Use globally unique effect slugs following `<game>:<category>:<kebab-name>` (or `<parent-rule-slug>:active` for power-scoped effects).

---

## Rule 7 — Planning, Swarm Discipline & Mandatory Verification Gate

1. **No bulk authoring without frozen plans and schemas.**
   - Before spawning content Swarm workers for any system, confirm its Level 1 Sub-Plan (`plans/<system>/PLAN.md`), Level 2 Checklist (`plans/<system>/TASKS.md`), frozen slug manifest, and `@realm/common` schemas are complete and unit-tested.
2. **Strict disjoint ownership for Swarm workers.**
   - Edit **only** your assigned directory/slug slice. Never modify sibling folders, frozen schemas, shared configs, or other workers' files.
3. **Mandatory verification before handoff:**
   ```powershell
   pnpm format
   pnpm lint
   pnpm --filter @realm/content build
   pnpm --filter @realm/content test
   # Once Phase 2 implements the auditor:
   pnpm --filter @realm/content audit:originality
   ```
   Report any failing test, schema mismatch, missing Oracle citation, or errata conflict immediately instead of bypassing checks.

---

## Further Reading

- Architecture & Canonical Examples: [docs/CONTENT_ARCHITECTURE.md](./docs/CONTENT_ARCHITECTURE.md)
- Level 0 Master Roadmap: [plans/MASTER_PLAN.md](./plans/MASTER_PLAN.md)
- Level 1/2 Sub-Plan Template: [plans/TEMPLATE_SUBPLAN.md](./plans/TEMPLATE_SUBPLAN.md)
- V5 Pilot Sub-Plan & Tasks: [plans/v5/PLAN.md](./plans/v5/PLAN.md) | [plans/v5/TASKS.md](./plans/v5/TASKS.md)
