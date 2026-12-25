# Fundus

Everyday tools that run on your device: photos, PDFs, text, numbers, time, audio and video. Nothing you put in
leaves it. Live at [fundus.ewolution.cloud](https://fundus.ewolution.cloud).

- **A parts index.** Sixty-three tools in eight shelves, each with an article number whose hundreds are
  its shelf (F-102 Shrink a photo, F-602 Percent & VAT), what it takes and what it gives. A developer
  shelf of eighteen more (900) waits behind a switch in Settings. Each shelf has its own colour, like
  the labels on a parts store's bins: on the article numbers, the figures, the shelf's rule and the
  tool's plate (`app.css`, "Shelf colours"); Settings → General → Colours switches to Monochrome, ink
  with one yellow, for whoever prefers it.
- **Drop anything on the home.** A photo, a PDF, a video, a sound, a MIDI file, a table, a database, a text, a link or a number,
  dropped, pasted or picked: the tools that take it come first, each with its reason ("It's a HEIC: make it a JPG",
  "It knows where it was taken").
- **One result into the next.** A tool's result goes on into the next tool with the file already
  in: shrink a photo, then blur a part of it, then put it in a PDF.
- **Settings that hold across tools.** The photo format, quality, removing the place when saving,
  the size target, paper size, units, the decimal mark, the CSV separator, the week, the home time
  zone, file names,
  when several files become one ZIP. Inside a tool such a choice says "for every photo tool" and
  its change comes with an undo.
- **Models from Fundus itself.** Remove background, Upscale a photo and Text from a photo run small
  models in the page; their files come from Fundus's own `/models/`, once, after a tap that says how
  big, and stay on the device for offline.
- **Nothing leaves the device.** No uploads, no accounts. The CSP allows the page to talk to its
  own origin only (the visit counter and the Feedback button), a test scans the code for network
  calls, and the end-to-end tests fail on any request that isn't a GET to our own origin. The one
  thing that goes anywhere is a report someone writes in Settings' Feedback, and only on Send: their
  text, the optional contact, the page's address, screen size, language, theme, browser and recent
  errors on the page, to Dashboard. Files live in memory and are gone with the tab, except a big
  video result (over 64 MB), which is written to the page's private files on the device (OPFS)
  instead and deleted once it's no longer offered; options, pins and recents stay on the device.
- **The family's shell.** English and German, light and dark, installs to the home screen and works
  offline, every tool at its own address with its own link preview, Census counts visits without
  cookies.

## The tools

| No. | Tool | Shelf |
|---|---|---|
| F-101–113 | Convert photos, Shrink a photo, Resize & crop, Remove location, Blur parts, Photos to PDF, Make icons, Meme maker, Screenshot frame, Carousel slicer, Remove background, Text from a photo, Upscale a photo | Photo |
| F-201–204 | Trim a video, Shrink a video, Video to GIF, Change the frame rate | Video |
| F-301–309 | Convert audio, Hearing test, MIDI tracks, Loudness, Tuner & metronome, Noise, Tap tempo, Trim a song, Song to video | Audio |
| F-401–407 | Arrange a PDF, Sign a PDF, PDF to photos, Redact a PDF, Stamp a PDF, Booklet, Shrink a PDF | PDF |
| F-501–511 | Count words, Clean up text, Compare texts, Fix umlauts, CSV & Excel, Fancy text, Invisible characters, Teleprompter, Emoji picker, Clean before a chatbot, Markdown | Text |
| F-601–611 | Dates & weeks, Percent & VAT, Convert units, Time zones, Split a bill, Timers, Amount in words, Life in numbers, Flip clock, Bridge days, Sun & moon | Numbers & time |
| F-701–704 | Make a QR code, Make a password, Colours, Coin, dice, pick one | From scratch |
| F-801–806 | Test a used device, Ruler, Spirit level, Ring light, Mirror, Reaction time | This device |
| F-901–918 | Format JSON, Base64, Encode URLs, Timestamps, UUIDs, Hashes, JWTs, Regex, CSV ↔ JSON, YAML ↔ JSON, Number bases, Easing curves, Shadows, Open a database, Optimise an SVG, Colour scale, This browser, Test data | Developer (off by default) |

The catalog (`shared/catalog.mjs`) holds each tool's number, address, names, synonyms, what it takes
and gives, and the shared settings it reads; the home, search, detection, chaining, the page heads
and the sitemap all read it. A tool is one folder in `src/tools/`; `src/tools/README.md` is the
contract for writing one.

## How it works

- **Photos** are decoded in the page: Safari opens HEIC itself, other browsers get libheif in
  WebAssembly, loaded only when a HEIC arrives. Results are drawn on a canvas and encoded there. EXIF
  is read and removed byte by byte (`src/lib/exif.ts`): JPEG, PNG and WebP lose their place without
  being re-encoded; with "Remove location when saving" off, a re-encoded JPEG gets the original's
  EXIF back.
- **PDFs:** pdf.js reads and draws them (its fonts and character maps come from our own `/pdfjs/`),
  pdf-lib writes them, copying pages rather than redrawing them.
- **SVG** goes onto a canvas as a picture (`src/lib/svg.ts`): its size is read from the file and
  set before it loads, so it draws sharp at any size; one with `<foreignObject>` is refused up front
  (it would taint the canvas), and nothing it links to is loaded. Make icons draws one picture into
  every size a website and a home screen ask for, with the manifest, in one ZIP.
- **Sound:** the browser's own Web Audio decodes it (MP3, M4A, WAV, FLAC, Ogg, and a video's sound);
  WAV is written by hand, MP3 by LAME in a worker, shipped as its own unchanged file because its
  licence (LGPL) asks for that. A decoded minute of stereo is about 21 MB, so a file may run 20
  minutes on a phone and 60 on a computer.
