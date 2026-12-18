import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { liesBeleg } from '../src/parse/beleg';

/*
 * Penny, 12.12.2026 - derselbe Einkauf wie penny-karte.json, ein zweites Foto
 * (CHOOZY, 18.12.2026). Der Bon druckt den Marktnamen gerahmt, die Erkennung
 * liest "*X* PENNY-MARKT GMBH K**". 5.12.2 nahm den Artikel "HOHES C" als
 * Absender. Marktname, Anschrift und USt-IdNr. sind der oeffentliche
 * Briefkopf; geschwaerzt (Ziffern 0, Buchstaben X) sind TSE-Signatur,
 * Kartennummer, Kenn- und Terminalnummern.
 */
const ZEILEN = JSON.parse(readFileSync(new URL('./penny-absender.json', import.meta.url), 'utf8')) as string[];

describe('gerahmter Ladenname (Penny)', () => {
  it('nimmt den Markt, nicht den Artikel', () => {
    const befund = liesBeleg(ZEILEN.join('\n'), '2026-12-18');
    expect(befund.vorschlag.absender).toBe('PENNY-MARKT GMBH');
    expect(befund.vorschlag.brutto).toBe(48.45);
    expect(befund.vorschlag.datum).toBe('2026-12-12');
  });

  it('ein Stern nur vorn bleibt ein Posten', () => {
    const text = ['Bon:12345', 'Kasse 3', '*000005 Diesel', 'Hauptstrasse 2', '01234 Musterort', 'SUMME 10,00'].join('\n');
    expect(liesBeleg(text, '2026-12-18').vorschlag.absender).not.toMatch(/Diesel/);
  });
});
