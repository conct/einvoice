import { zlibSync } from 'fflate';
import { PDFDocument, PDFName } from 'pdf-lib';
import { describe, expect, it } from 'vitest';

import { alleSeitenbilder, liesSeitenbilder } from '../src/parse/seitenbilder';

/*
 * Die PDFs entstehen hier, mit pdf-lib auf unterster Ebene: ein Bild-XObject
 * mit genau dem Filter, den ein Scanner schreibt. Die Bilddaten sind keine
 * echten JPEGs - geprueft wird, dass sie UNVERAENDERT herauskommen.
 */
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 0xff, 0xd9]);

async function pdfMit(
  seiten: Array<Array<{ daten: Uint8Array; dict: Record<string, unknown> }>>,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (const bilder of seiten) {
    const seite = doc.addPage([595, 842]);
    bilder.forEach((bild, i) => {
      const strom = doc.context.stream(bild.daten, { Type: 'XObject', Subtype: 'Image', ...bild.dict });
      const ref = doc.context.register(strom);
      seite.node.setXObject(PDFName.of(`Im${i}`), ref);
    });
  }
  return doc.save({ useObjectStreams: false });
}

const groesse = { Width: 1240, Height: 1754, BitsPerComponent: 8 };

describe('Seitenbilder aus einem gescannten PDF', () => {
  it('gibt ein JPEG unveraendert heraus', async () => {
    const pdf = await pdfMit([[{ daten: JPEG, dict: { ...groesse, ColorSpace: 'DeviceRGB', Filter: 'DCTDecode' } }]]);
    const [bild] = await liesSeitenbilder(pdf);
    expect(bild?.art).toBe('jpeg');
    expect([...(bild?.bytes ?? [])]).toEqual([...JPEG]);
  });

  it('packt verschachtelte Filter aus: erst Flate, dann ein JPEG', async () => {
    const pdf = await pdfMit([[{
      daten: zlibSync(JPEG),
      dict: { ...groesse, ColorSpace: 'DeviceRGB', Filter: ['FlateDecode', 'DCTDecode'] },
    }]]);
    const [bild] = await liesSeitenbilder(pdf);
    expect(bild?.art).toBe('jpeg');
    expect([...(bild?.bytes ?? [])]).toEqual([...JPEG]);
  });

  it('macht aus 8-Bit-Graustufen ein PNG', async () => {
    const grau = new Uint8Array(4 * 3).fill(200);
    const pdf = await pdfMit([[{ daten: grau, dict: { Width: 4, Height: 3, BitsPerComponent: 8, ColorSpace: 'DeviceGray' } }]]);
    const [bild] = await liesSeitenbilder(pdf);
    expect(bild?.art).toBe('png');
    expect([...(bild?.bytes.subarray(0, 4) ?? [])]).toEqual([0x89, 0x50, 0x4e, 0x47]);
  });

  it('liefert alle Seiten und sagt, was ausgelassen wurde', async () => {
    const pdf = await pdfMit([
      [{ daten: JPEG, dict: { ...groesse, ColorSpace: 'DeviceRGB', Filter: 'DCTDecode' } }],
      [{ daten: new Uint8Array([0, 1, 2]), dict: { ...groesse, BitsPerComponent: 1, Filter: 'CCITTFaxDecode', DecodeParms: { K: 0, Columns: 1240 } } }],
      [{ daten: new Uint8Array([0, 1, 2]), dict: { ...groesse, ColorSpace: 'DeviceRGB', Filter: 'JPXDecode' } }],
    ]);
    const auszug = await alleSeitenbilder(pdf);

    expect(auszug.map((s) => s.seite)).toEqual([1, 2, 3]);
    expect(auszug[0]?.bilder).toHaveLength(1);
    expect(auszug[1]?.bilder).toHaveLength(0);
    expect(auszug[1]?.ausgelassen[0]?.grund).toMatch(/Gruppe 3/);
    expect(auszug[2]?.ausgelassen[0]?.grund).toMatch(/JPXDecode/);
  });
});
