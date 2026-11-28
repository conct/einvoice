import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { liesBeleg } from '../src/parse/beleg';

/*
 * Netto Marken-Discount, 04.11.2026, 39,12 EUR, neu fotografiert (CHOOZY,
 * 28.11.2026). Diese Kasse druckt neben den Satz die STEUER ("19% 4,34"),
 * Brutto und Netto stehen in eigenen Spalten. Die 7-%-Zeile kam als "73".
 *
 * v5.7.6 lieferte hier 4,34 - einen falschen Betrag OHNE Warnung, mit
 * einem Hinweis, der wie bei gelungenen Belegen klang.
 */
const TEXT = (JSON.parse(readFileSync(new URL('./netto-steuer-am-satz.json', import.meta.url), 'utf8')) as string[]).join('\n');

describe('Ein Bon mit Steuer neben dem Satz und verlesener Zeile', () => {
  const befund = liesBeleg(TEXT, '2026-11-28');

  it('nimmt keine Teilsumme, solange die gedruckte Summe groesser ist', () => {
    expect(befund.vorschlag.brutto).toBeUndefined();
    expect(befund.hinweise.join(' ')).toMatch(/39,12 steht mehrfach/);
  });

  it('liest trotzdem Datum und Absender', () => {
    expect(befund.vorschlag.datum).toBe('2026-11-04');
    expect(befund.vorschlag.absender).toBe('Netto');
  });
});

describe('Die Zahl neben dem Satz als Steuer', () => {
  /* Dasselbe Format, aber vollstaendig gelesen. */
  const VOLL = `Netto
Bon 4711
Kasse 2
Rueckgeld 0,00
19% 4,34
7% 0,78
BRUTTO
27,18
11,94
NETTO
22,84
11,16
SUMME 39,12
39,12`;

  it('erkennt die Steuer und kommt auf die Summe', () => {
    const befund = liesBeleg(VOLL, '2026-11-28');
    expect(befund.vorschlag).toMatchObject({ brutto: 39.12, netto: 34, steuer: 5.12 });
  });
});

/*
 * Derselbe Netto-Bon, zum dritten Mal fotografiert (CHOOZY, 28.11.2026):
 * "8 7% 0,78" - eine verirrte Ziffer vor dem Satz. Und die Kartenkennung
 * "ENV-AID AU00000004 1010" ergab eine IBAN aus Australien, das gar keine
 * IBANs vergibt.
 */
describe('Der dritte Netto-Bon', () => {
  const dritter = (JSON.parse(readFileSync(new URL('./netto-verirrte-ziffer.json', import.meta.url), 'utf8')) as string[]).join('\n');
  const v = liesBeleg(dritter, '2026-11-28').vorschlag;

  it('liest die 7-%-Zeile trotz verirrter Ziffer und kommt auf 39,12', () => {
    expect(v).toMatchObject({ brutto: 39.12, netto: 34, steuer: 5.12, datum: '2026-11-04' });
  });

  it('macht aus der Kartenkennung keine IBAN', () => {
    expect(v.iban).toBeUndefined();
  });
});
