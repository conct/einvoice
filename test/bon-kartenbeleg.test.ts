import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { liesBeleg } from '../src/parse/beleg';

/*
 * Diska Duerroehrsdorf, 24.11.2026, mit angeklebtem Kartenbeleg, zwei
 * Steuersaetzen und Rabatten. Bezahlt: 17,95 EUR. Rohtext von CHOOZY
 * (28.11.2026), 37 Eintraege der Erkennung.
 *
 * Bis 5.6.3 galt der Text nicht als Bon (nur "Kartenzahlung" war stark),
 * und es kam weder Betrag noch Netto. Gefaehrlich daran: "UMSATZ 19,45"
 * mit 18,18 Netto und 1,27 MwSt geht als Steuerprobe auf - als Buchung waere
 * es falsch, bezahlt wurde nach Rabatt.
 */
const TEXT = (JSON.parse(readFileSync(new URL('./diska-karte.json', import.meta.url), 'utf8')) as string[]).join('\n');

describe('Ein Bon mit angeklebtem Kartenbeleg und Rabatt', () => {
  const befund = liesBeleg(TEXT, '2026-11-28');
  const v = befund.vorschlag;

  it('nimmt das Bezahlte, nicht den Umsatz vor Rabatt', () => {
    expect(v.brutto).toBe(17.95);
  });

  it('verrechnet Netto und Steuer mit dem Abzug, als geraten', () => {
    expect(v.netto).toBe(16.92);
    expect(v.steuer).toBe(1.03);
    expect(befund.funde.find((f) => f.feld === 'netto')?.sicherheit).toBe('geraten');
  });

  /* "BNr 1757" ist die Belegnummer des Kartenterminals, nicht die des Bons. */
  it('nimmt die Terminalnummer nicht als Bonnummer', () => {
    expect(v.nummer).toBeUndefined();
    expect(v.datum).toBe('2026-11-24');
  });
});
