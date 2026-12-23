<!--
  Settings, the family's way (Folio's ewo-sheet, General first with ewo-settings-basics), then the
  shared settings every tool reads. Sections, a page each (the user's pick, 2026-11-27), drawn by
  Folio's <ewo-settings-sections> since 2026-12-07 (it began here):

  - On a phone the sheet opens on the list of sections, each with its values in short and a chevron;
    a tap opens its page inside the sheet, with a back arrow in the header. Back, or Esc, returns to
    the list; Esc on the list closes the sheet.
  - On a computer (Folio's card, from 720 px, `wide`) two panes: the sections as vertical tabs on the
    left, the chosen one on the right; it opens on General. The panes keep one height, so the card
    doesn't jump from section to section.

  Each page folds its settings' tools into one line ("Used by 9 tools", sections/Used.svelte).

  The Feedback button (<ewo-feedback>, Dashboard's, loaded by lib/feedback.ts) sits where it's seen from
  any section: under the list on a phone, in the footer beside the links on a computer. What Fundus does
  with your data goes behind its round i (its `info` slot); until its script has defined it (Dashboard
  off or down) those words show as plain text.
-->
<script lang="ts">
  import { untrack, type Component } from 'svelte';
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

  // Folio's sheet becomes a card from 720 px: two panes there, and the footer with them.
  const cardQuery = matchMedia('(min-width: 720px)');
  let twoPanes = $state(cardQuery.matches);
  $effect(() => {
    const change = (e: MediaQueryListEvent) => (twoPanes = e.matches);
    cardQuery.addEventListener('change', change);
    return () => cardQuery.removeEventListener('change', change);
  });

  // The content stays until the sheet's `close`, which fires after its exit animation.
  let shown = $state(false);
  /** The section it opens on (a tool's "Change"); none is the list on a phone, General on a computer. */
  let start = $state<SectionId | null>(null);
  /** The pages' "Used by" line, open or folded, for the whole visit. */
  let usesOpen = $state(false);

  $effect(() => {
    if (!ui.settings) return;
    untrack(() => {
      shown = true;
      if (request.section && SECTIONS.includes(request.section)) start = request.section;
      request.section = null;
    });
  });

  $effect(() => {
    if (shown) void refreshDownloads();
  });

  // The element goes back to its list itself when the sheet closes.
  function closed() {
    shown = false;
    ui.settings = false;
    start = null;
    usesOpen = false;
  }
</script>

{#snippet feedback(variant?: 'button')}
  <ewo-feedback {variant}><p slot="info">{t('settings.privacy')}</p></ewo-feedback>
{/snippet}

{#snippet links()}
  <a href="/about" onclick={(e) => ((ui.settings = false), nav(e))}>{t('about.title')}</a> · <a href="/licences" onclick={(e) => ((ui.settings = false), nav(e))}>{t('settings.licences')}</a>
{/snippet}

<ewo-sheet class="settings" wide open={ui.settings} label={t('settings.title')} oncancel={() => (ui.settings = false)} onclose={closed}>
  <span slot="heading" class="heading"><b>{t('settings.title')}</b><span class="sub">{t('settings.line')}</span></span>

  {#if shown}
    <ewo-settings-sections section={start ?? ''} label={t('settings.sections')} back-label={t('settings.back')}>
      {#each SECTIONS as id (id)}
        {@const Page = PAGES[id]}
        <section class="section" data-section={id} data-name={sectionName(id)} data-summary={summary(id)}>
          <Page />
          <Used uses={uses(id)} bind:open={usesOpen} />
        </section>
      {/each}
      <!-- One Feedback button in the page at a time: this one on a phone, the footer's on a computer. -->
      {#if !twoPanes}
        <div slot="below">
          <div class="feedback row">{@render feedback()}</div>
          <p class="links">{@render links()}</p>
        </div>
      {/if}
    </ewo-settings-sections>
  {/if}

  {#if shown && twoPanes}
    <div slot="footer" class="footer">
      <p class="links foot-line">{@render links()}</p>
      <div class="feedback">{@render feedback('button')}</div>
    </div>
  {/if}
</ewo-sheet>

<style>
  /* The header: "Settings" with its line; on a phone's page Folio's sheet shows the way back and the
     section (its page parts), in the same type. */
  .heading {
    display: grid;
  }

  .heading b,
  .settings::part(page-title) {
    font-size: 25px;
    font-weight: 800;
    letter-spacing: -0.035em;
    line-height: 1;
  }

  .sub,
  .settings::part(page-line) {
    font-family: var(--mono);
    font-size: 9.5px;
    text-transform: uppercase;
    color: var(--ink-2);
    margin-top: 4px;
    font-weight: 400;
  }

  /* Fundus's focus ring on the parts that are Folio's (its own is the fainter --ewo-focus). */
  .settings::part(back):focus-visible,
  ewo-settings-sections::part(row):focus-visible,
  ewo-settings-sections::part(tab):focus-visible {
    outline: 2px solid var(--ink);
    outline-offset: 2px;
  }

  /* The list's values in short, in mono (.m). */
  ewo-settings-sections::part(summary) {
    font-family: var(--mono);
    font-size: 11px;
    letter-spacing: -0.01em;
    font-variant-numeric: tabular-nums;
  }

  /* Each section a container for its rows (Row.svelte: side by side once it's wide). */
  .section {
    container: settings / inline-size;
  }

  /* ── Both ─────────────────────────────────────────────────────────────────────────── */

  .links,
  .feedback:has(ewo-feedback:not(:defined)) {
    font-size: 13px;
    color: var(--ink-2);
  }

  .links {
    padding: 16px 0 12px;
  }

  .links a {
    color: var(--ink);
    text-underline-offset: 3px;
  }

  .foot-line {
    padding: 0;
  }

  /* The Feedback button: a row under the list on a phone, the footer's end on a computer. */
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
</style>
