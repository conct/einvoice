import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { liesBeleg } from '../src/parse/beleg';

/*
 * Kaufland Pirna, 02.09.2026, Bon 15645. Bezahlt 44,88 EUR. Drei Zeilen:
 * A 19 % 23,92, B 7 % 5,96 und eine Guthabenkarte "15,00 D" - im Namen
 * eines anderen Anbieters, ohne Umsatzsteuer, nicht in der Steuertabelle.
 * Rohtext von CHOOZY (28.11.2026), Karten- und Terminaldaten geschwaerzt.
 */
const TEXT = (JSON.parse(readFileSync(new URL('./kaufland-d-posten.json', import.meta.url), 'utf8')) as string[]).join('\n');

describe('Ein Bon mit einem Posten ohne Steuer', () => {
  const befund = liesBeleg(TEXT, '2026-11-28');
  const v = befund.vorschlag;

  it('zaehlt die Guthabenkarte mit und kommt auf das Bezahlte', () => {
    expect(v.brutto).toBe(44.88);
    expect(v.netto).toBe(40.67);
    expect(v.steuer).toBe(4.21);
    expect(befund.funde.find((f) => f.feld === 'brutto')?.sicherheit).toBe('geprueft');
  });

  it('liest Nummer und Datum', () => {
    expect(v.nummer).toBe('15645');
    expect(v.datum).toBe('2026-09-02');
  });
});

const VOLL = `Kaufland
Bon: 4711
Kasse 3
Rueckgeld 0,00
A 19,00% 23,92
B 7,00% 5,96
23,92 A
5,96 B
15,00 D
44,88`;

describe('Posten ohne Steuer bei vollstaendiger Tabelle', () => {
  /* Vorher kam hier die Teilsumme 29,88 heraus - das Gefaehrlichste. */
  it('nimmt nicht die Teilsumme ohne den D-Posten', () => {
    const v = liesBeleg(VOLL, '2026-11-28').vorschlag;
    expect(v.brutto).toBe(44.88);
    expect(v.steuer).toBe(4.21);
  });

  it('nimmt weder Teilsumme noch geratene Summe, wenn nichts aufgeht', () => {
    const v = liesBeleg(VOLL.replace('15,00 D', '9,99 D'), '2026-11-28').vorschlag;
    expect(v.brutto).toBeUndefined();
  });
});

/*
 * Derselbe Bon, ein zweites Mal fotografiert (CHOOZY, 28.11.2026). Diesmal
 * traegt KEIN Satz seinen Betrag ("A 19,00%" und "B 7,00%" allein), alle
 * Betraege stehen verstreut. Die rechnerische Zuordnung fand 23,92 und
 * 5,96, verlangte aber die Summe 29,88 gedruckt - die D-Karte fehlte darin.
 */
describe('Derselbe Bon ohne Betrag an den Saetzen', () => {
  const zweiter = (JSON.parse(readFileSync(new URL('./kaufland-d-posten-2.json', import.meta.url), 'utf8')) as string[]).join('\n');
  const v = liesBeleg(zweiter, '2026-11-28').vorschlag;

  it('kommt ueber die Saetze und den D-Posten auf das Bezahlte', () => {
    expect(v).toMatchObject({ brutto: 44.88, netto: 40.67, steuer: 4.21, datum: '2026-09-02' });
  });
});

/*
 * E-Center Pirna, 30.10.2026 (CHOOZY, 29.11.2026): Die Tabelle nennt je Satz
 * nur Netto und Steuer, kein Brutto. Satz C 0 % ist ein Telekom-Guthaben
 * ueber 15,00. 13,71 + 2,61 + 15,00 = 31,32, dreimal gedruckt.
 */
describe('Eine Steuertabelle ohne Brutto-Spalte', () => {
  const text = (JSON.parse(readFileSync(new URL('./ecenter-ohne-brutto.json', import.meta.url), 'utf8')) as string[]).join('\n');

  it('kommt ueber Netto, Steuer und den 0-%-Rest auf die Summe', () => {
    const v = liesBeleg(text, '2026-11-29').vorschlag;
    expect(v).toMatchObject({ brutto: 31.32, netto: 28.71, steuer: 2.61, nummer: '6743', datum: '2026-10-30' });
  });

  it('ergaenzt keinen Rest, wenn die Tabelle keinen 0-%-Satz nennt', () => {
    const v = liesBeleg(text.replace('MwSt\nC 0%', 'MwSt'), '2026-11-29').vorschlag;
    expect(v.brutto).toBeUndefined();
  });
});
