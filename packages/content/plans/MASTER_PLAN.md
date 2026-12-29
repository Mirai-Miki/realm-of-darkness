# `@realm/content` — Level 0 Master Implementation Plan

This is the **Level 0 Master Roadmap** governing the architecture, buildout, verification, and multi-system Swarm rollout of Realm of Darkness's static rules system (`@realm/content`) and its Homebrew parity layers.

- **Package-local rules:** [AGENTS.md](../AGENTS.md)
- **Architecture & examples:** [CONTENT_ARCHITECTURE.md](../docs/CONTENT_ARCHITECTURE.md)
- **Sub-plan template:** [TEMPLATE_SUBPLAN.md](./TEMPLATE_SUBPLAN.md)
- **Active pilot sub-plan:** [v5/PLAN.md](./v5/PLAN.md) | [v5/TASKS.md](./v5/TASKS.md)

---

## Three-Level Planning Hierarchy

| Level       | Artifact                             | Owner               | Purpose                                                                                                                                                                         |
| :---------- | :----------------------------------- | :------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Level 0** | `plans/MASTER_PLAN.md` _(this file)_ | Architect / User    | Cross-package infrastructure phases, dependency gates, edition rollout order.                                                                                                   |
| **Level 1** | `plans/<system>/PLAN.md`             | Planner             | Single-system blueprint (Oracle book lock, errata audit, frozen schemas, vertical slice, wave topology, exit criteria). Must obey [TEMPLATE_SUBPLAN.md](./TEMPLATE_SUBPLAN.md). |
| **Level 2** | `plans/<system>/TASKS.md`            | Coordinator / Swarm | Pre-frozen slug manifest, disjoint worker directory slices, wave checklists, verification sign-offs.                                                                            |

---

## Phased Rollout Roadmap

### Phase 0 — Governance, Architecture & Multi-Level Plan Scaffolding

**Status:** `[x]` Complete

**Deliverables:**

- [x] `packages/content/AGENTS.md` (package-local agent rules)
- [x] `packages/content/docs/CONTENT_ARCHITECTURE.md` (full technical spec, examples, edge cases)
- [x] `packages/content/plans/MASTER_PLAN.md` (this roadmap)
- [x] `packages/content/plans/TEMPLATE_SUBPLAN.md` (mandatory Level 1/2 template)
- [x] `packages/content/plans/v5/PLAN.md` & `packages/content/plans/v5/TASKS.md` (V5 pilot sub-plan + Stage 0 vertical-slice proof)

**Rules Locked In:**

- Zero `/common/src/content/` silo; domain schemas reuse existing enums (`GameEdition`, `Splat`, `V5ResonanceType`, `V5TemperamentType`, Effects) in their true `@realm/common` domain folders.
- `packages/content` is 100% Astro-unaware.
- Uniform atomic parent/child modularity across all systems (including Loresheet tiers).
- Strict YAML 1.2 + Zod `z.strictObject(...)` build-time validation for static `.mdx` and PostgreSQL Homebrew.
- Dark Pack badge/notice lives strictly on the website/app shell — never inside individual `.mdx` files.

---

### Phase 1 — `@realm/common` DRY Domain Schemas & Source-Agnostic Rule Ports

**Status:** `[x]` Complete  
**Depends On:** Phase 0

**Deliverables:**

- [x] Add `packages/common/src/dice/dice-pool-spec.definitions.ts` (`DicePoolSpecDataSchema`).
- [x] Add V5 domain rule definitions under `packages/common/src/character/5th-edition/v5/`:
  - `v5-cost.definitions.ts` (`V5CostDataSchema` with free/rouse/variable/special & Oblivion stain flag)
  - `v5-clan.definitions.ts` (`V5Clan`, `V5Bane`, `V5Compulsion` — handling Caitiff & Thin-Blood cleanly)
  - `v5-discipline.definitions.ts` (`V5Discipline`, `V5Power`, `V5Ritual`, `V5Ceremony`, `V5Formula`)
  - `v5-character-options.definitions.ts` (`V5PredatorType`, `V5Advantage`, `V5Loresheet`, `V5LoresheetTier`)
  - `index.ts` re-exported from `packages/common/src/character/5th-edition/v5.definitions.ts`
