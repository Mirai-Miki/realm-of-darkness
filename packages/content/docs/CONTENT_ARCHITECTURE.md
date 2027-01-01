# `@realm/content` — Static Content Architecture & Authoring Guide

This document defines the canonical architecture, DRY domain schema mapping, Astro-decoupled layout, placeholder specification, Homebrew parity contract, copyright/originality safeguards, and edge-case checklist for all static tabletop RPG content in **Realm of Darkness**.

For mandatory day-to-day agent rules, see [AGENTS.md](../AGENTS.md). For the phased rollout roadmap, see [MASTER_PLAN.md](../plans/MASTER_PLAN.md).

---

## 1. System Overview & Decoupled Multi-Consumer Architecture

`@realm/content` is a **framework-agnostic, strictly typed, atomic Single Source of Truth (SSOT)** for official game rules and reference material. Every consumer — `apps/codex` (Astro 7 + Starlight wiki), `apps/api` (dynamic web popovers & catalog), `apps/discord` (Components V2 lookup, wizards & rolls), and `@realm/core` (pure domain & Effect Engine) — reads the same validated contracts, with **100% schema parity** between official `.mdx` files and user/chronicle Homebrew stored in PostgreSQL.

```mermaid
flowchart TD
    subgraph Oracle["Sourcebook Oracle (Read-Only Research)"]
        O5["5th.db (31 books + 43 errata)"]
        O20["20th.db (27 books)"]
        OCoD["cod.db (110 books)"]
    end

    subgraph Common["@realm/common (Tier 0 — Content-Unaware, Strictly DRY)"]
        Existing["Existing: GameEdition, Splat, V5ResonanceType, Effects"]
        CharDefs["character/<edition>/<game>/: Clan, Bane, Discipline, Power, Loresheet, Tier Schemas"]
        DiceDefs["dice/: DicePoolSpecDataSchema"]
        RulePorts["rules/: RuleDefinitionDataSchema (strict union), IRuleDefinitionProvider, ICustomRuleDefinitionRepository"]
    end

    subgraph Content["@realm/content (Astro-Unaware Static Rule Library)"]
        MDX["data/rules/<edition>/<game>/<entity-type>/*.mdx"]
        BuildGate["Build-Time Gate: Strict YAML 1.2 + Zod strictObject + Placeholder & Graph Validator"]
        Bundles["dist/generated/*.json (Pre-Validated, Pre-Interpolated Shards)"]
        StaticProv["StaticRuleDefinitionProvider"]
    end

    subgraph Homebrew["Homebrew Persistence (@realm/database + @realm/repositories)"]
        PG["PostgreSQL custom_rule_definitions (JSONB + Drizzle-Zod strict validation)"]
        DBProv["DatabaseRuleDefinitionProvider"]
    end

    subgraph Core["@realm/core (Pure Domain)"]
        CompProv["CompositeRuleDefinitionProvider"]
        Domain["Character Entities & EffectResolutionEngine"]
    end

    subgraph Consumers["Presentation-Owning Consumer Apps"]
        Codex["apps/codex (Astro 7 + Starlight: Own Routes, Hub Pages, Inline/Accordion Views, Website Dark Pack Footer)"]
        API["apps/api (NestJS: Atomic Popovers, Catalog, Validated Homebrew CRUD)"]
        Discord["apps/discord (Components V2 Lookup, Wizards, Rolls, Autocomplete)"]
    end

    Oracle -. "Grounded Paraphrasing + Errata + Originality Audit" .-> MDX
    Common --> BuildGate
    MDX --> BuildGate
    BuildGate --> Bundles
    Bundles --> StaticProv
    Common --> PG
    PG --> DBProv
    StaticProv --> CompProv
    DBProv --> CompProv
    Common --> Domain
    CompProv --> API
    CompProv --> Discord
    StaticProv --> Codex
```

---

## 2. Strict Package Dependency Matrix

| Package / App               | May Import                                                                        | MUST NEVER Import                                                                  |
| :-------------------------- | :-------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------- |
| `@realm/common`             | `zod` only                                                                        | Any workspace package (zero knowledge of `@realm/content`, Astro, DB, or apps)     |
| `@realm/content`            | `@realm/common`, `yaml`, `unified`/`remark-*`                                     | `@realm/core`, `@realm/database`, `@realm/repositories`, `apps/*`, Astro/Starlight |
| `@realm/database`           | `@realm/common`, `drizzle-orm`, `drizzle-zod`                                     | `@realm/content`, `@realm/core`, `@realm/repositories`                             |
| `@realm/repositories`       | `@realm/common`, `@realm/database`                                                | `@realm/content`, `@realm/core`                                                    |
| `@realm/core`               | `@realm/common`, `@realm/logger`                                                  | `@realm/content`, `@realm/database`, `@realm/repositories`                         |
| `apps/codex`                | `@realm/common`, `@realm/content` (precompiled data/providers)                    | `@realm/database`, `@realm/repositories`, `apps/api`                               |
| `apps/api` & `apps/discord` | Composition roots wiring `@realm/core` + `@realm/content` + `@realm/repositories` | Direct DB queries bypassing `@realm/repositories`                                  |

---

## 3. DRY `@realm/common` Domain Schema Map

There is **NO** `packages/common/src/content/` directory. Every rule schema is source-agnostic and lives in its true domain folder so official static `.mdx` files, PostgreSQL Homebrew records, character sheets, and dice rollers share **one single schema source of truth**.

### Existing Contracts Reused Directly (Zero Duplication)