- **Songs:** Trim a song and Song to video share one desk (`tools/songcut/`): the decoded samples are
  what's played and cut, so an edge is exact to the sample; the tempo and the bar lines are found in
  a worker by Pitcher's detection (`tempo.ts`), and edges sit on them when asked. An MP3 keeps the
  song's title, artist and cover. Song to video draws the preview and every frame with the same code
  (`tools/songvideo/scene.ts`), what stands still once and only the moving part each time, and writes
  H.264 and AAC with Mediabunny. Its picture can go through a photo tool first: the song waits in
  memory (`src/lib/parked.svelte.ts`) and that tool's "Go on with the result" leads back.
- **MIDI** is read and written byte for byte by our own reader (`src/tools/midi/midi.ts`): every
  event nobody changes goes out as it came in. A track holding several channels (all of format 0)
  splits into one lane per channel; saved files are format 1, the tempo track first. The key is found
  from the notes (Krumhansl–Kessler, the bass weighted, first and last bars deciding between a key
  and its relative); the preview is a small synth in Web Audio.
- **Tables:** CSV is read and written by our own parser (`src/lib/csv.ts`): quotes, the separator
  and decimal mark found, UTF-16 and German Excel's Windows-1252. Each column gets a type, and one
  Excel would wreck (the postcode 01067, an IBAN, 16 digits) stays Text. `.xlsx` is read and written
  by read-excel-file and write-excel-file, in the page.
- **Models:** the files the three model tools need are listed in `shared/models.mjs` and gathered by
  `npm run models` into `models/` (Hugging Face at pinned revisions and `node_modules`, each checked
  by SHA-256, brotli copies, fixed time stamps). They stay out of `dist/`: the Docker image keeps them
  in a layer of their own that only changes when a model does, so the NAS doesn't pull 100 MB with
  every deploy. The server sends them with a year's cache; the page keeps them in Cache Storage
  (`fundus-models`), which the service worker answers from. ONNX Runtime (background, upscale) runs
  in a worker on WebAssembly with up to four threads, which needs the page cross-origin isolated
  (COOP and COEP `require-corp`); tesseract.js (text) runs in its own worker.
