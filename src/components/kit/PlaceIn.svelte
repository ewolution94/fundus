<!--
  A place to find: a city typed in English or German, by another name or its country, from one
  list (lib/places.ts). `zones` takes any IANA zone by its name too (Time zones); `coords` takes
  typed coordinates (Sun & moon), with the nearest city's zone. Each place found is a button with
  the tool's own line under its name (`meta`); Enter takes the first, Esc empties the field.
-->
<script lang="ts">
  import { words, locale } from '../../lib/i18n.svelte.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import { findPlaces, parseCoords, nearest, coordsText, type Place, type City } from '../../lib/places.ts';

  interface Props {
    /** The field's name for screen readers and tests ("Add a place"). */
    label: string;
    placeholder: string;
    /** The small line under a place found: its country and offset, or its coordinates. */
    meta: (place: Place) => string;
    /** A place picked; typed coordinates come with the city their zone is guessed from. */
    onpick: (place: Place, guessedFrom?: City) => void;
    /** Bare IANA zones as places too. */
    zones?: boolean;
    /** Typed coordinates as a place. */
    coords?: boolean;
    id?: string;
  }

  let { label, placeholder, meta, onpick, zones = false, coords = false, id }: Props = $props();

  const w = words({
    en: {
      found: 'Places found',
      none: 'No place called “{q}”.',
      noneZone: 'No place or zone called “{q}”.',
      noneCity: 'No city called “{q}” in the list: type its coordinates instead.',
      use: 'Use {coords}',
      guessed: 'Typed coordinates · zone guessed from {city}',
    },
    de: {
      found: 'Gefundene Orte',
      none: 'Kein Ort namens „{q}“.',
      noneZone: 'Kein Ort und keine Zone namens „{q}“.',
      noneCity: 'Keine Stadt namens „{q}“ in der Liste: tipp stattdessen ihre Koordinaten.',
      use: '{coords} nehmen',
      guessed: 'Getippte Koordinaten · Zeitzone geschätzt nach {city}',
    },
  });

  const lang = $derived(locale());
  let query = $state('');
  const typed = $derived(coords ? parseCoords(query) : null);
  const near = $derived(typed ? nearest(typed.lat, typed.lon) : null);
  const found = $derived(typed ? [] : findPlaces(query, { zones }));

  function pick(p: Place) {
    onpick(p);
    query = '';
  }

  function pickCoords() {
    if (!typed || !near) return;
    const { lat, lon } = typed;
    const name = { en: coordsText(lat, lon, 'en', shared.decimal), de: coordsText(lat, lon, 'de', shared.decimal) };
    onpick({ id: 'here', name, country: '', lat, lon, zone: near.zone }, near);
    query = '';
  }

  function keys(e: KeyboardEvent) {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (typed) pickCoords();
      else if (found.length) pick(found[0]);
    } else if (e.key === 'Escape' && query) {
      e.preventDefault();
      query = '';
    }
  }
</script>

<div class="place-in">
  <input
    {id}
    class="field"
    type="text"
    enterkeyhint="search"
    autocomplete="off"
    spellcheck="false"
    aria-label={label}
    {placeholder}
    value={query}
    oninput={(e) => (query = e.currentTarget.value)}
    onkeydown={keys}
  />
  {#if query.trim()}
    {#if typed && near}
      <ul class="found" aria-label={w('found')}>
        <li>
          <button type="button" onclick={pickCoords}>
            <b>{w('use', { coords: coordsText(typed.lat, typed.lon, lang, shared.decimal) })}</b>
            <small>{w('guessed', { city: near.name[lang] })}</small>
          </button>
        </li>
      </ul>
    {:else if found.length}
      <ul class="found" aria-label={w('found')}>
        {#each found as p (p.id)}
          <li>
            <button type="button" onclick={() => pick(p)}>
              <b>{p.name[lang]}</b>
              <small>{meta(p)}</small>
            </button>
          </li>
        {/each}
      </ul>
    {:else}
      <span class="note">{w(zones ? 'noneZone' : coords ? 'noneCity' : 'none', { q: query.trim() })}</span>
    {/if}
  {/if}
</div>

<style>
  .place-in {
    display: grid;
    gap: 8px;
    width: 100%;
    min-width: 0;
  }

  .place-in .field {
    max-width: 360px;
  }

  .found {
    list-style: none;
    margin: 0;
    padding: 0;
    width: 100%;
    max-width: 360px;
    border: 1.5px solid var(--ink);
    background: var(--card);
  }

  .found li + li {
    border-top: 1px solid var(--rule);
  }

  .found button {
    display: grid;
    width: 100%;
    min-height: 44px;
    padding: 6px 10px;
    text-align: left;
  }

  .found b {
    font-size: 15px;
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .found small {
    font-size: 12px;
    color: var(--ink-2);
  }

  @media (hover: hover) and (pointer: fine) {
    .found button:hover {
      background: var(--sunk);
    }
  }
</style>
