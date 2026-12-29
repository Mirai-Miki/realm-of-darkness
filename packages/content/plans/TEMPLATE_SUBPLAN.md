# Level 1/2 Sub-Plan Template (`PLAN.md` & `TASKS.md`)

> Copy this blueprint whenever starting a new game line, edition, or supplement pack under `packages/content/plans/<system>/`. **No Swarm worker may be spawned until Sections 1–5 are completed and reviewed.**

---

## 1. Oracle Scope Lock

- **Edition:** `5th` | `20th` | `cod` _(choose exactly one)_
- **System:** _(e.g. `v5`, `w5`, `h5`, `v20`, `vtr`)_
- **Included Books (exact filenames from `oracle_catalog`):**
  - Core: `...`
  - Errata: `...`
  - Players Guides / Companions: `...`
- **Explicitly Deferred Books (tracked in follow-up sub-plan):**
  - `...`

---

## 2. Errata Pre-Audit Table

Run `oracle_check_errata` and record every rule revision **before** Wave 1 begins so Swarm workers never author superseded mechanics.

| Topic / Entity          | Superseded Source & Printed Page | Authoritative Revision & Printed Page | Impact on Schema / Effects      |
| :---------------------- | :------------------------------- | :------------------------------------ | :------------------------------ |
| _(e.g., Example Power)_ | _(Core Book p. XXX)_             | _(Core Errata V5 2.0 p. X)_           | _(Cost changed / pool revised)_ |

---

## 3. `@realm/common` Schema Freeze Checklist

Confirm every required schema is merged, strict (`z.strictObject(...)`), DRY (reusing existing enums), and covered by positive + negative unit tests **before** authoring starts:

- [ ] Existing enums reused (`GameEdition`, `Splat`, system dice enums, Effect System schemas) — zero duplicates.
- [ ] Edition-shared core trait schemas (`<edition>:attribute`, `<edition>:skill` with structured `ratings[]`) reused or defined under `packages/common/src/character/<edition>/`.
- [ ] Domain schema files added in true `@realm/common` domain folders (never `/common/src/content/`):
  - List files here: `...`
- [ ] Registered in `RuleDefinitionDataSchema` (`packages/common/src/rules/rule-definition.union.ts`).
- [ ] Positive & negative Jest tests passing in `packages/common/test/`.

---

## 4. Frozen Canonical Slug Manifest

Derive **every** canonical slug from Oracle TOC/tables before spawning workers so parallel workers never invent conflicting names.

### Edition-Shared Core Trait Slugs (`<edition>:<entity>:<kebab-name>`)

| Entity Type          | Directory (`data/rules/<edition>/shared/...`) | Canonical Slugs                                                              |
| :------------------- | :-------------------------------------------- | :--------------------------------------------------------------------------- |
| _(e.g., Attributes)_ | `attributes/`                                 | `<edition>:attribute:*` (reused across all games in the edition, never dup.) |
| _(e.g., Skills)_     | `skills/`                                     | `<edition>:skill:*` (reused across all games in the edition, never dup.)     |

### Top-Level Parent & Atomic Leaf Slugs (`<game>:<entity>:<kebab-name>`)

| Entity Type           | Directory (`data/rules/<edition>/<game>/...`) | Canonical Slugs |
| :-------------------- | :-------------------------------------------- | :-------------- |
| _(e.g., Clans)_       | `clans/`                                      | `...`           |
| _(e.g., Disciplines)_ | `disciplines/`                                | `...`           |

> Store Background/Group Merits & Flaws **once** atomically under `merits/` and `flaws/` (zero duplication under `backgrounds/`). Consumers surface them both paired with their parent Background and at the bottom of `Merits` / `Flaws` indexes and dropdowns.

### Parent-Scoped Leaf Slugs (`<game>:<entity>:<parent>:<kebab-name>`)

| Entity Type      | Directory              | Parent Slug                      | Child Slugs |
| :--------------- | :--------------------- | :------------------------------- | :---------- |
| _(e.g., Powers)_ | `powers/<discipline>/` | `<game>:discipline:<discipline>` | `...`       |

---

## 5. Effect System Mapping Policy

Explicitly classify which entity types carry executable `effects[]` / `effectAttachments[]` versus narrative-only rules:

