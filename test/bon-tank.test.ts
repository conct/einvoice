import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { liesBeleg } from '../src/parse/beleg';

/*
 * Ein Shell-Tankbeleg, Rohtext von CHOOZY (28.11.2026), ML Kit auf Android,
 * gelesen mit v5.6.1. Die Erkennung gibt die Bloecke durcheinander aus:
 * Beschriftungen und Betraege stehen weit auseinander. Unveraendert bis auf
 * nichts - Kassierer und Kartennummer standen nicht darin.
 *
 * Vorher: kein Bon, kein Betrag, kein Datum, keine Nummer.
 */
const T = `SHELL STATION
DP-Tank GmbH
Cbj.-Nr,: 0000009121 Tel. 0351/49403 10
*Zp 02
Löbtauer Str. 28-30
Beleg-Nr, 9621/015/00002 27.11.2026 15:17
*000005 Diesel Fue lSave
Gesantbetrag
gegeben
Typ
# Gesellschaft
Netto
******k******
Fax. 0351/4940316
Legende der Steuernunmer (n)
YakFObF3tX
67,54 EUR #A*
Sprechen Sie uns an!
67,54 EUR
177E5665RES
70,54 EUR
Mwst
10,78
3,00 EUR
Brutto
Der Verkauf yon Kraftstoffen erfolgt im
Heute haben Sie 0,60 EUR Rabatt oder
DE 811127597
k******
67,54
Nutzen Sie kostenlose Vorteile bei jedem
Tipp: Mit dem SmartDeal tanken Sie Shell
Pgs-68002-09oo0911:& RE8R& 7 6E468586566641 7A891€ 16C9R6D451
Ihre Meinung ist uns wichtig !`;

describe('Ein Tankbeleg mit durcheinandergeratenen Zeilen', () => {
  const befund = liesBeleg(T, '2026-11-28');
  const v = befund.vorschlag;

  /* 70,54 ist das gegebene Geld, 3,00 das Rueckgeld. */
  it('nimmt den Betrag, zu dem die Steuer passt, nicht das gegebene Geld', () => {
    expect(v.brutto).toBe(67.54);
    expect(v.steuer).toBe(10.78);
    expect(v.netto).toBe(56.76);
    expect(befund.funde.find((f) => f.feld === 'brutto')?.sicherheit).toBe('muster');
  });

  it('liest Datum und Belegnummer aus derselben Zeile', () => {
    expect(v.datum).toBe('2026-11-27');
    expect(v.nummer).toBe('9621/015/00002');
  });

  it('nimmt den Ladennamen in Grossbuchstaben, nicht die Strasse', () => {
    expect(v.absender).toBe('SHELL STATION');
  });
});

describe('Die Steuerprobe', () => {
  it('nimmt nichts, wenn zwei Betraege gleich gut passen', () => {
    const v = liesBeleg(`Tankstelle Muster
Hauptstrasse 2
24.11.2026 10:15
gegeben
119,00
19,00
107,00
7,00`, '2026-11-28').vorschlag;
    expect(v.brutto).toBeUndefined();
  });

  it('greift nicht, wenn die Steuer nicht auf den Cent passt', () => {
    const v = liesBeleg(`Tankstelle Muster
Hauptstrasse 2
24.11.2026 10:15
gegeben
50,00
7,99`, '2026-11-28').vorschlag;
    expect(v.brutto).toBeUndefined();
  });
});

/*
 * Derselbe Beleg ungekuerzt (CHOOZY, 28.11.2026): 36 Eintraege der Erkennung,
 * elf davon mit eigenen Zeilenumbruechen, so wie belegAusZeilen sie mit "\n"
 * zusammenfuegt. Hier stehen zusaetzlich "Rueckgeld", "Typ / A:19,00%",
 * "Brutto / 67,54", PLZ und Ort - und neue Lesefehler ("Besantbetrag",
 * "67,54 ELR"). Das Ergebnis muss dasselbe bleiben.
 */
describe('Derselbe Tankbeleg ungekuerzt', () => {
  const eintraege = JSON.parse(readFileSync(new URL('./shell-voll.json', import.meta.url), 'utf8')) as string[];
  const v = liesBeleg(eintraege.join('\n'), '2026-11-28').vorschlag;

  it('liest dieselben Werte wie aus dem gekuerzten Text', () => {
    expect(v).toMatchObject({
      nummer: '9621/015/00002',
      datum: '2026-11-27',
      absender: 'SHELL STATION',
      brutto: 67.54,
      steuer: 10.78,
      netto: 56.76,
      ustId: 'DE811127597',
    });
  });
});
