import { describe, expect, it } from 'vitest';
import { liesBeleg } from '../src/parse/beleg';

/*
 * liesBeleg mit dem QR-Code der Kasse (5.10.0, abgestimmt mit CHOOZY,
 * 29.11.2026). Der Code ist derselbe wie in kassenbon.test.ts: 65,81 EUR,
 * 16.10.2026, Vorgang 91385.
 */
const CODE =
  'V0;KAS-0001;Kassenbeleg-V1;Beleg^61.51_4.30_0.00_0.00_0.00^65.81:Unbar;91385;4711;'
  + '2026-10-16T15:58:12.000Z;2026-10-16T16:00:35.000Z;ecdsa-plain-SHA256;unixTime;MEUCIQ...;MFkwEw...';

/* Ein Bon, den die Texterkennung verlesen hat: 6,81 statt 65,81. */
const TEXT = `Getraenkemarkt Muster
Bon 1234
Kasse 2
SUMME EUR 6,81
Gegeben Bar 10,00
Rueckgeld 3,19
16.10.2026 18:00`;

describe('Ein Bon mit QR-Code der Kasse', () => {
  const befund = liesBeleg(TEXT, '2026-11-29', { code: CODE });

  it('nimmt Betraege und Datum aus dem Code, als geprueft mit Herkunft', () => {
    expect(befund.vorschlag).toMatchObject({ brutto: 65.81, netto: 55.71, steuer: 10.1, datum: '2026-10-16' });
    const brutto = befund.funde.find((fund) => fund.feld === 'brutto');
    expect(brutto).toMatchObject({ sicherheit: 'geprueft', beleg: 'QR-Code der Kasse', wert: '65.81' });
    expect(befund.funde.filter((fund) => fund.feld === 'brutto')).toHaveLength(1);
  });

  it('behaelt die gedruckte Bonnummer und den Absender aus dem Text', () => {
    expect(befund.vorschlag.nummer).toBe('1234');
    expect(befund.vorschlag.absender).toBe('Getraenkemarkt Muster');
  });

  it('meldet den Widerspruch zum Text in den Hinweisen', () => {
    expect(befund.hinweise.join(' ')).toMatch(/Im Text stand 6,81, der QR-Code der Kasse nennt 65,81/);
  });

  it('haengt den rohen Code an den Text zum Aufbewahren', () => {
    expect(befund.text).toBe(`${TEXT}\n\nQR-Code der Kasse:\n${CODE}`);
  });

  it('nimmt die Vorgangsnummer nur, wenn keine Nummer gedruckt ist', () => {
    const ohne = liesBeleg('Getraenkemarkt Muster\nKasse 2\nRueckgeld 0,00', '2026-11-29', { code: CODE });
    expect(ohne.vorschlag.nummer).toBe('91385');
    expect(ohne.hinweise.join(' ')).not.toMatch(/Keine Rechnungsnummer|Kein Rechnungsbetrag|Kein Rechnungsdatum/);
  });
});

describe('Ohne brauchbaren Code', () => {
  it('liest wie bisher und sagt, dass der Code uebergangen wurde', () => {
    const befund = liesBeleg(TEXT, '2026-11-29', { code: '4006381333931' });
    expect(befund.vorschlag.brutto).toBe(liesBeleg(TEXT, '2026-11-29').vorschlag.brutto);
    expect(befund.hinweise.join(' ')).toMatch(/kein Kassen-Code/);
    expect(befund.text).toBeUndefined();
  });

  it('aendert ohne Code nichts', () => {
    expect(liesBeleg(TEXT, '2026-11-29', {})).toEqual(liesBeleg(TEXT, '2026-11-29'));
  });
});
