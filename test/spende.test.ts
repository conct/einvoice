import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { istZuwendungsbestaetigung, liesBeleg } from '../src/parse/beleg';
import { ausFoto } from '../src/kanzlei/modell';
import { zahlungsstand } from '../src/kanzlei/status';
import { liesmich, liste } from '../src/kanzlei/kanzlei';

/*
 * Eine Zuwendungsbestaetigung nach amtlichem Muster, wie die Texterkennung
 * sie liefert (nachgestellt, Verein und Namen erfunden; 29.11.2026). Die
 * Werte stehen UNTER ihren Beschriftungen.
 */
const QUITTUNG = `Aussteller (Bezeichnung und Anschrift der steuerbegünstigten Einrichtung)
Förderverein Grundschule Musterdorf e.V.
Schulstraße 1, 01234 Musterdorf
Bestätigung über Geldzuwendungen/Mitgliedsbeitrag
im Sinne des § 10b des Einkommensteuergesetzes an eine der in § 5 Abs. 1 Nr. 9 KStG
bezeichneten Körperschaften
Name und Anschrift des Zuwendenden:
Erika Mustermann, Hauptstraße 2, 01234 Musterdorf
Betrag der Zuwendung - in Ziffern - - in Buchstaben - Tag der Zuwendung:
150,00 € einhundertfünfzig 14.11.2026
Es handelt sich nicht um den Verzicht auf Erstattung von Aufwendungen.
Wir sind wegen Förderung der Erziehung nach dem Freistellungsbescheid
des Finanzamtes Musterstadt, StNr. 201/123/45678, vom 01.03.2025 befreit.
Musterdorf, 20.11.2026`;

const eingang = () =>
  ({
    id: 'x',
    ...ausFoto(
      { absender: 'Förderverein', datum: '2026-11-14', brutto: 150 } as never,
      { dateiname: 'q.jpg', zuversicht: 90, text: QUITTUNG, belegart: 'spende' },
    ),
  });

describe('Eine Spendenquittung', () => {
  const befund = liesBeleg(QUITTUNG, '2026-11-29');

  it('wird als Spende erkannt', () => {
    expect(istZuwendungsbestaetigung(QUITTUNG)).toBe(true);
    expect(befund.belegart).toBe('spende');
    expect(befund.hinweise.join(' ')).toMatch(/Spendenquittung erkannt/);
    expect(befund.hinweise.join(' ')).not.toMatch(/Rechnungsnummer/);
  });

  it('liest Betrag, Tag der Zuwendung und Verein', () => {
    expect(befund.vorschlag).toMatchObject({
      brutto: 150,
      datum: '2026-11-14',
      absender: 'Förderverein Grundschule Musterdorf e.V.',
    });
  });

  it('erfindet keine Umsatzsteuer', () => {
    expect(befund.vorschlag.steuer).toBeUndefined();
    expect(befund.vorschlag.netto).toBeUndefined();
  });

  it('ist im Kanzleimodell nie offen', () => {
    const e = eingang();
    expect(e.belegart).toBe('spende');
    expect(zahlungsstand(e, '2026-12-31')).toBe('bezahlt');
  });

  it('steht in der Kanzlei-Liste als Spende, mit Satz im Liesmich', () => {
    const stuecke = [{ name: '2026-11-14_Foerderverein.jpg', eingang: eingang() }];
    const csv = liste(stuecke as never, []).split(/\r?\n/).filter(Boolean);
    expect(csv[0]?.endsWith(';Belegart')).toBe(true);
    expect(csv[1]?.endsWith(';Spende')).toBe(true);
    const text = liesmich({ stuecke, ohneOriginal: [], liste: '' } as never, '2026-11-29');
    expect(text).toMatch(/Zuwendungsbestaetigungen/);
  });
});

/*
 * Echte Quittung (Foerderverein der Feuerwehr, CHOOZY, 29.11.2026; Personen
 * geschwaerzt). Der Betrag steht als "50 fuenfzig" - ohne Nachkommastellen,
 * bis 5.9.0 blieb er leer. Ausgestellt am 31.08., gespendet am 17.08.
 */
describe('Die Feuerwehr-Quittung', () => {
  const text = (JSON.parse(readFileSync(new URL('./spende-feuerwehr.json', import.meta.url), 'utf8')) as string[]).join('\n');
  const befund = liesBeleg(text, '2026-11-29');

  it('liest die ganze Zahl als Betrag, den Tag der Zuwendung und den Verein', () => {
    expect(befund.belegart).toBe('spende');
    expect(befund.vorschlag).toMatchObject({
      brutto: 50,
      datum: '2026-08-17',
      absender: 'Förderverein der Freiwiligen Feuerwehr Dürrröhrsdorf-Dittersbach e.V.',
    });
  });

  it('nimmt den Tag der Zuwendung als Zahltag', () => {
    const e = ausFoto(
      { absender: 'Förderverein', datum: '2026-08-17', brutto: 50 } as never,
      { dateiname: 'q.jpg', zuversicht: 90, text, belegart: 'spende' },
    );
    expect(e.bezahltAm).toBe('2026-08-17');
  });

  it('nimmt kein Datum und keine Steuernummer als Betrag', () => {
    const ohne = liesBeleg(text.replace('50 fünfzig', 'fünfzig 17.08.2026'), '2026-11-29');
    expect(ohne.vorschlag.brutto).toBeUndefined();
  });
});

describe('Eine Rechnung', () => {
  it('ist keine Spende', () => {
    const befund = liesBeleg(`Muster GmbH\nRechnung Nr. 4711\nDatum 01.11.2026\nGesamtbetrag 119,00 EUR`, '2026-11-29');
    expect(befund.belegart).toBeUndefined();
    expect(istZuwendungsbestaetigung('Spenden Sie jetzt! Rechnung 12')).toBe(false);
  });
});
