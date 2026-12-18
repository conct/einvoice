import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { liesBeleg } from '../src/parse/beleg';

/*
 * Penny, 12.12.2026, mit Karte bezahlt (CHOOZY, 18.12.2026). Die Erkennung
 * zog die Artikelliste als einen Block vor "SUMME"; die Steuertabelle steht
 * spaltenweise (Netto 27,50 / 14,69, Steuer 5,23 / 1,03, Brutto 32,73 /
 * 15,72). Geschwaerzt laengentreu (Ziffern 0, Buchstaben X): Anschrift,
 * USt-IdNr., TSE, Kartennummer, Terminal-, VU-, Beleg-, Trace-, Bon-, Markt-
 * und Kassennummer. 5.12.1 las 1,29 - einen Artikel - als Summe.
 */
const ZEILEN = JSON.parse(readFileSync(new URL('./penny-karte.json', import.meta.url), 'utf8')) as string[];

describe('Posten statt Summe (Penny)', () => {
  it('liest 48,45 aus der Steuertabelle, nicht 1,29', () => {
    const befund = liesBeleg(ZEILEN.join('\n'), '2026-12-18');
    expect(befund.vorschlag.brutto).toBe(48.45);
    expect(befund.vorschlag.netto).toBe(42.19);
    expect(befund.vorschlag.steuer).toBe(6.26);
    expect(befund.vorschlag.datum).toBe('2026-12-12');
  });

  it('ohne die gedruckte Summe bleibt der Betrag leer statt erfunden', () => {
    const ohneSumme = ZEILEN.filter((zeile) => !/48,\s?45/.test(zeile)).join('\n');
    const befund = liesBeleg(ohneSumme, '2026-12-18');
    expect(befund.vorschlag.brutto).toBeUndefined();
    expect(befund.hinweise.join(' ')).toMatch(/bleibt leer/);
  });
});
