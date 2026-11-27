<!--
  A colour to pick: a square swatch in an ink border that opens the browser's own picker, with its
  hex beside it in mono. The words are for screen readers (the spec row's label is beside it, or the
  tool's own words around it); a tool keeps its own presets next to it.
-->
<script lang="ts">
  interface Props {
    /** '#rrggbb'; anything else shows white. */
    value: string;
    /** For screen readers, and the swatch's title. */
    label: string;
    oninput: (hex: string) => void;
    id?: string;
  }

  let { value, label, oninput, id }: Props = $props();

  const hex = $derived(/^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : '#ffffff');
</script>

<span class="colour-in">
  <input {id} type="color" value={hex} aria-label={label} title={label} oninput={(e) => oninput(e.currentTarget.value.toLowerCase())} />
  <code>{hex.toUpperCase()}</code>
</span>

<style>
  .colour-in {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    vertical-align: middle;
  }

  input {
    -webkit-appearance: none;
    appearance: none;
    flex: none;
    box-sizing: border-box;
    width: 40px;
    height: 40px;
    margin: 0;
    padding: 0;
    border: 1.5px solid var(--ink);
    border-radius: 0;
    background: none;
    cursor: pointer;
  }

  input::-webkit-color-swatch-wrapper {
    padding: 0;
  }

  input::-webkit-color-swatch {
    border: 0;
    border-radius: 0;
  }

  input::-moz-color-swatch {
    border: 0;
    border-radius: 0;
  }

  code {
    font-family: var(--mono);
    font-size: 13px;
    font-weight: 400;
    font-variant-numeric: tabular-nums;
    color: var(--ink);
  }
</style>
