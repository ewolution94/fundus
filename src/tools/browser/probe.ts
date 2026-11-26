// This browser: reading the facts from the page. Everything here is answered by the browser itself;
// nothing is asked of a server (getHighEntropyValues, MediaCapabilities, WebCodecs, WebGPU and the
// storage estimate are all local questions). The facts that can change while the page is open
// (sizes, preferences, pointers, languages) come from live(); the ones that are asked once, and
// some of them take a moment, from once().

import { CODECS, utcOffset, px, type Raw } from './browser.ts';

const mq = (q: string) => matchMedia(q).matches;

/** The media features read, with the values tried in order: the first that matches is the answer,
 *  and none matches (null) where the browser doesn't know the feature. */
export const MEDIA: Record<string, [string, string[]]> = {
  colorScheme: ['prefers-color-scheme', ['dark', 'light']],
  reducedMotion: ['prefers-reduced-motion', ['reduce', 'no-preference']],
  contrast: ['prefers-contrast', ['more', 'less', 'custom', 'no-preference']],
  reducedTransparency: ['prefers-reduced-transparency', ['reduce', 'no-preference']],
  reducedData: ['prefers-reduced-data', ['reduce', 'no-preference']],
  forcedColors: ['forced-colors', ['active', 'none']],
  gamut: ['color-gamut', ['rec2020', 'p3', 'srgb']],
  dynamicRange: ['dynamic-range', ['high', 'standard']],
  pointer: ['pointer', ['fine', 'coarse', 'none']],
  hover: ['hover', ['hover', 'none']],
  displayMode: ['display-mode', ['picture-in-picture', 'fullscreen', 'standalone', 'minimal-ui', 'window-controls-overlay', 'browser']],
};

function media(key: string): string | null {
  const [feature, values] = MEDIA[key];
  for (const v of values) if (mq(`(${feature}: ${v})`)) return v;
  return null;
}

/** Every value of an any-* feature that matches: a laptop with a touch screen has fine and coarse. */
const every = (feature: string, values: string[]) => values.filter((v) => mq(`(${feature}: ${v})`));

/** Every query live() reads, to listen for a change on each. */
export function queries(): string[] {
  const out: string[] = [];
  for (const [feature, values] of Object.values(MEDIA)) for (const v of values) out.push(`(${feature}: ${v})`);
  for (const v of ['fine', 'coarse', 'none']) out.push(`(any-pointer: ${v})`);
  for (const v of ['hover', 'none']) out.push(`(any-hover: ${v})`);
  return out;
}

const round = (n: number, places = 2) => Math.round(n * 10 ** places) / 10 ** places;

type Nav = Navigator & {
  deviceMemory?: number;
  standalone?: boolean;
  userAgentData?: {
    brands: { brand: string; version: string }[];
    mobile: boolean;
    platform: string;
    getHighEntropyValues(hints: string[]): Promise<Record<string, unknown>>;
  };
};

/** An adapter as old and new browsers give it: `info` now, `requestAdapterInfo()` before. */
type Adapter = { info?: Record<string, string>; requestAdapterInfo?: () => Promise<Record<string, string>> };
const nav = () => navigator as Nav;

/** The facts that change while the page is open; `safe` is a fixed, hidden element padded by the
 *  safe-area insets (env() is only readable through CSS). */