| Existing Symbol                                                                           | File                                                     | Reused By                                                |
| :---------------------------------------------------------------------------------------- | :------------------------------------------------------- | :------------------------------------------------------- |
| `GameEdition`, `GameEditionSchema` (`"5th" \| "20th" \| "cod"`)                           | `packages/common/src/chronicle.definitions.ts`           | Base rule definitions, catalog filters, Homebrew records |
| `ChronicleGame`, `DiceRollerType`                                                         | `packages/common/src/chronicle.definitions.ts`           | Dice pool specs, roll resolution, chronicle filtering    |
| `Splat`, `SplatSchema`                                                                    | `packages/common/src/character/character.definitions.ts` | Rule definitions, effect definitions, filtering          |
| `V5ResonanceType`, `V5TemperamentType`, `Compulsion`, `ClanCompulsion`                    | `packages/common/src/dice/v5-dice.definitions.ts`        | V5 Disciplines, Compulsions, and Blood Resonance         |
| `EffectDefinitionDataSchema`, `EffectAttachmentDataSchema`, `EffectValueExpressionSchema` | `packages/common/src/effects/`                           | All rules with sheet/roll/tag/specialty automation       |
| `CommandDocFrontmatterDataSchema`                                                         | `packages/common/src/command-manifest.definitions.ts`    | `data/discord/commands/*.mdx`                            |

### Implemented Domain Schema Layout

```text
packages/common/src/
├── character/
│   └── 5th-edition/
│       ├── wod5-core-traits.definitions.ts   # Edition-shared 5th:attribute & 5th:skill schemas (with structured ratings[])
│       ├── v5.definitions.ts                 # Existing Vampire5thSheetSchema + re-exports ./v5/* (<500 lines)
│       └── v5/
│           ├── v5-cost.definitions.ts        # V5CostDataSchema (free, rouse, variable, special, Oblivion stain flag)
│           ├── v5-clan.definitions.ts        # V5ClanDefinitionDataSchema (clans + caitiff + thin-blood), V5Bane, V5Compulsion
│           ├── v5-discipline.definitions.ts  # V5Discipline, V5Power, V5Ritual, V5Ceremony, V5Formula schemas
│           ├── v5-character-options.definitions.ts # V5PredatorType, V5Advantage (merit/flaw/background), V5Loresheet, V5LoresheetTier
│           └── index.ts
├── dice/
│   └── dice-pool-spec.definitions.ts         # DicePoolSpecDataSchema (attacker, defender, difficulty, note)
└── rules/                                    # Source-agnostic contracts (zero mention of MDX, Astro, or @realm/content)
    ├── rule-primitives.definitions.ts        # RuleSlugSchema (2–4 segments), RuleKind (incl. 5th:attribute, 5th:skill; NO RuleEffect), RuleOriginKind, SourceCitationSchema, ErrataNoteSchema, RuleDurationDataSchema, BaseRuleDefinitionSchema
    ├── rule-definition.union.ts              # RuleDefinitionDataSchema = z.discriminatedUnion("kind", [...]) using z.strictObject(...)
    ├── rule-popover.definitions.ts           # RulePopoverPayloadSchema, RuleCatalogSummarySchema, CustomRuleRecordDataSchema
    ├── rule-provider.interface.ts            # IRuleDefinitionProvider, ICustomRuleDefinitionRepository, RuleLookupContext, RuleCatalogFilter
    └── index.ts
```

> **Note on Chronicles of Darkness:** When the CoD sub-plan launches (Phase 9), add CoD splat members to `Splat` in `packages/common/src/character/character.definitions.ts` rather than creating a parallel enum.

---

## 4. Astro-Unaware Directory Topology (`packages/content/data/`)

Once Phase 2 migrates off the old placeholder `collections/mechanics/` directory, all static content lives under pure domain-structured directories:

```text
packages/content/
├── AGENTS.md
├── docs/
│   └── CONTENT_ARCHITECTURE.md
├── plans/
│   ├── MASTER_PLAN.md
│   ├── TEMPLATE_SUBPLAN.md
│   └── v5/
│       ├── PLAN.md
│       └── TASKS.md
├── data/
│   ├── discord/
│   │   └── commands/                     # Migrated from collections/documentation/discord/commands/
│   └── rules/
│       ├── 5th/
│       │   ├── shared/
│       │   │   ├── attributes.mdx        # 2-segment overview (5th:attributes) shared by V5, W5, H5
│       │   │   ├── skills.mdx            # 2-segment overview (5th:skills) shared by V5, W5, H5
│       │   │   ├── attributes/           # 9 edition-shared 5th Attributes (5th:attribute:*) used by V5, W5, H5
│       │   │   ├── skills/               # 27 edition-shared 5th Skills (5th:skill:*) used by V5, W5, H5
│       │   │   └── rules/
│       │   ├── v5/
│       │   │   ├── advantages-and-flaws.mdx # 2-segment category overview (v5:advantages-and-flaws)
│       │   │   ├── clans.mdx             # 2-segment category overview (v5:clans)
│       │   │   ├── coterie.mdx           # 2-segment category overview (v5:coterie)
│       │   │   ├── disciplines.mdx       # 2-segment category overview (v5:disciplines)
│       │   │   ├── loresheets.mdx        # 2-segment category overview (v5:loresheets — unifies Bloodlines)
│       │   │   ├── predator-types.mdx    # 2-segment category overview (v5:predator-types)
│       │   │   ├── banes/                # 1 atomic .mdx per bane (primary & alternate)
│       │   │   ├── compulsions/          # 1 atomic .mdx per compulsion (universal & clan)
│       │   │   ├── clans/                # 1 atomic .mdx per clan (+ caitiff, thin-blood)
│       │   │   ├── disciplines/          # 1 atomic .mdx per discipline (celerity.mdx, oblivion.mdx, ...)
│       │   │   ├── powers/               # Sharded by discipline: powers/celerity/fleetness.mdx
│       │   │   ├── rituals/              # 1 atomic .mdx per Blood Sorcery ritual
│       │   │   ├── ceremonies/           # 1 atomic .mdx per Oblivion ceremony
│       │   │   ├── formulae/             # 1 atomic .mdx per Thin-Blood Alchemy formula
│       │   │   ├── predator-types/       # 1 atomic .mdx per predator type
│       │   │   ├── merits/               # 1 atomic .mdx per merit (incl. Background & Coterie Merits — single storage)
│       │   │   ├── flaws/                # 1 atomic .mdx per flaw (incl. Background & Coterie Flaws — single storage)
│       │   │   ├── backgrounds/          # 12 true Backgrounds only (Bloodlines unified inside v5:loresheets)
│       │   │   ├── loresheets/           # 1 atomic .mdx per loresheet parent
│       │   │   ├── loresheet-tiers/      # Sharded by loresheet: loresheet-tiers/descendant-of-helena/tier-1.mdx
│       │   │   └── rules/                # Core V5 system rules (embed effects[] in owning rule frontmatter — NO effects/ dir)
│       │   ├── w5/                       # tribes/, auspices/, forms/, gifts/, rites/, rules/ (NO standalone effects/ dir)
│       │   └── h5/                       # creeds/, edges/, perks/<edge>/, drives/, rules/ (NO standalone effects/ dir)
│       ├── 20th/                         # shared/, v20/, w20/, m20/, c20/, wr20/, dtf/
│       └── cod/                          # shared/ (conditions/, tilts/, merits/), vtr/, wtf/, mta/, ctl/, htv/
├── scripts/
│   ├── compile-content.ts                # Build-time strict validator, interpolator & sharded JSON emitter
│   └── audit-originality.ts              # Local Oracle 12-gram overlap & printed page verifier
├── src/
└── test/
```

