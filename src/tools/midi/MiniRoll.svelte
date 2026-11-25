<!--
  A lane's small piano roll: the whole song across its width. The still picture is drawn once into a
  canvas of its own; while the music plays, each frame lays it down again with the playhead and the
  notes sounding there.
-->
<script lang="ts">
  import { paintMini, longestOf, type Colors, type Roll } from './paint.ts';

  interface Props {
    roll: Roll;
    end: number;
    bars: number[];
    colors: Colors | null;
    dim: boolean;
    at: number | null;
    height?: number;
  }

  let { roll, end, bars, colors, dim, at, height = 52 }: Props = $props();

  let box: HTMLSpanElement;
  let canvas: HTMLCanvasElement;
  let width = $state(0);
  const longest = $derived(longestOf(roll.notes));

  $effect(() => {
    const size = new ResizeObserver(([entry]) => (width = Math.round(entry.contentRect.width)));
    size.observe(box);
    return () => size.disconnect();
  });

  // Not state: what the still picture was drawn from, and the picture.
  let drawn: unknown[] = [];
  let still: HTMLCanvasElement | null = null;

  $effect(() => {
    const inputs = [width, height, roll, end, bars, colors, dim];
    const playhead = at;
    if (!width || !colors || !canvas) return;
    const dpr = Math.min(3, devicePixelRatio || 1);
    if (inputs.some((v, i) => v !== drawn[i])) {
      drawn = inputs;
      still ??= document.createElement('canvas');
      still.width = canvas.width = Math.round(width * dpr);
      still.height = canvas.height = Math.round(height * dpr);
      const sc = still.getContext('2d')!;
      sc.setTransform(dpr, 0, 0, dpr, 0, 0);
      paintMini(sc, width, height, roll, end, bars, colors, dim, null, longest);
    }
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(still!, 0, 0);
    if (playhead !== null) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      paintMini(ctx, width, height, roll, end, bars, colors, dim, playhead, longest);
    }
  });
</script>

<span class="mini" bind:this={box} style:height="{height}px">
  <canvas bind:this={canvas} style:width="{width}px" style:height="{height}px"></canvas>
</span>

<style>
  .mini {
    display: block;
    position: relative;
    width: 100%;
    min-width: 0;
  }

  canvas {
    display: block;
  }
</style>