export function live(safe: HTMLElement | undefined): Record<'screen' | 'prefs' | 'input' | 'locale' | 'browser', Record<string, Raw>> {
  const vv = window.visualViewport;
  const cs = safe ? getComputedStyle(safe) : null;
  const o = screen.orientation;
  const intl = Intl.DateTimeFormat().resolvedOptions();
  const hour = new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hourCycle ?? null;
  // A fixed moment, so two reports compare: 8 March 2026, 14:05:09, and a big number with decimals.
  const sample = new Date(2026, 2, 8, 14, 5, 9);
  return {
    screen: {
      viewport: { width: innerWidth, height: innerHeight },
      screen: { width: screen.width, height: screen.height },
      available: { width: screen.availWidth, height: screen.availHeight },
      dpr: round(devicePixelRatio, 3),
      safeArea: cs ? { top: px(cs.paddingTop), right: px(cs.paddingRight), bottom: px(cs.paddingBottom), left: px(cs.paddingLeft) } : null,
      visualViewport: vv ? { width: round(vv.width), height: round(vv.height), scale: round(vv.scale, 3) } : null,
      orientation: o ? { type: o.type, angle: o.angle } : null,
      gamut: media('gamut'),
      dynamicRange: media('dynamicRange'),
      colorDepth: screen.colorDepth ?? null,
    },
    prefs: {
      colorScheme: media('colorScheme'),
      reducedMotion: media('reducedMotion'),
      contrast: media('contrast'),
      reducedTransparency: media('reducedTransparency'),
      reducedData: media('reducedData'),
      forcedColors: media('forcedColors'),
    },
    input: {
      pointer: media('pointer'),
      anyPointer: every('any-pointer', ['fine', 'coarse', 'none']),
      hover: media('hover'),
      anyHover: every('any-hover', ['hover', 'none']),
      touchPoints: navigator.maxTouchPoints ?? 0,
    },
    locale: {
      languages: [...(navigator.languages ?? [navigator.language])],
      locale: intl.locale,
      timeZone: intl.timeZone ?? null,
      offset: utcOffset(new Date().getTimezoneOffset()),
      hourCycle: hour,
      dates: sample.toLocaleString(),
      numbers: (1234567.891).toLocaleString(),
    },
    browser: {
      displayMode: nav().standalone ? 'standalone' : media('displayMode'),
    },
  };
}

/** What doesn't change: asked once when the tool opens. */
export function fixed(): { browser: Record<string, Raw>; features: Record<string, Raw> } {
  const n = nav();
  const ua = n.userAgentData;
  const sup = (css: string) => {
    try {
      return CSS.supports(css);
    } catch {
      return false;
    }
  };
  return {
    browser: {
      userAgent: navigator.userAgent,
      brands: ua ? ua.brands.map((b) => `${b.brand} ${b.version}`) : null,
      platform: ua?.platform || navigator.platform || null,
      mobile: ua ? ua.mobile : null,
      cookies: navigator.cookieEnabled,
      isolated: window.crossOriginIsolated === true,
      secure: window.isSecureContext,
      pdfViewer: typeof navigator.pdfViewerEnabled === 'boolean' ? navigator.pdfViewerEnabled : null,
    },
    features: {
      viewTransitions: 'startViewTransition' in document,
      has: sup('selector(:has(a))'),
      containerQueries: sup('container-type: inline-size'),
      popover: Object.prototype.hasOwnProperty.call(HTMLElement.prototype, 'popover'),
      anchor: sup('anchor-name: --a'),
      navigation: 'navigation' in window,
      nesting: sup('selector(&)'),
      startingStyle: 'CSSStartingStyleRule' in window,
      subgrid: sup('grid-template-columns: subgrid'),
      colorMix: sup('color: color-mix(in srgb, red, blue)'),
      scrollTimeline: sup('animation-timeline: scroll()'),
    },
  };
}

/** A question with an answer in time, or null: a GPU adapter that never answers stops nothing. */
function within<T>(ms: number, work: () => Promise<T>): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    work().then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
    );
  });
}

export async function highEntropy(): Promise<Raw> {
  const ua = nav().userAgentData;
  if (!ua?.getHighEntropyValues) return null;
  const v = await within(3000, () => ua.getHighEntropyValues(['architecture', 'bitness', 'model', 'platformVersion', 'fullVersionList', 'wow64']));
  if (!v) return null;
  const list = Array.isArray(v.fullVersionList) ? (v.fullVersionList as { brand: string; version: string }[]).map((b) => `${b.brand} ${b.version}`) : [];
  return {
    architecture: String(v.architecture ?? ''),
    bitness: String(v.bitness ?? ''),
    model: String(v.model ?? ''),
    platformVersion: String(v.platformVersion ?? ''),
    fullVersion: list,
  };
}

