<!--
  Rows as a table that scrolls both ways inside its frame: NULL, numbers and BLOBs set apart, long
  texts cut (the whole text in the title). For a table being browsed, the column heads sort.
-->
<script lang="ts">
  import { ArrowDown, ArrowUp } from '@lucide/svelte';
  import { cell, type Row } from './sqlite.ts';

  interface Props {
    columns: string[];
    rows: Row[];
    /** The first row's number (for a page further in). */
    from?: number;
    label: string;
    blob: string;
    /** Sorting, when the heads sort. */
    sort?: { column: string | null; desc: boolean };
    sortLabel?: (column: string) => string;
    onsort?: (column: string) => void;
  }

  let { columns, rows, from = 1, label, blob, sort, sortLabel, onsort }: Props = $props();
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex: a frame that scrolls is reached by the keyboard -->
<div class="work sqlg" role="region" aria-label={label} tabindex="0">
  <table class="sqlg-t">
    <thead>
      <tr>
        <th scope="col" class="sqlg-n">#</th>
        {#each columns as c, i (i)}
          <th scope="col" aria-sort={sort?.column === c ? (sort.desc ? 'descending' : 'ascending') : undefined}>
            {#if onsort}
              <button type="button" class="sqlg-sort" aria-label={sortLabel?.(c)} onclick={() => onsort(c)}>
                <span>{c}</span>
                {#if sort?.column === c}{#if sort.desc}<ArrowDown aria-hidden="true" size={12} />{:else}<ArrowUp aria-hidden="true" size={12} />{/if}{/if}
              </button>
            {:else}{c}{/if}
          </th>
        {/each}
      </tr>
    </thead>
    <tbody>
      {#each rows as r, i (i)}
        <tr>
          <td class="sqlg-n">{from + i}</td>
          {#each r as v, k (k)}
            {@const c = cell(v, { blob })}
            <td class="sqlg-{c.kind}" title={c.kind === 'text' && typeof v === 'string' && v.length > 160 ? v : undefined}>{c.text}</td>
          {/each}
        </tr>
      {/each}
    </tbody>
  </table>
</div>

<style>
  .sqlg {
    overflow: auto;
    max-height: min(70vh, 560px);
    overscroll-behavior-x: contain;
  }

  .sqlg-t {
    border-collapse: separate;
    border-spacing: 0;
    min-width: 100%;
    font-size: 13px;
    line-height: 1.35;
  }

  th,
  td {
    padding: 7px 10px;
    border-bottom: 1px solid var(--rule);
    text-align: left;
    white-space: nowrap;
    max-width: 36ch;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  td + td,
  th + th {
    border-left: 1px solid var(--rule);
  }

  thead th {
    position: sticky;
    top: 0;
    z-index: 1;
    background: var(--card);
    border-bottom: 1.5px solid var(--ink);
    font-family: var(--mono);
    font-size: 10px;
    font-weight: 400;
    color: var(--ink-2);
  }

  .sqlg-sort {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: 28px;
    font: inherit;
    color: var(--ink);
    text-align: left;
  }

  .sqlg-sort:hover span {
    text-decoration: underline;
  }

  th[aria-sort] .sqlg-sort {
    font-weight: 700;
  }

  .sqlg-n {
    text-align: right;
    font-family: var(--mono);
    font-size: 11px;
    color: var(--ink-2);
  }

  .sqlg-num {
    text-align: right;
    font-family: var(--mono);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }

  .sqlg-null,
  .sqlg-blob {
    font-family: var(--mono);
    font-size: 11px;
    color: var(--ink-2);
  }
</style>
