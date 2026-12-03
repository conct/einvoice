import { describe, expect, it } from 'vitest';
import { liesBeleg } from '../src/parse/beleg';

/*
 * Kassenbon, anonymisiert (CHOOZY, 03.12.2026). 7 % von 61,51 sind 4,31 -
 * einen Cent neben den 4,30 der 7-%-Zeile. Bis 5.11.0 wurde die 4,30 als
 * Steuer von 65,81 gedeutet, und heraus kam 127,32.
 */
const TEXT = 'Steuer % Brutto\nA 19,00% 61,51\nB7,00% 4,30\n65,81\n70,00\n4,19\n18:00:35 Bon:12345';

describe('Steuertabelle, deren Zeilen zufaellig 7 % voneinander sind', () => {
  const befund = liesBeleg(TEXT);

  it('nimmt die gedruckte Summe 65,81', () => {
    expect(befund.vorschlag.brutto).toBe(65.81);
    expect(befund.vorschlag.netto).toBe(55.71);
    expect(befund.vorschlag.steuer).toBe(10.1);
  });
});

describe('Tabellenkopf als Absender', () => {
  it('nimmt "Steuer % Brutto" nicht als Absender', () => {
    expect(liesBeleg(TEXT).vorschlag.absender).toBeUndefined();
  });
});