export async function storage(): Promise<Raw> {
  if (!navigator.storage?.estimate) return null;
  const e = await within(3000, () => navigator.storage.estimate());
  return e && typeof e.quota === 'number' ? { usage: e.usage ?? 0, quota: e.quota } : null;
}

export function device(): Record<string, Raw> {
  return {
    cores: navigator.hardwareConcurrency || null,
    memory: nav().deviceMemory ?? null,
  };
}

type MS = { isTypeSupported(type: string): boolean };

/** One codec: plays (Media Source, else a video element), smooth and power-saving at 1080p30 or
 *  stereo (MediaCapabilities), encodes (WebCodecs). null where the browser has no way to ask. */
async function codec(c: (typeof CODECS)[number]): Promise<Raw> {
  const w = window as unknown as { MediaSource?: MS; ManagedMediaSource?: MS };
  const source = w.MediaSource ?? w.ManagedMediaSource;
  let plays: boolean;
  if (source) plays = source.isTypeSupported(c.mime);
  else plays = document.createElement(c.kind).canPlayType(c.mime) !== '';

  let smooth: boolean | null = null;
  let efficient: boolean | null = null;
  if (navigator.mediaCapabilities?.decodingInfo) {
    const info = await within(3000, () =>
      navigator.mediaCapabilities.decodingInfo(
        c.kind === 'video'
          ? { type: 'file', video: { contentType: c.mime, width: 1920, height: 1080, bitrate: 5_000_000, framerate: 30 } }
          : { type: 'file', audio: { contentType: c.mime, channels: '2', bitrate: 128_000, samplerate: 48_000 } },
      ),
    );
    if (info) {
      smooth = info.supported && info.smooth;
      efficient = info.supported && info.powerEfficient;
    }
  }

  let encodes: boolean | null = null;
  const g = globalThis as unknown as {
    VideoEncoder?: { isConfigSupported(config: object): Promise<{ supported?: boolean }> };
    AudioEncoder?: { isConfigSupported(config: object): Promise<{ supported?: boolean }> };
  };
  const enc = c.kind === 'video' ? g.VideoEncoder : g.AudioEncoder;
  if (enc) {
    const config = c.kind === 'video' ? { codec: c.codec, width: 1920, height: 1080, bitrate: 5_000_000, framerate: 30 } : { codec: c.codec, sampleRate: 48_000, numberOfChannels: 2, bitrate: 128_000 };
    const r = await within(3000, () => enc.isConfigSupported(config));
    encodes = r?.supported === true;
  }
  return { plays, smooth, efficient, encodes };
}

export async function codecs(): Promise<Record<string, Raw>> {
  const out: Record<string, Raw> = {};
  for (const c of CODECS) out[c.key] = await codec(c);
  return out;
}

/** The WebGL renderer the page is given (the unmasked one where the browser shares it). */
function webgl(kind: 'webgl' | 'webgl2'): Raw {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext(kind) as WebGLRenderingContext | null;
  if (!gl) return false;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const out = {
    vendor: String(gl.getParameter(ext ? ext.UNMASKED_VENDOR_WEBGL : gl.VENDOR) ?? ''),
    renderer: String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? ''),
    version: String(gl.getParameter(gl.VERSION) ?? ''),
  };
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return out;
}

export async function graphics(): Promise<Record<string, Raw>> {
  let webgpu: Raw = false;
  const gpu = (navigator as { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
  if (gpu) {
    const adapter = (await within(3000, () => gpu.requestAdapter())) as Adapter | null;
    if (adapter) {
      const info = adapter.info ?? (adapter.requestAdapterInfo ? await within(2000, () => adapter.requestAdapterInfo!()) : null) ?? {};
      webgpu = { vendor: String(info.vendor ?? ''), architecture: String(info.architecture ?? ''), description: String(info.description ?? '') };
    }
  }
  let gl: Raw = false;
  let gl2: Raw = false;
  try {
    gl = webgl('webgl');
    gl2 = webgl('webgl2');
  } catch {
    // A browser with WebGL switched off throws on some calls: it answers no.
  }
  return { webgpu, webgl: gl, webgl2: gl2 };
}
