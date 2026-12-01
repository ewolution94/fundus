<!--
  Settings, the family's way (Folio's ewo-sheet, General first with ewo-settings-basics), then the
  shared settings every tool reads. Sections, a page each (the user's pick, 2026-11-27):

  - On a phone the sheet opens on the list of sections, each with its values in short and a chevron;
    a tap opens its page inside the sheet, with a back arrow in the header. Back, or Esc, returns to
    the list; Esc on the list closes the sheet.
  - On a computer (Folio's card, from 720 px, `wide`) two panes: the sections as vertical tabs on the
    left, the chosen one on the right; it opens on General. The panes keep one height, so the card
    doesn't jump from section to section.

  Each page folds its settings' tools into one line ("Used by 9 tools", sections/Used.svelte).

  The Feedback button (<ewo-feedback>, Dashboard's, loaded by lib/feedback.ts) sits where it's seen from
  any section: under the list on a phone, in the footer beside the privacy line on a computer. Until
  its script has defined it (Dashboard off or down) it takes no room.
-->
<script lang="ts">
  import { tick, untrack, type Component } from 'svelte';
  import { ArrowLeft, ChevronRight } from '@lucide/svelte';
  import { ui } from '../lib/prefs.svelte.ts';
  import { t } from '../lib/i18n.svelte.ts';
  import { nav } from '../lib/router.svelte.ts';
  import General from './settings/General.svelte';
  import Photos from './settings/Photos.svelte';
  import Paper from './settings/Paper.svelte';
  import Files from './settings/Files.svelte';
  import Shelf from './settings/Shelf.svelte';
  import Downloads from './settings/Downloads.svelte';
  import Memory from './settings/Memory.svelte';
  import Keys from './settings/Keys.svelte';
  import Used from './settings/Used.svelte';
  import { SECTIONS, refreshDownloads, request, sectionName, summary, uses, type SectionId } from './settings/sections.svelte.ts';

  const PAGES: Record<SectionId, Component> = { general: General, photos: Photos, paper: Paper, files: Files, shelf: Shelf, downloads: Downloads, memory: Memory, keys: Keys };

  // Folio's sheet becomes a card from 720 px: two panes there, the list and its pages below.
  const cardQuery = matchMedia('(min-width: 720px)');
  let twoPanes = $state(cardQuery.matches);
  $effect(() => {
    const change = (e: MediaQueryListEvent) => (twoPanes = e.matches);
    cardQuery.addEventListener('change', change);
    return () => cardQuery.removeEventListener('change', change);
  });

  let sheet = $state<HTMLElement>();
  let heading = $state<HTMLElement>();

  // The content stays until the sheet's `close`, which fires after its exit animation.
  let shown = $state(false);
  /** The section chosen; none is the phone's list (and General on a computer). */
  let current = $state<SectionId | null>(null);
  /** Moved since it opened (the first view doesn't slide in), and which way. */
  let moved = $state(false);
  let backwards = $state(false);
  /** The pages' "Used by" line, open or folded, for the whole visit. */
  let usesOpen = $state(false);

  const section = $derived<SectionId | null>(current ?? (twoPanes ? 'general' : null));

  $effect(() => {
    if (!ui.settings) return;
    untrack(() => {
      shown = true;
      if (request.section && SECTIONS.includes(request.section)) current = request.section;
      request.section = null;
    });
  });

  $effect(() => {
    if (shown) void refreshDownloads();
  });

  function closed() {
    shown = false;
    ui.settings = false;
    current = null;
    moved = backwards = usesOpen = false;
  }

  /** The sheet's own scroller (its body part) back to the top for a new page. */
  function toTop() {
    sheet?.shadowRoot?.querySelector('[part="body"]')?.scrollTo(0, 0);
  }

  async function show(id: SectionId) {
    moved = true;
    backwards = false;
    current = id;
    toTop();
    if (twoPanes) return;
    await tick();
    heading?.focus({ preventScroll: true });
  }

  /** Back to the phone's list, with the focus on the row it left; a ring only after a key. */
  async function back(byKey: boolean) {
    const from = current;
    moved = backwards = true;
    current = null;
    toTop();
    await tick();
    sheet?.querySelector<HTMLElement>(`[data-section="${from}"]`)?.focus({ preventScroll: true, focusVisible: byKey } as FocusOptions);
  }

  // Esc on a page goes back to the list; on the list (and on a computer) Folio's sheet closes. A
  // "Used by" name showing takes the first Esc itself (UsedBy, in the capture phase).
  function keys(e: KeyboardEvent) {
    if (e.key !== 'Escape' || e.defaultPrevented || twoPanes || !current) return;
    e.preventDefault();
    void back(true);
  }

  $effect(() => {
    const el = sheet;
    el?.addEventListener('keydown', keys);
    return () => el?.removeEventListener('keydown', keys);
  });

  // The tabs: Up and Down (Home, End) choose, as a vertical tab list does.
  function arrows(e: KeyboardEvent) {
    if (!section) return;
    const i = SECTIONS.indexOf(section);
    const last = SECTIONS.length - 1;
    const next = { ArrowDown: i === last ? 0 : i + 1, ArrowUp: i === 0 ? last : i - 1, Home: 0, End: last }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const id = SECTIONS[next];
    void show(id);
    void tick().then(() => document.getElementById(`settings-tab-${id}`)?.focus());
  }
</script>

{#snippet privacy()}
  {t('settings.privacy')} <a href="/licences" onclick={(e) => ((ui.settings = false), nav(e))}>{t('settings.licences')}</a>
{/snippet}

{#snippet page(id: SectionId)}
  {@const Page = PAGES[id]}
  <Page />
  <Used uses={uses(id)} bind:open={usesOpen} />
{/snippet}

<ewo-sheet bind:this={sheet} class="settings" wide open={ui.settings} label={t('settings.title')} oncancel={() => (ui.settings = false)} onclose={closed}>
  {#if !twoPanes && section}
    <span slot="heading" class="heading on-page" class:slide={moved}>
      <button type="button" class="back" aria-label={t('settings.back')} onclick={(e) => back(e.detail === 0)}><ArrowLeft aria-hidden="true" /></button>
      <span class="titles">
        <h2 tabindex="-1" bind:this={heading}>{sectionName(section)}</h2>
        <span class="sub">{t('settings.title')}</span>
      </span>
    </span>
  {:else}
    <span slot="heading" class="heading" class:slide={moved && !twoPanes} class:backwards><b>{t('settings.title')}</b><span class="sub">{t('settings.line')}</span></span>
  {/if}

  {#if shown}
    {#if twoPanes && section}
      <div class="panes">
        <div class="tabs" role="tablist" aria-orientation="vertical" aria-label={t('settings.sections')} tabindex="-1" onkeydown={arrows}>
          {#each SECTIONS as id (id)}
            <button
              type="button"
              role="tab"
              id="settings-tab-{id}"
              aria-selected={id === section}
              aria-controls="settings-pane"
              tabindex={id === section ? 0 : -1}
              onclick={() => id !== section && show(id)}>{sectionName(id)}</button
            >
          {/each}
        </div>
        {#key section}
          <div class="pane" class:slide={moved} id="settings-pane" role="tabpanel" aria-labelledby="settings-tab-{section}">
            <h3 class="h">{sectionName(section)}</h3>
            {@render page(section)}
          </div>
        {/key}
      </div>
    {:else}
      <div class="stage">
        {#key section}
          <div class="view" class:slide={moved} class:backwards>
            {#if section}
              <div class="page">{@render page(section)}</div>
            {:else}
              <ul class="sections">
                {#each SECTIONS as id (id)}
                  <li>
                    <button type="button" class="go" data-section={id} aria-label={sectionName(id)} aria-describedby="settings-sum-{id}" onclick={() => show(id)}>
                      <b>{sectionName(id)}</b>
                      <span class="sum m" id="settings-sum-{id}">{summary(id)}</span>
                      <ChevronRight aria-hidden="true" />
                    </button>
                  </li>
                {/each}
              </ul>
              <div class="feedback row"><ewo-feedback></ewo-feedback></div>
              <p class="privacy">{@render privacy()}</p>
            {/if}
          </div>
        {/key}
      </div>
    {/if}
  {/if}

  {#if shown && twoPanes}
    <div slot="footer" class="footer">
      <p class="privacy foot-line">{@render privacy()}</p>
      <span class="feedback"><ewo-feedback variant="button"></ewo-feedback></span>
    </div>
  {/if}
</ewo-sheet>

<style>
  /* The header: "Settings" with its line, or on a phone's page the way back and the section. */
  .heading {
    display: grid;
  }

  .heading b,
  h2 {
    font-size: 25px;
    font-weight: 800;
    letter-spacing: -0.035em;
    line-height: 1;
  }

  .sub {
    font-family: var(--mono);
    font-size: 9.5px;
    text-transform: uppercase;
    color: var(--ink-2);
    margin-top: 4px;
    font-weight: 400;
  }

  .on-page {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .titles {
    display: grid;
    min-width: 0;
  }

  h2 {
    margin: 0;
    overflow-wrap: anywhere;
  }

  /* The heading takes the focus when its page opens, for screen readers; it isn't a control. */
  h2:focus,
  h2:focus-visible {
    outline: none;
  }

  /* The same round button as the sheet's close, on the other side. */
  .back {
    flex: none;
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    margin: -4px 0 -4px -4px;
    border-radius: 50%;
    color: var(--ewo-fg-2);
  }

  .back::before {
    content: '';
    grid-area: 1 / 1;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: var(--ewo-fill-2);
  }

  .back :global(svg) {
    grid-area: 1 / 1;
    width: 18px;
    height: 18px;
    position: relative;
  }

  @media (hover: hover) and (pointer: fine) {
    .back:hover {
      color: var(--ewo-fg);
    }

    .back:hover::before {
      background: var(--ewo-fill-3);
    }
  }

  /* ── The phone: the list, then a page ─────────────────────────────────────────────── */

  /* A container for the rows (side by side once it's wide), and a clip for the slide, a little wider
     than the content so focus rings stay whole. Below 720 px the sheet keeps one height from list to
     page: as tall as it gets, less its grip, header and Safari's toolbar room (Folio's sheet.js). */
  .stage {
    container: settings / inline-size;
    margin-inline: -8px;
    padding-inline: 8px;
    overflow-x: clip;
    min-height: calc(min(92dvh, 900px) - 171px - env(safe-area-inset-bottom));
  }

  @media (display-mode: standalone) {
    .stage {
      min-height: calc(min(92dvh, 900px) - 119px - env(safe-area-inset-bottom));
    }
  }

  .sections {
    list-style: none;
    margin: 0;
    padding: 0;
    border-top: 1.5px solid var(--ink);
  }

  .sections li {
    border-bottom: 1px solid var(--rule);
  }

  .go {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-height: 52px;
    padding: 8px 0;
    text-align: left;
  }

  .go b {
    flex: none;
    font-size: 16px;
    font-weight: 600;
  }

  .sum {
    flex: 1;
    min-width: 0;
    text-align: right;
    color: var(--ink-2);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .go :global(svg) {
    flex: none;
    width: 18px;
    height: 18px;
    margin-right: -3px;
    color: var(--ink-2);
  }

  @media (hover: hover) and (pointer: fine) {
    .go:hover b {
      text-decoration: underline;
      text-underline-offset: 3px;
    }

    .go:hover :global(svg) {
      color: var(--ink);
    }
  }

  .page {
    border-top: 1.5px solid var(--ink);
  }

  /* ── The computer: two panes ──────────────────────────────────────────────────────── */

  /* One height for every section, inside Folio's card (its max-height less the header, the body's
     padding and the footer), so neither the card nor the tabs move. The clip keeps the slide from
     widening the sheet's scroller; the margin leaves room for focus rings. */
  .panes {
    display: grid;
    grid-template-columns: 10.5rem minmax(0, 1fr);
    height: max(240px, min(520px, calc(80dvh - 200px)));
    margin-inline: -6px;
    padding-inline: 6px;
    overflow: clip;
  }

  .tabs {
    display: grid;
    align-content: start;
    gap: 2px;
    padding: 4px 14px 4px 0;
    border-right: 1px solid var(--rule);
    overflow-y: auto;
    outline: none;
  }

  [role='tab'] {
    min-height: 38px;
    padding: 6px 8px 6px 11px;
    border-left: 3px solid transparent;
    text-align: left;
    font-size: 15px;
    font-weight: 600;
    color: var(--ink-2);
  }

  [role='tab'][aria-selected='true'] {
    color: var(--ink);
    border-left-color: var(--ink);
  }

  @media (hover: hover) and (pointer: fine) {
    [role='tab'][aria-selected='false']:hover {
      color: var(--ink);
    }
  }

  .pane {
    container: settings / inline-size;
    min-width: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 0 6px 12px 24px;
  }

  .pane > .h {
    padding-top: 4px;
  }

  /* ── Both ─────────────────────────────────────────────────────────────────────────── */

  .privacy {
    font-size: 13px;
    color: var(--ink-2);
    padding: 16px 0 12px;
  }

  .privacy a {
    color: var(--ink);
    text-underline-offset: 3px;
  }

  .foot-line {
    padding: 0;
  }

  /* The Feedback button: a row of the list on a phone, the footer's end on a computer. */
  .feedback:has(ewo-feedback:not(:defined)) {
    display: none;
  }

  .feedback.row {
    padding: 12px 0;
    border-bottom: 1px solid var(--rule);
  }

  .footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
  }

  .footer .feedback {
    flex: none;
  }

  /* A short slide between the list and a page, and between sections: from the right going in, from
     the left coming back. None under reduced motion, and none for the first view (the sheet itself
     is rising then). */
  @media (prefers-reduced-motion: no-preference) {
    .slide {
      animation: slide-in 200ms var(--ewo-ease, ease-out);
    }

    .slide.backwards {
      animation-name: slide-back;
    }

    .pane.slide {
      animation-duration: 160ms;
    }
  }

  @keyframes slide-in {
    from {
      opacity: 0;
      translate: 24px 0;
    }
  }

  @keyframes slide-back {
    from {
      opacity: 0;
      translate: -24px 0;
    }
  }
</style>
