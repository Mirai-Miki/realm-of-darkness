import type { APIRoute, GetStaticPaths } from "astro";
import {
  buildCodexPopoverEntry,
  ruleSlugToPopoverShard,
  type CodexPopoverEntry,
} from "../../../lib/popovers";
import { getAllRulePopovers } from "../../../lib/rules";

/** Props emitted per static popover shard JSON route. */
interface PopoverShardProps {
  /** Serialized map of canonical rule slugs to Codex popover entries. */
  entries: Record<string, CodexPopoverEntry>;
}

/**
 * Generates compact entity-kind JSON shards (`/popovers/<prefix>/<bucket>.json`)
 * across all compiled official rules so clients fetch popovers lazily on hover.
 */
export const getStaticPaths: GetStaticPaths = async () => {
  const popovers = await getAllRulePopovers();
  const buckets = new Map<
    string,
    {
      prefix: string;
      bucket: string;
      entries: Record<string, CodexPopoverEntry>;
    }
  >();

  for (const payload of popovers) {
    const shard = ruleSlugToPopoverShard(payload.definition.slug);
    const key = `${shard.prefix}/${shard.bucket}`;
    const existing = buckets.get(key) ?? {
      prefix: shard.prefix,
      bucket: shard.bucket,
      entries: {},
    };
    existing.entries[payload.definition.slug] = buildCodexPopoverEntry(payload);
    buckets.set(key, existing);
  }

  return Array.from(buckets.values()).map(({ prefix, bucket, entries }) => ({
    params: { prefix, bucket },
    props: { entries } satisfies PopoverShardProps,
  }));
};

/**
 * Serves a single pre-rendered popover shard JSON payload.
 */
export const GET: APIRoute = ({ props }) => {
  const { entries } = props as PopoverShardProps;
  return new Response(JSON.stringify(entries), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
    },
  });
};
