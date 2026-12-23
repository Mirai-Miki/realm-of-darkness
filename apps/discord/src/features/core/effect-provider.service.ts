/**
 * Application-level composition root wiring source-agnostic effect definition
 * providers (`@realm/repositories` + `@realm/content`) into `@realm/core`.
 *
 * @packageDocumentation
 */

import { CompositeEffectDefinitionProvider } from "@realm/core";
import { StaticContentEffectProvider } from "@realm/content";
import { DatabaseEffectDefinitionProvider } from "@realm/repositories";

let defaultProvider: CompositeEffectDefinitionProvider | null = null;
let staticOnlyProvider: StaticContentEffectProvider | null = null;

/**
 * Returns a cached `StaticContentEffectProvider` backed solely by `@realm/content`.
 * Useful for tests and offline resolution where no PostgreSQL connection is needed.
 */
export function getStaticEffectDefinitionProvider(): StaticContentEffectProvider {
  if (!staticOnlyProvider) {
    staticOnlyProvider = new StaticContentEffectProvider();
  }
  return staticOnlyProvider;
}

/**
 * Returns the default singleton `CompositeEffectDefinitionProvider` chaining
 * PostgreSQL custom definitions first, followed by official static MDX content.
 */
export function getDefaultEffectDefinitionProvider(): CompositeEffectDefinitionProvider {
  if (!defaultProvider) {
    defaultProvider = new CompositeEffectDefinitionProvider([
      new DatabaseEffectDefinitionProvider(),
      getStaticEffectDefinitionProvider(),
    ]);
  }
  return defaultProvider;
}
