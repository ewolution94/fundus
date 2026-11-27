// The public holidays of F-510 Bridge days: Germany's sixteen states, 1995 to 2100, by their
// holiday laws. Easter by the Gregorian computus (Gauss and Lichtenberg's form, Meeus's
// Astronomical Algorithms ch. 8); the movable feasts hang on it. A holiday that holds only in some
// communities (Fronleichnam in parts of Saxony and Thuringia, Mariä Himmelfahrt in Bavaria's
// Catholic communities, Augsburg's Peace Festival) carries `partial`: the tool counts it only
// when someone says it's theirs. Plain TypeScript with erasable types.

import { fromDays, toDays, isoOf, weekday } from '../dates/dates.ts';

export const STATE_CODES = ['BW', 'BY', 'BE', 'BB', 'HB', 'HH', 'HE', 'MV', 'NI', 'NW', 'RP', 'SL', 'SN', 'ST', 'SH', 'TH'] as const;
export type State = (typeof STATE_CODES)[number];
/** A state, or only the holidays every state has. */
export type Region = State | 'DE';

export const STATE_NAMES: Record<Region, { en: string; de: string }> = {
  DE: { en: 'Nationwide only', de: 'Nur bundesweite' },
  BW: { en: 'Baden-Württemberg', de: 'Baden-Württemberg' },
  BY: { en: 'Bavaria', de: 'Bayern' },
  BE: { en: 'Berlin', de: 'Berlin' },
  BB: { en: 'Brandenburg', de: 'Brandenburg' },
  HB: { en: 'Bremen', de: 'Bremen' },
  HH: { en: 'Hamburg', de: 'Hamburg' },
  HE: { en: 'Hesse', de: 'Hessen' },
  MV: { en: 'Mecklenburg-Western Pomerania', de: 'Mecklenburg-Vorpommern' },
  NI: { en: 'Lower Saxony', de: 'Niedersachsen' },
  NW: { en: 'North Rhine-Westphalia', de: 'Nordrhein-Westfalen' },
  RP: { en: 'Rhineland-Palatinate', de: 'Rheinland-Pfalz' },
  SL: { en: 'Saarland', de: 'Saarland' },
  SN: { en: 'Saxony', de: 'Sachsen' },
  ST: { en: 'Saxony-Anhalt', de: 'Sachsen-Anhalt' },
  SH: { en: 'Schleswig-Holstein', de: 'Schleswig-Holstein' },
  TH: { en: 'Thuringia', de: 'Thüringen' },
};

export const FIRST_YEAR = 1995;
export const LAST_YEAR = 2100;

export interface Holiday {
  /** ISO date. */
  iso: string;
  /** Stable across years: "easterMonday", "corpusChristi". */
  key: string;
  en: string;
  de: string;
  /** Only in some places: where, in both languages. */
  partial?: { en: string; de: string };
  /** A one-off by its own law. */
  once?: boolean;
}

/** Easter Sunday of a Gregorian year, as ISO. */
export function easter(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return isoOf({ y: year, m: month, d: day });
}

const NAMES: Record<string, { en: string; de: string }> = {
  newYear: { en: 'New Year’s Day', de: 'Neujahr' },
  epiphany: { en: 'Epiphany', de: 'Heilige Drei Könige' },
  womensDay: { en: 'International Women’s Day', de: 'Internationaler Frauentag' },
  goodFriday: { en: 'Good Friday', de: 'Karfreitag' },
  easterSunday: { en: 'Easter Sunday', de: 'Ostersonntag' },
  easterMonday: { en: 'Easter Monday', de: 'Ostermontag' },
  labourDay: { en: 'Labour Day', de: 'Tag der Arbeit' },
  liberation: { en: 'Liberation Day', de: 'Tag der Befreiung' },
  ascension: { en: 'Ascension Day', de: 'Christi Himmelfahrt' },
  whitSunday: { en: 'Whit Sunday', de: 'Pfingstsonntag' },
  whitMonday: { en: 'Whit Monday', de: 'Pfingstmontag' },
  corpusChristi: { en: 'Corpus Christi', de: 'Fronleichnam' },
  peaceFestival: { en: 'Augsburg Peace Festival', de: 'Augsburger Friedensfest' },
  assumption: { en: 'Assumption Day', de: 'Mariä Himmelfahrt' },
  childrensDay: { en: 'World Children’s Day', de: 'Weltkindertag' },
  unity: { en: 'German Unity Day', de: 'Tag der Deutschen Einheit' },
  reformation: { en: 'Reformation Day', de: 'Reformationstag' },
  allSaints: { en: 'All Saints’ Day', de: 'Allerheiligen' },
  repentance: { en: 'Day of Repentance and Prayer', de: 'Buß- und Bettag' },
  christmas: { en: 'Christmas Day', de: '1. Weihnachtstag' },
  boxingDay: { en: 'Second day of Christmas', de: '2. Weihnachtstag' },
};

