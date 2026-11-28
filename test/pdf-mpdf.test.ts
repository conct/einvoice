import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { leseToUnicode, liesPdfText, zeichenFuer } from '../src/parse/pdf-text';
import { liesBeleg } from '../src/parse/beleg';

/*
 * Eine Rechnung von WIRmachenDRUCK (mPDF 8.2.6), vom Betreiber gemeldet
 * (Jarvis, 28.11.2026). Empfaenger, Kundenreferenz und Postleitzahl
 * geschwaerzt - CHOOZY laengengleich in UTF-16BE, die PLZ hier.
 *
 * mPDF schreibt die ToUnicode-Tabelle als einen einzigen Bereich
 * "<0000> <FFFF> <0000>". Bis 5.8.4 wurde nur bis 0x2000 angelegt; jedes
 * Eurozeichen (0x20AC) kam als U+FFFD.
 */
const PDF = new Uint8Array(readFileSync(new URL('./fixtures/rechnung-wirmachendruck.pdf', import.meta.url)));

describe('Eine mPDF-Rechnung', () => {
  it('liest das Eurozeichen', async () => {
    const text = await liesPdfText(PDF);
    expect(text.text).not.toContain('�');
    expect(text.text).toContain('Rechnungsbetrag brutto: 15,32 €');
  });

  it('liest Nummer, Rechnungsdatum, Brutto und Absender richtig', async () => {
    const v = liesBeleg((await liesPdfText(PDF)).text, '2026-11-28').vorschlag;
    expect(v).toMatchObject({
      absender: 'WIRmachenDRUCK GmbH',
      nummer: '18808705-1',
      datum: '2026-10-15',
      brutto: 15.32,
      netto: 12.87,
      steuer: 2.45,
    });
  });
});

describe('Grosse Bereiche in ToUnicode', () => {
  it('rechnet sie beim Nachschlagen, statt sie anzulegen', () => {
    const karte = leseToUnicode('1 beginbfrange <0000> <FFFF> <0000> endbfrange');
    expect(zeichenFuer(karte, 0x20ac)).toBe('€');
    expect(zeichenFuer(karte, 0x41)).toBe('A');
    expect(karte.size).toBe(0);
  });
});