---

## 5. Canonical Slug Grammar & Uniform Atomic Modularity

### Slug Grammar (ZERO URLs in `@realm/content`)

Every rule entity uses a strictly lowercase, colon-separated, kebab-case slug with **2 to 4 segments** (`@realm/content` contains zero URLs — `<RuleLink>` emits `[Label](rule:<slug>)`):

| Scope              | Pattern                                 | Example Slug                                    | Exact File Path                                                     |
| :----------------- | :-------------------------------------- | :---------------------------------------------- | :------------------------------------------------------------------ |
| Category overview  | `<edition>:<category>`                  | `5th:attributes`                                | `data/rules/5th/shared/attributes.mdx`                              |
| Category overview  | `<edition>:<category>`                  | `5th:skills`                                    | `data/rules/5th/shared/skills.mdx`                                  |
| Category overview  | `<game>:<category>`                     | `v5:clans`                                      | `data/rules/5th/v5/clans.mdx`                                       |
| Category overview  | `<game>:<category>`                     | `v5:disciplines`                                | `data/rules/5th/v5/disciplines.mdx`                                 |
| Category overview  | `<game>:<category>`                     | `v5:predator-types`                             | `data/rules/5th/v5/predator-types.mdx`                              |
| Category overview  | `<game>:<category>`                     | `v5:advantages-and-flaws`                       | `data/rules/5th/v5/advantages-and-flaws.mdx`                        |
| Category overview  | `<game>:<category>`                     | `v5:loresheets`                                 | `data/rules/5th/v5/loresheets.mdx`                                  |
| Category overview  | `<game>:<category>`                     | `v5:coterie`                                    | `data/rules/5th/v5/coterie.mdx`                                     |
| Edition core trait | `<edition>:<entity>:<kebab-name>`       | `5th:attribute:dexterity`                       | `data/rules/5th/shared/attributes/dexterity.mdx`                    |
| Edition core trait | `<edition>:<entity>:<kebab-name>`       | `5th:skill:animal-ken`                          | `data/rules/5th/shared/skills/animal-ken.mdx`                       |
| Top-level entity   | `<game>:<entity>:<kebab-name>`          | `v5:clan:toreador`                              | `data/rules/5th/v5/clans/toreador.mdx`                              |
| Top-level entity   | `<game>:<entity>:<kebab-name>`          | `v5:bane:aesthetic-fixation`                    | `data/rules/5th/v5/banes/aesthetic-fixation.mdx`                    |
| Top-level entity   | `<game>:<entity>:<kebab-name>`          | `v5:discipline:celerity`                        | `data/rules/5th/v5/disciplines/celerity.mdx`                        |
| Top-level entity   | `<game>:<entity>:<kebab-name>`          | `v5:loresheet:descendant-of-helena`             | `data/rules/5th/v5/loresheets/descendant-of-helena.mdx`             |
| Parent-scoped leaf | `<game>:<entity>:<parent>:<kebab-name>` | `v5:power:celerity:fleetness`                   | `data/rules/5th/v5/powers/celerity/fleetness.mdx`                   |
| Parent-scoped leaf | `<game>:<entity>:<parent>:<kebab-name>` | `v5:loresheet-tier:descendant-of-helena:tier-1` | `data/rules/5th/v5/loresheet-tiers/descendant-of-helena/tier-1.mdx` |
| Parent-scoped leaf | `<game>:<entity>:<parent>:<kebab-name>` | `h5:perk:arsenal:custom-ammo`                   | `data/rules/5th/h5/perks/arsenal/custom-ammo.mdx`                   |

**2-Segment Category Overview Invariant:**

- Concise 2-segment slugs (`<game>:<category>` / `<edition>:<category>`, `kind: rule:system`) serve as the single canonical SSOT for rule-bearing overviews across API, Discord, Web, and Codex — eliminating redundant `:rule:` segments (e.g., `v5:disciplines` replaces `v5:rule:discipline-rules`; `v5:coterie` replaces `v5:rule:coterie-and-domain`).

**Embedded Effects Invariant (NO Standalone `effects/` Pages):**

- There are **zero** standalone `effects/` directories and **no** `RuleKind.RuleEffect` enum member. Executable effects are embedded strictly inside the `effects[]` frontmatter of their owning mechanic or rule `.mdx` file (e.g., `v5:effect:blood-surge` and `v5:effect:blush-of-life` in `rules/gifts-of-the-blood.mdx`, `v5:effect:frenzy-active` in `rules/frenzy.mdx`, `v5:effect:intense-temperament` in `rules/resonance.mdx`). Legacy standalone W5 `crinos-form.mdx` and 20th `wound-penalty.mdx` were deleted.

**Unified Bloodlines Invariant:**

