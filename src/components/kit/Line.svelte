<!--
  One line of a receipt: what it is, a dotted leader, the value in mono, and Copy. `hl` puts the
  value under the highlighter (the answer), `total` sets the line heavier. A value too long to sit
  beside its label goes onto a line of its own below it, at the right, with its Copy (a flex row that
  wraps); Copy goes under it when even that is too narrow, and a value too long for a line breaks
  between digits. Nothing runs over the label. `wrap` lets a value
  made of words (a CSS colour code) break at its spaces first, a size smaller on a phone.
-->
<script lang="ts">
  import CopyButton from './CopyButton.svelte';

  interface Props {
    label: string;
    value: string;
    /** What Copy copies, when it isn't the shown value (a number without its grouping). */
    copy?: string | null;
    hl?: boolean;
    total?: boolean;
    wrap?: boolean;
  }

  let { label, value, copy, hl = false, total = false, wrap = false }: Props = $props();
</script>

<!-- `answer`, not `hl`: the global .hl draws the highlighter across the whole box. -->
<div class="line" class:answer={hl} class:total class:wrap>
  <span class="lab">{label}</span>
  <span class="lead" aria-hidden="true"></span>
  <span class="end">
    <span class="val">{value}</span>
    {#if copy !== null}<CopyButton text={copy ?? value} />{/if}
  </span>
</div>

<style>
  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    column-gap: 10px;
    row-gap: 2px;
    padding: 11px 0;
    border-bottom: 1px dashed var(--rule);
  }

  .line:last-child {
    border-bottom: 0;
  }

  /* A label can be typed (a person's name in a bill): one long word breaks rather than widen it. */
  .lab {
    font-size: 15px;
    font-weight: 600;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  /* The leader fills what's left of the label's line; when the value wraps under it, it runs to
     the edge, pointing down at it. */
  .lead {
    flex: 1 1 12px;
    align-self: center;
    border-bottom: 1.5px dotted var(--ink-2);
    opacity: 0.6;
  }

  /* The value and its Copy, at the right: together on the label's line when they fit, on a line of
     their own below it when they don't, Copy under the value when even that is too narrow. */
  .end {
    margin-left: auto;
    min-width: 0;
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    align-items: baseline;
    column-gap: 10px;
    row-gap: 4px;
  }

  .val {
    min-width: 0;
    font-family: var(--mono);
    font-size: 15px;
    font-variant-numeric: tabular-nums;
    text-align: right;
    overflow-wrap: anywhere;
  }

  .wrap .val {
    overflow-wrap: break-word;
  }

  @media (max-width: 419px) {
    .wrap .val {
      font-size: 13px;
    }
  }

  .end > :global(:last-child:not(.val)) {
    flex: none;
  }

  .answer .val {
    background: var(--mark);
    color: var(--mark-ink);
    padding: 0 5px;
  }

  .total .lab {
    font-size: 17px;
    font-weight: 800;
  }

  .total .val {
    font-size: 17px;
    font-weight: 500;
  }
</style>
