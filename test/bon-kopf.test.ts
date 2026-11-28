import { describe, expect, it } from 'vitest';
import { liesBeleg } from '../src/parse/beleg';

/*
 * Gemeldet von CHOOZY am 28.11.2026, an einem Bon von MAEC GEIZ (Pirna,
 * 25.11.2026, 19,81 EUR), fotografiert und vom Geraet gelesen:
 *
 *   1. Als Absender stand die Strasse, "Dohnal sche Str. 68". Der Name steht
 *      auf diesem Bon UNTER der Anschrift, nach Ort und Telefon; darueber
 *      steht die Belegnummer.
 *   2. Der Gesamtpreis blieb leer, obwohl die Steuertabelle lesbar war. Der
 *      rohe Text der Erkennung liegt nicht vor; nachgestellt ist hier der
 *      Fall, dass die Zeilen je Satz nicht greifen, die Summenzeile der
 *      Tabelle aber dasteht.
 */
const KOPF = `Datum
Filiale
Kasse
Handel sgesel lschaft nbH
Belegnummer : 1023480000161440604
Dohnal sche Str. 68
01796 Pirna
Tel.: 03501 - 47 02 05 5
MÄC GEIZ
Start: 2026-11-25T12:30:55.000Z
Ende: 2026-11-25T12:31:37.000Z
TSE-S/N: 0C1E4D588662748E
0030008502 Blat terteig 1,79 2
0040990001 NITR0-UNIVERSALVERDÜNNUNG 9,99 1`;

describe('Der Ladenname unter der Anschrift', () => {
  it('nimmt MÄC GEIZ statt der Strasse', () => {
    const befund = liesBeleg(`${KOPF}
(1) 19,00 % 2,89 15,13 18,02
(2) 7,00 % 0,12 1,67 1,79
3,01 16,80 19,81`, '2026-11-26');
    expect(befund.vorschlag.absender).toBe('MÄC GEIZ');
    expect(befund.vorschlag.brutto).toBe(19.81);
  });

  it('bleibt bei der Zeile darueber, wenn sie ein Name ist', () => {
    const befund = liesBeleg(`REWE Markt GmbH
Hauptstrasse 2
12345 Musterstadt
Bon-Nr. 4711
Kasse 3
A 19,00 % 11,90
Summe 11,90
Rückgeld 0,00`, '2026-11-26');
    expect(befund.vorschlag.absender).toBe('REWE Markt GmbH');
  });

  it('nimmt unter der Strasse keine Artikelzeile', () => {
    const befund = liesBeleg(`Belegnummer : 4711
Hauptstrasse 2
Milch 1,19
Bon-Nr. 4711
Kasse 3
A 7,00 % 1,19
Summe 1,19
Rückgeld 0,00`, '2026-11-26');
    expect(befund.vorschlag.absender).toBe('Hauptstrasse 2');
  });

  it('trennt auch am langen Gedankenstrich', () => {
    const befund = liesBeleg(`Kaufland — Lohmener Straße 13
01796 Pirna
Bon-Nr. 4711
Kasse 3
A 19,00 % 11,90
Summe 11,90
Rückgeld 0,00`, '2026-11-26');
    expect(befund.vorschlag.absender).toBe('Kaufland');
  });
});

describe('Die Summenzeile der Steuertabelle', () => {
  /* Der 19-%-Satz kommt ohne Betraege durch, der 7-%-Satz mit. */
  const TEILWEISE = `${KOPF}
(1) 19,00 %
2,89 15,13
(2) 7,00 % 0,12 1,67 1,79
3,01 16,80 19,81`;

  it('nimmt die Summe statt einer Teilsumme', () => {
    const v = liesBeleg(TEILWEISE, '2026-11-26').vorschlag;
    expect(v.brutto).toBe(19.81);
    expect(v.netto).toBe(16.8);
    expect(v.steuer).toBe(3.01);
  });

  it('hebt den Betrag nicht auf geprueft', () => {
    const befund = liesBeleg(TEILWEISE, '2026-11-26');
    expect(befund.funde.find((f) => f.feld === 'brutto')?.sicherheit).toBe('muster');
  });

  it('nimmt keine Zeile, deren kleinere Zahl keine Steuer sein kann', () => {
    const v = liesBeleg(`${KOPF}
(1) 19,00 %
(2) 7,00 %
10,00 9,81 19,81`, '2026-11-26').vorschlag;
    expect(v.brutto).not.toBe(19.81);
  });
});
