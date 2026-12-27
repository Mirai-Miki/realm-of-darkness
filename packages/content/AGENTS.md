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
2. **Canonical directory layout:** `packages/content/data/rules/<edition>/<game>/<entity-type>/`.
   - Use `.mdx` exclusively (no `.md`, no extensionless files).
   - Use strict lowercase `kebab-case` filenames (no `snake_case`, no typos, no spaces).
3. **Canonical slug grammar:**
   - Top-level entity: `<game>:<entity>:<kebab-name>` (e.g., `v5:clan:toreador`, `v5:bane:aesthetic-fixation`, `v5:loresheet:descendant-of-helena`).
   - Parent-scoped atomic leaf: `<game>:<entity>:<parent-kebab>:<kebab-name>` (e.g., `v5:power:celerity:fleetness`, `v5:loresheet-tier:descendant-of-helena:tier-1`).
4. **Strict File ↔ Slug Correspondence.**
   - The `.mdx` filename (minus `.mdx`) MUST equal the final `:` segment of `slug`.
   - For parent-scoped leaves, the parent folder name MUST equal the third `:` segment of `slug`.

---

## Rule 5 — Strict Frontmatter Type Safety, YAML 1.2 & DRY Placeholders

1. **Strict YAML 1.2 parsing (`schema: "core"`, `strict: true`).**
   - Always quote YAML strings starting with `@`, `-@`, `*`, or containing `: `.
   - Never allow duplicate YAML keys or implicit YAML 1.1 booleans/numbers.
2. **Strict Zod `z.strictObject(...)` compliance.**
   - Every frontmatter key, primitive type, integer bound, enum value, and nested object must match its canonical `@realm/common` schema exactly.
   - Zero unknown or typoed keys. Putting a string where a number is expected (e.g., `level: "two"`) MUST fail the build.
3. **Dynamic frontmatter placeholders (DRY prose).**
   - Never hardcode mechanical values in Markdown prose when they live in frontmatter.
   - Reference frontmatter values dynamically via `{frontmatter.<dot.path>}` and the 6 whitelisted pure tags ONLY:
     - `<Plural>`
     - `<CostDisplay>`
     - `<DicePool>`
     - `<RuleLink>`
     - `<SourceList>`
     - `<Callout>`
   - Zero `import`/`export` statements, zero arbitrary JS expressions, zero raw HTML, and zero `eval()`.
4. **Heading discipline.**
   - Zero `# Title` H1 headings in `.mdx` bodies. Bodies begin at `##` (e.g., `## Overview`, `## System`, `## Sources`). Consumers control page `<h1>` titles and any heading-level shifting when inlining child entries.

---

## Rule 6 — Effect System Authoring

1. Follow [.agents/skills/effect-system/SKILL.md](../../.agents/skills/effect-system/SKILL.md) whenever authoring `effects[]` or `effectAttachments[]` (`bound`, `on_activate`, `on_trigger`).
2. Attach executable effects **only** where mechanics genuinely alter character stats, trackers, dice rolls, rule flags, tags, or specialties. Do not fabricate speculative or broken modifiers for purely narrative effects.
3. Use globally unique effect slugs following `<game>:<category>:<kebab-name>` (or `<parent-rule-slug>:active` for power-scoped effects).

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
