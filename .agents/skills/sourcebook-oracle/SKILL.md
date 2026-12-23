---
name: sourcebook-oracle
description: Search and retrieve official TTRPG rules, lore, and mechanics from sourcebook PDFs in notes/books/. Use this whenever implementing or verifying game systems, dice mechanics, traits, gifts, disciplines, clans, or auspices, ensuring strict edition isolation between 5th Edition (V5, W5, H5) and 20th Anniversary (V20, W20, M20, C20, Wr20).
---

# Sourcebook Oracle (Dev AI Reference & Cross-Referencing Engine)

The `sourcebook-oracle` skill provides instant, full-text FTS5 search, hierarchical section discovery, and continuous chapter reading across all official TTRPG sourcebook PDFs located in `notes/books/`.

It is optimized for **autonomous Dev AI cross-referencing** to ensure that rules, traits, and lore implemented across `@realm/core`, `apps/discord`, and game packages match official sourcebooks with 100% fidelity.

---

## Critical Anti-Cross-Contamination Policy

World of Darkness rule systems differ radically between editions:
- **5th Edition (`5th`: V5, W5, H5)**: Uses d10 success pools (6–10 = success), critical pairs of 10s (+2 bonus successes), Hunger/Rage/Desperation dice, Bestial failures, Messy criticals, Brutal outcomes, and Rouse/Rage checks.
- **20th Anniversary (`20th`: V20, W20, M20, C20, Wr20, DtF)**: Uses variable target number difficulties (e.g. Diff 6, 7, 8), 1s cancel successes, botches on zero successes with 1s, and Willpower points spent for guaranteed successes.
- **Chronicles of Darkness (`cod`)**: Uses 8-again/9-again/10-again rules, exceptional success at 5+ successes.

> [!CAUTION]
> **NEVER cross-contaminate rules across editions.**
> When researching or implementing mechanics in `@realm/core`, `@realm/common`, or `apps/discord`, **always specify the `--system` parameter** (e.g., `--system w5` or `--system v5`). Never apply a 20th Anniversary rule to a 5th Edition system, or vice versa.

---

## Dev AI Cross-Referencing Workflows

All queries are executed via the CLI script at:
`.agents/skills/sourcebook-oracle/scripts/oracle.py`

### 1. Section Discovery across Supplements (`sections`)
When researching a topic across an entire game line (e.g. Merits, Flaws, Loresheets, Rituals, Gifts), use `sections` to locate every chapter in every book that covers it:

```bash
# Find all chapters discussing Advantages, Merits, or Flaws in V5
python .agents/skills/sourcebook-oracle/scripts/oracle.py sections "Advantage" --system v5
python .agents/skills/sourcebook-oracle/scripts/oracle.py sections "Flaw" --system v5
python .agents/skills/sourcebook-oracle/scripts/oracle.py sections "Loresheet" --system v5

# Find all Gift chapters across W5 books
python .agents/skills/sourcebook-oracle/scripts/oracle.py sections "Gift" --system w5

# Find combat and damage sections across V20 books
python .agents/skills/sourcebook-oracle/scripts/oracle.py sections "Combat" --system v20
```

### 2. Reading Full Continuous Sections (`read-section`)
Once you identify a relevant section, read the **entire contiguous section** (across page boundaries, sidebars, and tables) in one go:

```bash
# Read ancilla advantages from In Memoriam (pp. 20–25)
python .agents/skills/sourcebook-oracle/scripts/oracle.py read-section --book "In Memoriam" --section "Ancilla Characters: Summary"

# Read mortal-facing traits from Live from the Succubus Club (pp. 26–28)
python .agents/skills/sourcebook-oracle/scripts/oracle.py read-section --book "Succubus Club" --section "Traits for a Mortal-Facing"

# Read discipline flaws from Tattered Facade (pp. 110–111)
python .agents/skills/sourcebook-oracle/scripts/oracle.py read-section --book "Tattered Facade" --section "Discipline Flaws"

# Read Gehenna War advantages and flaws (pp. 46–47)
python .agents/skills/sourcebook-oracle/scripts/oracle.py read-section --book "Gehenna War" --section "Advantages & Flaws"
```

### 3. Multi-Book Sweep Search (`search --per-book N`)
To prevent large core books (like the 450-page Players Guide) from dominating search results, use `--per-book N` to guarantee top matches from **every matching book** across the system:

```bash
# Sweep all V5 books for Haven mechanics
python .agents/skills/sourcebook-oracle/scripts/oracle.py search "Haven" --system v5 --per-book 1

# Sweep all W5 books for Frenzy mechanics
python .agents/skills/sourcebook-oracle/scripts/oracle.py search "Frenzy" --system w5 --per-book 1
```

### 4. Edition & System Map (`map`)
To get an immediate birds-eye overview of how books in a system are structured:

```bash
python .agents/skills/sourcebook-oracle/scripts/oracle.py map --system w5
python .agents/skills/sourcebook-oracle/scripts/oracle.py map --system v5
```

### 5. Targeted Page & Book Outlines (`page`, `toc`)
```bash
# View exact single page
python .agents/skills/sourcebook-oracle/scripts/oracle.py page --book "w5/Corebook" --page 135

# View entire table of contents outline
python .agents/skills/sourcebook-oracle/scripts/oracle.py toc --book "w5/Corebook"
```

---

## Standard Citation Format

Whenever you write domain logic, tests, or documentation based on rules retrieved from this tool, include the citation tag in the JSDoc header:

```typescript
/**
 * Resolves a W5 Rage Check.
 *
 * Citation: [W5 Corebook, Chapter 5 "Rules", p. 135]
 * - 1d10 rolled vs Difficulty 6.
 * - Failure (1-5) reduces Rage by 1.
 */
```
