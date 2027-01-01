/**
 * Zero-dependency hover and keyboard-focus controller for rule popovers in
 * `apps/codex`.
 *
 * Lazily fetches entity-kind JSON shards (`/popovers/<prefix>/<bucket>.json`)
 * once per bucket, caches in-flight promises, clamps popover geometry to the
 * viewport, and supports safe pointer transitions into scrollable cards.
 */

interface PopoverFact {
  label: string;
  value: string;
}

interface PopoverEntry {
  slug: string;
  name: string;
  href: string;
  kindLabel: string;
  mode: "full" | "summary";
  badges: string[];
  facts: PopoverFact[];
  bodyHtml: string;
  sourceLabel: string;
  truncated: boolean;
}

const OPEN_DELAY_MS = 180;
const CLOSE_DELAY_MS = 220;
const VIEWPORT_MARGIN_PX = 12;
const ANCHOR_GAP_PX = 8;
const POPOVER_ID = "rod-rule-popover";

/** Mirrors `ruleSlugToPopoverShard` in `src/lib/popovers.ts` for browser fetches. */
function slugToShardUrl(slug: string): string {
  const parts = slug.split(":");
  const prefix = parts[0] || "v5";
  const bucket = parts.length === 2 ? "overview" : parts[1] || "rule";
  return `/popovers/${encodeURIComponent(prefix)}/${encodeURIComponent(bucket)}.json`;
}

/** Finds the closest rule link anchor outside the active popover element. */
function findRuleAnchor(
  target: EventTarget | null,
  popoverEl: HTMLElement
): HTMLAnchorElement | null {
  if (!(target instanceof Element)) return null;
  const anchor = target.closest<HTMLAnchorElement>("a[data-rule-slug]");
  if (!anchor || popoverEl.contains(anchor)) return null;
  return anchor;
}

/** Positions the popover relative to `anchor`, flipping above when cramped below. */
function positionPopover(
  popoverEl: HTMLElement,
  anchor: HTMLAnchorElement
): void {
  const rect = anchor.getBoundingClientRect();
  const popRect = popoverEl.getBoundingClientRect();
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;

  let top = rect.bottom + ANCHOR_GAP_PX;
  const fitsBelow = top + popRect.height <= viewportHeight - VIEWPORT_MARGIN_PX;
  if (!fitsBelow) {
    const aboveTop = rect.top - popRect.height - ANCHOR_GAP_PX;
    if (aboveTop >= VIEWPORT_MARGIN_PX) {
      top = aboveTop;
    } else {
      top = Math.max(
        VIEWPORT_MARGIN_PX,
        viewportHeight - popRect.height - VIEWPORT_MARGIN_PX
      );
    }
  }

  let left = rect.left;
  if (left + popRect.width > viewportWidth - VIEWPORT_MARGIN_PX) {
    left = viewportWidth - popRect.width - VIEWPORT_MARGIN_PX;
  }
  left = Math.max(VIEWPORT_MARGIN_PX, left);

  popoverEl.style.top = `${Math.round(top)}px`;
  popoverEl.style.left = `${Math.round(left)}px`;
}

