// The keyboard in Test a used device's Keys check: keys by their physical place (KeyboardEvent.code,
// named after a US layout), in rows of about 15 units. A key a keyboard doesn't have (the ISO key
// beside the left Shift, the menu key on a Mac) simply stays unlit; keys that aren't drawn (a number
// pad, Home and End) are listed under the picture when pressed. The labels are a US layout's, swapped
// for this keyboard's own where the browser can say them (navigator.keyboard.getLayoutMap()).

export interface Key {
  code: string;
  label: string;
  /** Width in key units. */
  w?: number;
  /** Drawn as an icon (Fundus's fonts have no arrows to the side, ⌫ or ⌘; Shift's word doesn't fit a phone). */
  icon?: 'back' | 'meta' | 'menu' | 'shift' | 'left' | 'up' | 'down' | 'right';
}

const letters = (codes: string) => [...codes].map((c) => ({ code: `Key${c}`, label: c }));

export const ROWS: Key[][] = [
  [{ code: 'Escape', label: 'Esc' }, ...Array.from({ length: 12 }, (_, i) => ({ code: `F${i + 1}`, label: `F${i + 1}` }))],
  [
    { code: 'Backquote', label: '`' },
    ...Array.from({ length: 10 }, (_, i) => ({ code: `Digit${(i + 1) % 10}`, label: String((i + 1) % 10) })),
    { code: 'Minus', label: '-' },
    { code: 'Equal', label: '=' },
    { code: 'Backspace', label: '', icon: 'back', w: 2 },
  ],
  [{ code: 'Tab', label: 'Tab', w: 1.5 }, ...letters('QWERTYUIOP'), { code: 'BracketLeft', label: '[' }, { code: 'BracketRight', label: ']' }, { code: 'Backslash', label: '\\', w: 1.5 }],
  [{ code: 'CapsLock', label: 'Caps', w: 1.75 }, ...letters('ASDFGHJKL'), { code: 'Semicolon', label: ';' }, { code: 'Quote', label: "'" }, { code: 'Enter', label: 'Enter', w: 2.25 }],
  [{ code: 'ShiftLeft', label: '', icon: 'shift', w: 1.25 }, { code: 'IntlBackslash', label: '<' }, ...letters('ZXCVBNM'), { code: 'Comma', label: ',' }, { code: 'Period', label: '.' }, { code: 'Slash', label: '/' }, { code: 'ShiftRight', label: '', icon: 'shift', w: 2.75 }],
  [
    { code: 'ControlLeft', label: 'Ctrl', w: 1.25 },
    { code: 'MetaLeft', label: '', icon: 'meta', w: 1.25 },
    { code: 'AltLeft', label: 'Alt', w: 1.25 },
    { code: 'Space', label: '', w: 6.25 },
    { code: 'AltRight', label: 'Alt', w: 1.25 },
    { code: 'MetaRight', label: '', icon: 'meta', w: 1.25 },
    { code: 'ContextMenu', label: '', icon: 'menu', w: 1.25 },
    { code: 'ControlRight', label: 'Ctrl', w: 1.25 },
  ],
  [
    { code: 'ArrowLeft', label: '', icon: 'left' },
    { code: 'ArrowUp', label: '', icon: 'up' },
    { code: 'ArrowDown', label: '', icon: 'down' },
    { code: 'ArrowRight', label: '', icon: 'right' },
  ],
];

export const DRAWN = new Set(ROWS.flat().map((k) => k.code));

/** A row's width in units. */
export const rowUnits = (row: Key[]) => row.reduce((s, k) => s + (k.w ?? 1), 0);

/** The writing keys whose label this keyboard's own layout may change. */
export const isWritingKey = (code: string) => /^(Key[A-Z]|Digit\d|Backquote|Minus|Equal|BracketLeft|BracketRight|Backslash|Semicolon|Quote|IntlBackslash|Comma|Period|Slash)$/.test(code);

/** A pressed key as the list under the picture shows it: what it wrote, and where it is. */
export function keyName(key: string, code: string): string {
  const shown = key === ' ' ? 'Space' : key === 'Dead' ? 'Dead key' : key.length === 1 ? key.toUpperCase() : key;
  return shown && shown !== code && code ? `${shown} · ${code}` : shown || code || '?';
}