- [x] Add source-agnostic contracts under `packages/common/src/rules/`:
  - `rule-primitives.definitions.ts` (`RuleSlugSchema`, `RuleOriginKind`, `SourceCitationSchema`, `ErrataNoteSchema`, `RuleDurationDataSchema`, `BaseRuleDefinitionSchema`)
  - `rule-definition.union.ts` (`RuleDefinitionDataSchema` strict discriminated union)
  - `rule-popover.definitions.ts` (`RulePopoverPayloadSchema`, `RuleCatalogSummarySchema`, `CustomRuleRecordDataSchema`)
  - `rule-provider.interface.ts` (`IRuleDefinitionProvider`, `ICustomRuleDefinitionRepository`)
  - `index.ts` re-exported from `packages/common/src/index.ts`
- [x] Unit tests (`packages/common/test/rule-schemas.test.ts`) with **both positive and negative assertions** (wrong primitive types, out-of-range ints, invalid enums, unrecognized keys, Caitiff/Thin-Blood edge cases, Oblivion stain flags).

**Exit Gate:** `pnpm --filter @realm/common test`, `pnpm --filter @realm/common build`, `pnpm lint`.

---

### Phase 2 — `@realm/content` Overhaul, Strict Build-Time Compiler & V5 Vertical-Slice Proof

**Status:** `[x]` Complete  
**Depends On:** Phase 1

**Deliverables:**

- [x] Replace placeholder `packages/content/collections/` layout with clean Astro-unaware `packages/content/data/` (`data/discord/commands/` and `data/rules/`). Remove legacy `.md` clans, typoed banes, extensionless `protean`, missing `oblivion` stubs, and stray `test.mdx`.
- [x] Add `unified`, `remark-parse`, `remark-mdx`, `remark-frontmatter`, `remark-gfm`, `remark-stringify` dependencies.
- [x] Implement `src/mdx-ast.util.ts` (zero-`eval` AST whitelist validator, `{frontmatter.<path>}` resolver, 6 pure tag renderers, heading-offset helper).
- [x] Implement `src/rule-loader.util.ts` (strict YAML 1.2 parse, Zod `strictObject` check, file ↔ slug invariant, cross-reference edition/kind validation, DFS cycle detector).
- [x] Implement `src/popover-builder.util.ts` and `src/static-rule.provider.ts` (`StaticRuleDefinitionProvider implements IRuleDefinitionProvider`).
- [x] Implement `scripts/compile-content.ts` wired into `pnpm --filter @realm/content build` emitting sharded `dist/generated/{5th,20th,cod,effects,search-index}.json`.
- [x] Implement `scripts/audit-originality.ts` (`audit:originality` script checking 12-gram overlap & printed page existence against local `.cache/oracle/db/<edition>.db`).
- [x] Update existing `effect-loader.util.ts` / `static-effect.provider.ts` / `command-loader.util.ts` to read cleanly from `data/` while preserving full backwards compatibility.
- [x] Author **Stage 0 V5 Vertical-Slice Proof** (14 atomic Stage 0 V5 `.mdx` files + 3 migrated standalone effects) verified against Oracle + errata.
- [x] Add 4-layer Jest suite (`hygiene`, `schemas` incl. negative build-failure fixtures, `graph` incl. cycle/cross-edition rejection, `mdx-ast` placeholder validation).

**Exit Gate:** `pnpm --filter @realm/content build`, `pnpm --filter @realm/content test`, `pnpm --filter @realm/content audit:originality`, `pnpm lint`.

---

### Phase 3 — `apps/codex` Decoupled Starlight Integration

**Status:** `[x]` Complete  
**Depends On:** Phase 2

**Deliverables:**

- [x] Remove Astro's direct glob into `packages/content/collections/mechanics/` from `apps/codex/src/content.config.ts`.
- [x] Wire `@realm/content` into `apps/codex` via `<StarlightPage>` generated routes (or a custom Content Layer loader) reading precompiled validated data.
- [x] Build curated Starlight hub pages (`apps/codex/src/content/docs/`) and presentation components (`<RuleInline />`, `<RuleAccordionList />`, `<RuleTable />`, `ClanPage`, `DisciplinePage`, `LoresheetPage`, `BanePage`, `PowerPage`).
- [x] Add website-level Dark Pack badge & mandatory legal notice inside `apps/codex/src/components/overrides/Footer.astro` (**not** inside `.mdx` files).
- [x] Verify Pagefind site search indexes all generated pages cleanly and verify the Stage 0 V5 Vertical Slice visually (Clan inlines Bane/Compulsion, Loresheet inlines 5 atomic Tiers, Discipline shows Power cards).

**Exit Gate:** `pnpm --filter @realm/codex build` + visual manual spot-check via `pnpm --filter @realm/codex dev`.

---

### Phase 4 — Homebrew Database, Core & API Parity

**Status:** `[ ]` Pending _(Homebrew DB/Core/API parity was not part of the V5 static/Codex run)_  
**Depends On:** Phase 2

