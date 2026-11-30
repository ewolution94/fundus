<!--
  The libraries and models Fundus is built on and their licences. libheif and lamejs are LGPL-3.0: each
  ships as its own file, unchanged, and its source is linked here, so anyone can swap it for their own
  build. Mediabunny (MPL-2.0) ships unchanged too, with its source linked.
-->
<script lang="ts">
  import { t } from '../lib/i18n.svelte.ts';
  import WayBack from './WayBack.svelte';

  const LIBS = [
    { name: 'Svelte', licence: 'MIT', url: 'https://github.com/sveltejs/svelte', use: 'The page' },
    { name: 'pdf.js', licence: 'Apache-2.0', url: 'https://github.com/mozilla/pdf.js', use: 'F-401, F-402, F-403: reading and drawing PDFs' },
    { name: 'pdf-lib', licence: 'MIT', url: 'https://github.com/Hopding/pdf-lib', use: 'F-106, F-401, F-402: writing PDFs' },
    { name: 'libheif (libheif-js)', licence: 'LGPL-3.0', url: 'https://github.com/catdad-experiments/libheif-js', use: 'HEIC photos in browsers that can’t open them (not Safari). Source of libheif: github.com/strukturag/libheif' },
    { name: 'lamejs (@breezystack/lamejs)', licence: 'LGPL-3.0', url: 'https://github.com/breezystack/lamejs', use: 'F-301: writing MP3s. A port of LAME: lame.sourceforge.io' },
    { name: 'read-excel-file', licence: 'MIT', url: 'https://gitlab.com/catamphetamine/read-excel-file', use: 'F-505: reading Excel files' },
    { name: 'write-excel-file', licence: 'MIT', url: 'https://gitlab.com/catamphetamine/write-excel-file', use: 'F-505: writing Excel files' },
    { name: 'yaml', licence: 'ISC', url: 'https://github.com/eemeli/yaml', use: 'F-910: reading and writing YAML' },
    { name: 'fflate', licence: 'MIT', url: 'https://github.com/101arrowz/fflate', use: 'ZIP files' },
    { name: 'uqr', licence: 'MIT', url: 'https://github.com/unjs/uqr', use: 'F-701: drawing QR codes' },
    { name: 'jsQR', licence: 'Apache-2.0', url: 'https://github.com/cozmo/jsQR', use: 'F-701: reading QR codes' },
    { name: 'jsdiff', licence: 'BSD-3-Clause', url: 'https://github.com/kpdecker/jsdiff', use: 'F-503: comparing texts' },
    { name: 'Emojibase (emojibase-data)', licence: 'MIT', url: 'https://github.com/milesj/emojibase', use: 'F-509: the emoji with their names and keywords in English and German, and GitHub’s shortcodes' },
    { name: 'Unicode emoji data and CLDR annotations', licence: 'Unicode-3.0', url: 'https://www.unicode.org/license.txt', use: 'F-509: the emoji, their order and their names, by way of Emojibase' },
    { name: 'EFF large wordlist', licence: 'CC BY 3.0 US', url: 'https://www.eff.org/dice', use: 'F-702: English passphrases' },
    { name: 'German wordlist (dys2p/wordlists-de, de-7776-v1)', licence: 'CC0-1.0', url: 'https://github.com/dys2p/wordlists-de', use: 'F-702: German passphrases' },
    { name: 'ONNX Runtime Web', licence: 'MIT', url: 'https://github.com/microsoft/onnxruntime', use: 'F-111, F-113: running the models on the device' },
    { name: 'ormbg (Open Remove Background Model)', licence: 'Apache-2.0', url: 'https://huggingface.co/schirrmacher/ormbg', use: 'F-111: the background model (onnx-community/ormbg-ONNX)' },
    { name: 'Real-ESRGAN (general x4v3)', licence: 'BSD-3-Clause', url: 'https://github.com/xinntao/Real-ESRGAN', use: 'F-113: the upscaling model' },
    { name: 'Tesseract (tesseract.js, tesseract.js-core)', licence: 'Apache-2.0', url: 'https://github.com/naptha/tesseract.js', use: 'F-112: reading text in photos' },
    { name: 'Tesseract’s English and German models (tessdata, @tesseract.js-data)', licence: 'Apache-2.0', url: 'https://github.com/tesseract-ocr/tessdata', use: 'F-112: the languages it reads' },
    { name: 'Mediabunny', licence: 'MPL-2.0', url: 'https://github.com/Vanilagy/mediabunny', use: 'F-201, F-202, F-203: reading, cutting and writing videos. Unchanged; its source is linked here' },
    { name: 'gifenc', licence: 'MIT', url: 'https://github.com/mattdesl/gifenc', use: 'F-203: writing GIFs' },
    { name: 'sql.js (SQLite)', licence: 'MIT; SQLite is public domain', url: 'https://github.com/sql-js/sql.js', use: 'F-914: opening SQLite databases' },
    { name: 'SVGO', licence: 'MIT', url: 'https://github.com/svg/svgo', use: 'F-915: optimising SVGs' },
    { name: 'marked', licence: 'MIT', url: 'https://github.com/markedjs/marked', use: 'F-511: Markdown to HTML' },
    { name: 'DOMPurify', licence: 'Apache-2.0', url: 'https://github.com/cure53/DOMPurify', use: 'F-511: keeping pasted HTML harmless' },
    { name: 'Turndown', licence: 'MIT', url: 'https://github.com/mixmark-io/turndown', use: 'F-511: HTML to Markdown' },
    { name: 'Lucide', licence: 'ISC', url: 'https://github.com/lucide-icons/lucide', use: 'Icons' },
    { name: 'Schibsted Grotesk', licence: 'OFL-1.1', url: 'https://github.com/schibsted/schibsted-grotesk', use: 'Type' },
    { name: 'Martian Mono', licence: 'OFL-1.1', url: 'https://github.com/evilmartians/mono', use: 'Type' },
    { name: 'Anton (@fontsource/anton)', licence: 'OFL-1.1', url: 'https://github.com/googlefonts/AntonFont', use: 'F-108: the meme face' },
  ];

  $effect(() => {
    document.title = `${t('licences.title')} · Fundus`;
  });
</script>

<main class="sheet">
  <header class="head">
    <nav class="crumbs m" aria-label="Breadcrumbs"><WayBack /><span>{t('licences.title')}</span></nav>
    <h1>{t('licences.title')}</h1>
    <p class="note">{t('licences.intro')}</p>
  </header>
  <dl class="spec">
    {#each LIBS as lib (lib.name)}
      <div>
        <dt>{lib.licence}</dt>
        <dd><a href={lib.url} target="_blank" rel="noopener noreferrer"><b>{lib.name}</b></a><span class="note">{lib.use}</span></dd>
      </div>
    {/each}
  </dl>
</main>

<style>
  .head {
    display: grid;
    gap: 6px;
  }

  .crumbs {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 10px;
    text-transform: uppercase;
    color: var(--ink-2);
  }

  h1 {
    font-size: 36px;
    font-weight: 800;
    letter-spacing: -0.04em;
    line-height: 1;
  }

  .spec > div {
    grid-template-columns: 110px minmax(0, 1fr);
  }

  a {
    text-underline-offset: 3px;
  }
</style>