| Entity Type      | Binding (`bound` / `on_activate` / `on_trigger`) | Executable Automation Scope                                                                         |
| :--------------- | :----------------------------------------------- | :-------------------------------------------------------------------------------------------------- |
| _(e.g., Banes)_  | `bound`                                          | Penalties & flags that map cleanly to sheet/roll modifiers; narrative-only banes use `effects: []`. |
| _(e.g., Powers)_ | `on_activate` / `bound`                          | Passive buffs, temporary roll bonuses, tracker changes; never fabricate speculative modifiers.      |

---

## 6. Wave-Based Swarm Execution Plan

### Stage 0 — Vertical-Slice Proof (Mandatory for First Sub-Plan of Each Edition)

- Select 1 parent + 2–3 atomic leaves + 1 scoped child hierarchy representing all edge cases.
- Verify strict build-time validation, negative type-failure fixtures, placeholder interpolation, graph/cycles, originality audit, and consumer rendering (`apps/codex` + popover) before launching Wave 1.

### Wave Ordering & Disjoint Ownership Rules

- **Wave 1 (Atomic Leaves):** Entities with zero dependencies on sibling leaves (e.g., Banes, Compulsions, Disciplines, Merits/Flaws).
- **Wave 2 (Scoped Leaves):** Entities referencing Wave 1 parents (e.g., Powers, Rituals, Ceremonies, Formulae, Loresheet Tiers).
- **Wave 3 (Composite Parents & Core Rules):** Entities composing Wave 1 & Wave 2 leaves (e.g., Clans, Predator Types, Loresheets, Core Rules & Effects).
- **Slice Size:** 10–25 `.mdx` files per worker to preserve Oracle grounding accuracy.
- **Disjoint Folders:** No two concurrent workers may touch the same folder or file.
- **Independent Verifier Gate:** After every wave, a fresh read-only Verifier audits a sample + diff against Oracle (costs, pools, errata, effects, placeholders, originality) before merging and starting the next wave.

### Mandatory Refinement Baseline (All Systems & Editions)

- **Body-First Mechanics:** Zero frontmatter stat boxes (`rod-meta-grid`), zero raw tag pills (`rod-tag-row`), and zero `Related Entries` footer card grids. Surface all reader-facing mechanics inside the `.mdx` body via `{frontmatter.*}` and `<RuleLink />`.
- **Smart `<RuleLink />` Contract:** Use `<RuleLink slug="..." label="..." />` inline in prose (link first mention when repeated closely; re-link after a long gap or in a later section/paragraph). Compiler emits `[Label](rule:<slug>)` under `linkFormat: "rule-uri"` for Codex/Web and `**Label**` under `linkFormat: "bold"` for plaintext/Discord.
- **Background Merits/Flaws Placement:** Stored once atomically under `merits/` and `flaws/`, surfaced **both** grouped alongside their parent Background under `Backgrounds` **and** at the bottom of `Merits` / `Flaws` index pages and dropdowns.
- **Codex UX & IA Defaults:** Global `tableOfContents: false` and `pagination: false` (opt-in only for rare long pages). Top-level game IA follows: `Overview`, `World`, `Characters` (`Character Creation`, lineages, shared `Attributes` & `Skills`, character options, power trees incl. Rituals/Ceremonies/Formulae on the index, `Advantages & Flaws`), `<Group Mechanic>` (e.g., `Coterie`), and `Rules` (sub-grouped + Banes/Compulsions indexes + Effects).

---

## 7. Mandatory Exit Criteria Checklist

- [ ] `pnpm format` & `pnpm lint` pass with 0 errors.
- [ ] `pnpm --filter @realm/common test` passes (positive + negative strict schema checks).
- [ ] `pnpm --filter @realm/content build` passes (strict YAML 1.2 + Zod `strictObject` + AST placeholders + graph/cycles).
- [ ] `pnpm --filter @realm/content test` passes (hygiene, schemas, negative fixtures, graph, placeholders).
- [ ] `pnpm --filter @realm/content audit:originality` passes (0 ≥12-word verbatim overlaps; all printed pages exist in Oracle).
- [ ] `pnpm --filter @realm/core test` passes (static effect dry-run resolves cleanly against fixture characters).
- [ ] `pnpm --filter @realm/codex build` passes (clean static build + Pagefind + website-only Dark Pack footer).
- [ ] Built Codex HTML has **0** `Related Entries`, `rod-meta-grid`, `rod-tag-row`, `href="rule:"`, or sentinel artifacts, **0** broken internal `/<edition>/` links, and `tableOfContents: false` / `pagination: false` set globally.
- [ ] Zero Dark Pack badges or legal notices inside individual `.mdx` files.
- [ ] Independent Verifier sign-off recorded in `TASKS.md`.
