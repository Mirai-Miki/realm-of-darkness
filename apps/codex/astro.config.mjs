// @ts-check
import { defineConfig } from "astro/config";
import starlight from "@astrojs/starlight";
import { buildCodexSidebar } from "./src/lib/sidebar.mjs";

// https://astro.build/config
export default defineConfig({
  site: "https://codex.realmofdarkness.test",
  output: "static",
  integrations: [
    starlight({
      title: "Realm of Darkness Codex",
      description:
        "Unofficial fan-created Tabletop RPG reference codex powered by validated rules from @realm/content.",
      customCss: ["./src/styles/custom.css"],
      tableOfContents: false,
      pagination: false,
      components: {
        Footer: "./src/components/overrides/Footer.astro",
      },
      sidebar: buildCodexSidebar(),
    }),
  ],
});
