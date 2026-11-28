import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { liesBeleg } from '../src/parse/beleg';

/*
 * Kaufland Pirna, 07.11.2026, 7 % und 19 %, gedruckte Summe 8,00 EUR.
 * Rohtext von CHOOZY (28.11.2026), 26 Eintraege der Erkennung, so wie
 * belegAusZeilen sie mit "\n" zusammenfuegt.
 *
 * Die Steuertabelle kam halb an: "A 19,00%" ohne Betrag, "B7,00% 4,00" mit.
 * Bis 5.6.2 blieb der Betrag leer. Beide Saetze haben zufaellig 4,00 Brutto -
 * die Steuerprobe allein haette deshalb zu Recht geschwiegen.
 */
const TEXT = (JSON.parse(readFileSync(new URL('./kaufland-gemischt.json', import.meta.url), 'utf8')) as string[]).join('\n');

describe('Ein Bon mit zwei Steuersaetzen, eine Zeile ohne Betrag', () => {
  const befund = liesBeleg(TEXT, '2026-11-28');
  const v = befund.vorschlag;

  it('erschliesst den fehlenden Betrag und kommt auf die gedruckte Summe', () => {
    expect(v.brutto).toBe(8);
    expect(v.netto).toBe(7.1);
    expect(v.steuer).toBe(0.9);
    expect(befund.funde.find((f) => f.feld === 'brutto')?.sicherheit).toBe('geprueft');
  });

  it('liest Nummer, Datum und USt-IdNr.', () => {
    expect(v.nummer).toBe('97733');
    expect(v.datum).toBe('2026-11-07');
    expect(v.ustId).toBe('DE203534318');
  });

  it('nimmt nichts, wenn die Summe nirgends gedruckt steht', () => {
    const ohneSumme = TEXT.replace('\n8,00\n', '\n');
    expect(liesBeleg(ohneSumme, '2026-11-28').vorschlag.brutto).toBeUndefined();
  });
});
