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

  /*
   * Seit 5.8.4: Die Tabelle allein gaebe 27,18 - die Gegenprobe haelt das
   * an. Alle sechs Spaltenzahlen stehen aber im Text, und ihre Gruppen
   * ergeben genau die mehrfach gedruckte 39,12 (Spaltenprobe).
   */
  it('nimmt keine Teilsumme, sondern die Summe aus den Spalten', () => {
    expect(befund.vorschlag).toMatchObject({ brutto: 39.12, netto: 34, steuer: 5.12 });
    expect(befund.funde.find((f) => f.feld === 'brutto')?.sicherheit).toBe('muster');
    expect(befund.hinweise.join(' ')).toMatch(/Spalten der Steuertabelle/);
  });

  it('bleibt leer, wenn eine Spaltenzahl fehlt', () => {
    const ohne = liesBeleg(TEXT.replace('\n11,94\n', '\n'), '2026-11-28');
    expect(ohne.vorschlag.brutto).toBeUndefined();
    expect(ohne.hinweise.join(' ')).toMatch(/39,12 steht mehrfach/);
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

/*
 * Viertes Foto desselben Bons, mit dem Fuss (CHOOZY, 28.11.2026): "7%" als
 * "B 78" verlesen. Die Bonnummer bleibt leer - "4752 002 0684 6400391" steht
 * ohne Beschriftung da, und raten waere schlimmer als nichts.
 */
describe('Das vierte Netto-Foto', () => {
  const vierter = (JSON.parse(readFileSync(new URL('./netto-fuss.json', import.meta.url), 'utf8')) as string[]).join('\n');
  const v = liesBeleg(vierter, '2026-11-28').vorschlag;

  it('kommt ueber die Spalten auf 39,12', () => {
    expect(v).toMatchObject({ brutto: 39.12, netto: 34, steuer: 5.12, datum: '2026-11-04' });
    expect(v.nummer).toBeUndefined();
  });
});

/*
 * Fuenftes Foto (CHOOZY, 28.11.2026): "19%" ohne Zahl, die 4,34 abgetrennt -
 * die Tabelle lieferte GAR KEIN Ergebnis, die Spaltenprobe kam nie zum Zug.
 * Und der Artikelblock stand vor "Netto": "Paulangr Spezi 20x0,5L" wurde
 * Absender.
 */
describe('Das fuenfte Netto-Foto', () => {
  const fuenfter = (JSON.parse(readFileSync(new URL('./netto-artikel-vorn.json', import.meta.url), 'utf8')) as string[]).join('\n');
  const v = liesBeleg(fuenfter, '2026-11-29').vorschlag;

  it('kommt auch ohne Tabellenergebnis ueber die Spalten auf 39,12', () => {
    expect(v).toMatchObject({ brutto: 39.12, netto: 34, steuer: 5.12 });
  });

  it('nimmt keinen Artikel mit Mengenangabe als Absender', () => {
    expect(v.absender).toBe('Netto');
  });
});

/*
 * Ein anderer Netto (Pirna, 15.07.2026, CHOOZY 29.11.2026). Bis 5.8.8 kam
 * eine Steuer von 291.493.807 EUR heraus - die Ziffern der USt-IdNr. aus
 * "USt. -ID: DE 291493807". Die Tabelle steht als "19% AUS 39,27 EUR
 * 6,27 EUR", das Datum als "Beg. 2026-07-15 08:38:30".
 */
describe('Netto Pirna', () => {
  const text = (JSON.parse(readFileSync(new URL('./netto-pirna.json', import.meta.url), 'utf8')) as string[]).join('\n');
  const v = liesBeleg(text, '2026-11-29').vorschlag;

  it('nimmt die USt-IdNr. nie als Steuer', () => {
    expect(v.steuer).toBe(6.27);
    expect(v.ustId).toBe('DE291493807');
  });

  it('liest Betrag, Datum und den Laden', () => {
    expect(v).toMatchObject({ brutto: 39.27, netto: 33, datum: '2026-07-15', absender: 'Netto' });
  });
});

describe('Netto Pirna, zweites Foto', () => {
  /* "Netto O" statt "Netto" - ein verirrtes Zeichen (CHOOZY, 29.11.2026). */
  const text = (JSON.parse(readFileSync(new URL('./netto-pirna.json', import.meta.url), 'utf8')) as string[])
    .map((eintrag, i) => (i === 0 ? 'Netto O' : eintrag))
    .join('\n');

  it('nimmt den Laden trotz Anhang und schneidet ihn ab', () => {
    expect(liesBeleg(text, '2026-11-29').vorschlag.absender).toBe('Netto');
  });
});
