import { describe, expect, it } from 'vitest';
import { PDFDocument, PDFName, StandardFonts } from 'pdf-lib';
import { liesPdfText } from '../src/parse/pdf-text';
import { liesBeleg } from '../src/parse/beleg';

/*
 * Nachgestellt nach einer SIXT-Rechnung (CHOOZY, 28.11.2026; die Datei
 * selbst liess sich nicht schwaerzen). Jede Zeile steht als
 * "q 1 0 0 1 x y cm BT ... 0 0 Td (...) Tj ET Q" - die Position allein in
 * der Grafikmatrix. Bis 5.8.5 kam daraus EINE Zeile je Seite, und
 * Rechnungsdatum und -nummer klebten zu "26.11.20261001020004043601".
 */
async function sixtArtig(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const schrift = await doc.embedFont(StandardFonts.Helvetica);
  const seite = doc.addPage([595, 842]);
  const name = seite.node.newFontDictionary('F1', schrift.ref).asString().slice(1);
  const zeilen: Array<[string, number, number]> = [
    ['Sixt GmbH & Co. Autovermietung KG', 50, 780],
    ['Zugspitzstrasse 1, 82049 Pullach', 50, 768],
    ['Rechn. Nr.:', 380, 700],
    ['1001020004043601', 460, 700],
    ['Rechnungsdatum:', 380, 688],
    ['26.11.2026', 460, 688],
    ['Gesamtnettobetrag', 300, 320],
    ['163,81 EUR', 460, 320],
    ['Umsatzsteuer 19.00%', 300, 308],
    ['31,12 EUR', 460, 308],
    ['Bruttogesamtbetrag', 300, 296],
    ['194,93 EUR', 460, 296],
  ];
  const inhalt = zeilen.map(([text, x, y]) => `q 1 0 0 1 ${x} ${y} cm BT /${name} 9 Tf 0 0 Td (${text}) Tj ET Q`).join('\n');
  seite.node.set(PDFName.of('Contents'), doc.context.register(doc.context.flateStream(inhalt)));
  return doc.save();
}

describe('Positionen in der Grafikmatrix', () => {
  it('trennt die Zeilen und die Felder', async () => {
    const text = await liesPdfText(await sixtArtig());
    expect(text.seiten[0]?.zeilen.length).toBeGreaterThan(5);
    expect(text.text).toContain('Rechn. Nr.: 1001020004043601');
    expect(text.text).toContain('Rechnungsdatum: 26.11.2026');
  });

  it('ergibt Nummer, Datum und alle Betraege', async () => {
    const v = liesBeleg((await liesPdfText(await sixtArtig())).text, '2026-11-29').vorschlag;
    expect(v).toMatchObject({ nummer: '1001020004043601', datum: '2026-11-26', brutto: 194.93, netto: 163.81, steuer: 31.12 });
  });
});

/*
 * Die echte SIXT-Rechnung nennt das Rechnungsdatum nur als Ortszeile
 * "Pullach, 26.11.2026"; die anderen Daten sind Abholung, Rueckgabe und
 * Zahlung (CHOOZY, 29.11.2026).
 */
describe('Die Ortszeile als Datum', () => {
  const TEXT = `Sixt GmbH & Co. Autovermietung KG
Pullach, 26.11.2026
Rechn. Nr.: 1001020004043601
27.11.2026 / 10:00 Station: Dresden Truck Center
27.11.2026 / 14:00 Station: Dresden Truck Center
PayPal 25.11.2026 194,93 EUR
Bruttogesamtbetrag 194,93 EUR`;

  it('nimmt "Ort, Datum", wenn sonst kein Rechnungsdatum dasteht', () => {
    expect(liesBeleg(TEXT, '2026-11-29').vorschlag.datum).toBe('2026-11-26');
  });

  it('laesst ein beschriftetes Rechnungsdatum vorgehen', () => {
    const v = liesBeleg(`${TEXT}\nRechnungsdatum: 28.11.2026`, '2026-11-29').vorschlag;
    expect(v.datum).toBe('2026-11-28');
  });
});