/** The names as a break's line says them, short ("Ascension" for Ascension Day). */
export const SHORT: Record<string, { en: string; de: string }> = {
  newYear: { en: 'New Year', de: 'Neujahr' },
  epiphany: { en: 'Epiphany', de: 'Dreikönig' },
  womensDay: { en: 'Women’s Day', de: 'Frauentag' },
  goodFriday: { en: 'Good Friday', de: 'Karfreitag' },
  easterSunday: { en: 'Easter Sunday', de: 'Ostersonntag' },
  easterMonday: { en: 'Easter Monday', de: 'Ostermontag' },
  labourDay: { en: 'May Day', de: '1. Mai' },
  liberation: { en: 'Liberation Day', de: '8. Mai' },
  ascension: { en: 'Ascension', de: 'Himmelfahrt' },
  whitSunday: { en: 'Whit Sunday', de: 'Pfingstsonntag' },
  whitMonday: { en: 'Whit Monday', de: 'Pfingstmontag' },
  corpusChristi: { en: 'Corpus Christi', de: 'Fronleichnam' },
  peaceFestival: { en: 'Peace Festival', de: 'Friedensfest' },
  assumption: { en: 'Assumption', de: 'Mariä Himmelfahrt' },
  childrensDay: { en: 'Children’s Day', de: 'Kindertag' },
  unity: { en: 'Unity Day', de: 'Einheit' },
  reformation: { en: 'Reformation Day', de: 'Reformationstag' },
  allSaints: { en: 'All Saints', de: 'Allerheiligen' },
  repentance: { en: 'Repentance Day', de: 'Buß- und Bettag' },
  christmas: { en: 'Christmas', de: 'Weihnachten' },
  boxingDay: { en: 'Christmas', de: 'Weihnachten' },
  // Two that come together: Good Friday and Easter Monday in one break.
  easter: { en: 'Easter', de: 'Ostern' },
};

const WHERE: Record<string, { en: string; de: string }> = {
  'SN:corpusChristi': { en: 'only in some Catholic communities of Upper Lusatia', de: 'nur in einigen katholisch geprägten Gemeinden der Oberlausitz' },
  'TH:corpusChristi': { en: 'only in the Catholic communities of the Eichsfeld and a few around it', de: 'nur in den katholisch geprägten Gemeinden des Eichsfelds und einigen daneben' },
  'BY:assumption': { en: 'only in communities with a mostly Catholic population (most of Bavaria)', de: 'nur in Gemeinden mit überwiegend katholischer Bevölkerung (dem größten Teil Bayerns)' },
  'BY:peaceFestival': { en: 'only in the city of Augsburg', de: 'nur in der Stadt Augsburg' },
};

/** The holidays of a year in a state, in date order. */
export function holidays(year: number, region: Region): Holiday[] {
  const out: Holiday[] = [];
  const e = toDays(easter(year));
  const add = (key: string, iso: string, extra: Partial<Holiday> = {}) => out.push({ iso, key, ...NAMES[key], ...extra });
  const on = (m: number, d: number) => isoOf({ y: year, m, d });
  const has = (...states: State[]) => region !== 'DE' && (states as string[]).includes(region);
  const partial = (key: string, iso: string) => add(key, iso, { partial: WHERE[`${region}:${key}`] });

  add('newYear', on(1, 1));
  if (has('BW', 'BY', 'ST')) add('epiphany', on(1, 6));
  if ((has('BE') && year >= 2019) || (has('MV') && year >= 2023)) add('womensDay', on(3, 8));
  add('goodFriday', fromDays(e - 2));
  if (has('BB', 'HE')) add('easterSunday', fromDays(e));
  add('easterMonday', fromDays(e + 1));
  add('labourDay', on(5, 1));
  // Berlin's one-offs: 75 and 80 years since the end of the war.
  if (has('BE') && (year === 2020 || year === 2025)) add('liberation', on(5, 8), { once: true });
  add('ascension', fromDays(e + 39));
  if (has('BB', 'HE')) add('whitSunday', fromDays(e + 49));
  add('whitMonday', fromDays(e + 50));
  if (has('BW', 'BY', 'HE', 'NW', 'RP', 'SL')) add('corpusChristi', fromDays(e + 60));
  else if (has('SN', 'TH')) partial('corpusChristi', fromDays(e + 60));
  if (has('BY')) partial('peaceFestival', on(8, 8));
  if (has('SL')) add('assumption', on(8, 15));
  else if (has('BY')) partial('assumption', on(8, 15));
  if (has('TH') && year >= 2019) add('childrensDay', on(9, 20));
  add('unity', on(10, 3));
  // 500 years of the Reformation made 2017's a holiday everywhere; the north kept it from 2018.
  if (year === 2017 || has('BB', 'MV', 'SN', 'ST', 'TH') || (has('HB', 'HH', 'NI', 'SH') && year >= 2018))
    add('reformation', on(10, 31), year === 2017 && !has('BB', 'MV', 'SN', 'ST', 'TH') ? { once: true } : {});
  if (has('BW', 'BY', 'NW', 'RP', 'SL')) add('allSaints', on(11, 1));
  // The Wednesday before 23 November (the last Sunday of the church year minus four days).
  if (has('SN')) {
    const nov22 = toDays(on(11, 22));
    add('repentance', fromDays(nov22 - ((weekday(on(11, 22)) - 3 + 7) % 7)));
  }
  add('christmas', on(12, 25));
  add('boxingDay', on(12, 26));
  return out.sort((a, b) => (a.iso < b.iso ? -1 : a.iso > b.iso ? 1 : 0));
}

/** A key for one place's partial holiday, as the tool keeps someone's "it's mine". */
export const partialKey = (region: Region, h: Holiday) => `${region}:${h.key}`;
