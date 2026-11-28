import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { liesBeleg } from '../src/parse/beleg';

/*
 * Diska, 10.11.2026, Bon 9416, 19,58 EUR - mit Leergutrueckgabe zu 19 %.
 * Die Steuertabelle hat eine NEGATIVE Zeile. Nachgestellt aus den Zeilen,
 * die CHOOZY aus dem digitalen PDF gelesen hat (28.11.2026).
 */
const TEXT = `Diska Dürröhrsdorf
Hauptstraße 109
01833 Dürrröhrsdorf
EUR
LEERGUT ENTL.ALLG. -12,40 * B
Posten: 12
Summe 20,56
2x Brokkoli -0,98
SUMME € 19,58
Bar € 20,00
Bar € -0,42
MwSt NETTO MwSt UMSATZ
A 7% 29,89 2,09 31,98
B 19% -10,42 -1,98 -12,40
Datum Uhrzeit Filiale Pos Bed Bon
10.11.26 09:12 0424847 102 015 9416
Steuernummer: 257/115/33365`;

describe('Ein Bon mit negativer Steuerzeile', () => {
  it('zaehlt die Leergutrueckgabe mit und kommt auf das Bezahlte', () => {
    const v = liesBeleg(TEXT, '2026-11-28').vorschlag;
    expect(v).toMatchObject({ brutto: 19.58, netto: 19.47, steuer: 0.11, nummer: '9416' });
  });

  it('ergibt keinen negativen Betrag, wenn nur Leergut zurueckgegeben wurde', () => {
    const v = liesBeleg(`Diska
Bon: 4711
Kasse 2
Rueckgeld 0,00
B 19% -10,42 -1,98 -12,40`, '2026-11-28').vorschlag;
    expect(v.brutto === undefined || v.brutto > 0).toBe(true);
  });
});

/*
 * Derselbe Bon, wie liesPdfText ihn aus dem echten PDF liefert (65 Zeilen,
 * CHOOZY, 28.11.2026; Name und Kundennummer geschwaerzt). Hier stehen
 * zusaetzlich "Bar EUR 20,00" und "Fuer Ihren Einkauf von 31,98 Euro" - die
 * Gegenprobe aus 5.7.7 hielt beide fuer eine groessere Summe und verwarf
 * das richtige Ergebnis.
 */
describe('Der echte Leergut-Bon aus dem PDF', () => {
  const echt = (JSON.parse(readFileSync(new URL('./diska-leergut-pdf.json', import.meta.url), 'utf8')) as string[]).join('\n');

  it('laesst sich von Bargeld und Tabellenwerten nicht beirren', () => {
    const v = liesBeleg(echt, '2026-11-28').vorschlag;
    expect(v).toMatchObject({ brutto: 19.58, netto: 19.47, steuer: 0.11, nummer: '9416', datum: '2026-11-10' });
  });
});
