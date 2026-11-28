import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { liesPdfText } from '../src/parse/pdf-text';
import { liesBeleg } from '../src/parse/beleg';

/*
 * Ein digitaler Kassenbon von Diska als PDF (iText 2.1.3), drei Seiten,
 * Courier mit WinAnsiEncoding, kein ToUnicode. Von CHOOZY geschwaerzt
 * (28.11.2026): Kassierername, Kartenmaske, Terminal-, TA-, BNr, VU-,
 * Genehmigungs- und Kundennummer - laengengleich in den Stroemen.
 *
 * Der ganze Seiteninhalt steckt in Form-XObjects; die Seite zeichnet nur
 * "/Xf1 Do". Bis 5.7.7 lieferte liesPdfText daraus: leer.
 */
const PDF = new Uint8Array(readFileSync(new URL('./fixtures/kassenbon-diska-itext.pdf', import.meta.url)));

describe('Ein PDF, dessen Text in Formularen steht', () => {
  it('liest den Text aus den Form-XObjects', async () => {
    const text = await liesPdfText(PDF);
    expect(text.leer).toBe(false);
    expect(text.seiten).toHaveLength(3);
    expect(text.text).toContain('Diska Dürröhrsdorf');
    expect(text.text).toContain('SUMME € 81,66');
    expect(text.text).toContain('B 19% 47,09 8,95 56,04');
  });

  it('ergibt einen vollstaendigen Beleg - ohne Lesefehler', async () => {
    const v = liesBeleg((await liesPdfText(PDF)).text, '2026-11-28').vorschlag;
    expect(v).toMatchObject({
      nummer: '2507',
      datum: '2026-11-17',
      absender: 'Diska Dürröhrsdorf',
      brutto: 81.66,
      netto: 71.03,
      steuer: 10.63,
      steuernummer: '257/115/33365',
    });
  });
});

describe('Seitenbilder in Formularen', () => {
  /* Das Diska-Logo: ein Faxbild (Gruppe 4) im Formular der ersten Seite. */
  it('findet ein Bild, das im Form-XObject liegt', async () => {
    const { alleSeitenbilder } = await import('../src/parse/seitenbilder');
    const [erste] = await alleSeitenbilder(PDF);
    expect(erste?.bilder).toHaveLength(1);
    expect(erste?.bilder[0]?.art).toBe('png');
  });
});
