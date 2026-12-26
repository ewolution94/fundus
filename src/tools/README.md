# Writing a tool

Every tool is one folder here, named after its id in `shared/catalog.mjs` (the catalog already
holds its number, address, names, description, synonyms, what it takes and gives, and which shared
settings it reads). The app finds the folder by itself: the home, search, the address, chaining and
the page head all come from the catalog. **Shrink a photo (`shrink/`) and Percent & VAT
(`percent/`) are the references**: one for files, one for numbers. Read both before starting.

```
src/tools/<id>/Tool.svelte     the tool (loaded only when it opens)
src/tools/<id>/<id>.ts         its logic, with no DOM: tested in node
src/tools/<id>/drawer.svg      its drawer's icon on the home's wall (48 grid, 2 px lines)
src/tools/<id>/drawer.css      its drawer's move on hover (round 4 on; earlier tools keep theirs in
                               components/drawers.css, which is the pattern to copy)
src/tools/<id>/plate.ts        its specimen plate in the page head (lib/plate.ts; check it with
                               node tests/plates/sheet.mjs <id>)
tests/tools/<id>.test.mjs      unit tests of that logic (node --test)
tests/e2e/<id>.e2e.mjs         the tool end to end in a browser with real files
```

## The promise

- **Nothing leaves the device.** No `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`,
  `sendBeacon`, remote import or remote worker, in a tool or a library it uses.
  `tests/local-only.test.mjs` scans the source; every e2e test fails on any request that isn't a GET
  to our own origin. The CSP allows `connect-src 'self'` only. The camera (QR scanning) is allowed;
  its stream never leaves the page.
- **Files live in memory only.** Never store a file, a picture or what someone typed or pasted
  (a password, a text, a JSON). Options are kept (below); content is not.
- **Results are ready before Save is tapped.** On the iPhone, Save opens the share sheet, and Safari
  only allows that straight from the tap: compute first, then let `SaveButton` hand them out.

## The component

```svelte
<script lang="ts">
  let { tool, items }: { tool: Tool; items: Item[] } = $props();
</script>
```

- `tool` is the catalog entry. `items` is what waited in the inbox (dropped or pasted on the home,
  or a result from another tool): `files(items)` and `texts(items)` from `lib/inbox.svelte.ts`.
  Read them once, at setup, inside `untrack(() => …)`.
