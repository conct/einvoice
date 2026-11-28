import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { liesBeleg } from '../src/parse/beleg';

/*
 * Wreesmann Sonderposten, 13.11.2026. Kaufsumme 9.52 EUR, bar 10.52,
 * Rueckgeld 1.00. Diese Kasse schreibt Betraege mit PUNKT - kein Komma auf
 * dem ganzen Bon. Rohtext von CHOOZY (28.11.2026), 47 Eintraege.
 *
 * Bis 5.6.4: kein Betrag, kein Datum - und "MwSt 7%" wurde zu einer Steuer
 * von 7,00 EUR. Ein falscher Wert, der gebucht worden waere.
 */
const TEXT = (JSON.parse(readFileSync(new URL('./wreesmann-punkt.json', import.meta.url), 'utf8')) as string[]).join('\n');

describe('Ein Bon mit Punkt als Dezimalzeichen', () => {
  const befund = liesBeleg(TEXT, '2026-11-28');
  const v = befund.vorschlag;

  it('liest die Steuertabelle und kommt auf die Kaufsumme', () => {
    expect(v.brutto).toBe(9.52);
    expect(v.netto).toBe(8.61);
    expect(v.steuer).toBe(0.91);
  });

  it('liest das Datum aus dem zerrissenen TSE-Zeitstempel', () => {
    expect(v.datum).toBe('2026-11-13');
  });

  it('laesst die Nummer leer, statt eine Zahl zu raten', () => {
    expect(v.nummer).toBeUndefined();
  });
});

describe('Ein Prozentsatz ist kein Betrag', () => {
  it('liest aus "MwSt 7%" keine Steuer von 7 Euro', () => {
    const v = liesBeleg(`Rechnung Nr. 4711
Datum 01.11.2026
MwSt 7%
Gesamtbetrag 10,70 EUR`, '2026-11-28').vorschlag;
    expect(v.steuer).not.toBe(7);
    expect(v.brutto).toBe(10.7);
  });

  it('laesst ein Datum mit Punkten in Ruhe', () => {
    const v = liesBeleg(`Bon:4711
Kasse 2
13.11.2026 16:39
1.19
2.98
Summe 4.17
Rueckgeld 0.83`, '2026-11-28').vorschlag;
    expect(v.datum).toBe('2026-11-13');
    expect(v.brutto).toBe(4.17);
  });
});

/*
 * Derselbe Bon, ein zweites Mal fotografiert (CHOOZY, 28.11.2026). Diesmal
 * las die Erkennung EINEN Betrag mit Komma ("1,79") und 14 mit Punkt. Die
 * Regel "kein einziges Komma" fiel darauf herein; jetzt entscheidet die
 * Mehrheit. Ausserdem anders zerlegt: "MWST + Net to = / 0.43 6.11" in einer
 * Zeile, der TSE-Stempel sauber.
 */
describe('Derselbe Bon, anders gelesen', () => {
  const zweiter = (JSON.parse(readFileSync(new URL('./wreesmann-punkt-2.json', import.meta.url), 'utf8')) as string[]).join('\n');
  const v = liesBeleg(zweiter, '2026-11-28').vorschlag;

  it('kommt trotz eines verlesenen Kommas auf dieselben Werte', () => {
    expect(v).toMatchObject({ brutto: 9.52, netto: 8.61, steuer: 0.91, datum: '2026-11-13' });
  });
});

/*
 * Netto Marken-Discount, 04.11.2026, 39,12 EUR (CHOOZY, 28.11.2026). Hier
 * mischt die ERKENNUNG die Schreibweisen: "39,12" und "39.12", "11.16",
 * "4.34", "0, 78" - dieselbe Kasse, mal so, mal so gelesen. Das Komma gilt,
 * Punkte mit genau zwei Nachkommastellen sind Lesefehler.
 */
describe('Ein Bon mit gemischten Lesefehlern', () => {
  const netto = (JSON.parse(readFileSync(new URL('./netto-gemischt.json', import.meta.url), 'utf8')) as string[]).join('\n');
  const v = liesBeleg(netto, '2026-11-28').vorschlag;

  it('liest auch die Betraege mit Punkt und kommt auf die Summe', () => {
    expect(v).toMatchObject({ brutto: 39.12, netto: 34, steuer: 5.12, datum: '2026-11-04' });
  });

  it('laesst Tausenderpunkte und Daten in Ruhe', () => {
    const w = liesBeleg(`Rechnung Nr. 12
Datum: 16. 10.26
Gesamtbetrag 1.234,56 EUR`, '2026-11-28').vorschlag;
    expect(w.brutto).toBe(1234.56);
    expect(w.datum).toBe('2026-10-16');
  });
});

/*
 * Wreesmann, 03.08.2026 (CHOOZY, 29.11.2026): "BonNr" allein, "721885" in der
 * naechsten Zeile. Daneben "01000202621507218856" - darin steckt "7218856",
 * das darf nicht gegriffen werden.
 */
describe('Die Bonnummer unter ihrer Beschriftung', () => {
  const text = (JSON.parse(readFileSync(new URL('./wreesmann-bonnr.json', import.meta.url), 'utf8')) as string[]).join('\n');
  const v = liesBeleg(text, '2026-11-29').vorschlag;

  it('liest 721885 und die uebrigen Felder', () => {
    expect(v).toMatchObject({ nummer: '721885', datum: '2026-08-03', brutto: 11.98, netto: 10.07, steuer: 1.91, ustId: 'DE199502432' });
  });
});