- **Video:** Mediabunny on the browser's WebCodecs demuxes, cuts and encodes (H.264 and AAC in MP4);
  a trim copies packets without re-encoding; GIFs are written by gifenc. A frame rate is changed
  either by lining the frames up on the new rate (Mediabunny's `frameRate`, the length kept) or by
  multiplying every frame's time (`process`, every frame kept), with the sound read between its own
  frames to match (`tools/fps/fps.ts`). A phone video can be a GB,
  more than Safari lets a page hold: the file is read where it is, nothing is made from a video
  until something is cut, a result over 64 MB streams to the device's disk (`lib/scratch.ts`;
  without one, as in a private window, a result over 600 MB is refused up front), one conversion
  runs at a time, and the sound tools take a big video's sound out before decoding it.
- **Saving:** on a phone, Save opens the share sheet (Save Image, Save to Files), so results are
  computed before the tap; on a computer it downloads. From five files on they go as one ZIP.
- **Offline:** the service worker keeps the shell and every file a tool has loaded; "Everything
  offline" in Settings loads all of them once, except the models (each comes with its tool's tap).

## Run it

```bash
npm install
npm run dev         # http://localhost:7410
npm run check       # svelte-check
npm test            # unit tests: the libraries, each tool's logic, the page heads, the local-only scan
npm run fixtures    # sample files for the end-to-end tests (macOS: sips, ffmpeg; Playwright's Chromium)
npm run models      # the model tools' files into models/ (about 100 MB, from Hugging Face; once)
npm run test:e2e    # every tool in a real browser with real files; ids to pick, --prod, --webkit, --dark
node ../folio/e2e/run.mjs fundus   # the checks every app shares (damaged options, offline, widths …); build first, local only
npm run build && npm start   # the production server on :8080 (PORT to change it)
```

The end-to-end tests run locally before a push; CI runs the type check, the unit tests, the build
and a smoke test of the production server.

## Deploy (NAS)

A push to `release` runs the checks (`ci.yml`) and publishes `ghcr.io/ewolution94/fundus:latest`
(amd64 and arm64); the shared Watchtower deploys it. The stack is `deploy/portainer-stack.yml`, not
`docker-compose.yml` (that one builds from source).

| Variable | Default | What it does |
|---|---|---|
| `PORT` | `8080` | Where the server listens (the NAS stack sets its registry port). |
| `HOST` | `0.0.0.0` | |
| `FUNDUS_ORIGIN` | `https://fundus.ewolution.cloud` | The origin in canonical links, link previews and the sitemap. |
| `FUNDUS_CENSUS` | off | Census's ingest origin (`http://census:4901` on the `ewolution` network). |
| `DASHBOARD_URL` | off | Dashboard's apps' port (`http://dashboard:8081` on the `ewolution` network): the language and theme a device that hasn't picked starts from (the family's, or Fundus's own), and the Feedback button in Settings (`/_f.js` and `/_f`, relayed). Off or down: the built-in language and theme, and no Feedback row. |

## Project layout

```
shared/catalog.mjs   every tool: number, address, names, synonyms, takes and gives, shared settings
shared/models.mjs    the model tools' files: path, source, size, SHA-256 (scripts/models.mjs gathers them)
server/              server.mjs (static, /models/, page heads, sitemap, headers, Census, feedback), pages.mjs, census.mjs, feedback.mjs
src/tools/<id>/      one folder per tool: Tool.svelte and its logic (README.md: the contract)
src/lib/             files, images, exif, pdf, save, jobs, numbers, search, shapes, detect, inbox,
                     settings (shared), memory (options, pins, recents), i18n, router, theme, palette
src/components/      the shell (Header, Home, Search, ToolPage, ToolHead, Settings, About, Licences) and kit/
vendor/ewo/          Folio's tokens and elements (npm run vendor -- fundus, in Folio)
tests/               node --test; e2e/ (Playwright, local), fixtures/ (npm run fixtures)
```
