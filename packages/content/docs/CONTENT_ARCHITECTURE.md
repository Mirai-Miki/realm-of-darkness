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

### Target Domain Additions (Scheduled for Phase 1)

```text
packages/common/src/
├── character/
│   └── 5th-edition/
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
    ├── rule-primitives.definitions.ts        # RuleSlugSchema, RuleOriginKind ("official"|"custom"), SourceCitationSchema, ErrataNoteSchema, RuleDurationDataSchema, BaseRuleDefinitionSchema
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
│       │   │   ├── effects/
│       │   │   └── rules/
│       │   ├── v5/
│       │   │   ├── banes/                # 1 atomic .mdx per bane (primary & alternate)
│       │   │   ├── compulsions/          # 1 atomic .mdx per compulsion (universal & clan)
│       │   │   ├── clans/                # 1 atomic .mdx per clan (+ caitiff, thin-blood)
│       │   │   ├── disciplines/          # 1 atomic .mdx per discipline (celerity.mdx, oblivion.mdx, ...)
│       │   │   ├── powers/               # Sharded by discipline: powers/celerity/fleetness.mdx
│       │   │   ├── rituals/              # 1 atomic .mdx per Blood Sorcery ritual
│       │   │   ├── ceremonies/           # 1 atomic .mdx per Oblivion ceremony
│       │   │   ├── formulae/             # 1 atomic .mdx per Thin-Blood Alchemy formula
│       │   │   ├── predator-types/       # 1 atomic .mdx per predator type
│       │   │   ├── merits/               # 1 atomic .mdx per merit
│       │   │   ├── flaws/                # 1 atomic .mdx per flaw
│       │   │   ├── backgrounds/          # 1 atomic .mdx per background
│       │   │   ├── loresheets/           # 1 atomic .mdx per loresheet parent
│       │   │   ├── loresheet-tiers/      # Sharded by loresheet: loresheet-tiers/descendant-of-helena/tier-1.mdx
│       │   │   ├── effects/              # Standalone V5 effects (blood-surge.mdx)
│       │   │   └── rules/                # Core V5 system rules (blood-potency, hunger, frenzy, remorse)
│       │   ├── w5/                       # tribes/, auspices/, forms/, gifts/, rites/, effects/, rules/
│       │   └── h5/                       # creeds/, edges/, perks/<edge>/, drives/, effects/, rules/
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

### Slug Grammar

Every rule entity uses a strictly lowercase, colon-separated, kebab-case slug:

| Scope              | Pattern                                 | Example Slug                                    | Exact File Path                                                     |
| :----------------- | :-------------------------------------- | :---------------------------------------------- | :------------------------------------------------------------------ |
| Top-level entity   | `<game>:<entity>:<kebab-name>`          | `v5:clan:toreador`                              | `data/rules/5th/v5/clans/toreador.mdx`                              |
| Top-level entity   | `<game>:<entity>:<kebab-name>`          | `v5:bane:aesthetic-fixation`                    | `data/rules/5th/v5/banes/aesthetic-fixation.mdx`                    |
| Top-level entity   | `<game>:<entity>:<kebab-name>`          | `v5:discipline:celerity`                        | `data/rules/5th/v5/disciplines/celerity.mdx`                        |
| Top-level entity   | `<game>:<entity>:<kebab-name>`          | `v5:loresheet:descendant-of-helena`             | `data/rules/5th/v5/loresheets/descendant-of-helena.mdx`             |
| Parent-scoped leaf | `<game>:<entity>:<parent>:<kebab-name>` | `v5:power:celerity:fleetness`                   | `data/rules/5th/v5/powers/celerity/fleetness.mdx`                   |
| Parent-scoped leaf | `<game>:<entity>:<parent>:<kebab-name>` | `v5:loresheet-tier:descendant-of-helena:tier-1` | `data/rules/5th/v5/loresheet-tiers/descendant-of-helena/tier-1.mdx` |
| Parent-scoped leaf | `<game>:<entity>:<parent>:<kebab-name>` | `h5:perk:arsenal:custom-ammo`                   | `data/rules/5th/h5/perks/arsenal/custom-ammo.mdx`                   |

**Automated File ↔ Slug Invariant:**

- Filename (minus `.mdx`) MUST equal the final `:` segment of `slug`.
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

| Tag               | Props                                           | Purpose                                                                                    |
| :---------------- | :---------------------------------------------- | :----------------------------------------------------------------------------------------- |
| `<Plural />`      | `count`, `one`, `many`, `zero?`                 | Grammatical pluralization without arbitrary JS ternaries.                                  |
| `<CostDisplay />` | `cost` (`{frontmatter.mechanics.cost}`)         | Renders structured cost (e.g., Free, 1 Rouse Check, 2 Rouse Checks + Stain risk).          |
| `<DicePool />`    | `pool` (`{frontmatter.mechanics.dicePools[0]}`) | Renders attacker vs. defender traits, difficulty, and note from frontmatter.               |
| `<RuleLink />`    | `slug` (literal or `{frontmatter.*}`)           | Renders canonical entity name and consumer-resolved link (zero hardcoded relative paths!). |
| `<SourceList />`  | `sources`, `errata?`                            | Renders printed book citations and errata revisions cleanly.                               |
| `<Callout>`       | `type="note" \| "tip" \| "caution"`, `title?`   | Renders mechanical reminders as blockquotes (API/Discord) or `<Aside>` (`apps/codex`).     |

> **Important:** Consumer apps supply their own renderer/adapter for these 6 tags. The `.mdx` source file contains zero Astro, React, or Discord code.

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

`apps/codex` owns **100% of documentation structure, navigation, and styling**:

1. **Curated Starlight Hub Pages (`apps/codex/src/content/docs/.../*.mdx`)**:
   - Editorial landing pages and directory hubs (e.g., `5th/v5/clans/index.mdx`, `5th/v5/banes/index.mdx`, `5th/v5/disciplines/index.mdx`, `5th/v5/merits-and-flaws/index.mdx`).
   - Import Astro presentation components (`<RuleInline />`, `<RuleAccordionList />`, `<RuleTable />`) to display atomic `@realm/content` entries however best suits each page.
2. **Generated Starlight Detail Pages (`apps/codex/src/pages/` using `<StarlightPage>` or a custom Content Layer loader)**:
   - Reads precompiled, pre-validated data from `@realm/content`.
   - Applies per-kind templates:
     - `ClanPage.astro`: displays Overview + **inlines full Markdown of primary Bane, alternate Banes, and Compulsion** + links to Disciplines.
     - `DisciplinePage.astro`: displays Overview + expandable/tabbed **Level 1–5 Power cards**.
     - `LoresheetPage.astro`: displays Overview + **inlines all 5 atomic Tiers** (• through •••••).
     - `BanePage.astro`, `PowerPage.astro`, `MeritPage.astro`: standalone atomic pages with stat blocks and cross-links.
   - Ensures Pagefind indexes all generated pages cleanly.
3. **Website-Only Dark Pack Attribution (`apps/codex/src/components/overrides/Footer.astro`)**:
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
