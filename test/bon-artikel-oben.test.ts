import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { liesBeleg } from '../src/parse/beleg';

/*
 * Diska Duerroehrsdorf, 12.09.2026, Bon 3592, 51,31 EUR. Rohtext von CHOOZY
 * (28.11.2026), Personen-, Karten-, Terminal- und TSE-Daten geschwaerzt.
 *
 * Die Erkennung sortierte den Artikelblock direkt UEBER die Anschrift. Bis
 * 5.7.3 gewann deshalb der Artikel "HALLOREN 0'S VANI." - er steht in
 * Grossbuchstaben, und die hatten Vorrang.
 */
const TEXT = (JSON.parse(readFileSync(new URL('./diska-artikel-oben.json', import.meta.url), 'utf8')) as string[]).join('\n');

describe('Ein Bon mit Artikeln ueber der Anschrift', () => {
  const v = liesBeleg(TEXT, '2026-11-28').vorschlag;

  it('nimmt den Laden, nicht den abgekuerzten Artikel', () => {
    expect(v.absender).toBe('Diska Dürröhrsdorf');
  });

  it('liest Betrag, Nummer, Datum und Steuernummer', () => {
    expect(v).toMatchObject({ brutto: 51.31, netto: 47.4, steuer: 3.91, nummer: '3592', datum: '2026-09-12', steuernummer: '257/115/33365' });
  });

  /* Grossbuchstaben UNTER der Anschrift schlagen die Zeile direkt darueber nicht. */
  it('zieht die Zeile direkt ueber der Strasse einem Artikel darunter vor', () => {
    const v2 = liesBeleg(`Bon: 4711
Kasse 2
Backstube Sonnenberg
Hauptstrasse 9
01234 Musterstadt
MILKA OREO
SUMME 3,00
Rueckgeld 0,00`, '2026-11-28').vorschlag;
    expect(v2.absender).toBe('Backstube Sonnenberg');
  });
});