**Deliverables:**

- [ ] Add polymorphic `custom_rule_definitions` table in `packages/database/src/schema/custom-rules.ts` with Drizzle migration and `drizzle-zod` strict schemas bound to `@realm/common`'s `RuleDefinitionDataSchema`.
- [ ] Add `CustomRuleDefinitionRepository` & `DatabaseRuleDefinitionProvider` in `packages/repositories/`.
- [ ] Add `CompositeRuleDefinitionProvider` in `packages/core/` chaining `DatabaseRuleDefinitionProvider` → `StaticRuleDefinitionProvider`.
- [ ] Add cross-package dry-run test in `packages/core/test/` resolving every official static effect against fixture characters for every supported splat.
- [ ] Add `apps/api/src/rules/` (`RulesModule`, `RulesService`, `RulesController`) exposing catalog search, full entry lookup, lean atomic popover endpoint (`GET /rules/:slug/popover`), and Chronicle/User Homebrew CRUD (`POST/PATCH/DELETE /rules/custom`) with negative invalid-input tests.

**Exit Gate:** `pnpm --filter @realm/core test`, `pnpm --filter @realm/repositories test`, `pnpm --filter @realm/api test`, `pnpm build`.

---

### Phase 5 — V5 Core + Core Errata 2.0 + Companion + Players Guide Swarm Rollout

**Status:** `[x]` Complete  
**Depends On:** Phase 3 (and Phase 4 recommended for live API popover spot-checks)  
**Sub-Plan:** [plans/v5/PLAN.md](./v5/PLAN.md) | [plans/v5/TASKS.md](./v5/TASKS.md)

Executes Waves 1 → 2 → 3 using disjoint Swarm workers and Independent Verifier gates between waves.

**Verified Totals:** 686 V5 rule files built (`v5:merit:death-proof` skipped — 1-line stub on PG p. 234 with no rules prose across the 4 included books); 688 total compiled rules (incl. `w5:effect:crinos-form` and `wod20:effect:wound-penalty`); 150 total effects (incl. migrated W5/20th); 1,190 cited pages verified via `audit:originality`; 703 Codex HTML pages built / 702 Pagefind indexed. (`pnpm --filter @realm/core test` static effect dry-run deferred to Phase 4.)

---

### Phase 5.1 — Codex IA Refinement, Formatting Fixes & Edition-Shared 5th Core Traits

**Status:** `[x]` Complete  
**Depends On:** Phase 5

Locks in the refined UX, prose-first formatting, smart hyperlink contract, and edition-shared core-trait baseline for **all** future systems and editions:

- [x] **Wave A (Formatting & Link Contract):** Removed frontmatter stat boxes (`rod-meta-grid`), raw tag pills (`rod-tag-row`), and `Related Entries` footer card grids; resolved all Markdown/sentinel formatting issues; added optional `label` prop on `<RuleLink slug="..." label="..." />` and consumer-agnostic `linkFormat: "rule-uri"` (`[Label](rule:<slug>)`) vs. `"bold"` fallback.
- [x] **Wave B (Edition-Shared 5th Core Traits & Body Parity):** Added `wod5-core-traits.definitions.ts` (`5th:attribute`, `5th:skill` with structured `ratings[]`), authored 9 shared Attributes and 27 shared Skills under `data/rules/5th/shared/`, brought all 686 V5 `.mdx` files to body-first frontmatter parity with smart inline `<RuleLink />` density, and resolved all originality/Prettier items (`724` compiled rules, `150` effects, `1,238` verified Oracle pages, `0` originality issues, `15,659` internal `/5th/` links with `0` broken).
- [x] **Wave C (Codex IA & Governance Baseline):** Global `tableOfContents: false` and `pagination: false`, dynamic V5 sidebar (`Overview`, `World`, `Characters`, `Coterie`, `Rules`), Disciplines index including Rituals/Ceremonies/Formulae, Background Merits/Flaws single-storage dual-surfacing, and governance/template/plan docs updated as mandatory baseline for all future systems.

---

### Phase 5.2 — Content-First 2-Segment Slugs, Embedded Effects & Flattened Codex Indexes

**Status:** `[x]` Complete _(pending final Wave 2 verification)_  
**Depends On:** Phase 5.1

Establishes the **v2 architectural baseline** for V5 and all future systems/editions:

