import { describe, expect, it } from 'vitest';
import { datumAus, liesBeleg } from '../src/parse/beleg';

/*
 * Zwei englische Rechnungen (Anthropic, Claude Pro / Max), Rohtext aus
 * liesPdfText 5.11.1 (CHOOZY, 17.12.2026). Geschwaerzt sind nur die Daten des
 * Empfaengers, laengentreu: Ziffern zu 0, Buchstaben zu X. Die \u0000 stehen so
 * im Ergebnis von liesPdfText.
 */
const KOPF = (nummer: string, tag: string, betrag: string) => [
  'Invoice',
  `Invoice number UIKRIELF\u0000${nummer}`,
  `Date of issue August ${tag}, 2026`,
  `Date due August ${tag}, 2026`,
  'VAT Registration EU VAT\u0000 IE4276970QH',
  'Anthropic, PBC ＠anthropic Bill to',
  "548 Market Street XXXXXXXXXX00＠XXXXXXXXXX.XXX's Organization",
  'PMB 90375 XXXXXXXXXXX 000',
  'San Francisco, California 94104 00000 XXXXXXXXXXXX X-XXXXXXXXXXX',
  'United States Germany',
  'suppor t＠anthropic.com XXXXXXXXXX00＠XXXXXXXXXX.XXX',
  `€${betrag} due August ${tag}, 2026`,
  'Pay online',
];

const PRO = [
  ...KOPF('0001', '14', '21.42'),
  'While we prefer electronic payment methods,',
  'any checks must be sent to the address below, NOT to our San Francisco office.',
  '----------------------------',
  'PAYMENT ADDRESS\u0000',
  'Anthropic, PBC',
  'P.O. Box 104477',
  'Pasadena, CA 91189\u00004477',
  'Description Qty Unit price Tax Amount',
  'Claude Pro 1 €18.00 19% €18.00',
  'Aug 14\u0000Sep 14, 2026',
  'Subtotal €18.00',
  'Total excluding tax €18.00',
  'VAT - Germany \u000019% on €18.00\u0000 €3.42',
  'Total €21.42',
  'Amount due €21.42',
  'Page 1 of 1',
].join('\n');

const MAX = [
  ...KOPF('0003', '21', '90.30'),
  'Description Qty Unit price Tax Amount',
  'Max plan - 5x 1 €90.00 19% €90.00',
  'Aug 21\u0000Sep 21, 2026',
  'Unused time on Claude Pro after 21 Aug 2026 1 19% \u0000€14.12',
  'Aug 21\u0000Sep 14, 2026',
  'Subtotal €75.88',
  'Total excluding tax €75.88',
  'VAT - Germany \u000019% on €75.88\u0000 €14.42',
  'Total €90.30',
  'Amount due €90.30',
  'Page 1 of 1',
].join('\n');

const wert = (text: string) => {
  const befund = liesBeleg(text, '2026-12-17');
  return { befund, e: befund.vorschlag };
};

describe('englische Rechnung (Anthropic)', () => {
  for (const [name, text, soll] of [
    ['Claude Pro', PRO, { nummer: 'UIKRIELF-0001', datum: '2026-08-14', netto: 18, steuer: 3.42, brutto: 21.42 }],
    ['Max mit Gutschrift', MAX, { nummer: 'UIKRIELF-0003', datum: '2026-08-21', netto: 75.88, steuer: 14.42, brutto: 90.3 }],
  ] as const) {
    it(`${name}: Kopfdaten`, () => {
      const { befund, e } = wert(text);
      expect(e.nummer).toBe(soll.nummer);
      expect(e.datum).toBe(soll.datum);
      expect(e.faellig).toBe(soll.datum);
      expect(e.absender).toBe('Anthropic, PBC');
      expect(e.waehrung).toBe('EUR');
      expect(e.ustId).toBe('IE4276970QH');
      expect(befund.hinweise.join(' ')).not.toMatch(/Rechnungsnummer|Rechnungsdatum|Absender/);
    });
    it(`${name}: Betraege nach der Steuer`, () => {
      const { e } = wert(text);
      expect(e.brutto).toBe(soll.brutto);
      expect(e.netto).toBe(soll.netto);
      expect(e.steuer).toBe(soll.steuer);
    });
  }
});

describe('englische Datumsformen', () => {
  it('Monat vor dem Tag', () => {
    expect(datumAus('Date of issue August 14, 2026')).toBe('2026-08-14');
    expect(datumAus('Sep 3, 2026')).toBe('2026-09-03');
    expect(datumAus('December 1st, 2026')).toBe('2026-12-01');
  });
  it('Tag vor dem Monat, englisch', () => {
    expect(datumAus('after 21 Aug 2026')).toBe('2026-08-21');
    expect(datumAus('3 March 2026')).toBe('2026-03-03');
    expect(datumAus('1 May 2026')).toBe('2026-05-01');
    expect(datumAus('24. Okt. 2026')).toBe('2026-10-24');
  });
});

describe('Gesamtbetrag nach der Steuer, auch deutsch', () => {
  it('Zwischensumme vor Gesamt', () => {
    const text = [
      'Muster Werkstatt GmbH',
      'Rechnungsnummer: 2026-77',
      'Rechnungsdatum: 01.12.2026',
      'Zwischensumme 100,00 EUR',
      'USt 19 % 19,00 EUR',
      'Gesamt 119,00 EUR',
    ].join('\n');
    const e = liesBeleg(text, '2026-12-17').vorschlag;
    expect(e.brutto).toBe(119);
    expect(e.netto).toBe(100);
    expect(e.steuer).toBe(19);
  });
});

describe('Gegenprobe waehlt den Betrag', () => {
  it('Gesamtsumme vor der Steuer, Zahlbetrag danach', () => {
    const text = [
      'Muster Druckerei GmbH',
      'Rechnungsnummer: 2026-88',
      'Rechnungsdatum: 02.12.2026',
      'Nettobetrag 100,00 EUR',
      'Gesamtsumme 100,00 EUR',
      'MwSt. 19 % 19,00 EUR',
      'Zahlbetrag 119,00 EUR',
    ].join('\n');
    const befund = liesBeleg(text, '2026-12-17');
    expect(befund.vorschlag.brutto).toBe(119);
    expect(befund.funde.find((f) => f.feld === 'brutto')?.sicherheit).toBe('geprueft');
    expect(befund.hinweise.join(' ')).not.toMatch(/Netto und Steuer ergeben/);
  });
  it('ohne passende Zeile bleibt der Hinweis', () => {
    const text = ['Muster GmbH', 'Nettobetrag 100,00 EUR', 'MwSt. 19 % 19,00 EUR', 'Gesamtbetrag 120,00 EUR'].join('\n');
    const befund = liesBeleg(text, '2026-12-17');
    expect(befund.vorschlag.brutto).toBe(120);
    expect(befund.hinweise.join(' ')).toMatch(/Netto und Steuer ergeben 119.00/);
  });
});
