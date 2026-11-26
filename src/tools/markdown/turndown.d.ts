// Turndown ships no types; the parts F-311 uses.
declare module 'turndown' {
  interface Options {
    headingStyle?: 'setext' | 'atx';
    hr?: string;
    bulletListMarker?: '-' | '+' | '*';
    codeBlockStyle?: 'indented' | 'fenced';
    fence?: string;
    emDelimiter?: '_' | '*';
    strongDelimiter?: '**' | '__';
    linkStyle?: 'inlined' | 'referenced';
    br?: string;
    blankReplacement?: (content: string, node: HTMLElement) => string;
  }
  type Filter = string | string[] | ((node: HTMLElement, options: Options) => boolean);
  interface Rule {
    filter: Filter;
    replacement: (content: string, node: HTMLElement, options: Options) => string;
  }
  export default class TurndownService {
    constructor(options?: Options);
    addRule(key: string, rule: Rule): this;
    keep(filter: Filter): this;
    remove(filter: Filter): this;
    turndown(html: string | Node): string;
    escape(text: string): string;
  }
}