- Bloodlines are specialized Loresheets unified directly inside `v5:loresheets` (no separate Bloodlines page or `v5:background:bloodline` / `v5:background:loresheet` entries). `RuleKind.V5Background` holds strictly the **12 true Backgrounds**.

**Edition-Shared Core Traits Invariant:**

- Core traits shared across all splats of an edition (e.g., 5th Edition's **9 Attributes** and **27 Skills**, routed at `/5th/shared/attributes/<name>/` and `/5th/shared/skills/<kebab-name>/`) use `<edition>:` slugs (`5th:attribute:*`, `5th:skill:*`) and live under `data/rules/<edition>/shared/` — **never** duplicated under `v5:*`, `w5:*`, or `h5:*`.
- Each Attribute and Skill stores structured `ratings[]` (`1..5`) in frontmatter for both inline rendering and character-sheet popovers.

**Background Merits & Flaws Single-Storage Invariant:**

- Background Merits and Flaws are stored **once** atomically inside `merits/` and `flaws/` (zero duplicate files under `backgrounds/`).
- Consumers surface them **both** grouped alongside their parent Background on `Backgrounds` pages **and** at the bottom of `Merits` / `Flaws` index pages and sidebar dropdowns.

**Automated File ↔ Slug Invariant:**

- Filename (minus `.mdx`) MUST equal the final `:` segment of `slug` (e.g., `v5:clans` → `clans.mdx`, `v5:clan:toreador` → `toreador.mdx`).
- For 4-segment parent-scoped leaves, the immediate parent directory MUST equal the third `:` segment of `slug`.
- Homebrew records stored in PostgreSQL are scoped via `RuleOriginKind.Custom` (`custom_rule_definitions`) and never collide with official static slugs.

### Uniform Parent/Child Rule (No Special Cases)

Every independently hoverable, attachable, or reusable mechanic is its own atomic `.mdx` file:

- **Clan** → references atomic **Banes**, **Compulsion**, and **Disciplines**.
- **Discipline** → referenced by atomic **Powers**.
- **Loresheet** → references atomic **Loresheet Tiers** (`tier-1`..`tier-5`).
- **Edge** → referenced by atomic **Perks**.

Whether a parent view **inlines** its children (e.g., displaying a Clan's Bane text directly on the Clan Codex page, or showing all 5 Tiers on a Loresheet page), renders **expandable accordions** (e.g., a Banes directory page or Level 1–5 Power lists), or returns **only one leaf** (e.g., a hover popover on a character sheet) is strictly a **consumer presentation choice**.

---

## 6. Framework-Agnostic MDX Frontmatter & Placeholder Specification

### Allowed Body Syntax (Zero `eval()`)

1. **Pure CommonMark + GFM Markdown** starting at `##` (no `# Title` H1, no raw HTML, no `import`/`export`).
2. **Scalar frontmatter expressions:** `{frontmatter.<dot.path>}` (supports dot paths and numeric indices such as `{frontmatter.mechanics.level}` or `{frontmatter.mechanics.amalgam.level}`). Must resolve to a defined scalar value — never `undefined` or `[object Object]`.
3. **Six whitelisted pure formatting tags:**

| Tag               | Props                                           | Purpose                                                                                                                  |
| :---------------- | :---------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------- |
| `<Plural />`      | `count`, `one`, `many`, `zero?`                 | Grammatical pluralization without arbitrary JS ternaries.                                                                |
| `<CostDisplay />` | `cost` (`{frontmatter.mechanics.cost}`)         | Renders structured cost (e.g., Free, 1 Rouse Check, 2 Rouse Checks + Stain risk).                                        |
| `<DicePool />`    | `pool` (`{frontmatter.mechanics.dicePools[0]}`) | Renders attacker vs. defender traits, difficulty, and note from frontmatter.                                             |
| `<RuleLink />`    | `slug` (literal or `{frontmatter.*}`), `label?` | Renders canonical entity name (or optional custom `label`) as a consumer-agnostic link (zero hardcoded relative paths!). |
| `<SourceList />`  | `sources`, `errata?`                            | Renders printed book citations and errata revisions cleanly.                                                             |
| `<Callout>`       | `type="note" \| "tip" \| "caution"`, `title?`   | Renders mechanical reminders as blockquotes (API/Discord) or `<Aside>` (`apps/codex`).                                   |

> **Important:** Consumer apps supply their own renderer/adapter for these 6 tags. The `.mdx` source file contains zero Astro, React, or Discord code.

### Smart `<RuleLink />` Hyperlink Contract & Body-First Mechanics Parity

1. **Consumer-Agnostic URI Emission (`linkFormat`):**
   - `renderMdxToMarkdown(..., { resolveRuleName, linkFormat })` supports two formats:
     - `linkFormat: "rule-uri"` — emits `[Label](rule:<slug>)`. Used by `StaticRuleDefinitionProvider` so link-aware consumers (`apps/codex`, Web UI) resolve `rule:` URIs to real canonical routes with zero hardcoded paths inside `.mdx` files.
     - `linkFormat: "bold"` _(default fallback)_ — emits `**Label**` for plaintext or Discord consumers (or consumers may strip URIs directly).
   - Optional `label` prop enables grammatical inflection in prose (e.g., `<RuleLink slug="5th:skill:athletics" label="athletic" />`).
2. **Hyperlink Density & Hygiene:**
   - Link the **first mention** when a rule appears repeatedly in close proximity; **re-link** after a long gap or in a later section/paragraph.
   - Never self-link, never wrap `<RuleLink />` inside backticks or bold markers (`**...**`), and never link headings or `## Sources`.
3. **No Frontmatter Stat Boxes, Tag Pills, or `Related Entries` Footer Grids:**
   - All reader-facing mechanics **MUST** live inside the `.mdx` body via `{frontmatter.*}` and `<RuleLink />`:
     - **Disciplines:** category, resonance, masquerade threat, and **Associated Clans** (`<RuleLink slug={frontmatter.mechanics.clans[i]} />`).
     - **Clans:** classification, nicknames (`{frontmatter.mechanics.nicknames[i]}`), in-clan Disciplines, and XP override (if any).
     - **Merits / Flaws / Backgrounds:** dot rating/range (using `<Plural />`), group label, repeatability, mutual exclusions, or Thin-Blood balancing note.
     - **Powers / Rituals / Ceremonies / Formulae:** discipline, level, passive flag, `<CostDisplay />`, duration, amalgam + level, prerequisites, `<DicePool />`, and ingredients.
     - **Predator Types:** hunting pool, discipline/specialty choices, non-zero Humanity/BP deltas, and granted Advantages/Flaws.
     - **Attributes / Skills:** structured `ratings[]` rendered dynamically via `{frontmatter.mechanics.ratings[0..4].description}`.
   - Cross-references belong **inline in prose** via `<RuleLink slug="..." label="..." />` (or inlined directly on parent pages) — **never** in a `Related Entries` footer card grid.

### Canonical `.mdx` Examples

#### Example A — Atomic Bane (`data/rules/5th/v5/banes/aesthetic-fixation.mdx`)

```mdx
---
slug: v5:bane:aesthetic-fixation
kind: v5:bane
name: Aesthetic Fixation
summary: Subtract Bane Severity from Discipline pools in drab or unbeautiful surroundings.
edition: 5th
splats:
  - vampire5th
tags:
  - bane
  - toreador
sources:
  - book: Core Book
    page: 91
mechanics:
  clan: v5:clan:toreador
  variant: primary
  scalesWithBaneSeverity: true
effects:
  - slug: v5:bane:aesthetic-fixation
    name: Aesthetic Fixation
    description: Subtract Bane Severity from Discipline dice pools in drab or unbeautiful surroundings.
    category: bane
    splats:
      - vampire5th
    defaultDuration:
      kind: permanent
    stacking: ignore_if_present
    toggleable: true
    defaultEnabled: true
    tags:
      - bane
      - toreador
    sourceRef: Core Book p91
    modifiers:
      - kind: roll
        slug: aesthetic-fixation-penalty
        label: Aesthetic Fixation
        selectors:
          - action:discipline
        target: pool
        op: add
        value: "-@derived.baneSeverity"
        applicationMode: optional
        priority: 20
effectAttachments:
  - binding: bound
    target: self
    definitionRef:
      source: content
      refId: v5:bane:aesthetic-fixation
---

## Overview

A Toreador's Blood compels a craving for beauty and artistic excellence. Drab, neglected, or discordant surroundings actively dull their supernatural focus.

## System

- While in surroundings judged less than beautiful by the character's personal standards, subtract **Bane Severity** dice from pools used to activate or employ Disciplines.
- On a **Bestial Failure**, the vampire risks slipping into a rapt trance, as covered by <RuleLink slug="v5:compulsion:obsession" />.

## Sources

<SourceList sources={frontmatter.sources} errata={frontmatter.errata} />
```

#### Example B — Atomic Power (`data/rules/5th/v5/powers/celerity/fleetness.mdx`)

```mdx
---
slug: v5:power:celerity:fleetness
kind: v5:power
name: Fleetness
summary: Enhance non-combat Dexterity tests and defensive dodge pools with Celerity.
edition: 5th
splats:
  - vampire5th
tags:
  - physical
  - defense
sources:
  - book: Core Book
    page: 253
mechanics:
  discipline: v5:discipline:celerity
  level: 2
  passive: false
  cost:
    kind: rouse
    rouseChecks: 1
  dicePools: []
  duration:
    kind: scene
    label: One scene
effects:
  - slug: v5:power:celerity:fleetness:active
    name: Fleetness
    description: Adds Celerity rating to non-combat Dexterity rolls and dodge defense pools.
    category: power
    splats:
      - vampire5th
    defaultDuration:
      kind: narrative
      scope: scene
    stacking: refresh
    toggleable: true
    defaultEnabled: true
    modifiers:
      - kind: roll
        slug: fleetness-dex-bonus
        label: Fleetness
        selectors:
          - trait:attribute.dexterity
          - action:dodge
        target: pool
        op: add
        value: "@sheet.disciplines.celerity.rating"
        applicationMode: optional
        priority: 20
effectAttachments:
  - binding: on_activate
    target: self
    definitionRef:
      source: content
      refId: v5:power:celerity:fleetness:active
---

## Overview

A Level {frontmatter.mechanics.level} <RuleLink slug={frontmatter.mechanics.discipline} /> power granting bursts of reflex speed for evasion and precision movement.

## System

- **Cost:** <CostDisplay cost={frontmatter.mechanics.cost} />
- **Duration:** {frontmatter.mechanics.duration.label}

While active, add the user's <RuleLink slug={frontmatter.mechanics.discipline} /> rating to non-combat Dexterity dice pools and defensive dodge pools. Once per turn, the character may also execute a minor physical action alongside a primary action.

## Sources

<SourceList sources={frontmatter.sources} errata={frontmatter.errata} />
```

#### Example C — Atomic Clan Parent (`data/rules/5th/v5/clans/toreador.mdx`)

```mdx
---
slug: v5:clan:toreador
kind: v5:clan
name: Toreador
summary: Passionate aesthetes and cultural stewards cursed by an acute fixation on beauty.
edition: 5th
splats:
  - vampire5th
tags:
  - camarilla
  - anarch
  - social
sources:
  - book: Core Book
    page: 90
    pageEnd: 93
  - book: Players Guide
    page: 56
    note: Variant Bane
mechanics:
  classification: clan
  nicknames:
    - Divas
    - Degenerates
    - Clan of the Rose
  disciplines:
    - v5:discipline:auspex
    - v5:discipline:celerity
    - v5:discipline:presence
  primaryBane: v5:bane:aesthetic-fixation
  variantBanes:
    - v5:bane:agonizing-empathy
  compulsion: v5:compulsion:obsession
---

## Overview

Drawn to intense sensation and artistic craft, Toreador immerse themselves in mortal culture to resist the hollow numbness of undeath. They commonly shape Elysium within the Camarilla while sustaining influential countercultures among the Anarchs.

## In-Clan Disciplines

- <RuleLink slug={frontmatter.mechanics.disciplines[0]} />
- <RuleLink slug={frontmatter.mechanics.disciplines[1]} />
- <RuleLink slug={frontmatter.mechanics.disciplines[2]} />

## Sources

<SourceList sources={frontmatter.sources} errata={frontmatter.errata} />
```

> Notice that the Clan `.mdx` does **not** copy Bane or Compulsion prose. Consumers decide whether to inline them (e.g., `apps/codex` Clan detail page), link them, or render them individually in hover popovers.

#### Example D — Atomic Loresheet Parent & Atomic Tier Leaf

`data/rules/5th/v5/loresheets/descendant-of-helena.mdx`:

```mdx
---
slug: v5:loresheet:descendant-of-helena
kind: v5:loresheet
name: Descendant of Helena
summary: Lineage advantages tied to the legendary Toreador Methuselah Helena.
edition: 5th
splats:
  - vampire5th
tags:
  - loresheet
  - toreador
sources:
  - book: Core Book
    page: 386
mechanics:
  clans:
    - v5:clan:toreador
  tiers:
    - v5:loresheet-tier:descendant-of-helena:tier-1
    - v5:loresheet-tier:descendant-of-helena:tier-2
    - v5:loresheet-tier:descendant-of-helena:tier-3
    - v5:loresheet-tier:descendant-of-helena:tier-4
    - v5:loresheet-tier:descendant-of-helena:tier-5
---

## Overview

Characters claiming lineage or patronage connected to Helena carry reputation, rivalries, and occult ties linked to her ancient schemes.

## Sources

<SourceList sources={frontmatter.sources} errata={frontmatter.errata} />
```

`data/rules/5th/v5/loresheet-tiers/descendant-of-helena/tier-1.mdx`:

```mdx
---
slug: v5:loresheet-tier:descendant-of-helena:tier-1
kind: v5:loresheet-tier
name: Skin-Deep
summary: Placeholder summary verified against Oracle during Stage 0 execution.
edition: 5th
splats:
  - vampire5th
tags:
  - loresheet
  - toreador
sources:
  - book: Core Book
    page: 386
mechanics:
  loresheet: v5:loresheet:descendant-of-helena
  level: 1
  dicePools: []
effects: []
effectAttachments: []
---

## Overview

Verify exact mechanics, bonus dice, and original wording from `Core Book.pdf` printed p. 386 during Stage 0 execution before committing.

## Sources

<SourceList sources={frontmatter.sources} errata={frontmatter.errata} />
```

---

## 7. Decoupled `apps/codex` Presentation Architecture

`apps/codex` owns **100% of documentation structure, navigation, and styling**, and establishes the **mandatory UX & IA baseline for ALL future systems and editions**:

1. **Global Codex UX Defaults (`apps/codex/astro.config.mjs`):**
   - `tableOfContents: false` and `pagination: false` globally (opt-in per page only for rare long reference articles).
   - **Zero frontmatter stat boxes (`rod-meta-grid`), zero raw tag pills (`rod-tag-row`), and zero `Related Entries` footer card grids** on any Codex or rule detail page.
   - **`## Sources` always last:** Every `.mdx` rule file and every Codex hub, index, or entity page must render `## Sources` as its final section/header (splitting trailing `## Sources` below `<RuleCardGrid />` or `<RuleAccordionList />` when composing index pages).
   - All `[Label](rule:<slug>)` URIs resolved to real canonical links at render time (`0` leaked `href="rule:"` links or sentinel tokens in built HTML).
2. **Flattened Codex Sidebar & Standard Top-Level Game Information Architecture (`apps/codex/src/lib/sidebar.mjs`):**
   - **No giant dropdowns for large collections:** `Clans`, `Attributes`, `Skills`, `Predator Types`, `Disciplines`, `Merits`, `Flaws`, `Backgrounds`, `Loresheets`, and `Coterie` are **single sidebar links** rather than sprawling dropdown menus.
   - `Overview` (game landing page)
   - `World` (setting, sects, factions, lore hubs)
   - `Characters`
     - `Character Creation`
     - `Clans` _(single link; Banes & Compulsions indexes live under `Rules`)_
     - `Attributes` _(single link to shared `/5th/shared/attributes/`, reused across V5/W5/H5)_
     - `Skills` _(single link to shared `/5th/shared/skills/`, reused across V5/W5/H5)_
     - `Predator Types` _(single link; or system equivalent)_
     - `Disciplines` _(single link; index **includes** Rituals, Ceremonies, and Formulae alongside Disciplines)_
     - `Advantages & Flaws` (`Merits`, `Flaws`, `Backgrounds`, `Loresheets` — single links; Background Merits/Flaws appear **both** paired with their parent Background **and** at the bottom of `Merits` / `Flaws` indexes; Bloodlines are unified inside `Loresheets`)
   - `<Group Mechanic>` (`Coterie` for V5: single link covering domain rules + Coterie Merits/Flaws + Clan Coterie Merits)
   - `Rules` (sub-grouped core rules + **Banes Index** & **Compulsions Index** — **NO** `Effects` section or `/effects/` pages)
3. **Purpose-Built Index UX & Presentation Components:**
   - **Card-button grids with SVG crest/icon placeholders (`<RuleCardGrid />`):** Use for large parent entities that own dedicated detail pages (`Clans`, `Disciplines`, `Loresheets`).
   - **Clean expandables (`<RuleAccordionList showPageLink={false} />`):** Use for concise entries (`Attributes`, `Skills`, `Predator Types`, `Merits`, `Flaws`, `Backgrounds`, `Coterie`, `Banes`, `Compulsions`, `Rituals`/`Ceremonies`/`Formulae`) — omitting redundant summaries and noisy type chips.
   - **Editorial hubs & overview content:** Category overview prose lives in `@realm/content` 2-segment `.mdx` files (`5th:attributes`, `5th:skills`, `v5:clans`, `v5:disciplines`, `v5:predator-types`, `v5:advantages-and-flaws`, `v5:loresheets`, `v5:coterie`) and is rendered directly by `apps/codex` pages alongside `<RuleCardGrid />`, `<RuleAccordionList />`, or `<RuleTable />`.
4. **Generated Starlight Detail Pages (`apps/codex/src/pages/` using `<StarlightPage>`):**
   - Reads precompiled, pre-validated data from `@realm/content` (`dist/generated/*.json`).
   - Edition-shared Core Trait index and detail pages route under `/<edition>/shared/attributes/`, `/<edition>/shared/attributes/<name>/`, `/<edition>/shared/skills/`, and `/<edition>/shared/skills/<kebab-name>/` for reuse across V5, W5, and H5.
   - Zero `/effects/` routes are generated anywhere in `apps/codex`.
   - Applies per-kind templates:
     - `ClanView.astro`: displays Overview + **inlines full Markdown of primary Bane, alternate Banes, and Compulsion** + links to Disciplines.
     - `DisciplineView.astro`: displays Overview + Characteristics (incl. Associated Clans) + expandable/tabbed **Level 1–5 Power cards**.
     - `LoresheetView.astro`: displays Overview + **inlines all 5 atomic Tiers** (• through •••••).
     - `AtomicRuleView.astro`: clean body-first prose with resolved inline `<RuleLink />` references (no stat boxes, tag pills, or `Related Entries` footer grids).
   - Ensures Pagefind indexes all non-404 generated pages cleanly.
5. **Website-Only Dark Pack Attribution (`apps/codex/src/components/overrides/Footer.astro`):**
   - Displays the official Paradox Interactive Dark Pack badge and mandatory copyright / unofficial fan-project notice on every rendered site page. **Never** inside individual `.mdx` files.

---

## 8. Strict 4-Gate Build-Time Validation & Homebrew Parity

### Static `.mdx` Build-Time Pipeline (`scripts/compile-content.ts`)

Every `pnpm --filter @realm/content build` executes all 4 gates and **aborts immediately** on any violation:

1. **Gate 1 — Strict YAML 1.2 Parse:** Parsed with `{ schema: "core", strict: true }`. Rejects duplicate keys, unquoted `@`/`-@` tokens, and YAML 1.1 coercion traps.
2. **Gate 2 — Strict Zod `z.strictObject(...)` Validation:** Validated through `RuleDefinitionDataSchema` (`z.discriminatedUnion("kind", [...])`). Wrong primitive types (e.g., `level: "two"`), out-of-range integers (`rouseChecks: -1`), invalid enum strings, and unrecognized/typoed keys fail the build immediately. Embedded `effects[]` and `effectAttachments[]` validate strictly against `EffectDefinitionDataSchema` / `EffectAttachmentDataSchema`.
3. **Gate 3 — Framework-Agnostic AST & Placeholder Verification:** Parses MDX body via `unified` + `remark-parse` + `remark-mdx` + `remark-frontmatter` + `remark-gfm`. Rejects `import`/`export`, `#` H1 headings, raw HTML, unknown JSX tags, and arbitrary JS. Verifies every `{frontmatter.<path>}` resolves cleanly against the Zod-validated object and every tag attribute (`cost`, `pool`, `sources`, `slug`) matches its expected sub-schema.
4. **Gate 4 — Cross-Reference Graph & DFS Cycle Check:** Asserts global slug uniqueness (rules and effects), confirms every referenced slug exists with the expected `kind` and matching `edition`, enforces file ↔ slug correspondence, and detects circular references via DFS.

Outputs sharded, pre-interpolated JSON bundles under `dist/generated/` (`5th.json`, `20th.json`, `cod.json`, `effects.json`, `search-index.json`) so runtime consumers boot in `<10ms`.

### Homebrew Persistence Parity (Phase 4)

- Single polymorphic PostgreSQL table `custom_rule_definitions` in `@realm/database`:
  - `id` (Snowflake PK), `slug`, `kind`, `edition`, `scope` (`chronicle` | `user`), `chronicleId` (nullable FK), `creatorUserId` (FK), `splats` (JSONB), `data` (JSONB validated by `RuleDefinitionDataSchema`), `bodyMarkdown` (text validated by the exact same safe AST placeholder verifier), `createdAt`, `lastUpdated`.
  - Unique partial index on `(chronicleId, slug)` where `chronicleId IS NOT NULL`.
- `drizzle-zod` select/insert/update schemas bind directly to `@realm/common`'s strict `RuleDefinitionDataSchema` — invalid Homebrew inputs are rejected identically at API, repository, and DB schema boundaries.
- `CompositeRuleDefinitionProvider` (`@realm/core`) chains `DatabaseRuleDefinitionProvider` → `StaticRuleDefinitionProvider`.
- **Mandatory Negative Tests:** Jest suites in `@realm/common`, `@realm/content`, `@realm/repositories`, and `@realm/api` explicitly assert that invalid types, out-of-range numbers, unknown keys, cross-edition refs, and disallowed MDX tags/scripts are rejected.

### Unified Rule Popover Contract (`RulePopoverPreview`)

To prevent every frontend from writing custom slicing hacks, `RulePopoverPayloadSchema` (`@realm/common`) embeds a strict `preview` projection computed once by `buildRulePopover()` (`@realm/content`) using shared display formatters in `packages/content/src/rule-format.util.ts`:

- **`full` mode (`truncated: false`):** Atomic, concise rules (`5th:attribute`, `5th:skill`, `v5:bane`, `v5:compulsion`, `v5:merit`, `v5:flaw`, `v5:background`, `v5:power`, `v5:ritual`, `v5:ceremony`, `v5:formula`, `v5:predator-type`, `v5:loresheet-tier`) include the full body minus `## Sources` (stripping the redundant leading `## Overview` heading) plus frontmatter `badges[]` and resolved `facts[]`.
- **`summary` mode (`truncated: true`):** Longer composite parents and system rules (`rule:system`, `v5:clan`, `v5:discipline`, `v5:loresheet`) include only the `## Overview` excerpt plus typed frontmatter `badges[]` and resolved `facts[]` (e.g., Clans, Disciplines, Primary Bane, Compulsion, Resonance).
- **Multi-consumer reuse:**
  - `apps/codex` emits compact static JSON shards at `/popovers/<prefix>/<bucket>.json` (fetched lazily on hover/focus via `data-rule-slug` stamped by `markdown.ts`, with nested popover tagging disabled inside cards).
  - `apps/api` and the future dynamic web app can serve the exact same `RulePopoverPayload` for both official static rules and PostgreSQL Homebrew records.
  - `apps/discord` can format `preview.kindLabel`, `preview.badges`, `preview.facts`, `preview.bodyMarkdown`, and `preview.sourceLabel` directly inside Components V2 lookup embeds.

---

## 9. Copyright, Dark Pack Compliance & Automated Originality Audit

- **Legal Basis:** Free, non-commercial community project accepting only voluntary donations (Patreon/similar), explicitly permitted under Paradox Interactive's **Dark Pack Agreement**.
- **Badge Placement:** Website/app shell footer **only** — never inside individual `.mdx` files.
- **Automated Local Auditor (`scripts/audit-originality.ts`):**
  - Reads local `.cache/oracle/db/<edition>.db` (skips cleanly with notice in cloud CI when local Oracle DBs are absent; mandatory on local dev & Swarm runs).
  - Verifies every cited `(book, page)` exists in the matching edition's Oracle DB.
  - Flags any `.mdx` prose sharing ≥12 consecutive normalized words verbatim with cited sourcebook text (excluding a curated whitelist of unavoidable short mechanical phrases).

---

## 10. Edge Cases & Pitfalls Matrix

| #   | Edge Case / Pitfall                                                                                                      | Concrete Mitigation                                                                                                                                                                       |
| :-- | :----------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **V5 Caitiff & Thin-Bloods** break rigid Clan assumptions (0 or 1 disciplines, no standard Bane/Compulsion)              | `V5ClanDefinitionDataSchema` uses `classification: "clan" \| "caitiff" \| "thin_blood"`, `disciplines: 0..3`, optional `primaryBane`/`compulsion`, and `xpMultiplierOverride`.            |
| 2   | **Variable & Special Power Costs** (Free, 1–2 Rouse Checks, 1+ Variable, Oblivion Stain on 1/10 Rouse)                   | Structured `V5CostDataSchema` (`kind: "free" \| "rouse" \| "variable" \| "special"`, `rouseChecks`, `stainOnRouseFailure`, `willpower`, `note`) rendered via `<CostDisplay />`.           |
| 3   | **Multi-Book Reprints & Errata** (e.g., `Core Errata V5 2.0`, `Companion`, `Players Guide` revising 2018 Core/Camarilla) | One canonical `.mdx` per entity; `sources[]` cites latest authoritative print first + `errata[]` notes; `oracle_check_errata` is mandatory before authoring.                              |
| 4   | **YAML `@` Token Syntax Trap** (`value: @derived.baneSeverity` breaks YAML)                                              | Strict YAML 1.2 parser + documented quoting rule in `AGENTS.md` catches immediately at build time.                                                                                        |
| 5   | **Heading Level Collisions When Consumers Inline Children** (`##` inside parent `##`)                                    | Source `.mdx` starts at `##` (no `#` H1); consumer apps shift heading levels (`h2→h3`, `h3→h4`) when inlining children.                                                                   |
| 6   | **Circular References** (A references B which references A)                                                              | Build-time & Jest DFS cycle detection aborts immediately with full cycle trace.                                                                                                           |
| 7   | **Astro / Framework Coupling Drift** (Starlight `sidebar:` or Astro imports sneaking into content)                       | Strict schema (`z.strictObject`) rejects `sidebar:` immediately; AST validator rejects `import`/`export` immediately.                                                                     |
| 8   | **Runtime Cold-Boot Bottleneck at 3,000+ MDX Files**                                                                     | Build-time compiler pre-validates and pre-interpolates into sharded JSON bundles (`dist/generated/*.json`) loaded in `<10ms`.                                                             |
| 9   | **Homebrew Security / XSS / Code Injection**                                                                             | Static `.mdx` and user Homebrew `bodyMarkdown` pass through the exact same zero-`eval` AST whitelist; raw HTML/JS/scripts are rejected.                                                   |
| 10  | **Cross-Edition Bleed** (e.g., V5 Clan referencing V20 Discipline or citing V20 Corebook)                                | Graph validator asserts matching `edition` on every cross-reference; `audit:originality` verifies cited books exist in that exact edition's Oracle DB.                                    |
| 11  | **Existing Effect System Backwards Compatibility**                                                                       | Keep `parseEffectsFromMdx`, `loadAllStaticEffects`, and `StaticContentEffectProvider` passing throughout migration until cutover completes cleanly in Phase 2/4.                          |
| 12  | **Effect Expression Path Drift** (`@sheet.disciplines.celerity.rating` vs supported `CharacterPathAdapter` paths)        | Cross-package dry-run test in `@realm/core` (Phase 4) resolves all official static effects against fixture characters for every splat to catch invalid target paths or expression errors. |
| 13  | **Edition-Shared Core Trait Duplication** (duplicating Attributes/Skills across V5, W5, H5)                              | Author shared core traits once under `data/rules/<edition>/shared/{attributes,skills}/` using `<edition>:` slugs (`5th:attribute:*`, `5th:skill:*`) and route at `/<edition>/shared/...`. |
| 14  | **Ordered-List Originality Overlaps** (clan nicknames, alchemy ingredients, or specialty lists in exact book order)      | Reorder/group list items alphabetically or semantically (keeping `{frontmatter.*}` references intact) so `audit:originality` stays at **0** ≥12-word verbatim hits.                       |