- [x] **2-Segment Category Slugs (Zero URLs in `@realm/content`):** Extended `RuleSlugSchema` to 2–4 segments and introduced 8 canonical rule-bearing overview files (`5th:attributes`, `5th:skills`, `v5:clans`, `v5:disciplines`, `v5:predator-types`, `v5:advantages-and-flaws`, `v5:loresheets`, `v5:coterie`), removing redundant `:rule:` segments (`v5:rule:discipline-rules`, `v5:rule:coterie-and-domain`).
- [x] **Embedded Effects Only (NO Standalone `effects/` Pages):** Removed `RuleKind.RuleEffect`, deleted all `effects/` directories under `packages/content/data/rules/` (including legacy W5 `crinos-form.mdx` and 20th `wound-penalty.mdx`), and embedded the 4 core V5 effects inside their owning rules (`v5:effect:blood-surge` & `v5:effect:blush-of-life` in `rules/gifts-of-the-blood.mdx`; `v5:effect:frenzy-active` in `rules/frenzy.mdx`; `v5:effect:intense-temperament` in `rules/resonance.mdx`).
- [x] **Unified Bloodlines inside `v5:loresheets`:** Removed `v5:background:loresheet` and `v5:background:bloodline` so `RuleKind.V5Background` holds strictly the **12 true Backgrounds**.
- [x] **Flattened Codex Sidebar & Purpose-Built Index UX:** Flattened large collection dropdowns into single links (`Clans`, `Attributes`, `Skills`, `Predator Types`, `Disciplines`, `Merits`, `Flaws`, `Backgrounds`, `Loresheets`, `Coterie`); introduced `<RuleCardGrid />` SVG crest/icon card grids for large parent entities (`Clans`, `Disciplines`, `Loresheets`); introduced clean `<RuleAccordionList showPageLink={false} />` expandables (no redundant summaries or noisy type chips) for concise entries; moved shared `5th:attributes` & `5th:skills` index pages to `/5th/shared/attributes/` and `/5th/shared/skills/`.
- [x] **Updated Governance, Architecture & Sub-Plan Docs:** Codified v2 standards across `AGENTS.md`, `CONTENT_ARCHITECTURE.md`, `TEMPLATE_SUBPLAN.md`, `MASTER_PLAN.md`, `v5/PLAN.md`, and `v5/TASKS.md` (`722` compiled rules: `5th: 722`, `20th: 0`, `cod: 0`; `148` embedded effects; `1,271` verified Oracle pages; `0` originality issues). _(Final Wave 2 `@verifier-3` gate pending.)_

---

### Phase 6+ — Edition & Supplement Expansion Roadmap

Each system starts **only** after its own Level 1 (`PLAN.md`) and Level 2 (`TASKS.md`) sub-plans pass schema freeze and slug manifest sign-off, reusing edition-shared Core Traits (e.g., `5th:attribute:*` and `5th:skill:*` for W5 and H5) and obeying the Phase 5.1 refinement baseline:

| Phase       | Target System(s)       | Primary Oracle Scope                                                                                        |
| :---------- | :--------------------- | :---------------------------------------------------------------------------------------------------------- |
| **Phase 6** | `5th/w5` & `5th/h5`    | W5: `Corebook.pdf`, `Shattered Nation.pdf`; H5: `h5 core rulebook.pdf`, `Alma Matters.pdf`, `Apostates.pdf` |
| **Phase 7** | `5th/v5` Supplements   | _Blood Sigils_, _Cults of the Blood Gods_, _Chicago by Night_, _Gehenna War_, _Tattered Facade_, etc.       |
| **Phase 8** | `20th` Anniversary     | `v20` → `w20` → `m20`, `c20`, `wr20`, `dtf`                                                                 |
| **Phase 9** | Chronicles of Darkness | Add CoD splats to `Splat` enum; `cod` shared Conditions/Tilts → `vtr` → `wtf` → `mta`, `ctl`, `htv`         |

---

## Standard Verification Command Matrix

```powershell
# 1. Formatting & strict workspace lint
pnpm format
pnpm lint

# 2. Tier 0 DRY domain schemas (positive + negative strict-type tests)
pnpm --filter @realm/common test

# 3. Strict build-time YAML 1.2 + Zod strictObject + placeholder + graph compiler gate
pnpm --filter @realm/content build

# 4. Content Jest suite (hygiene, schemas, negative fixtures, graph/cycles, placeholders)
pnpm --filter @realm/content test

# 5. Local Oracle originality (12-gram overlap) & printed page citation audit
pnpm --filter @realm/content audit:originality

# 6. Pure domain dry-runs, Homebrew DB/repository & API validation suites
pnpm --filter @realm/core test
pnpm --filter @realm/repositories test
pnpm --filter @realm/api test

# 7. Decoupled Astro 7 + Starlight static build & Pagefind verification
pnpm --filter @realm/codex build
```