- A tool that sends a part of its work to another tool and wants it back (Song to video's picture)
  sets the rest aside with `parked.park(tool.id, work)` (`lib/parked.svelte.ts`) before `go()`, and
  takes it up with `parked.take(tool.id)` at setup; `NextTools` offers the waiting tool first.
- The page around the tool (crumbs, the h1, the description, Pin, "Worked on this device") is the
  shell's. The tool renders only its own body.
- **Words:** every visible string through `words({ en, de })` from `lib/i18n.svelte.ts`, with
  `{name}` placeholders; `w('key', { name })`. Both languages, written for people: short, plain,
  present tense, `du` in German, no exclamation marks. The UI words follow the round-2 looks
  (`plans/fundus/looks.html` in the workspace): "Save", "Add photos", "Copy".
  The house lines (the coherence pass, 2026-11-26): a drop well says "Drop a photo here, or choose
  one" / "Drop photos here, or choose them" ("Foto hier ablegen oder auswählen", no article); a
  placeholder is in the infinitive ("Text tippen oder einfügen"), an empty state speaks to `du`
  ("Tipp einen Link: …", "Füg … ein"), lower case after a colon; "Remove"/"Entfernen" for taking
  something out, "Cancel"/"Abbrechen" for stopping long work, "speichern" (never "sichern"); an
  ellipsis follows the word without a space ("Reading…"); a failure is `note bad` with
  `role="alert"` and never leaves a busy line standing; Esc inside an editor lets the chosen box
  go (`preventDefault()`), and only a second Esc leaves the tool.
  Shared looks (2026-11-27): a slider is `<input type="range" class="range">` and takes its look from
  `app.css` (the marker-yellow square handle, the user's pick; a tool styles only its own track, like
  Ring light's warmth ramp); a tool's one big play/listen/flip/full-screen button is `.btn.main`
  (`.btn.main.ink` while it's off); where several files share one big view, a tap on the file's row
  shows it there (`FileRow`'s `onpick`/`chosen`, the user's pick), never an icon of its own; a PDF page
  or printed sheet drawn in a tool uses `--paper`, `--paper-ink`, `--paper-rule`, `--paper-mute` and
  `--paper-sunk`, and `--paper-bad` for a failure drawn on it (white in dark mode too); a colour is picked with `ColourIn`.
- **Options the tool keeps:** `const o = remember('<id>', { mode: 'a' as 'a' | 'b', … })` at the top
  of the script; `o.mode = 'b'` saves it. Only choices, never content.
- **Shared settings:** read `shared.photoFormat`, `shared.quality` (0–100), `shared.stripLocation`,
  `shared.pageSize` ('a4' | 'letter'), `shared.units` ('metric' | 'imperial'), `shared.decimal`
  ('comma' | 'point'), `shared.week` ('iso' | 'us'), `shared.homeZone`, `shared.endBar`, `shared.names`
  ('suffix' | 'same'), `shared.passwordWords` ('en' | 'de'), from `lib/settings.svelte.ts`. Change
  one from inside the tool only with `setShared(key, value, message)`, whose toast says what changed
  for every tool ("Every photo tool now saves WebP", with Undo), and put `<SharedNote chip="photo" />`
  under that control (`<SharedNote setting="csv" />` or `"units"` for a setting that reaches across
  shelves). The catalog's `shared` must list exactly what the code reads (`tests/shared.test.mjs`);
  `decimal` is the exception: every number is written with it, so only the number tools list it.
  A tool that can save several files at once (a SaveButton with a `zipName`) lists `zipFrom`.

## Layout: a spec sheet

```svelte
<div class="cols">
  <div class="stack"> the thing worked on: DropWell, the plate, FileRows, a text area </div>
  <div class="stack">
    <dl class="spec">
      <div><dt>Format</dt><dd><Seg … /></dd></div>
      <div><dt>Result</dt><dd><div class="big"><b>1.2 MB</b><s>3.8 MB</s><em>−68 %</em></div></dd></div>
    </dl>
    <SaveButton … />  <NextTools … />
  </div>
</div>
```

Two columns from 760 px, one on a phone. Global classes (`src/app.css`), don't give your own
elements these names for something else: `cols` (`.even` for equal halves, `> .wide` spans both),
`stack`, `spec`, `h` (a section heading over an ink rule, `<em>` for its note on the right), `big`,
`plate` (a framed picture: `.frame` holds the img or canvas, `figcaption` the facts), `work` (a
framed working area), `field` (a text input or textarea), `mono-out` (monospaced output text),
`btn` (`.small`, `.ink`), `link`, `note` (`.bad`), `error`, `label`, `m`, `u`, `hl` (the
highlighter), `sr` (screen readers only), `save`, `foot`.

Colours only from the tokens: `--ink`, `--ink-2` (secondary text), `--bg`, `--card`, `--sunk`,
`--rule`, `--mark` (the highlighter yellow, always with `--mark-ink` on it), `--ok`, `--bad`;
`--mono` and `--sans` for type. They switch with light and dark by themselves. One yellow mark per
screen region: the choice, or the answer. No other colour, no shadows, no rounded corners above 2 px.

## The kit (`src/components/kit/`)

| Component | For |
|---|---|
| `DropWell` | Files in: tap for the picker, drop on it, or paste anywhere while it's shown. `accept`, `multiple`, `title`, `hint`, `compact` (the "add more" well under a list), `onfiles(files)` |
| `FileRow` | One file: `name`, `meta`, `thumb` (object URL), `onremove`, an `actions` snippet for its buttons; `onpick`, `chosen` and `pickLabel` where the row picks the file shown in the tool's big view (the whole row is the button; the one shown has the thick left bar) |
| `Seg` | A choice of a few (radios): `label`, `value`, `options [{ value, label, disabled?, title? }]`, `onchange`, `large` for a tool's main mode |
| `Check` | On or off (a switch): `checked`, `label`, `hint`, `onchange` |
| `NumIn` | A number to type, big and underlined: `value` (the text as typed), `label`, `unit`, `prefix`, `size` ('big' or 'mid'), `width`, `oninput`. Read it with `parseNumber()` |
| `Receipt` + `Line` | Results as a receipt: `Line label value copy hl total wrap`; `copy` is what Copy copies (a plain number), `null` for no Copy. A value too long for its label's line goes below it at the right, and breaks between digits if even that's too narrow; `wrap` lets a value made of words (a CSS colour code) break at its spaces first |
| `Enlarge` | The lightbox's button (`lib/lightbox.svelte.ts`): a square at the top right of a preview's box (`.plate > .frame` is `position: relative`), `inline` to set it in a row. `of()` gives `{ source, label }` (a URL, Blob, canvas, `<img>` or `<svg>`) or `{ pieces, index }` for a set it steps through. Every preview of a picture, page or drawing has one; where a click on the preview does nothing else, the preview opens it too (Make icons) |
| `ColourIn` | A colour to pick: one button (swatch, hex in mono, the palette mark) that opens Folio's `<ewo-colour-picker>` in a panel: under it on a computer, the screen's width on a phone; Done, a tap outside or Esc closes it. `value` ('#rrggbb'), `label`, `oninput(hex)`, `id`; `caption` (a word on the button, "Own"), `bare` (no hex, beside a field that shows it), `chosen` (the marker ring), `onopen`. A picker shown inline is `<ewo-colour-picker nofield>` (Colours) |
| `PlaceIn` | A city to find (one list in `lib/cities.ts`, the search in `lib/places.ts`, other names and spellings too): `label`, `placeholder`, `meta(place)` for its line, `onpick(place, guessedFrom?)`, `zones` (bare IANA zones as places, Time zones), `coords` (typed coordinates, Sun & moon), `id` |
| `DateIn` (`tools/dates/DateIn.svelte`) | A date, or with `type="time"` a time of day, in the one look: `value`, `label`, `oninput`, `today` + `todayLabel` for a Today link, `hint` for a short line beside it |
| `CopyButton` | Copy a text: `text`, `variant` ('tag' or 'button') |
| `SaveButton` | The Save bar: `outputs` (`{ blob, name }[]`, or null while not ready), `busy`, `zipName`, `tool`, `label`. Share sheet on a phone, download elsewhere, a ZIP from the Many files count on. On a phone it's sticky at the thumb and starts right of the way back's square where they meet (`use:dock` from `lib/dock.ts`; give any other bar sticky at the thumb the same, as GIF's Make has) |
| `NextTools` | Chaining: `items` (the result as `[{ file }]`), `from` (this tool's id), `prefer` (ids first) |
| `SharedNote` | "for every photo tool" under a shared setting: `chip`, or `setting` ('csv', 'units') for one that reaches across shelves |
| `TextIn` | A text to work on: the ruled heading, "Open a .txt", Clear, the area, a .txt dropped on it. `id`, `label`, `value`, `oninput(value, from?)`, `placeholder`, `rows`, `openLabel` (when it takes another file, ".md"), `onfile(file)` for a tool that reads files itself (answers with a problem, or nothing), `file`: one handed over from the home, opened as if dropped (Fix umlauts; the other text tools still read theirs themselves) |
| `Download` | For a tool that needs a model (`shared/models.mjs`'s `NEEDS`): `<Download tool="<id>" what={{ en: 'Your photos', de: 'Deine Fotos' }}>{#snippet children()}…{/snippet}</Download>` says how big, downloads on a tap with progress, and renders the tool once everything is on the device |

Folio's elements are vendored too (`vendor/ewo/elements/`: `slider.js`, `switch.js`,
`segmented.js`, `toaster.js` …); prefer the kit, which is drawn in this look. A toast:
`import { toast } from '../../../vendor/ewo/elements/toaster.js'; toast('Copied', { tone: 'ok' })`.
Icons: `@lucide/svelte`, 16–18 px, `aria-hidden="true"`.

## The libraries (`src/lib/`)

- **Files:** `kindOf(file)` / `sniff(bytes)` (the real type, from the bytes: 'jpeg', 'png', 'webp',
  'heic', 'avif', 'gif', 'pdf', 'other'), `dimensions(bytes)`, `formatBytes(n, shared.decimal)`,
  `outName(original, 'small', 'jpg', shared.names)` → `IMG_4127-small.jpg`.
- **Photos** (`images.ts`): `isPhoto(file)`, `decode(file)` → `{ bitmap, width, height }` (HEIC
  included: Safari natively, elsewhere libheif in WASM; upright already; `bitmap.close()` when
  done), `draw(bitmap, w, h, type, crop?)` → a canvas (white under a JPG), `encode(canvas, type,
  quality0to100, original, shared.stripLocation)` → `{ blob, type }` (puts the original's EXIF back
  when the setting keeps it), `targetType(kind, shared.photoFormat)`, `extOf(type)`,
  `canEncode('image/webp')` (Safari can't), `fit(w, h, maxW, maxH)`, `preview(blob).url`.
- **Metadata** (`exif.ts`): `readMeta(bytes)` → `{ make, model, lens, software, taken, orientation,
  gps: { lat, lon, alt } }`; `strip(bytes, 'location' | 'everything')` changes JPEG, PNG and WebP in
  place (null for HEIC: re-encode it).
- **PDFs** (`pdf.ts`): `openPdf(bytes)` (pdf.js, for reading and drawing), `renderPage(page, scale,
  rotation)` → a canvas. Writing PDFs: `const { PDFDocument } = await import('pdf-lib')`.
- **Work per file:** `perFile(files, key, work, drop?)` (`jobs.svelte.ts`). Every result depends on
  the options; the key names them, so a result made for other options is never offered. Use it for
  any tool that works on each file (Shrink shows how). A result holding a file on the device's disk
  passes `drop`: it's called once the result is replaced, made for options gone meanwhile, or
  forgotten.
- **Big files** (a phone video is a GB): never read one whole (`file.arrayBuffer()`) when a part
  will do, and make nothing that would equal the file as it came in. A result that can be big goes
  through `destination()` (`trim/media.ts`): in memory up to 64 MB, else streamed to the device's
  disk (`lib/scratch.ts`), refused up front where there's no disk and memory won't hold it.
- **Numbers:** `parseNumber(typed)` reads "249,90", "1.234,5", "1,234.5" alike; `formatNumber(n,
  shared.decimal, { min, max, group })`, `formatMoney`, `roundCents`.
- **Text out:** `copyText(text)`, and `copyHtml(html, plain, shown)` for formatted text (`save.ts`).
  No tool calls `navigator.clipboard` itself.
- **Models** (round 4): the files are listed in `shared/models.mjs` (gathered by `npm run models`
  into `models/`, served from `/models/` with an immutable cache, kept in Cache Storage by
  `lib/models.ts` once `Download` fetched them). `bytesOf(path)` gives a file's bytes.
  `openModel(path)` (`lib/onnx.ts`) runs an ONNX model in a worker on WebAssembly threads:
  `model.run({ [model.inputs[0]]: { type: 'float32', data, dims } })`; `planar(rgba, w, h)` makes the
  NCHW input. A tool never fetches anything itself.
- **Keys and the screen:** `space(toggle)` (`space.ts`) starts and stops a tool's one running thing
  with Space (not while typing, on a button, with a modifier or a dialog open), returns its cleanup;
  give the button `aria-keyshortcuts="Space"`. `cycleTab(e, root)` (`cycle.ts`) keeps Tab inside a
  full-screen stage (Flip clock, Teleprompter, Ring light, the device test). `Awake`
  (`awake.svelte.ts`) keeps the screen on while a tool needs it, with its note.
- **Places:** one city list (`cities.ts`) and its search (`places.ts`), through the kit's `PlaceIn`.
- **Leaving with work in it asks** (`leave.svelte.ts`, the user's wish of 2026-11-27): the tool page
  marks work when files come in (chosen, dropped, pasted, handed over) and when a text area is typed
  in; every way out then asks "Leave …?" (the way back, Esc, the logo, search, the browser's back
  through a guard history entry, a reload). Put `data-kept` on a text area whose text the tool
  remembers anyway; call `mark()` for other work that would hurt to lose (people typed into a bill,
  a drawing). `go(path, { force: true })` hands a result on without asking (NextTools does).
- **Long work stops the same way:** a Cancel button in the Result row while it runs (Shrink a video
  shows it), then "Stopped." with a button that goes on; files, options and finished results stay,
  no failure is said, and a new file or a changed option starts the work again by itself: keep the
  key Cancel stopped (`stoppedAt = jobKey`, `stopped = stoppedAt === jobKey`), never a bare flag. A
  video still being read has its own Cancel beside "Reading …" (`opener()` in `trim/media.ts`).

## Phones and computers alike

- 390 px wide, everything fits: `fitsPhone()` (each e2e file ends with one) runs the layout audit
  in `tests/e2e/layout.mjs`: nothing wider than the screen, nothing running out of a box that clips
  it, no text on top of other text. Give it the long cases: a long German file name, a fifteen-digit
  number, German words. `node tests/e2e/run.mjs phone` checks every tool empty and with every field
  filled to excess, in English and German (`--grep "<id>:"` for one). Long names wrap or ellipsize
  (`min-width: 0` on grid children; `.note` and `.error` break long words by themselves).
- Fields at 16 px or more on touch screens (`.field` and `NumIn` are), or the iPhone zooms in.
- Tap targets at least 40 px high. Keyboard: everything reachable, Enter does the obvious.
- Light and dark both: tokens only.
- Busy work (a big photo, a 40-page PDF) says what it's doing (`aria-live="polite"`), never freezes
  the page for more than a moment: `await` between files and pages.

## Tests

- **Unit** (`tests/tools/<id>.test.mjs`): the logic in `<id>.ts`, the way `percent` and `shrink`
  are tested. TypeScript there must be erasable (node strips the types): no `enum`, no `namespace`,
  no parameter properties, imports with their `.ts` ending, `import type` for types.
- **End to end** (`tests/e2e/<id>.e2e.mjs`): an object of named tests, `async (t) => {}`. Helpers:
  `open(path)`, `drop(names, nth?)` (sample files from `tests/fixtures/out`: `photo.heic`,
  `small.heic`, `photo.jpg` (3840 × 2160, iPhone 15 EXIF with GPS), `mid.jpg`, `mid-gps.jpg`
  (1600 px, Pixel 9 with GPS), `photo.png`, `photo.webp`, `letter.pdf` (3 pages, the last turned
  90°), `annex.pdf` (2 pages), `notes.txt`), `choose(group, option)`, `check(label, on)`,
  `fill(label, value)`, `save({ count })` → `{ name, bytes }` (or a list), `text(selector)`,
  `sees(text)`, `clipboard()` (Chromium), `fitsPhone()`, `audit()` (the layout audit's problems at
  the page's size now), `shot(name, width)` (a full-page PNG in
  `test-results/` to look at), `bytes(name)`, `page` (Playwright), `assert`, `engine`.
  Check the output's bytes (its type with `sniff`, its size with `dimensions`, its metadata with
  `readMeta`, a PDF's pages with pdf-lib), not just that something happened.
- Run: `npm run check`, `npm test`, `node tests/e2e/run.mjs <ids> --port <n>` (Vite's dev server;
  `--prod` builds and runs the real server with its CSP, `--webkit` runs Safari's engine, `--dark`
  the dark theme).
  `npm run fixtures` makes the sample files once; a tool's own samples go in
  `tests/fixtures/make-<group>.mjs` (a default export taking `{ out, p, ffmpeg, sips }`), so tools
  written side by side never edit one file. `npm run models` before the e2e of a tool with a model.
