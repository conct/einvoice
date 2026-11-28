import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { liesBeleg } from '../src/parse/beleg';

/*
 * Eine abfotografierte A4-Rechnung eines Dienstleisters (CHOOZY,
 * 28.11.2026), geschwaerzt: Rechnungssteller "Max Muster", Empfaengerin
 * "Erika Beispiel", Bank, Telefon und Steuernummer Platzhalter, die
 * USt-IdNr. eine Attrappe. Soll: Nr. 2026265 vom 30.08.2026, Netto 175,00,
 * 19 % USt. 33,25, Gesamtbetrag 208,25.
 *
 * Die Erkennung trennt Beschriftungs- und Wertespalte. Vorher kam nur die
 * Nummer - und als Absender die Anrede "Herr".
 */
const TEXT = (JSON.parse(readFileSync(new URL('./a4-rechnung-foto.json', import.meta.url), 'utf8')) as string[]).join('\n');

describe('Eine abfotografierte Rechnung mit getrennten Spalten', () => {
  const befund = liesBeleg(TEXT, '2026-11-28');
  const v = befund.vorschlag;

  it('findet den Gesamtbetrag ueber die Steuerprobe', () => {
    expect(v.brutto).toBe(208.25);
    expect(v.steuer).toBe(33.25);
    expect(v.netto).toBe(175);
    expect(befund.funde.find((f) => f.feld === 'brutto')?.sicherheit).toBe('muster');
  });

  it('liest das Datum neben der allein stehenden Beschriftung', () => {
    expect(v.datum).toBe('2026-08-30');
    expect(befund.hinweise).not.toContain('Kein Rechnungsdatum gefunden.');
  });

  it('nimmt den Rechnungssteller aus der Ruecksendezeile, nicht die Anrede', () => {
    expect(v.absender).toBe('Max Muster');
  });

  it('nimmt eine USt-IdNr. mit falscher Pruefziffer nicht', () => {
    expect(v.ustId).toBeUndefined();
  });
});

describe('Die Steuerprobe auf einer Rechnung', () => {
  /* 119,00 traegt 19,00 Steuer - ist aber nicht der groesste Betrag. */
  it('nimmt keine Zwischensumme', () => {
    const v = liesBeleg(`Rechnung Nr. 77
Gesamtbetrag
119,00
19,00
350,00`, '2026-11-28').vorschlag;
    expect(v.brutto).toBeUndefined();
  });
});
