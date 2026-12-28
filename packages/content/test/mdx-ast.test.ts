import { RealmError } from "@realm/common";
import {
  ALLOWED_MDX_TAGS,
  renderMdxToMarkdown,
  shiftMarkdownHeadings,
  validateMdxAst,
} from "../src";

const SAMPLE_FRONTMATTER: Record<string, unknown> = {
  slug: "v5:power:celerity:fleetness",
  name: "Fleetness",
  sources: [{ book: "Core Book", page: 253 }],
  errata: [
    {
      source: "Core Errata V5 2.0",
      page: 3,
      summary: "Clarified non-combat scope.",
    },
  ],
  mechanics: {
    discipline: "v5:discipline:celerity",
    level: 2,
    rouseCount: 1,
    zeroCount: 0,
    disciplines: ["v5:discipline:auspex", "v5:discipline:celerity"],
    cost: {
      kind: "rouse",
      rouseChecks: 1,
      stainOnRouseFailure: true,
    },
    dicePools: [
      {
        attacker: ["Dexterity", "Athletics"],
        defender: ["Wits", "Awareness"],
        difficulty: 3,
        note: "Evasion test",
      },
    ],
    duration: {
      kind: "scene",
      label: "One scene",
    },
  },
};

describe("MDX AST Validator & Deterministic Renderer (@realm/content)", () => {
  it("exposes exactly the 6 whitelisted pure formatting tags", () => {
    expect(Array.from(ALLOWED_MDX_TAGS).sort()).toEqual([
      "Callout",
      "CostDisplay",
      "DicePool",
      "Plural",
      "RuleLink",
      "SourceList",
    ]);
  });

  it("interpolates {frontmatter.<path>} including array index [0] and all 6 pure tags", () => {
    const mdx = `---
slug: v5:power:celerity:fleetness
---

## Overview

Level {frontmatter.mechanics.level} power for {frontmatter.mechanics.disciplines[0]}.

## System

- **Single:** <Plural count={frontmatter.mechanics.rouseCount} one="check" many="checks" />
- **Zero:** <Plural count={frontmatter.mechanics.zeroCount} one="die" many="dice" zero="no dice" />
- **Cost:** <CostDisplay cost={frontmatter.mechanics.cost} />
- **Pool:** <DicePool pool={frontmatter.mechanics.dicePools[0]} />
- **Link:** <RuleLink slug={frontmatter.mechanics.discipline} />

<Callout type="note" title="Reminder">
Applies for {frontmatter.mechanics.duration.label}.
</Callout>

## Sources

<SourceList sources={frontmatter.sources} errata={frontmatter.errata} />
`;

    const summary = validateMdxAst(mdx, SAMPLE_FRONTMATTER, "fleetness.mdx");
    expect(summary.ruleLinks).toEqual(["v5:discipline:celerity"]);
    expect(summary.usedTags.sort()).toEqual([
      "Callout",
      "CostDisplay",
      "DicePool",
      "Plural",
      "RuleLink",
      "SourceList",
    ]);
    expect(summary.frontmatterPaths).toContain("frontmatter.mechanics.level");
    expect(summary.frontmatterPaths).toContain(
      "frontmatter.mechanics.disciplines[0]"
    );

    const rendered = renderMdxToMarkdown(
      mdx,
      SAMPLE_FRONTMATTER,
      "fleetness.mdx",
      {
        resolveRuleName: (slug) =>
          slug === "v5:discipline:celerity" ? "Celerity" : undefined,
      }
    );

    expect(rendered).toContain("Level 2 power for v5:discipline:auspex.");
    expect(rendered).toContain("**Single:** check");
    expect(rendered).toContain("**Zero:** no dice");
    expect(rendered).toContain("1 Rouse Check, Stain risk on Rouse failure");
    expect(rendered).toContain(
      "Dexterity + Athletics vs. Wits + Awareness (Difficulty 3) — Evasion test"
    );
    expect(rendered).toContain("**Celerity**");
    expect(rendered).toContain("> **Reminder:**");
    expect(rendered).toContain("> Applies for One scene.");
    expect(rendered).toContain("- *Core Book*, p. 253");
    expect(rendered).toContain("Core Errata V5 2.0");
  });

  it("shifts Markdown headings while leaving fenced code blocks untouched", () => {
    const input = [
      "## Overview",
      "",
      "### Subheading",
      "",
      "```md",
      "## Not a heading",
      "```",
      "",
      "##### Deep",
    ].join("\n");

    const shifted = shiftMarkdownHeadings(input, 2);
    expect(shifted).toBe(
      [
        "#### Overview",
        "",
        "##### Subheading",
        "",
        "```md",
        "## Not a heading",
        "```",
        "",
        "###### Deep",
      ].join("\n")
    );
  });

  describe("disallowed syntax & broken placeholder negative fixtures", () => {
    it("rejects disallowed import/export statements", () => {
      const withImport = `import Foo from "./foo";\n\n## Overview\n\nBody.\n`;
      expect(() =>
        validateMdxAst(withImport, SAMPLE_FRONTMATTER, "bad-import.mdx")
      ).toThrow(/Disallowed import\/export/i);

      const withExport = `export const x = 1;\n\n## Overview\n\nBody.\n`;
      expect(() =>
        validateMdxAst(withExport, SAMPLE_FRONTMATTER, "bad-export.mdx")
      ).toThrow(/Disallowed import\/export/i);
    });

    it("rejects H1 ('#') headings", () => {
      const withH1 = `# Title Heading\n\n## Overview\n\nBody.\n`;
      expect(() =>
        validateMdxAst(withH1, SAMPLE_FRONTMATTER, "bad-h1.mdx")
      ).toThrow(/Disallowed H1/i);
    });

    it("rejects raw HTML tags and unknown JSX components", () => {
      const withHtml = `## Overview\n\n<div>Raw HTML</div>\n`;
      expect(() =>
        validateMdxAst(withHtml, SAMPLE_FRONTMATTER, "bad-html.mdx")
      ).toThrow(/Disallowed (?:raw HTML|MDX JSX tag)/i);

      const withComment = `## Overview\n\n<!-- hidden comment -->\n`;
      expect(() =>
        validateMdxAst(withComment, SAMPLE_FRONTMATTER, "bad-comment.mdx")
      ).toThrow(RealmError);

      const withUnknownTag = `## Overview\n\n<Aside type="note">Nope</Aside>\n`;
      expect(() =>
        validateMdxAst(withUnknownTag, SAMPLE_FRONTMATTER, "bad-tag.mdx")
      ).toThrow(/Disallowed MDX JSX tag '<Aside>'/i);
    });

    it("rejects non-frontmatter JS expressions", () => {
      const badExpr = `## Overview\n\nValue: {1 + 2}\n`;
      expect(() =>
        validateMdxAst(badExpr, SAMPLE_FRONTMATTER, "bad-expr.mdx")
      ).toThrow(/Disallowed MDX expression/i);
    });

    it("rejects broken {frontmatter.mechanics.doesNotExist} and non-scalar object interpolation", () => {
      const missingPath = `## Overview\n\n{frontmatter.mechanics.doesNotExist}\n`;
      expect(() =>
        validateMdxAst(missingPath, SAMPLE_FRONTMATTER, "missing-path.mdx")
      ).toThrow(/Unresolved frontmatter placeholder/i);

      const objectPath = `## Overview\n\n{frontmatter.mechanics.cost}\n`;
      expect(() =>
        validateMdxAst(objectPath, SAMPLE_FRONTMATTER, "object-path.mdx")
      ).toThrow(/must resolve to a scalar value/i);
    });
  });
});
