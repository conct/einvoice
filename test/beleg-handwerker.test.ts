import { describe, expect, it } from 'vitest';
import { datumAus, liesBeleg } from '../src/parse/beleg';

/*
 * Handwerkerrechnung aus einem Rechnungsgenerator, abfotografiert, von ML Kit
 * gelesen (CHOOZY, 30.11.2026). Geschwaerzt laengentreu: Ziffern zu 0,
 * Buchstaben zu X/x. Euro-Zeichen und Umlaute wie im Bericht umgeschrieben.
 */
const TEXT = [
  'RECHNUNG 2026-013',
  'Erstellt: 24. Okt. 2026',
  'Leistungsdatum: 24. Okt. 2026',
  'Zahlungsziel: 7. Nov. 2026',
  'An Von',
  'Xxxxxx xxx Xxxxxxx Xxxxxxx Xxxxxxx Xxxxxxx Xxxxxx Xxxxxx',
  'Xxxxxxxxxxx 000 Xxxxxx Xxxxxx',
  '00000 Xxxxxxxxxxxxx-Xxxxxxxxxxx',
  'Xxxxxxxxxxx 000',
  'Deutschland',
  '00000 Xxxxxxxxxxxxx-Xxxxxxxxxxx',
  'Steuernummer : 000/000/00000 Deutschland',
  'USt.-IdNr : XX000000000',
  'Kontoinhaber : Xxxxxxx Xxxxxxx Xxxxxxx Xxxxxx Xxxxxx',
  'IBAN: XX00 0000 0000 0000 0000 00',
  'SWIFT: XXXX XX XX',
  'Ver wendungszweck: 2026-013',
  'Beschreibung Preis (ohne USt.) USt.-Satz Anzahl Gesamt (ohne USt.)',
  'Kronospan Dekorspan U190 PD 15,97 EUR 19% 4 63,87 EUR',
  'Schwarz',
  'Dekor-Spanplatte, 19 mm stark, je Quadratmeter',
  'Dimmensionierung nach 80,00 EUR 19% 1 h 80,00 EUR',
  'Kundenwunsch',
  'Auftrennen, Zuschnitt, Kappen, Hobeln, Schleifen von Material nach Kundenwunsch',
  'Nettobetrag 143,87 EUR',
  'Umsatzsteuer 19% 27,33 EUR',
  'Gesamtbetrag 171,20 EUR',
  'Bedingungen',
  'Zahlbar in voller Hoehe bis zum Zahlungsziel. Vielen Dank fuer Ihren Auftrag und das entgegengebrachte Vertrauen.',
  'Mit Ihrer Banking-App bezahlen xxxx@xxxxxxx-xxxxxxx.xx',
  '000000000000',
  'Seite 1/1',
].join('\n');

describe('Monatsnamen im Datum', () => {
  it.each([
    ['24. Okt. 2026', '2026-10-24'],
    ['24. Oktober 2026', '2026-10-24'],
    ['24. Okt 2026', '2026-10-24'],
    ['7. Nov. 2026', '2026-11-07'],
    ['3. Maerz 2026', '2026-03-03'],
    ['3. März 2026', '2026-03-03'],
    ['1. Mai 2026', '2026-05-01'],
    ['31. Dez. 2026', '2026-12-31'],
    ['24.10.2026', '2026-10-24'],
  ])('%s', (text, iso) => {
    expect(datumAus(text)).toBe(iso);
  });

  it('kein 31. November', () => {
    expect(datumAus('31. Nov. 2026')).toBeUndefined();
  });
});

describe('Handwerkerrechnung aus dem Rechnungsgenerator', () => {
  const befund = liesBeleg(TEXT, '2026-11-30');

  it('liest Nummer, Datum und Faelligkeit', () => {
    expect(befund.vorschlag).toMatchObject({
      nummer: '2026-013',
      datum: '2026-10-24',
      faellig: '2026-11-07',
      brutto: 171.2,
      netto: 143.87,
      steuer: 27.33,
    });
  });

  it('laesst den Absender leer, statt zu raten, und sagt es', () => {
    expect(befund.vorschlag.absender).toBeUndefined();
    expect(befund.hinweise).toContain('Kein Absender gefunden.');
    expect(befund.hinweise.join(' ')).not.toMatch(/Keine Rechnungsnummer|Kein Rechnungsdatum/);
  });
});

describe('Datumsstichworte', () => {
  const datum = (zeile: string) => liesBeleg(`Muster GmbH\n${zeile}\nGesamtbetrag 10,00 EUR`, '2026-11-30').vorschlag.datum;

  it.each(['Erstellt: 24.10.2026', 'Erstellt am 24.10.2026', 'Ausgestellt am 24. Oktober 2026'])('%s', (zeile) => {
    expect(datum(zeile)).toBe('2026-10-24');
  });

  it('nimmt das Leistungsdatum nur als Rueckfall, geraten', () => {
    const befund = liesBeleg('Muster GmbH\nLeistungsdatum: 20.10.2026\nGesamtbetrag 10,00 EUR', '2026-11-30');
    expect(befund.vorschlag.datum).toBe('2026-10-20');
    expect(befund.funde.find((fund) => fund.feld === 'datum')?.sicherheit).toBe('geraten');
    expect(datum('Leistungsdatum: 20.10.2026\nRechnungsdatum: 24.10.2026')).toBe('2026-10-24');
  });
});

describe('Absender ohne Datums- und Betragszeilen', () => {
  it('nimmt keine Zahlungsziel-Zeile', () => {
    const befund = liesBeleg('RECHNUNG 2026-013\nDatum: 24.10.2026\nZahlungsziel: 07.11.2026\nGesamtbetrag 10,00 EUR', '2026-11-30');
    expect(befund.vorschlag.absender).toBeUndefined();
    expect(befund.vorschlag.nummer).toBe('2026-013');
  });

  it('liest eine Rechnung mit Datum als Kopf nicht als Nummer', () => {
    const befund = liesBeleg('Muster GmbH\nRechnung 24.10.2026\nGesamtbetrag 10,00 EUR', '2026-11-30');
    expect(befund.vorschlag.nummer).toBeUndefined();
  });
});