/** Boots the singleton popover controller once per page load. */
function initRulePopoverController(): void {
  const popoverEl = document.getElementById(POPOVER_ID);
  if (!(popoverEl instanceof HTMLElement)) return;
  if (popoverEl.dataset.initialized === "true") return;
  popoverEl.dataset.initialized = "true";

  const titleEl = popoverEl.querySelector<HTMLElement>("[data-popover-title]");
  const kindEl = popoverEl.querySelector<HTMLElement>("[data-popover-kind]");
  const badgesEl = popoverEl.querySelector<HTMLElement>(
    "[data-popover-badges]"
  );
  const factsEl = popoverEl.querySelector<HTMLElement>("[data-popover-facts]");
  const bodyEl = popoverEl.querySelector<HTMLElement>("[data-popover-body]");
  const sourceEl = popoverEl.querySelector<HTMLElement>(
    "[data-popover-source]"
  );
  const linkEl = popoverEl.querySelector<HTMLAnchorElement>(
    "[data-popover-link]"
  );

  if (
    !titleEl ||
    !kindEl ||
    !badgesEl ||
    !factsEl ||
    !bodyEl ||
    !sourceEl ||
    !linkEl
  ) {
    return;
  }

  const shardCache = new Map<
    string,
    Promise<Record<string, PopoverEntry> | null>
  >();
  const hoverMedia = window.matchMedia("(hover: hover) and (pointer: fine)");

  let activeAnchor: HTMLAnchorElement | null = null;
  let openTimer: number | undefined;
  let closeTimer: number | undefined;
  let requestToken = 0;

  const clearTimers = (): void => {
    if (openTimer !== undefined) {
      window.clearTimeout(openTimer);
      openTimer = undefined;
    }
    if (closeTimer !== undefined) {
      window.clearTimeout(closeTimer);
      closeTimer = undefined;
    }
  };

  const fetchShard = (
    url: string
  ): Promise<Record<string, PopoverEntry> | null> => {
    const cached = shardCache.get(url);
    if (cached) return cached;

    const promise = fetch(url)
      .then((res) =>
        res.ok ? (res.json() as Promise<Record<string, PopoverEntry>>) : null
      )
      .catch(() => null);
    shardCache.set(url, promise);
    return promise;
  };

  const hidePopover = (): void => {
    clearTimers();
    requestToken += 1;
    if (activeAnchor) {
      if (activeAnchor.getAttribute("aria-describedby") === POPOVER_ID) {
        activeAnchor.removeAttribute("aria-describedby");
      }
      activeAnchor = null;
    }
    popoverEl.hidden = true;
  };

  const scheduleClose = (): void => {
    if (closeTimer !== undefined) window.clearTimeout(closeTimer);
    closeTimer = window.setTimeout(() => {
      hidePopover();
    }, CLOSE_DELAY_MS);
  };

  const renderEntry = (entry: PopoverEntry): void => {
    titleEl.textContent = entry.name;
    kindEl.textContent = entry.kindLabel;

    badgesEl.replaceChildren();
    badgesEl.hidden = entry.badges.length === 0;
    for (const label of entry.badges) {
      const chip = document.createElement("span");
      chip.className = "rod-popover__badge";
      chip.textContent = label;
      badgesEl.appendChild(chip);
    }

    factsEl.replaceChildren();
    factsEl.hidden = entry.facts.length === 0;
    for (const fact of entry.facts) {
      const dt = document.createElement("dt");
      dt.textContent = fact.label;
      const dd = document.createElement("dd");
      dd.textContent = fact.value;
      factsEl.append(dt, dd);
    }

    // `bodyHtml` is pre-rendered and HTML-escaped at build time by `renderMarkdownToHtml`.
    bodyEl.innerHTML = entry.bodyHtml;
    bodyEl.scrollTop = 0;

    sourceEl.textContent = entry.sourceLabel;
    linkEl.href = entry.href;
    linkEl.textContent = entry.truncated ? "Open full page →" : "Full page →";
    popoverEl.dataset.mode = entry.mode;
  };

  const showForAnchor = async (anchor: HTMLAnchorElement): Promise<void> => {
    const slug = anchor.dataset.ruleSlug;
    if (!slug) return;

    const token = ++requestToken;
    const shard = await fetchShard(slugToShardUrl(slug));
    if (token !== requestToken || !shard) return;

    const entry = shard[slug];
    if (!entry) return;

    if (
      activeAnchor &&
      activeAnchor !== anchor &&
      activeAnchor.getAttribute("aria-describedby") === POPOVER_ID
    ) {
      activeAnchor.removeAttribute("aria-describedby");
    }

    activeAnchor = anchor;
    anchor.setAttribute("aria-describedby", POPOVER_ID);
    renderEntry(entry);
    popoverEl.hidden = false;
    positionPopover(popoverEl, anchor);
  };

  const scheduleOpen = (anchor: HTMLAnchorElement, immediate = false): void => {
    if (closeTimer !== undefined) {
      window.clearTimeout(closeTimer);
      closeTimer = undefined;
    }
    if (openTimer !== undefined) {
      window.clearTimeout(openTimer);
      openTimer = undefined;
    }
    if (activeAnchor === anchor && !popoverEl.hidden) {
      return;
    }
    if (immediate) {
      void showForAnchor(anchor);
      return;
    }
    openTimer = window.setTimeout(() => {
      openTimer = undefined;
      void showForAnchor(anchor);
    }, OPEN_DELAY_MS);
  };

  document.addEventListener("mouseover", (event) => {
    if (!hoverMedia.matches) return;
    if (event.target instanceof Node && popoverEl.contains(event.target)) {
      if (closeTimer !== undefined) {
        window.clearTimeout(closeTimer);
        closeTimer = undefined;
      }
      return;
    }
    const anchor = findRuleAnchor(event.target, popoverEl);
    if (!anchor) return;
    scheduleOpen(anchor);
  });

  document.addEventListener("mouseout", (event) => {
    if (!hoverMedia.matches) return;
    const related = event.relatedTarget;
    if (related instanceof Node && popoverEl.contains(related)) return;
    const relatedAnchor = findRuleAnchor(related, popoverEl);
    if (relatedAnchor && relatedAnchor === activeAnchor) return;

    const fromAnchor = findRuleAnchor(event.target, popoverEl);
    const fromPopover =
      event.target instanceof Node && popoverEl.contains(event.target);
    if (fromAnchor || fromPopover) {
      if (openTimer !== undefined) {
        window.clearTimeout(openTimer);
        openTimer = undefined;
      }
      if (!popoverEl.hidden) scheduleClose();
    }
  });

  document.addEventListener("focusin", (event) => {
    if (event.target instanceof Node && popoverEl.contains(event.target)) {
      if (closeTimer !== undefined) {
        window.clearTimeout(closeTimer);
        closeTimer = undefined;
      }
      return;
    }
    const anchor = findRuleAnchor(event.target, popoverEl);
    if (!anchor) return;
    scheduleOpen(anchor, true);
  });

  document.addEventListener("focusout", (event) => {
    const related = event.relatedTarget;
    if (related instanceof Node && popoverEl.contains(related)) return;
    if (findRuleAnchor(related, popoverEl) === activeAnchor) return;
    scheduleClose();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !popoverEl.hidden) {
      hidePopover();
    }
  });

  document.addEventListener("pointerdown", (event) => {
    if (popoverEl.hidden) return;
    if (event.target instanceof Node && popoverEl.contains(event.target))
      return;
    if (findRuleAnchor(event.target, popoverEl)) return;
    hidePopover();
  });

  const handleViewportChange = (): void => {
    if (popoverEl.hidden || !activeAnchor) return;
    const rect = activeAnchor.getBoundingClientRect();
    const outOfView =
      rect.bottom < 0 ||
      rect.top > window.innerHeight ||
      rect.right < 0 ||
      rect.left > window.innerWidth;
    if (outOfView) {
      hidePopover();
      return;
    }
    positionPopover(popoverEl, activeAnchor);
  };

  window.addEventListener("scroll", handleViewportChange, { passive: true });
  window.addEventListener("resize", handleViewportChange, { passive: true });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initRulePopoverController, {
    once: true,
  });
} else {
  initRulePopoverController();
}
