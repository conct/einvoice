import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { liesBeleg } from '../src/parse/beleg';

/*
 * toom Baumarkt, 08.12.2026, zweispaltig gedruckt und von ML Kit SPALTENWEISE
 * gelesen: erst die Zahlen, dann die Beschriftungen daneben (CHOOZY,
 * 18.12.2026). Geschwaerzt laengentreu (Ziffern 0, Buchstaben X): Anschrift,
 * Telefon, Steuernummer, USt-IdNr., TSE, Seriennummer, Artikel- und
 * Bonnummern. Betraege, Beschriftungen und Zeitstempel im Original.
 */
const ZEILEN = JSON.parse(readFileSync(new URL('./toom-spalten.json', import.meta.url), 'utf8')) as string[];
const TEXT = ZEILEN.join('\n');

describe('Beschriftung hinter dem Wert (toom)', () => {
  it('liest 15,49 statt des hingelegten Betrags 20,00', () => {
    const befund = liesBeleg(TEXT, '2026-12-18');
    expect(befund.vorschlag.brutto).toBe(15.49);
    expect(befund.vorschlag.netto).toBe(13.02);
    expect(befund.vorschlag.steuer).toBe(2.47);
    expect(befund.vorschlag.datum).toBe('2026-12-08');
  });

  it('ohne Netto-Zeile entscheidet Gegeben minus Rueckgeld', () => {
    const ohneNetto = ZEILEN.filter((zeile) => !/NETTO/.test(zeile)).join('\n');
    const befund = liesBeleg(ohneNetto, '2026-12-18');
    expect(befund.vorschlag.brutto).toBe(15.49);
  });

  it('nur SUMME mit Wert davor und Netto/Steuer daneben', () => {
    const text = ['Baumarkt GmbH', 'Bon-Nr. 4711', '15.49', 'EUR', 'SUMME', '20.00', '4.51', 'EUR', 'GEGEBEN', 'RÜCKGELD', '2.47', 'MWST-Betrag', '13.02', 'NETTO-Entgelt'].join('\n');
    const befund = liesBeleg(text, '2026-12-18');
    expect(befund.vorschlag.brutto).toBe(15.49);
    expect(befund.vorschlag.netto).toBe(13.02);
    expect(befund.vorschlag.steuer).toBe(2.47);
  });

  it('"13. 02" allein in der Zeile ist ein Betrag, "16. 10.26" bleibt ein Datum', () => {
    const befund = liesBeleg(['Laden GmbH', 'Bon:12345', 'Kasse 3', 'Summe', '13. 02', 'Datum 16. 10.26'].join('\n'), '2026-12-18');
    expect(befund.vorschlag.brutto).toBe(13.02);
    expect(befund.vorschlag.datum).toBe('2026-10-16');
  });

  it('Beschriftung vorne bleibt wie bisher', () => {
    const text = ['Laden GmbH', 'Bon:12345', 'Kasse 3', 'SUMME', '15,49', 'GEGEBEN', '20,00', 'RÜCKGELD', '4,51'].join('\n');
    expect(liesBeleg(text, '2026-12-18').vorschlag.brutto).toBe(15.49);
  });

  it('unbelegter Zweifel steht in den Hinweisen', () => {
    const text = ['Laden GmbH', 'Bon:12345', 'Kasse 3', '7,00', 'SUMME', '9,00'].join('\n');
    const befund = liesBeleg(text, '2026-12-18');
    expect(befund.vorschlag.brutto).toBe(9);
    expect(befund.hinweise.join(' ')).toMatch(/7,00 davor und 9,00 dahinter/);
  });
});
