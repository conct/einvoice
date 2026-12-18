import { isPlausibleIban, isPlausibleVatId } from '../model/validate';
import { round } from '../util/money';
import type { IsoDate } from '../util/date';
import { liesKassenbonCode } from './kassenbon';

/**
 * Eine abfotografierte Papierrechnung lesen.
 *
 * ## Warum das in dieser Bibliothek steht
 *
 * Nebenan liegt `readEInvoice`: aus einem empfangenen Dokument wird ein
 * Datensatz. Hier ist es dieselbe Aufgabe fuer den Beleg, der keiner ist -
 * Papier, abfotografiert, durch eine Texterkennung gegangen. Die Erkennung
 * selbst gehoert nicht hierher; sie braucht Browser oder Betriebssystem. Was
 * hierher gehoert, ist der Schritt danach, und der ist reine Rechnerei.
 *
 * ## Was das hier ist - und was nicht
 *
 * Die Texterkennung liefert einen Haufen Zeilen. Diese Datei sucht darin die
 * paar Angaben, die eine Eingangsrechnung ausmachen: Nummer, Datum, Frist,
 * Betrag, Absender. Mehr nicht. Positionen, Steuersaetze je Zeile,
 * Zahlungsbedingungen - all das steht auf dem Blatt in tausend Gestalten, und
 * was eine Maschine daraus macht, waere geraten.
 *
 * **Nichts hiervon ist ein Befund.** Eine E-Rechnung sagt, was sie enthaelt;
 * ein Foto zeigt nur Pixel. Deshalb traegt jeder Fund seine Sicherheit und
 * die Zeile, in der er stand, und deshalb geht kein Vorgang in die Ablage,
 * den nicht ein Mensch bestaetigt hat.
 *
 * Dieselbe Trennung wie in `findeStammdaten` der Uebernahme: Was eine
 * Pruefsumme besteht - die IBAN - ist geprueft. Was einer Form folgt, ist ein
 * Muster. Der Firmenname ist die oberste Zeile, die nach einem Namen aussieht,
 * und damit geraten.
 *
 * ## Warum trotzdem gelesen wird
 *
 * Weil die Alternative Abtippen heisst. Ein falsch erkanntes Datum korrigiert
 * man in zwei Sekunden; eine ganze Rechnung einzugeben dauert zwei Minuten,
 * und deshalb unterbleibt es - und dann liegt der Beleg nirgends.
 */

export type Sicherheit =
  /** Ein Verfahren bestaetigt es - etwa die IBAN-Pruefsumme. */
  | 'geprueft'
  /** Die Form stimmt, geprueft ist sie nicht. */
  | 'muster'
  /** Aus der Umgebung geschlossen. */
  | 'geraten';

export type Belegfeld =
  | 'nummer'
  | 'datum'
  | 'faellig'
  | 'absender'
  | 'waehrung'
  | 'brutto'
  | 'netto'
  | 'steuer'
  | 'iban'
  | 'ustId'
  | 'steuernummer';

export interface Belegfund {
  feld: Belegfeld;
  wert: string;
  sicherheit: Sicherheit;
  /** Die Zeile, in der es stand - damit der Nutzer nachsehen kann. */
  beleg: string;
}

/**
 * Was von einem Papierbeleg uebrig bleibt.
 *
 * Wenige Felder, und alle flach: Eine abfotografierte Rechnung hat keine
 * Positionen, keine Steueraufschluesselung und keine Zahlungsbedingungen, die
 * sich verlaesslich lesen liessen. Mehr zu behaupten, als auf dem Bild
 * erkennbar war, waere der Fehler, der sich hinterher durch jede Auswertung
 * zieht.
 */
export interface Belegdaten {
  nummer: string;
  datum: IsoDate;
  faellig?: IsoDate;
  /** Name des Absenders, wie er auf dem Blatt stand. */
  absender: string;
  waehrung: string;
  /** Der Betrag, der zu zahlen ist. Das Einzige, was wirklich gebraucht wird. */
  brutto: number;
  netto?: number;
  steuer?: number;
  iban?: string;
  ustId?: string;
  steuernummer?: string;
}

export interface Belegbefund {
  funde: Belegfund[];
  /** Was auffiel, ohne dass es ein Fehler waere. */
  hinweise: string[];
  /**
   * Der Vorschlag fuer die Oberflaeche. Unvollstaendig, wo nichts gefunden
   * wurde - die fehlenden Felder traegt der Nutzer nach.
   */
  vorschlag: Partial<Belegdaten>;
  /**
   * 'spende': eine Zuwendungsbestaetigung (Spendenquittung) - keine
   * Rechnung, keine Umsatzsteuer, nie als Einkauf zu buchen. Fehlt: Rechnung.
   * Seit 5.9.0.
   */
  belegart?: 'spende';
  /**
   * Der Text zum Aufbewahren, wenn ein QR-Code der Kasse mitgelesen wurde:
   * der erkannte Text und darunter der rohe Code. Wer spaeter fragt, woher ein
   * Betrag kommt, findet die Zeichenkette, die die Kasse signiert hat. Fehlt
   * ohne Code - dann ist der erkannte Text selbst aufzubewahren. Seit 5.10.0.
   */
  text?: string;
}

/** Was liesBeleg ausser dem Text noch bekommen kann. Seit 5.10.0. */
export interface Beleglesart {
  /** Der decodierte Inhalt eines QR-Codes auf dem Beleg, roh. */
  code?: string;
}

/**
 * Ist der Text eine Zuwendungsbestaetigung?
 *
 * Das amtliche Muster traegt "Bestaetigung ueber Geldzuwendungen" und nennt
 * "steuerbeguenstigte Zwecke" bzw. Paragraf 10b EStG; umgangssprachlich heisst
 * sie Spendenquittung. Eines der Merkmale genuegt - auf einer Rechnung steht
 * keines davon.
 */
export function istZuwendungsbestaetigung(text: string): boolean {
  return /zuwendungsbest(?:ä|ae)tigung|best(?:ä|ae)tigung (?:ü|ue)ber (?:geld|sach)zuwendung|spendenquittung|spendenbescheinigung|spendenbest(?:ä|ae)tigung|§\s*10b|steuerbeg(?:ü|ue)nstigte(?:n)? zwecke/i.test(
    text,
  );
}

/** Waehrungszeichen, die auf deutschen Belegen vorkommen. */
const WAEHRUNGEN: Array<[RegExp, string]> = [
  [/€|\bEUR\b|\bEuro\b/i, 'EUR'],
  [/\bCHF\b|\bSFr\.?/i, 'CHF'],
  [/\bGBP\b|£/, 'GBP'],
  [/\bUSD\b/, 'USD'],
];

/**
 * Eine Zahl aus einem Textstueck.
 *
 * Deutsche und englische Schreibweise: "1.234,56" und "1,234.56" und
 * "1234.56". Entschieden wird am letzten Trennzeichen - was danach kommt und
 * hoechstens zwei Stellen hat, sind Cent.
 */
export function betragAus(text: string): number | undefined {
  /*
   * Keine Leerzeichen innerhalb einer Zahl. Mit ihnen verschmolz
   * "58,00 377,00" zu einer einzigen Zahl - und aus einem Positionspreis von
   * 377 Euro wurden 5.800.377.
   */
  const treffer = text.match(/-?\d[\d.,]*\d|-?\d/g);
  if (!treffer) return undefined;
  const roh = treffer[treffer.length - 1];
  if (!roh) return undefined;
  const ohneLeer = roh.replace(/\s/g, '');
  const letztesKomma = ohneLeer.lastIndexOf(',');
  const letzterPunkt = ohneLeer.lastIndexOf('.');
  const trenner = Math.max(letztesKomma, letzterPunkt);

  let zahl: string;
  if (trenner === -1) {
    zahl = ohneLeer;
  } else if (ohneLeer.length - trenner - 1 <= 2 && ohneLeer.length - trenner - 1 > 0) {
    // Nachkommastellen: alles davor sind Tausendertrenner.
    zahl = `${ohneLeer.slice(0, trenner).replace(/[.,]/g, '')}.${ohneLeer.slice(trenner + 1)}`;
  } else {
    zahl = ohneLeer.replace(/[.,]/g, '');
  }

  const wert = Number(zahl);
  return Number.isFinite(wert) ? round(wert) : undefined;
}

/**
 * Der Betrag am Ende einer Zeile.
 *
 * Auf einem Beleg steht der Betrag in der rechten Spalte, also am
 * Zeilenende - hoechstens gefolgt von der Waehrung. Diese Einschraenkung ist
 * nicht Kosmetik, sondern der Unterschied zwischen lesen und raten: "Kein
 * Ausweis der Umsatzsteuer gemaess Paragraf 19 UStG." enthaelt eine Zahl und
 * das Wort Umsatzsteuer, und ohne sie stuende bei jedem Kleinunternehmer
 * 19,00 Euro Steuer im Vorgang.
 */
export function betragAmZeilenende(zeile: string): number | undefined {
  /*
   * NACH DER ZAHL DARF ZEICHENSALAT STEHEN, ABER KEIN WORT.
   *
   * Gemessen am 26.11.2026 an einer PDF-Rechnung aus dem Postfach: Dort
   * stand "Gesamtbetrag 409,50 \uFFFD" - das Eurozeichen kam als unbekanntes
   * Zeichen aus dem PDF, weil die Schrift es nicht abbildet. Die alte Regel
   * liess hinter der Zahl nur eine Waehrungsbezeichnung und einen Punkt zu
   * und fand deshalb gar nichts. Der Betrag der ganzen Rechnung fehlte.
   *
   * Zugelassen ist jetzt alles, was WEDER ZIFFER NOCH BUCHSTABE ist. Die
   * Schranke bleibt damit genau dort, wo sie gebraucht wird: "Kein Ausweis
   * der Umsatzsteuer gemaess Paragraf 19 UStG." endet auf Buchstaben, und
   * aus ihr wird weiterhin keine Steuer von 19,00 gelesen.
   */
  const treffer = zeile.match(/(-?\d[\d.,]*\d|-?\d)\s*(?:€|EUR|CHF|GBP|USD)?[^0-9A-Za-zÄÖÜäöüß]*$/i);
  /*
   * EIN PROZENTSATZ IST KEIN BETRAG. "MwSt 7%" wurde bis 5.6.4 zu einer
   * Steuer von 7,00 EUR (Wreesmann, 28.11.2026). Ein falscher Wert ist
   * schlimmer als ein leeres Feld: Er wird uebersehen und gebucht.
   */
  if (treffer?.[0] && /^\s*%/.test(treffer[0].slice((treffer[1] ?? '').length))) return undefined;
  return treffer?.[1] ? betragAus(treffer[1]) : undefined;
}

/**
 * Ein Datum aus einem Textstueck, als ISO-Datum.
 *
 * Deutsche Schreibweise zuerst, weil die Belege deutsch sind: 7.9.2026,
 * 07.09.26. Zweistellige Jahre werden ins laufende Jahrhundert gelegt - eine
 * Rechnung von 1926 wird niemand einlesen.
 */
export function datumAus(text: string): IsoDate | undefined {
  const deutsch = text.match(/(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{2,4})/);
  if (deutsch) {
    const [, tag = '', monat = '', jahr = ''] = deutsch;
    const volljahr = jahr.length === 2 ? `20${jahr}` : jahr;
    return pruefeDatum(Number(volljahr), Number(monat), Number(tag));
  }
  const iso = text.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    const [, jahr = '', monat = '', tag = ''] = iso;
    return pruefeDatum(Number(jahr), Number(monat), Number(tag));
  }
  /*
   * MONATSNAMEN: "24. Okt. 2026", "7. November 2026". Rechnungsgeneratoren
   * schreiben alle Daten so, und dann fehlte das Datum ganz (Handwerker-
   * rechnung, CHOOZY, 30.11.2026). Das "ä" in "März" verliert die
   * Texterkennung gern, deshalb auch "Marz" und "Maerz".
   */
  const genannt = text.match(
    /(\d{1,2})\.?\s*(jan|feb|m(?:ä|ae|a)rz?|mrz|apr|mai|may|jun|jul|aug|sep|okt|oct|nov|dez|dec)[a-zäöü]*\.?\s*(\d{4})(?!\d)/i,
  );
  if (genannt) {
    const [, tag = '', name = '', jahr = ''] = genannt;
    const monat = monatAus(name);
    if (monat > 0) return pruefeDatum(Number(jahr), monat, Number(tag));
  }
  /*
   * ENGLISCH, MONAT VOR DEM TAG: "August 14, 2026", "Sep 3, 2026",
   * "December 1st, 2026" (Anthropic, CHOOZY, 17.12.2026). Nur die englischen
   * Namen, ganz oder ueblich gekuerzt - sonst liest "Marktstr. 12, 2026..."
   * sich als 12. Maerz.
   */
  const englisch = text.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})(?!\d)/i,
  );
  if (englisch) {
    const [, name = '', tag = '', jahr = ''] = englisch;
    const monat = monatAus(name);
    if (monat > 0) return pruefeDatum(Number(jahr), monat, Number(tag));
  }
  return undefined;
}

const MONATE = [/^jan/, /^feb/, /^(?:mar|mrz)/, /^apr/, /^(?:mai|may)/, /^jun/, /^jul/, /^aug/, /^sep/, /^(?:okt|oct)/, /^nov/, /^(?:dez|dec)/];

function monatAus(name: string): number {
  const kurz = name.toLowerCase().replace(/ä|ae/, 'a');
  return MONATE.findIndex((muster) => muster.test(kurz)) + 1;
}

function pruefeDatum(jahr: number, monat: number, tag: number): IsoDate | undefined {
  if (monat < 1 || monat > 12 || tag < 1 || tag > 31) return undefined;
  const datum = new Date(Date.UTC(jahr, monat - 1, tag));
  // Der 31. Februar faellt hier durch: Date rechnet ihn auf den 3. Maerz um.
  if (datum.getUTCMonth() !== monat - 1 || datum.getUTCDate() !== tag) return undefined;
  return datum.toISOString().slice(0, 10) as IsoDate;
}

/** Tage auf ein ISO-Datum addieren. */
function plusTage(datum: IsoDate, tage: number): IsoDate {
  const d = new Date(`${datum}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + tage);
  return d.toISOString().slice(0, 10) as IsoDate;
}

const RECHNUNGSNUMMER =
  // "Rechn. Nr." - so kuerzt SIXT ab (28.11.2026).
  /(?:rechn(?:ung(?:s)?)?\.?[\s-]*(?:nummer|nr\.?|no\.?)|beleg[\s-]*(?:nummer|nr\.?)|invoice\s*(?:number|no\.?))\s*[:.#]?\s*([A-Za-z0-9][A-Za-z0-9/\-.]{2,})/i;

const DATUMSZEILE = /(?:rechnungsdatum|belegdatum|datum|ausstellungsdatum|vom|\bdate)\b/i;
/**
 * "Erstellt: 24. Okt. 2026", "Ausgestellt am ..." - so nennen
 * Rechnungsgeneratoren das Rechnungsdatum. Englisch "Date of issue",
 * "Invoice date", "Issue date" (seit 5.12.0).
 */
const ERSTELLTZEILE =
  /^\s*(?:(?:erstellt|ausgestellt)(?:\s+am)?\s*:?|date\s+of\s+(?:issue|invoice)|(?:invoice|issue)\s+date|date\s+issued)/i;
/**
 * "RECHNUNG 2026-013" als Kopfzeile, ohne "Nr." dazwischen - die haeufigste
 * Kopfzeile ueberhaupt (CHOOZY, 30.11.2026).
 */
const RECHNUNGSKOPF = /^\s*(?:rechnung|invoice)\s*[:#]?\s*([A-Za-z0-9][A-Za-z0-9/\-.]{2,})\s*$/i;
// "Date due August 14, 2026", "€21.42 due August 14, 2026" - englisch (seit 5.12.0).
const FAELLIGZEILE = /(?:f(?:ä|ae)llig|zahlbar\s+bis|zahlungsziel|due\s+date|\bdue\b)/i;
const ZIELZEILE = /zahlbar\s+(?:innerhalb\s+von\s+)?(\d{1,3})\s*tagen?/i;

const BRUTTOZEILE =
  /(?:gesamtbetrag|rechnungsbetrag|gesamtsumme|endbetrag|zahlbetrag|brutto(?:betrag|summe)?|zu\s+zahlen|total|amount\s+due)/i;
/**
 * EIN "TOTAL" VOR DER STEUER ist netto: "Subtotal", "Total excluding tax",
 * "Total excl. VAT" (Anthropic, CHOOZY, 17.12.2026). Vorher war 18,00 der
 * Rechnungsbetrag, weil "Total" schon in "Subtotal" steht.
 */
const VOR_STEUER =
  /(?:sub-?\s?total|excl(?:uding|\.|usive)?\s+(?:of\s+)?(?:tax|vat)|before\s+(?:tax|vat)|without\s+(?:tax|vat)|net\s+(?:total|amount))/i;
const NETTOZEILE = /(?:netto(?:betrag|summe)?|summe\s+netto|zwischensumme|gesamt\s+netto)/i;
const STEUERZEILE = /(?:umsatzsteuer|mehrwertsteuer|\bmwst\.?|\bust\.?|\bvat\b)/i;

/**
 * Zeilen, die zwar nach Betrag klingen, aber keiner sind.
 *
 * "Gesamtbetrag der Vorauszahlung", "Betrag in Worten" - und vor allem jede
 * Zeile ohne Ziffer. Ohne diesen Filter gewinnt die erste Ueberschrift.
 */
const KEINE_ZAHL = /^\D*$/;

/* -------------------------------------------------------------------------
 * DER KASSENBON - ein Beleg, der keine Rechnung ist
 *
 * Gemessen am 26.11.2026 an einem Bon von Kaufland Pirna (65,81 EUR, Android,
 * ML Kit): Als Absender stand "Hasseroeder Pils" da, Betrag und Nummer blieben
 * leer. Nicht wegen schlechter Erkennung - der Text war fast fehlerfrei -,
 * sondern weil ein Bon anders gebaut ist als eine Rechnung:
 *
 *   - Oben steht nicht der Haendler. Die Texterkennung liest spaltenweise,
 *     und die Artikelspalte faengt vor dem Briefkopf an.
 *   - Es gibt kein "Gesamtbetrag". Der Betrag steht in der Steuertabelle,
 *     aufgeteilt nach Saetzen: "A 19,00% 61,51", "B 7,00% 4,30".
 *   - Es gibt keine Rechnungsnummer, sondern eine Bonnummer, und die steht
 *     zwischen Uhrzeit und Kasse: "18:00:35 Bon:91385".
 *
 * Deshalb liest dieser Durchgang VOR dem allgemeinen - und nur dann, wenn der
 * Text wirklich nach einem Bon aussieht. Auf einer Rechnung wuerde er mehr
 * kaputtmachen, als er braucht.
 * ---------------------------------------------------------------------- */

/**
 * Strassenwoerter. Auch wortintern gesucht, denn "Musterstrasse" ist ein Wort
 * und "Lohmerner Strasse" sind zwei.
 */
const STRASSE =
  /(?:stra(?:ß|ss)e|str\.|\bweg\b|\bplatz\b|\ballee\b|\bring\b|\bgasse\b|\bchaussee\b|\bdamm\b)/i;

/**
 * Eine Zeile, die NUR eine Anschrift ist: bis zu vier Woerter, das letzte mit
 * dem Strassenwort, dann die Hausnummer - "Hauptstrasse 2", aber auch
 * "Rottwerndorfer Str. 45" und "Lohmener Strasse 13". Bis 5.4.2 musste das
 * Strassenwort im ersten Wort stecken; mehrteilige Strassennamen fielen
 * durch, und die Strasse selbst wurde zum Absender.
 */
const NUR_STRASSE =
  /^\s*(?:[A-Za-zÄÖÜäöüß.'-]+\s+){0,3}[A-Za-zÄÖÜäöüß.'-]*(?:stra(?:ß|ss)e|str\.|weg|platz|allee|ring|gasse|damm|chaussee)\s*\d+\s*[a-zA-Z]?(?:\s*[-–/]\s*\d+\s*[a-zA-Z]?)?\s*$/i;

/**
 * Woerter, die im Kopf eines Bons als Ueberschrift oder Angabe stehen und
 * nie der Name des Ladens sind.
 */
const BONKOPF =
  /^(?:datum|uhrzeit|filiale|markt\s*nr|kasse|kassierer|bediener|summe|bon|beleg\w*|mwst|netto|steuer|brutto|tel|telefon|fax|www\.|e-?mail|ust|steuer-?nr|vielen\s+dank)\b/i;

/**
 * Merkmale, die es nur auf einem Bon gibt. Eines davon muss da sein.
 *
 * Alle verlangen mehr als ein Wort: "Bon" allein steht auch mal in einer
 * Artikelbezeichnung, "Bon:91385" nicht.
 */
const BON_STARK: RegExp[] = [
  /\bbon\s*(?:nr\.?)?\s*[:.#]?\s*\d{2,}/i,
  /\bkasse\s*[:.#]?\s*\d/i,
  /\bfiliale\b/i,
  /r(?:ü|ue)ckgeld/i,
  /\bec[-\s]?cash\b|\bgirocard\b|\bkartenzahlung\b/i,
  /*
   * Datum MIT Uhrzeit in einer Zeile: "27.11.2026 15:17". Eine Kasse druckt
   * den Zeitpunkt, eine Rechnung nur den Tag. Dazugekommen am 28.11.2026 an
   * einem Tankbeleg, der sonst kein einziges starkes Merkmal trug.
   */
  /\b\d{1,2}\.\s?\d{1,2}\.\s?(?:\d{4}|\d{2})\s+\d{1,2}:\d{2}\b/,
  // Zaehler der Sicherheitseinrichtung: "TrNr:1391166", "SigZ:3225002" (Netto Pirna).
  /\b(?:trnr|sigz)\s*:\s*\d/i,
  /*
   * Der angeklebte Kartenbeleg: "BNr 1757" (Belegnummer des Terminals, NICHT
   * die Bonnummer - die steht bei Diska in der Spaltentabelle), Terminal-ID
   * und Transaktionsnummer. Diska, 24.11.2026, Rohtext von CHOOZY.
   */
  /\bbnr\.?\s*[:.#]?\s*\d{2,}/i,
  /\bterminal\S*[-\s]?id\b|\bta[-\s]?nr\.?\s*\d/i,
];

/** Merkmale, die auch auf einer Rechnung vorkommen. Sie zaehlen nur mit. */
const BON_SCHWACH: RegExp[] = [
  /steuer\s*%/i,
  /\bkassenbon\b|\bkassenbeleg\b/i,
  /\bgegeben\b|\bbar\s+gegeben\b/i,
  /\btse\b|signaturz(?:ä|ae)hler/i,
  /\bposten\s*:\s*\d/i,
];

/**
 * Sieht der Text nach einem Kassenbon aus?
 *
 * Ein starkes Merkmal reicht nicht - "Filiale" steht auch auf mancher
 * Rechnung. Verlangt werden eines davon UND zwei insgesamt.
 */
export function istKassenbon(zeilen: readonly string[]): boolean {
  const stark = BON_STARK.filter((muster) => zeilen.some((zeile) => muster.test(zeile))).length;
  const schwach = BON_SCHWACH.filter((muster) => zeilen.some((zeile) => muster.test(zeile))).length;

  return stark >= 1 && stark + schwach >= 2;
}

/**
 * Die Pruefziffer einer deutschen USt-IdNr. (ISO 7064, MOD 11,10).
 *
 * Gebraucht wird sie, weil auf einem Bon die Nummer NACKT in einer eigenen
 * Zeile steht, ohne Beschriftung davor. Ohne Rechnung waere jede Zeile mit
 * zwei Buchstaben und neun Ziffern eine Umsatzsteuernummer - und
 * 'isPlausibleVatId' hilft hier nicht, die prueft nur die Form.
 */
function deutscheUstIdStimmt(id: string): boolean {
  const ziffern = id.slice(2);
  if (!/^\d{9}$/.test(ziffern)) return false;

  let p = 10;
  for (const stelle of ziffern.slice(0, 8)) {
    const m = (Number(stelle) + p) % 10 || 10;
    p = (2 * m) % 11;
  }

  return (11 - p) % 10 === Number(ziffern[8]);
}

/**
 * Eine Zeile der Steuertabelle: "A 19,00% 61,51", "B7,00% 4,30",
 * "(1) 19,00 % 15,13".
 *
 * DER KLAMMERVORSATZ HAT EINEN BON GEKOSTET: Bei MAEC GEIZ heissen die Zeilen
 * "(1) 19,00 %" und "(2) 7,00 %". Das verankerte Muster kam ueber die Klammer
 * nicht hinweg, fand nur die 7-%-Zeile - und machte aus einem Beleg ueber
 * 19,81 EUR einen ueber 1,79 EUR, mit dem Vermerk 'geprueft'. Gemessen am
 * 26.11.2026.
 */
const BON_STEUERSATZ =
  // "MwSt 7%", "MuSt 19%" (Lesefehler) - Wreesmann, 28.11.2026.
  // "8 7% 0,78": eine verirrte Ziffer davor, oft ein verlesenes "B" (Netto, 28.11.2026).
  /^\s*(?:\(\s*\d{1,2}\s*\)\s*)?(?:\d\s+(?=\d{1,2}(?:[.,]\d{1,2})?\s*%))?(?:m[wu]st\.?|ust\.?)?\s*([A-Z])?\s*(\d{1,2}(?:[.,]\d{1,2})?)\s*%(.*)$/i;

/**
 * Die Laender, die IBANs vergeben, mit ihrer festen Laenge (SWIFT-Register).
 *
 * Gebraucht im Belegleser: Auf jedem Kartenbeleg steht die Anwendungs-
 * kennung der Karte ("A0000000041010"), und verlesen ("AU00000004 1010")
 * besteht sie Form und Pruefsumme einer IBAN. Australien vergibt aber keine
 * IBANs (Netto-Bon, CHOOZY, 28.11.2026). Eine Bankverbindung, die es nicht
 * gibt, darf nicht im Beleg stehen.
 */
const IBAN_LAENGE: Record<string, number> = {
  AD: 24, AE: 23, AL: 28, AT: 20, AZ: 28, BA: 20, BE: 16, BG: 22, BH: 22, BI: 27, BR: 29, BY: 28,
  CH: 21, CR: 22, CY: 28, CZ: 24, DE: 22, DJ: 27, DK: 18, DO: 28, EE: 20, EG: 29, ES: 24, FI: 18,
  FK: 18, FO: 18, FR: 27, GB: 22, GE: 22, GI: 23, GL: 18, GR: 27, GT: 28, HN: 28, HR: 21, HU: 28,
  IE: 22, IL: 23, IQ: 23, IS: 26, IT: 27, JO: 30, KW: 30, KZ: 20, LB: 28, LC: 32, LI: 21, LT: 20,
  LU: 20, LV: 21, LY: 25, MC: 27, MD: 24, ME: 22, MK: 19, MN: 20, MR: 27, MT: 31, MU: 30, NI: 28,
  NL: 18, NO: 15, OM: 23, PK: 24, PL: 28, PS: 29, PT: 25, QA: 29, RO: 24, RS: 22, RU: 33, SA: 24,
  SC: 31, SD: 18, SE: 24, SI: 19, SK: 24, SM: 27, SO: 23, ST: 25, SV: 28, TL: 23, TN: 24, TR: 26,
  UA: 29, VA: 22, VG: 24, XK: 20, YE: 30,
};

/**
 * Steuersaetze, die es in Deutschland gibt oder gab.
 *
 * Gebraucht, um zu zaehlen, welche Saetze ein Bon ueberhaupt NENNT - und
 * damit zu merken, dass eine Zeile fehlt.
 */
/** Ein Wort mit Wortgrenzen - als Funktion, damit die Maskierung an EINER Stelle steht. */
const GRENZE = (wort: string) => new RegExp('\\b' + wort + '\\b', 'i');

const DEUTSCHE_SAETZE = [0, 5, 5.5, 7, 9, 9.5, 10.7, 16, 19];

/**
 * Der Betrag aus der Steuerprobe - wenn Beschriftung und Wert nicht
 * beieinanderstehen.
 *
 * Gemessen am 28.11.2026 an einem Tankbeleg (Rohtext von CHOOZY, ML Kit auf
 * Android): Die Erkennung gab die Bloecke durcheinander aus, "Gesamtbetrag",
 * "Netto", "Mwst", "Brutto" standen weit weg von ihren Zahlen. Im Text
 * standen 67,54 (dreimal), 70,54, 10,78, 3,00 und 0,60.
 *
 * Der groesste Betrag waere falsch gewesen: 70,54 ist das gegebene Geld,
 * 3,00 das Rueckgeld. Richtig ist 67,54, und das belegt der Bon selbst:
 * 10,78 ist genau die Steuer zu 19 % darin (67,54 / 1,19 * 0,19 = 10,78).
 *
 * Genommen wird deshalb der Betrag, zu dem eine ANDERE Zahl des Textes die
 * Steuer zu 19 % oder 7 % ist - auf den Cent. Passt mehr als ein Betrag,
 * entscheidet, wie oft er dasteht; ist auch das gleich, wird nichts
 * genommen. Netto ist dann errechnet, deshalb 'abgeleitet'.
 */
function steuerprobe(
  zeilen: readonly string[],
  nimm: (feld: Belegfeld, wert: string, sicherheit: Sicherheit, beleg: string) => void,
  hinweise: string[],
  /**
   * Auf einer Rechnung (kein Bon) muss das Brutto der GROESSTE Betrag sein.
   * Sonst koennte eine Zwischensumme mit passender Steuer durchrutschen. Auf
   * einem Bon gilt das nicht: Dort steht das gegebene Geld darueber.
   */
  groessterBetrag = false,
): boolean {
  const vorkommen = new Map<number, { anzahl: number; zeile: string }>();
  for (const zeile of zeilen) {
    for (const treffer of zeile.matchAll(/(?:^|[^\d.,])(\d{1,3}(?:\.\d{3})*,\d{2})(?![\d,])/g)) {
      const wert = betragAus(treffer[1] ?? '');
      if (wert === undefined || wert <= 0) continue;
      const alt = vorkommen.get(wert);
      vorkommen.set(wert, { anzahl: (alt?.anzahl ?? 0) + 1, zeile: alt?.zeile ?? zeile });
    }
  }

  const treffer: Array<{ brutto: number; steuer: number; satz: number; anzahl: number; zeile: string }> = [];
  for (const [brutto, { anzahl, zeile }] of vorkommen) {
    for (const satz of [19, 7]) {
      const soll = Math.round((brutto * satz) / (100 + satz) * 100) / 100;
      if (soll > 0 && soll !== brutto && vorkommen.has(soll)) treffer.push({ brutto, steuer: soll, satz, anzahl, zeile });
    }
  }
  if (!treffer.length) return false;

  treffer.sort((a, b) => b.anzahl - a.anzahl);
  const [erster, zweiter] = treffer;
  if (!erster || (zweiter && zweiter.anzahl === erster.anzahl && zweiter.brutto !== erster.brutto)) return false;
  if (groessterBetrag && Math.max(...vorkommen.keys()) !== erster.brutto) return false;

  const netto = Math.round((erster.brutto - erster.steuer) * 100) / 100;
  nimm('brutto', erster.brutto.toFixed(2), 'muster', erster.zeile);
  nimm('steuer', erster.steuer.toFixed(2), 'muster', erster.zeile);
  nimm('netto', netto.toFixed(2), 'geraten', erster.zeile);
  hinweise.push(
    `Betrag aus der Steuerprobe: ${erster.steuer.toFixed(2).replace('.', ',')} ist ${erster.satz} % Steuer in `
    + `${erster.brutto.toFixed(2).replace('.', ',')}. Bitte mit dem Beleg vergleichen.`,
  );
  return true;
}

/**
 * Den Bon lesen. Gibt zurueck, ob Netto und Steuer ZURUECKGERECHNET wurden.
 *
 * Das ist keine Nebensache: 'liesBeleg' hebt den Betrag auf 'geprueft', wenn
 * Netto + Steuer = Brutto aufgeht. Stammen Netto und Steuer aus dem Brutto,
 * geht die Probe immer auf - eine Bestaetigung, die sich selbst bestaetigt.
 * Deshalb sagt dieser Durchgang Bescheid, und die Probe unterbleibt.
 */
function liesKassenbon(
  zeilen: readonly string[],
  nimmAussen: (feld: Belegfeld, wert: string, sicherheit: Sicherheit, beleg: string) => void,
  hinweise: string[],
): boolean {
  const genommen = new Set<Belegfeld>();
  const nimm = (feld: Belegfeld, wert: string, sicherheit: Sicherheit, beleg: string) => {
    genommen.add(feld);
    nimmAussen(feld, wert, sicherheit, beleg);
  };
  const gefunden = (feld: Belegfeld) => genommen.has(feld);

  /* 1. Die Bonnummer - auf drei Wegen, in dieser Reihenfolge. */

  let nummerDa = false;

  /* "Bon:91385", "Bon-Nr. 4711" - die Nummer steht neben ihrem Wort. */
  for (const zeile of zeilen) {
    const treffer = zeile.match(/\bbon\s*(?:nr\.?)?\s*[:.#]?\s*(\d{2,})/i);
    if (treffer?.[1]) {
      nimm('nummer', treffer[1], 'muster', zeile);
      nummerDa = true;
      break;
    }
  }

  /*
   * "BonNr" allein, die Nummer in der NAECHSTEN Zeile - Wreesmann setzt
   * Beschriftung und Wert untereinander (CHOOZY, 29.11.2026). Die Folgezeile
   * muss nur aus der Nummer bestehen; aus "01000202621507218856" daneben
   * wird nichts gegriffen. "BNr" vom Kartenterminal bleibt aussen vor.
   */
  if (!nummerDa) {
    zeilen.some((zeile, stelle) => {
      const folgt = zeilen[stelle + 1] ?? '';
      if (!/^bon[\s-]*nr\.?:?$/i.test(zeile) || !/^\d{3,10}$/.test(folgt)) return false;
      nimm('nummer', folgt, 'muster', `${zeile} | ${folgt}`);
      nummerDa = true;
      return true;
    });
  }

  /*
   * "Beleg-Nr, 9621/015/00002" - so druckt eine Tankstelle (28.11.2026).
   * Das Komma statt des Punkts ist ein Lesefehler der Erkennung, die
   * Schraegstriche gehoeren zur Nummer.
   */
  if (!nummerDa) {
    for (const zeile of zeilen) {
      const treffer = zeile.match(/\bbeleg\s*-?\s*nr\.?\s*[:.,#]?\s*(\d[\d/-]{2,}\d)/i);
      if (treffer?.[1]) {
        nimm('nummer', treffer[1], 'muster', zeile);
        nummerDa = true;
        break;
      }
    }
  }

  /*
   * EINE SPALTENUEBERSCHRIFT UND IHRE WERTE, wie unter dem Strichcode bei
   * Diska (gemessen am 26.11.2026):
   *
   *     Datum Uhrzeit Filiale Pos Bed Bon
   *     24.11.26 19:21 0424847 102 024 5756
   *
   * Hier steht das Wort "Bon" allein in einer Ueberschrift, und die Nummer
   * eine Zeile tiefer an derselben Stelle. Gezaehlt wird nach Spalten, und
   * nur dann, wenn beide Zeilen gleich viele Stuecke haben - sonst ist es
   * keine Tabelle, sondern Zufall.
   */
  if (!nummerDa) {
    for (let i = 0; i < zeilen.length - 1; i += 1) {
      const kopf = (zeilen[i] ?? '').split(/\s+/).filter(Boolean);
      const stelle = kopf.findIndex((wort) => /^bon(?:[-\s]?nr\.?)?:?$/i.test(wort));

      /* Mindestens drei Spalten, und eine davon muss nach Beleg klingen. */
      if (stelle === -1 || kopf.length < 3) continue;
      if (!kopf.some((wort) => /^(datum|uhrzeit|zeit|filiale|markt|pos|kasse|bed|bediener)$/i.test(wort))) continue;

      const werte = (zeilen[i + 1] ?? '').split(/\s+/).filter(Boolean);
      if (werte.length !== kopf.length) continue;

      const nummer = (werte[stelle] ?? '').replace(/[^\dA-Za-z-]/g, '');
      if (/^\d{2,}$/.test(nummer)) {
        nimm('nummer', nummer, 'muster', `${zeilen[i]} | ${zeilen[i + 1]}`);
        nummerDa = true;
        break;
      }
    }
  }

  /*
   * Zuletzt die Vorgangsnummer der Sicherheitseinrichtung. Sie ist eindeutig
   * je Kasse und steht auf jedem Bon mit TSE - aber sie ist NICHT die Zahl,
   * die auf dem Papier als Bonnummer gilt. Deshalb erst hier.
   */
  if (!nummerDa) {
    for (const zeile of zeilen) {
      const treffer = zeile.match(/transaktionsnummer\s*[:.#]?\s*(\d{2,})/i);
      if (treffer?.[1]) {
        nimm('nummer', treffer[1], 'muster', zeile);
        break;
      }
    }
  }

  /* 2. Die Steuertabelle - dort steht der Betrag. */

  /*
   * Welche Spalte die Tabelle zeigt, sagt ihre Ueberschrift: "Steuer % Brutto"
   * oder "Steuer % Netto". Ohne Ueberschrift gilt Brutto - so drucken es die
   * meisten Kassen.
   */
  const spalteNetto = zeilen.some((zeile) => /steuer\s*%\s*netto/i.test(zeile) && !/brutto/i.test(zeile));

  /** Eine Zeile, in der NUR ein Betrag steht. */
  const nurBetrag = (zeile: string): number | undefined => {
    if (!/^\d[\d.,]*\s*(?:€|EUR)?$/i.test(zeile)) return undefined;
    const zahl = betragAus(zeile);

    return zahl !== undefined && zahl > 0 ? zahl : undefined;
  };

  const roh: Array<{ satz: number; betraege: number[]; zeile: string; stelle: number; kennung?: string }> = [];

  zeilen.forEach((zeile, stelle) => {
    const treffer = zeile.match(BON_STEUERSATZ);
    if (!treffer) return;

    const satz = betragAus(treffer[2] ?? '');
    const rest = treffer[3] ?? '';
    if (satz === undefined || satz > 30) return;

    /*
     * Im Rest duerfen nur Zahlen stehen. Ohne diese Schranke faengt die Zeile
     * "19 % MwSt. 95,30" einer gewoehnlichen Rechnung mit, und der Bondurchgang
     * haelt ihre Steuer fuer eine Bruttospalte.
     */
    const worte = rest
      .replace(/-?\d[\d.,]*/g, ' ')
      .replace(/\b(?:EUR|CHF|USD|GBP)\b/gi, ' ')
      // "19% AUS 39,27 EUR 6,27 EUR" - Netto Pirna (29.11.2026).
      .replace(/\baus\b/gi, ' ')
      .replace(/[€%*.,;:|_-]/g, ' ')
      .replace(/\b[A-Za-z]\b/g, ' ')
      .trim();
    if (worte) return;

    const betraege = (rest.match(/-?\d[\d.,]*\d|-?\d/g) ?? [])
      .map((stueck) => betragAus(stueck))
      .filter((zahl): zahl is number => zahl !== undefined);

    roh.push({ satz, betraege, zeile, stelle, kennung: (treffer[1] ?? '').toUpperCase() || undefined });
  });

  /*
   * DERSELBE SATZ KANN MEHRFACH DASTEHEN. Auf dem Bon von MAEC GEIZ steht
   * "(1) 19,00 %" einmal in der Artikelliste - als Steuerklasse des Postens -
   * und einmal in der Tabelle unten. Ohne Zusammenfassen suchte die Rechnung
   * unten nach DREI Betraegen fuer zwei Saetze und fand nichts.
   *
   * Zusammengefasst wird nur, solange KEINE Zeile ihren Betrag mitbringt:
   * Steht er dabei, ist die Zeile die Tabelle und kein Hinweis am Artikel.
   */
  if (roh.length > 1 && roh.every((satz) => !satz.betraege.length)) {
    const je = new Map<number, (typeof roh)[number]>();

    for (const eintrag of roh) je.set(eintrag.satz, eintrag);

    roh.length = 0;
    roh.push(...je.values());
  }

  /*
   * ZWEITE LAGE, UND DIE WICHTIGSTE: DIE RECHNUNG STATT DER REIHENFOLGE.
   *
   * Derselbe Bon, dreimal fotografiert, dreimal anders zerlegt - beim dritten
   * Mal lag er quer, und die Erkennung gab den Text RUECKWAERTS aus, Satz und
   * Zeichen sogar getrennt:
   *
   *     B7,00%
   *     A
   *     19,00%
   *     Steuer % Brutto
   *     4,30
   *     4,02
   *     ...
   *     61,51
   *     51,69
   *
   * Gegen so etwas hilft keine Regel ueber Zeilen und Nachbarn mehr. Was
   * bleibt, ist die Arithmetik: Gesucht wird die EINE Zuordnung von Betraegen
   * zu Saetzen, die der Bon selbst bestaetigt - jeder Bruttobetrag muss sein
   * Netto im Text stehen haben (61,51/1,19 = 51,69 und 4,30/1,07 = 4,02), und
   * ihre Summe muss ebenfalls dort stehen (65,81). Gibt es mehr als eine
   * solche Zuordnung, wird nichts genommen: Zwei Moeglichkeiten sind geraten.
   *
   * Das ist nicht nur robuster, es ist auch ehrlicher. Die Zahlen stammen dann
   * nicht aus einer Vermutung ueber Spalten, sondern aus drei Angaben, die auf
   * dem Papier zusammenpassen.
   */
  /*
   * POSTEN OHNE STEUER: Kaufland kennzeichnet Guthabenkarten mit "D" - im
   * Namen und fuer Rechnung eines anderen, ohne Umsatzsteuer, und NICHT in
   * der Steuertabelle (CHOOZY, 28.11.2026: "15,00 D", Summe 44,88 = 23,92 A
   * + 5,96 B + 15,00 D). Gezaehlt wird, was mit einem Kennbuchstaben steht,
   * den die Tabelle nicht fuehrt - und nur, wenn erst damit die gedruckte
   * Summe aufgeht.
   */
  const gedruckt = new Set<number>();
  for (const zeile of zeilen) {
    for (const treffer of zeile.matchAll(/(?:^|[^\d.,])(\d{1,5},\d{2})(?![\d,])/g)) {
      const zahl = betragAus(treffer[1] ?? '');
      if (zahl !== undefined && zahl > 0) gedruckt.add(zahl);
    }
  }
  const steht = (betrag: number) => [...gedruckt].some((zahl) => Math.abs(zahl - betrag) <= 0.02);
  const kennungen = new Set(roh.map((satz) => satz.kennung).filter(Boolean));
  let fremd = 0;
  const fremdZeilen: string[] = [];
  if (kennungen.size) {
    for (const zeile of zeilen) {
      const treffer = zeile.match(/^(\d{1,5},\d{2})\s*([A-Z])$/);
      if (!treffer?.[2] || kennungen.has(treffer[2])) continue;
      fremd = round(fremd + (betragAus(treffer[1] ?? '') ?? 0));
      fremdZeilen.push(zeile);
    }
  }

  let mehrdeutig = false;
  const ohneZahl = roh.filter((satz) => !satz.betraege.length);
  if (
    ohneZahl.length &&
    ohneZahl.length === roh.length &&
    roh.length <= 3 &&
    roh.every((satz) => satz.satz > 0)
  ) {
    /* Jede Zahl des Belegs, mit ihrer Haeufigkeit - zwei Saetze duerfen nur
     * dann denselben Betrag haben, wenn er auch zweimal dasteht. */
    const vorrat = new Map<number, number>();
    for (const zeile of zeilen) {
      for (const stueck of zeile.match(/-?\d[\d.,]*\d|-?\d/g) ?? []) {
        /*
         * Nur Betraege mit zwei Nachkommastellen. Ganze Zahlen aus den
         * Artikelzeilen ("Zigarettenhuelsen 100", "125g") erfanden sonst
         * Loesungen - 119 / 1,19 = 100 (Wreesmann, 28.11.2026).
         */
        if (!/,\d{2}$/.test(stueck)) continue;
        const zahl = betragAus(stueck);
        if (zahl === undefined || zahl <= 0 || zahl >= 100000) continue;
        vorrat.set(zahl, (vorrat.get(zahl) ?? 0) + 1);
      }
    }

    const werte = [...vorrat.keys()];
    const loesungen: number[][] = [];
    const benutzt = new Map<number, number>();

    const suche = (stelle: number, gewaehlt: number[]): void => {
      // Mehr als eine Loesung heisst mehrdeutig - dann lohnt kein Weitersuchen.
      if (loesungen.length > 1) return;

      if (stelle === roh.length) {
        /*
         * EIN CENT TOLERANZ, und zwar noetig: Die Kasse rundet je Zeile, die
         * gedruckte Summe ist deshalb nicht immer die Summe der gerundeten
         * Zeilen. Bei MAEC GEIZ ergeben die Saetze 19,80 und auf dem Bon steht
         * 19,81. Ohne Toleranz faende diese Suche gar nichts.
         */
        const summe = round(gewaehlt.reduce((zwischen, betrag) => zwischen + betrag, 0));
        /*
         * Mit Posten ohne Steuer ("15,00 D") darf die Summe auch erst
         * zusammen mit ihnen dastehen - zweites Foto von Kaufland-Bon 15645,
         * kein Satz trug seinen Betrag (CHOOZY, 28.11.2026).
         */
        if (werte.some((wert) => Math.abs(wert - summe) <= 0.02 || (fremd > 0 && Math.abs(wert - round(summe + fremd)) <= 0.02))) {
          loesungen.push([...gewaehlt]);
        }
        return;
      }

      const satz = roh[stelle]?.satz ?? 0;
      for (const brutto of werte) {
        if ((benutzt.get(brutto) ?? 0) >= (vorrat.get(brutto) ?? 0)) continue;
        const netto = round(brutto / (1 + satz / 100));
        if (netto === brutto || !vorrat.has(netto)) continue;

        benutzt.set(brutto, (benutzt.get(brutto) ?? 0) + 1);
        suche(stelle + 1, [...gewaehlt, brutto]);
        benutzt.set(brutto, (benutzt.get(brutto) ?? 0) - 1);
      }
    };

    suche(0, []);

    if (loesungen.length === 1) {
      ohneZahl.forEach((satz, stelle) => satz.betraege.push(loesungen[0]?.[stelle] ?? 0));
    }
    mehrdeutig = loesungen.length > 1;
  }

  /*
   * DRITTE LAGE - gemessen am 26.11.2026 an EINEM Bon, zweimal fotografiert.
   * Die Texterkennung zerlegt dieselbe Tabelle einmal zeilenweise und einmal
   * spaltenweise, und daran scheiterte der zweite Versuch:
   *
   *     A 19,00% 61,51          A 19,00%
   *     B 7,00% 4,30     statt  B7,00%
   *                             61,51
   *                             4,30
   *
   * Stehen die Saetze allein da, folgen die Betraege direkt dahinter, in
   * derselben Reihenfolge. Zugelassen ist das nur, wenn KEIN Satz seinen
   * Betrag mitbringt: Ein halb zerlegtes Gebilde waere geraten, nicht gelesen.
   */
  const ohneBetrag = roh.filter((satz) => !satz.betraege.length);
  if (ohneBetrag.length && ohneBetrag.length === roh.length && !mehrdeutig) {
    /*
     * Nur noch, wenn die Rechnung oben GAR NICHTS fand. Fand sie mehrere
     * moegliche Zuordnungen, ist der Text mehrdeutig - dann darf die
     * Reihenfolge nicht entscheiden, was die Arithmetik offengelassen hat.
     */
    const nachschub: number[] = [];
    const letzte = ohneBetrag[ohneBetrag.length - 1]?.stelle ?? -1;

    for (let i = letzte + 1; i < zeilen.length && nachschub.length < ohneBetrag.length; i += 1) {
      const zahl = nurBetrag(zeilen[i] ?? '');
      if (zahl === undefined) break;
      nachschub.push(zahl);
    }

    if (nachschub.length === ohneBetrag.length) {
      ohneBetrag.forEach((satz, stelle) => satz.betraege.push(nachschub[stelle] ?? 0));
    }
  }

  /*
   * VIERTE LAGE - gemessen am 28.11.2026 an einem Kaufland-Bon (Rohtext von
   * CHOOZY, ML Kit). Die Tabelle kam halb an:
   *
   *     A 19,00%
   *     B7,00% 4,00
   *
   * Der 19-%-Satz ohne Betrag, der 7-%-Satz mit. Bis 5.6.2 blieb der Betrag
   * deshalb leer ("keine Teilsumme"). Der fehlende Betrag laesst sich aber
   * erschliessen, wenn der Bon ihn selbst bestaetigt: Gesucht wird der EINE
   * Bruttobetrag, dessen Netto UND Steuer im Text stehen (4,00 - 3,36 und
   * 0,64), und die Summe aller Saetze muss als Zahl dastehen (8,00). Gibt es
   * zwei solche Betraege, bleibt es beim Hinweis.
   */
  const ohneBetragTeil = roh.filter((satz) => !satz.betraege.length);
  if (ohneBetragTeil.length && ohneBetragTeil.length < roh.length && ohneBetragTeil.every((satz) => satz.satz > 0)) {
    const vorrat = new Set<number>();
    for (const zeile of zeilen) {
      for (const treffer of zeile.matchAll(/(?:^|[^\d.,])(\d{1,5},\d{2})(?![\d,])/g)) {
        const zahl = betragAus(treffer[1] ?? '');
        if (zahl !== undefined && zahl > 0) vorrat.add(zahl);
      }
    }

    const vorschlaege = ohneBetragTeil.map((eintrag) =>
      [...vorrat].filter((brutto) => {
        const netto = round(brutto / (1 + eintrag.satz / 100));
        const steuer = round(brutto - netto);
        return netto !== brutto && steuer > 0 && vorrat.has(netto) && vorrat.has(steuer);
      }),
    );

    if (vorschlaege.every((liste) => liste.length === 1)) {
      const bekannt = roh
        .filter((satz) => satz.betraege.length)
        .reduce((summe, satz) => summe + Math.max(...satz.betraege), 0);
      const gesamt = round(bekannt + vorschlaege.reduce((summe, liste) => summe + (liste[0] ?? 0), 0));

      if (steht(gesamt) || (fremd > 0 && steht(round(gesamt + fremd)))) {
        ohneBetragTeil.forEach((satz, stelle) => satz.betraege.push(vorschlaege[stelle]?.[0] ?? 0));
      }
    }
  }

  const saetze: Array<{ satz: number; brutto: number; netto: number; steuer: number }> = [];
  const belegzeilen: string[] = [];

  /*
   * STEHT DIE SUMME DER ZAHLEN, WIE SIE DASTEHEN, GEDRUCKT DA, sind es die
   * Bruttobetraege - dann wird keine Zahl zur Steuer umgedeutet. "A 19,00%
   * 61,51 / B7,00% 4,30 / 65,81": 4,30 passte auf einen Cent als 7 % Steuer
   * von 65,81, und heraus kam 127,32 (CHOOZY, 03.12.2026).
   */
  const wieGedruckt = round(
    roh.filter((satz) => satz.betraege.length).reduce((summe, satz) => summe + Math.max(...satz.betraege), 0),
  );
  const alsBruttoBestaetigt = roh.length > 1 && wieGedruckt > 0 && (steht(wieGedruckt) || (fremd > 0 && steht(round(wieGedruckt + fremd))));

  for (const eintrag of roh) {
    const zahlen = eintrag.betraege;
    if (!zahlen.length) continue;

    const faktor = 1 + eintrag.satz / 100;
    let brutto = Math.max(...zahlen);
    let netto: number | undefined;

    if (zahlen.length === 1 && spalteNetto) {
      netto = zahlen[0];
      brutto = round((zahlen[0] ?? 0) * faktor);
    } else if (zahlen.length === 1 && eintrag.satz > 0 && !alsBruttoBestaetigt && !steht(round((zahlen[0] ?? 0) / faktor))) {
      /*
       * DIE ZAHL NEBEN DEM SATZ KANN DIE STEUER SEIN. Netto Marken-Discount
       * druckt "19% 4,34" - 4,34 ist die Steuer, Brutto 27,18 steht in einer
       * eigenen Spalte (CHOOZY, 28.11.2026). Als Brutto gelesen ergaebe 4,34
       * ein Netto von 3,65, das nirgends steht. Als Steuer gehoert sie zu
       * einem Brutto, das im Text steht - dann gilt diese Deutung.
       */
      const steuerBetrag = zahlen[0] ?? 0;
      const passend = [...gedruckt].find(
        (kandidat) => kandidat > steuerBetrag && Math.abs(round((kandidat * eintrag.satz) / (100 + eintrag.satz)) - steuerBetrag) <= 0.01,
      );
      if (passend !== undefined) {
        brutto = passend;
        netto = round(passend - steuerBetrag);
      }
    } else if (zahlen.length === 2) {
      const [a = 0, b = 0] = zahlen;
      if (Math.abs(a - b * faktor) <= 0.02) {
        brutto = a;
        netto = b;
      } else if (Math.abs(b - a * faktor) <= 0.02) {
        brutto = b;
        netto = a;
      }
    } else if (zahlen.length >= 3) {
      // Die Zahl, die sich aus zwei anderen zusammensetzt, ist das Brutto.
      for (let i = 0; i < zahlen.length; i += 1) {
        for (let j = i + 1; j < zahlen.length; j += 1) {
          const paar = round((zahlen[i] ?? 0) + (zahlen[j] ?? 0));
          const dritte = zahlen.find((_, k) => k !== i && k !== j && Math.abs((zahlen[k] ?? 0) - paar) <= 0.02);
          if (dritte !== undefined) {
            brutto = dritte;
            // Netto ist der BETRAGSMAESSIG groessere Teil - auch bei einer
            // negativen Zeile ("-10,42 -1,98 -12,40", Leergut).
            const a = zahlen[i] ?? 0;
            const b = zahlen[j] ?? 0;
            netto = Math.abs(a) >= Math.abs(b) ? a : b;
          }
        }
      }
    }

    /*
     * NEGATIVE ZEILEN gibt es: Leergutrueckgabe zu 19 % ("B 19% -10,42 -1,98
     * -12,40", Diska, CHOOZY, 28.11.2026). Genommen nur, wenn die Zeile
     * rechnerisch aufgeht - Netto und Steuer ergeben das Brutto.
     */
    if (brutto === 0 || (brutto < 0 && netto === undefined)) continue;
    const errechnet = netto ?? round(brutto / faktor);
    saetze.push({ satz: eintrag.satz, brutto, netto: errechnet, steuer: round(brutto - errechnet) });
    belegzeilen.push(eintrag.zeile);
  }

  /* Ein Bon, der insgesamt nichts kostet oder erstattet, ist kein Fall fuer die Tabelle. */
  if (saetze.length && round(saetze.reduce((summe, zeile) => summe + zeile.brutto, 0)) <= 0) {
    saetze.length = 0;
    belegzeilen.length = 0;
  }

  if (fremd > 0 && saetze.length) {
    const summe = round(saetze.reduce((zwischen, zeile) => zwischen + zeile.brutto, 0));
    if (!steht(summe) && steht(round(summe + fremd))) {
      saetze.push({ satz: 0, brutto: fremd, netto: fremd, steuer: 0 });
      belegzeilen.push(fremdZeilen.join(' | '));
    }
  }

  /*
   * WELCHE SAETZE NENNT DER BON ueberhaupt? Diese Zaehlung ist die Lehre aus
   * dem 26.11.2026: Zweimal fand der Leser nur EINE Zeile der Steuertabelle
   * und bildete daraus eine Summe - aus 65,81 wurden 4,30, aus 19,81 wurden
   * 1,79. Beide Male stand der fehlende Satz im Text, nur in einer Form, die
   * die Zeilenerkennung nicht griff.
   *
   * Eine Teilsumme ist schlimmer als gar keine: Sie sieht aus wie ein Betrag,
   * sie besteht die Rechenprobe, und sie landet in der Buchhaltung. Wird ein
   * Satz genannt, zu dem keine Zeile gefunden wurde, bleibt das Feld deshalb
   * LEER, und der Hinweis sagt, warum.
   */
  const genannt = new Set<number>();
  for (const zeile of zeilen) {
    for (const treffer of zeile.matchAll(/(\d{1,2}(?:[.,]\d{1,2})?)\s*%/g)) {
      const satz = betragAus(treffer[1] ?? '');
      if (satz !== undefined && satz > 0 && DEUTSCHE_SAETZE.includes(satz)) genannt.add(satz);
    }
  }

  const gelesen = new Set(saetze.map((satz) => satz.satz));
  const fehlendeSaetze = [...genannt].filter((satz) => !gelesen.has(satz));

  let abgeleitet = false;

  /*
   * DIE FUSSZEILE DER STEUERTABELLE. Unter den Zeilen je Satz druckt manche
   * Kasse die Summen - bei MAEC GEIZ "3,01 16,80 19,81": Steuer, Netto,
   * Brutto. Gemeldet von CHOOZY am 28.11.2026: Die Tabelle war gut lesbar,
   * der Gesamtpreis blieb trotzdem leer.
   *
   * Genommen wird sie nur, wenn die Zeilen je Satz NICHT reichen, und nur,
   * wenn sie sich selbst bestaetigt: drei Betraege, zwei davon ergeben den
   * dritten, und die kleinere Zahl ist hoechstens 19 % der groesseren - also
   * eine Steuer und kein Rueckgeld. Und sie muss UNTER einem Steuersatz
   * stehen, sonst ist es irgendeine Zeile mit drei Zahlen.
   */
  const ersterSatz = roh.length ? Math.min(...roh.map((satz) => satz.stelle)) : -1;
  const fuss = (() => {
    if (ersterSatz === -1) return undefined;
    for (const zeile of zeilen.slice(ersterSatz + 1)) {
      const treffer = zeile.trim().match(/^(\d{1,5},\d{2})\s+(\d{1,5},\d{2})\s+(\d{1,5},\d{2})$/);
      if (!treffer) continue;
      const [a = 0, b = 0, c = 0] = [treffer[1], treffer[2], treffer[3]].map((stueck) => betragAus(stueck ?? '') ?? 0);
      if (c <= 0 || Math.abs(a + b - c) > 0.005) continue;

      const steuer = Math.min(a, b);
      const netto = Math.max(a, b);
      if (steuer <= 0 || steuer > netto * HOECHSTSATZ + 0.01) continue;

      return { brutto: c, netto, steuer, zeile };
    }
    return undefined;
  })();

  /*
   * DIE SPALTENPROBE (seit 5.8.4): Dreiergruppen Netto + Steuer = Brutto,
   * deren Steuer GENAU 7 % oder 19 % des Netto ist, und deren Summe ALLER
   * Gruppen das Ziel trifft - eine mehrfach gedruckte Zahl.
   */
  const spaltenprobe = (ziel: number) => {
    const zahlen = [...gedruckt];
    /*
     * Je Gruppe nach Netto UND Steuer, nicht nach dem Brutto: Zwei Saetze
     * koennen dasselbe Brutto haben (Kaufland: 4,00 zu 19 % und 4,00 zu 7 %).
     * Nach Brutto zusammengefasst ging eine Gruppe verloren, und 4,00 statt
     * 8,00 kam heraus.
     */
    const gruppen = new Map<string, { netto: number; steuer: number; brutto: number }>();
    for (const n of zahlen) {
      for (const s of zahlen) {
        if (s >= n || ![7, 19].some((satz) => Math.abs(round((n * satz) / 100) - s) <= 0.01)) continue;
        const b = round(n + s);
        if (gedruckt.has(b)) gruppen.set(`${n}|${s}`, { netto: n, steuer: s, brutto: b });
      }
    }
    const werte = [...gruppen.values()];
    const summe = round(werte.reduce((zwischen, g) => zwischen + g.brutto, 0));
    if (werte.length < 1 || Math.abs(summe - ziel) > 0.02) return undefined;
    return {
      brutto: ziel,
      netto: round(werte.reduce((zwischen, g) => zwischen + g.netto, 0)),
      steuer: round(werte.reduce((zwischen, g) => zwischen + g.steuer, 0)),
      teile: werte.map((g) => g.brutto),
    };
  };

  /** Die groesste Zahl, die mindestens zweimal frei dasteht - ohne Zahlungszeilen. */
  const mehrfachGedruckt = (): number | undefined => {
    const zaehler = new Map<number, number>();
    for (const zeile of zeilen) {
      if (/\b(?:bar|gegeben|r(?:ü|ue)ckgeld|wechselgeld)\b/i.test(zeile)) continue;
      for (const treffer of zeile.matchAll(/(?:^|[^\d.,])(\d{1,5},\d{2})(?![\d,])/g)) {
        const zahl = betragAus(treffer[1] ?? '');
        if (zahl !== undefined) zaehler.set(zahl, (zaehler.get(zahl) ?? 0) + 1);
      }
    }
    const kandidaten = [...zaehler].filter(([, anzahl]) => anzahl >= 2).map(([zahl]) => zahl);
    return kandidaten.length ? Math.max(...kandidaten) : undefined;
  };

  const nimmSpalten = (spalten: NonNullable<ReturnType<typeof spaltenprobe>>) => {
    const beleg = spalten.teile.map((b) => b.toFixed(2).replace('.', ',')).join(' + ');
    nimm('brutto', spalten.brutto.toFixed(2), 'muster', beleg);
    nimm('netto', spalten.netto.toFixed(2), 'muster', beleg);
    nimm('steuer', spalten.steuer.toFixed(2), 'muster', beleg);
    abgeleitet = true;
    hinweise.push(
      `Betrag aus den Spalten der Steuertabelle: ${beleg} = ${spalten.brutto.toFixed(2).replace('.', ',')}.`
      + ' Ein Steuersatz war nicht lesbar; bitte mit dem Bon vergleichen.',
    );
  };

  if ((!saetze.length || fehlendeSaetze.length) && fuss) {
    /*
     * Brutto ist nicht 'geprueft': Gesehen wurde es nur in dieser einen
     * Zeile, und deren Probe ist schon die Auswahl. Netto und Steuer zaehlen
     * als abgeleitet, damit liesBeleg die Probe nicht noch einmal als
     * Bestaetigung wertet.
     */
    nimm('brutto', fuss.brutto.toFixed(2), 'muster', fuss.zeile);
    nimm('netto', fuss.netto.toFixed(2), 'muster', fuss.zeile);
    nimm('steuer', fuss.steuer.toFixed(2), 'muster', fuss.zeile);
    abgeleitet = true;
    hinweise.push('Als Kassenbon gelesen, Betrag aus der Summenzeile der Steuertabelle.');
  } else if (saetze.length && fehlendeSaetze.length) {
    /*
     * Auch hier die Spaltenprobe: Netto-Bon, fuenftes Foto - "19%" ohne Zahl,
     * die 4,34 abgetrennt. Ohne Tabellenergebnis kam die Probe nie zum Zug
     * (CHOOZY, 28.11.2026).
     */
    const ziel = mehrfachGedruckt();
    const spalten = ziel !== undefined ? spaltenprobe(ziel) : undefined;
    if (spalten) nimmSpalten(spalten);
    else hinweise.push(
      `Der Bon nennt ${fehlendeSaetze.map((satz) => satz.toFixed(2).replace('.', ',')).join(' % und ')} %,`
      + ' dazu wurde keine Zeile der Steuertabelle gefunden. Der Betrag bleibt leer, damit keine Teilsumme'
      + ' in die Buchhaltung geraet.',
    );
  } else if (
    saetze.length &&
    fremd > 0 &&
    !steht(round(saetze.reduce((zwischen, zeile) => zwischen + zeile.brutto, 0)))
  ) {
    /*
     * Posten mit einem Kennbuchstaben, den die Tabelle nicht fuehrt, und die
     * Summe geht weder mit noch ohne sie auf: Die Tabellensumme waere eine
     * Teilsumme. Lieber leer.
     */
    hinweise.push(
      `Der Bon fuehrt Posten ohne Steuersatz (${fremdZeilen.join(', ')}), und die Summe geht nicht auf.`
      + ' Der Betrag bleibt leer, damit keine Teilsumme in die Buchhaltung geraet.',
    );
  } else if (saetze.length) {
    const brutto = round(saetze.reduce((summe, zeile) => summe + zeile.brutto, 0));
    const netto = round(saetze.reduce((summe, zeile) => summe + zeile.netto, 0));
    const steuer = round(saetze.reduce((summe, zeile) => summe + zeile.steuer, 0));
    const beleg = belegzeilen.join(' | ');

    /*
     * Ein Zeuge von aussen: Steht die Summe anderswo noch einmal da - frei in
     * der Betragsspalte oder hinter "Summe" -, ist sie bestaetigt. Sonst
     * bleibt sie ein Muster, denn addiert hat sie bis dahin nur diese Datei.
     */
    const nahe = (wert: number | undefined) => wert !== undefined && Math.abs(wert - brutto) <= 0.02;
    const zeuge =
      zeilen
        .filter((zeile) => /^[\d.,]+\s*(?:€|EUR)?$/i.test(zeile))
        .map((zeile) => betragAus(zeile))
        .find(nahe)
      ?? zeilen
        .filter((zeile) => /sum(?:m)?e|gesamt|total/i.test(zeile))
        .map((zeile) => betragAmZeilenende(zeile))
        .find(nahe);

    /*
     * STEHT DIE SUMME GEDRUCKT DA, GILT SIE. Die Kasse rundet je Zeile; die
     * eigene Addition kann deshalb einen Cent danebenliegen, und auf dem
     * Beleg, den die Kanzlei sieht, steht die gedruckte Zahl.
     */
    const betrag = zeuge ?? brutto;

    /*
     * DIE GEGENPROBE: Steht ein GROESSERER Betrag mehrfach frei im Text, ist
     * das Tabellenergebnis eine Teilsumme. Bei Netto Marken-Discount war die
     * 7-%-Zeile als "73" verlesen; die Tabelle ergab 27,18 (oder vorher
     * 4,34), waehrend 39,12 viermal dastand (CHOOZY, 28.11.2026). Bei allen
     * gelungenen Belegen IST die mehrfach gedruckte Summe das Ergebnis.
     */
    /*
     * Seit 5.8.2 gezielter (Diska mit Leergut und Barzahlung, CHOOZY,
     * 28.11.2026 - die Probe verwarf dort das richtige 19,58):
     *   - Bestaetigt eine Summenzeile ("SUMME EUR 19,58") das Ergebnis, ist
     *     nichts zu pruefen.
     *   - Werte aus der Tabelle selbst zaehlen nicht (31,98 stand auch im
     *     Payback-Satz).
     *   - Zahlen in Zahlungszeilen zaehlen nicht: "Bar EUR 20,00" ist das
     *     gegebene Geld, nie der Rechnungsbetrag.
     */
    const ausSumme = zeilen
      .filter((zeile) => /sum(?:m)?e|gesamt|total/i.test(zeile))
      .map((zeile) => betragAmZeilenende(zeile))
      .some((wert) => wert !== undefined && Math.abs(wert - betrag) <= 0.02);
    const ausTabelle = new Set(saetze.flatMap((zeile) => [zeile.brutto, zeile.netto, zeile.steuer].map((wert) => Math.abs(wert))));
    const ZAHLUNG = /\b(?:bar|gegeben|r(?:ü|ue)ckgeld|kartenzahlung|mastercard|visa|maestro|girocard|ec[- ]?cash|wechselgeld)\b/i;
    const vorkommen = new Map<number, number>();
    for (const zeile of zeilen) {
      if (ZAHLUNG.test(zeile)) continue;
      for (const treffer of zeile.matchAll(/(?:^|[^\d.,])(\d{1,5},\d{2})(?![\d,])/g)) {
        const zahl = betragAus(treffer[1] ?? '');
        if (zahl !== undefined && !ausTabelle.has(zahl)) vorkommen.set(zahl, (vorkommen.get(zahl) ?? 0) + 1);
      }
    }
    const groesser = ausSumme
      ? []
      : [...vorkommen].filter(([zahl, anzahl]) => anzahl >= 2 && zahl > betrag + 0.02).map(([zahl]) => zahl);
    /*
     * DIE SPALTENPROBE - nur, wenn die Gegenprobe angeschlagen hat. Viertes
     * Foto des Netto-Bons (CHOOZY, 28.11.2026): "7%" als "78" verlesen, aber
     * alle sechs Zahlen der Tabelle stehen da. Gesucht werden Dreiergruppen
     * Netto + Steuer = Brutto, deren Steuer GENAU 7 % oder 19 % des Netto ist
     * (22,84 + 4,34 = 27,18; 11,16 + 0,78 = 11,94). Die Summe ALLER solchen
     * Gruppen muss die mehrfach gedruckte Zahl treffen (39,12).
     */
    const spalten = groesser.length ? spaltenprobe(Math.max(...groesser)) : undefined;

    if (spalten) {
      nimmSpalten(spalten);
    } else if (groesser.length) {
      hinweise.push(
        `Die Steuertabelle ergibt ${betrag.toFixed(2).replace('.', ',')}, aber ${groesser
          .map((zahl) => zahl.toFixed(2).replace('.', ','))
          .join(' und ')} steht mehrfach auf dem Bon. Der Betrag bleibt leer, damit keine Teilsumme in die`
        + ' Buchhaltung geraet.',
      );
    } else {
      nimm('brutto', betrag.toFixed(2), zeuge !== undefined ? 'geprueft' : 'muster', beleg);
      nimm('netto', netto.toFixed(2), 'muster', beleg);
      nimm('steuer', round(betrag - netto).toFixed(2), 'muster', beleg);
      abgeleitet = true;

      hinweise.push(
        `Als Kassenbon gelesen, Betrag aus der Steuertabelle: ${saetze
          .map((zeile) => `${zeile.satz.toFixed(2).replace('.', ',')} % auf ${zeile.brutto.toFixed(2).replace('.', ',')}`)
          .join(', ')}.`,
      );
    }
  } else {
    /*
     * Ohne Steuertabelle bleibt die Summenzeile. Auch sie kann zerlegt sein -
     * "Summe" in der einen Zeile, der Betrag in der naechsten.
     */
    const stelle = zeilen.findIndex((zeile) => /^(?:sum(?:m)?e|gesamt|total)\b/i.test(zeile));
    if (stelle !== -1) {
      const kopf = zeilen[stelle] ?? '';
      /*
       * DIE BESCHRIFTUNG KANN HINTER DEM WERT STEHEN (toom, CHOOZY,
       * 18.12.2026): Die Erkennung las den zweispaltigen Bon spaltenweise,
       * "15.49 / EUR / SUMME / 20.00 / 4.51 / EUR / GEGEBEN / RUECKGELD".
       * Blind die Zeile danach zu nehmen, ergab den hingelegten Betrag.
       *
       * Die Reihenfolge allein entscheidet das nicht - auch 20,00 steht vor
       * seiner Beschriftung. Entschieden wird mit einer Rechenprobe: Eine
       * Summe ist BELEGT, wenn Netto und Steuer (7 % oder 19 %) sie ergeben
       * oder Gegeben minus Rueckgeld. Belegt nur der Wert davor, gilt er;
       * sonst wie bisher der danach, und bei Zweifel steht es in den Hinweisen.
       */
      const daneben = (schritt: 1 | -1) => {
        let i = stelle + schritt;
        if (/^(?:€|eur)$/i.test(zeilen[i] ?? '')) i += schritt;
        return nurBetrag(zeilen[i] ?? '');
      };
      const zahlen = [...gedruckt];
      const zerlegung = (summe: number) => {
        for (const n of zahlen) {
          for (const s of zahlen) {
            if (s >= n || Math.abs(round(n + s) - summe) > 0.02) continue;
            if ([7, 19].some((satz) => Math.abs(round((n * satz) / 100) - s) <= 0.01)) return { netto: n, steuer: s };
          }
        }
        return undefined;
      };
      const wechsel = (summe: number) =>
        zahlen.some((g) => g > summe && zahlen.some((r) => Math.abs(round(g - r) - summe) <= 0.01));
      const belegt = (summe: number) => Boolean(zerlegung(summe)) || wechsel(summe);
      const geld = (zahl: number) => zahl.toFixed(2).replace('.', ',');

      const imKopf = betragAmZeilenende(kopf);
      const nach = imKopf ?? daneben(1);
      const vor = imKopf === undefined ? daneben(-1) : undefined;
      let summe = nach;
      if (vor !== undefined && vor !== nach) {
        if (belegt(vor) && (nach === undefined || !belegt(nach))) {
          summe = vor;
          const teile = zerlegung(vor);
          if (teile) {
            const beleg = `${geld(teile.netto)} + ${geld(teile.steuer)} = ${geld(vor)}`;
            nimm('netto', teile.netto.toFixed(2), 'muster', beleg);
            nimm('steuer', teile.steuer.toFixed(2), 'muster', beleg);
          }
        } else if (nach === undefined) {
          summe = vor;
          hinweise.push(`Der Betrag ${geld(vor)} steht vor „${kopf}“, nicht dahinter. Bitte mit dem Bon vergleichen.`);
        } else if (nach !== undefined) {
          hinweise.push(
            `Neben „${kopf}“ stehen ${geld(vor)} davor und ${geld(nach)} dahinter; genommen ist ${geld(nach)}.`
            + ' Bitte mit dem Bon vergleichen.',
          );
        }
      }
      if (summe !== undefined && summe > 0) {
        nimm('brutto', summe.toFixed(2), 'muster', kopf);
      }
    }

    /*
     * NETTO UND STEUER OHNE BRUTTO-SPALTE: Das E-Center druckt je Satz nur
     * Netto und Steuer ("13,71" / "2,61"), kein Brutto (CHOOZY, 29.11.2026).
     * Paare, deren Steuer auf den Cent 7 % oder 19 % des Netto ist, plus -
     * wenn die Tabelle einen 0-%-Satz nennt - eine gedruckte Restzahl (das
     * Telekom-Guthaben, 15,00), muessen genau die mehrfach gedruckte Summe
     * ergeben (31,32). Sonst nichts.
     */
    if (!gefunden('brutto')) {
      const ziel = mehrfachGedruckt();
      if (ziel !== undefined) {
        const paare = new Map<string, { netto: number; steuer: number }>();
        for (const n of gedruckt) {
          for (const s of gedruckt) {
            if (s >= n || ![7, 19].some((satz) => Math.abs(round((n * satz) / 100) - s) <= 0.01)) continue;
            paare.set(`${n}|${s}`, { netto: n, steuer: s });
          }
        }
        const nullSatz = roh.some((eintrag) => eintrag.satz === 0);
        const probe = (auswahl: Array<{ netto: number; steuer: number }>) => {
          const netto = round(auswahl.reduce((zwischen, p) => zwischen + p.netto, 0));
          const steuer = round(auswahl.reduce((zwischen, p) => zwischen + p.steuer, 0));
          const rest = round(ziel - netto - steuer);
          const passt = Math.abs(rest) <= 0.02 || (nullSatz && rest > 0 && gedruckt.has(rest));
          return { netto, steuer, rest, passt };
        };
        /*
         * NICHT ALLE PAARE, SONDERN DIE, DIE AUFGEHEN (Penny, CHOOZY,
         * 18.12.2026): 1,29 und 0,25 - ein Artikel und ein Pfand - sehen auf
         * den Cent wie Netto und 19 % Steuer aus. Mit ihnen ging die Summe
         * nicht mehr auf, und die Steuerprobe machte aus einem Posten von
         * 1,29 den Betrag des ganzen Einkaufs. Gesucht wird deshalb die
         * Auswahl, die die Summe trifft; gibt es mehrere, die, deren Netto-
         * und Steuersumme auch gedruckt dastehen. Bleibt es mehrdeutig, nichts.
         */
        const alle = [...paare.values()];
        let werte = probe(alle).passt ? alle : [];
        if (!werte.length && alle.length > 1 && alle.length <= 12) {
          const passend: Array<Array<{ netto: number; steuer: number }>> = [];
          for (let maske = 1; maske < 1 << alle.length; maske += 1) {
            const auswahl = alle.filter((_, i) => maske & (1 << i));
            const zahlen = auswahl.flatMap((p) => [p.netto, p.steuer]);
            if (new Set(zahlen).size !== zahlen.length) continue;
            if (probe(auswahl).passt) passend.push(auswahl);
          }
          const belegt = passend.filter((auswahl) => {
            const { netto, steuer, rest } = probe(auswahl);
            return Math.abs(rest) <= 0.02 && gedruckt.has(netto) && gedruckt.has(steuer);
          });
          werte = (passend.length === 1 ? passend[0] : belegt.length === 1 ? belegt[0] : undefined) ?? [];
        }
        const { netto, steuer, rest, passt } = probe(werte);
        if (werte.length && passt) {
          const gesamtNetto = Math.abs(rest) <= 0.02 ? netto : round(netto + rest);
          const beleg = werte.map((p) => `${p.netto.toFixed(2)} + ${p.steuer.toFixed(2)}`.replace(/\./g, ',')).join('; ');
          nimm('brutto', ziel.toFixed(2), 'muster', beleg);
          nimm('netto', gesamtNetto.toFixed(2), 'muster', beleg);
          nimm('steuer', steuer.toFixed(2), 'muster', beleg);
          abgeleitet = true;
          hinweise.push(
            `Betrag aus Netto und Steuer der Steuertabelle (${beleg}${Math.abs(rest) > 0.02 ? `, dazu ${rest.toFixed(2).replace('.', ',')} zu 0 %` : ''}) = ${ziel.toFixed(2).replace('.', ',')}.`
            + ' Bitte mit dem Bon vergleichen.',
          );
        }
      }
    }

    /*
     * Die Steuerprobe prueft EIN Zahlenpaar zu EINEM Satz. Nennt der Bon
     * zwei Saetze, waere ihr Ergebnis bestenfalls eine Teilsumme - und auf
     * dem Penny-Bon ein Zufall aus Artikel und Pfand (CHOOZY, 18.12.2026).
     * Dann lieber leer: Ein leeres Feld faellt auf, eine plausible Zahl nicht.
     */
    if (!gefunden('brutto') && genannt.size >= 2) {
      hinweise.push(
        `Der Bon nennt ${[...genannt].map((satz) => satz.toFixed(2).replace('.', ',')).join(' % und ')} %, die Steuertabelle`
        + ' ergab keinen sicheren Betrag. Er bleibt leer, damit keine Teilsumme in die Buchhaltung geraet.',
      );
    } else if (!gefunden('brutto')) {
      abgeleitet = steuerprobe(zeilen, nimm, hinweise) || abgeleitet;
    }
  }

  /*
   * WAS DER BON SELBST RICHTIG SCHREIBT, GILT.
   *
   * Die Texterkennung zerreisst Firmennamen an Buchstabenabstaenden: Aus
   * "Kaufland" wird "Kauf land". Auf demselben Bon steht der Name aber
   * mehrmals, und nicht jedes Mal zerrissen - "Kaufland Card XTRA" kam heil
   * durch (gemessen am 26.11.2026).
   *
   * Zusammengezogen wird deshalb nur, was der Text an anderer Stelle selbst
   * als EIN Wort fuehrt. Das ist keine Rechtschreibhilfe und kein
   * Woerterbuch, sondern dieselbe Regel wie beim Betrag: Geglaubt wird, was
   * auf dem Papier ein zweites Mal steht.
   */
  const heilerName = (name: string, eigeneZeile: string): string => {
    const woerter = name.split(/\s+/);

    for (let i = 0; i < woerter.length - 1; i += 1) {
      const zusammen = (woerter[i] ?? '') + (woerter[i + 1] ?? '');
      if (zusammen.length < 5 || !/^[A-Za-zÄÖÜäöüß]+$/.test(zusammen)) continue;

      const kommtVor = zeilen.some(
        (zeile) => zeile !== eigeneZeile && GRENZE(zusammen).test(zeile),
      );

      if (kommtVor) return [...woerter.slice(0, i), zusammen, ...woerter.slice(i + 2)].join(' ');
    }

    return name;
  };

  /*
   * 3. Der Haendler steht bei seiner Adresse, nicht oben.
   *
   * Zuerst im Kopf gesucht, dann im ganzen Text: Liegt der Bon quer, gibt die
   * Erkennung ihn rueckwaerts aus, und dann steht der Briefkopf ganz unten.
   */
  /**
   * Sieht eine Zeile nach einem Ladennamen aus? Kein Doppelpunkt, kaum
   * Ziffern, keine Strasse, und keines der Woerter, die im Bonkopf als
   * Ueberschrift stehen ("Filiale", "Kasse", "Datum").
   */
  const nameArtig = (zeile: string | undefined): zeile is string => {
    if (!zeile) return false;
    const rein = zeile.replace(/^[|\s]+/, '');
    const ziffern = (rein.match(/\d/g) ?? []).length;

    return (
      rein.length >= 3 &&
      rein.length <= 60 &&
      /[A-Za-zÄÖÜäöüß]{3}/.test(rein) &&
      !/^\d/.test(rein) &&
      // "*000005 Diesel", "#A" - Posten und Kennzeichen, kein Name.
      !/^[*#•+=~]/.test(rein) &&
      !/\d{4}/.test(rein) &&
      // Ein Preis macht eine Zeile zum Posten: "MINI ROMANA 0,99".
      !/\d,\d{2}\b/.test(rein) &&
      !rein.includes(':') &&
      ziffern <= rein.length / 4 &&
      !STRASSE.test(rein) &&
      // "Netto" allein ist der Laden (Netto Marken-Discount), keine Spaltenueberschrift -
      // auch mit kurzem Lesefehler-Anhang ("Netto O", CHOOZY, 29.11.2026).
      (!BONKOPF.test(rein) || /^Netto(?:\s+Marken-?\s?Discount|\s+\S{1,2})?$/.test(rein))
    );
  };

  const adresse =
    zeilen.slice(0, 12).find((zeile) => STRASSE.test(zeile)) ?? zeilen.find((zeile) => STRASSE.test(zeile));

  if (adresse) {
    /*
     * Getrennt wird am Satzzeichen - auch, wenn es am Namen klebt:
     * "Kauf land- Lohmener Strasse 13" (quer liegender Bon, 26.11.2026).
     * Ein Bindestrich IM Namen ("Rewe-Markt") hat keinen Abstand und bleibt.
     */
    const teile = adresse.split(/\s*[-–—|]\s+|\s+[-–—|]\s*|\s*,\s+/);
    const kopf = (teile[0] ?? '').trim();

    if (teile.length > 1 && kopf.length >= 3 && !STRASSE.test(kopf) && /[A-Za-zÄÖÜäöüß]{3}/.test(kopf)) {
      /* "Kaufland - Lohmener Strasse 13" - davor steht der Name. */
      nimm('absender', heilerName(kopf, adresse), 'muster', adresse);
    } else if (NUR_STRASSE.test(adresse)) {
      /*
       * Eine reine Strassenzeile - der Name steht darueber. Am Strassenwort
       * zu trennen waere falsch: Aus "Musterstrasse 1" wuerde "Muster".
       *
       * Die Zeile darueber muss nach einem Namen aussehen: kein Doppelpunkt
       * und kaum Ziffern. Bei MAEC GEIZ steht dort "Belegnummer : 1023...",
       * und der Name kommt erst DARUNTER, nach Ort und Telefon:
       *
       *     Belegnummer : 1023480000161440604
       *     Dohnal sche Str. 68
       *     01796 Pirna
       *     Tel.: 03501 - 47 02 05 5
       *     MÄC GEIZ
       *
       * Bis 5.6.0 blieb dann die Strassenzeile selbst stehen (gemeldet von
       * CHOOZY am 28.11.2026). Jetzt wird zuerst darueber, dann bis zu drei
       * Zeilen darunter gesucht. Erst wenn auch dort nichts nach Namen
       * aussieht, bleibt die Strasse - sie zeigt wenigstens, wo der Laden
       * ist, und ein Mensch bestaetigt sie ohnehin.
       */
      const stelle = zeilen.indexOf(adresse);

      /*
       * Ein Fenster um die Strasse: bis zu vier Zeilen darueber, bis zu drei
       * darunter - darunter nur, bis die erste Preiszeile kommt.
       *
       * Gemessen an zwei Bons (28.11.2026): Bei MAEC GEIZ steht der Name drei
       * Zeilen UNTER der Strasse, darueber nur die Handelsgesellschaft. Beim
       * Shell-Tankbeleg steht er vier Zeilen DARUEBER, darunter der Betreiber
       * "DP-Tank GmbH". Beide Male ist der Ladenname der, der in
       * Grossbuchstaben gedruckt ist. Eine solche Zeile hat deshalb Vorrang,
       * dann die naechste darueber, dann die naechste darunter.
       */
      /*
       * EIN GERAHMTER NAME: "*X* PENNY-MARKT GMBH K**" (Penny, CHOOZY,
       * 18.12.2026). Der Bon druckt den Namen in einem Rahmen, die Erkennung
       * macht daraus Sterne mit einem verlesenen Zeichen dazwischen. Mit dem
       * Stern vorn galt die Zeile als Posten, und der Artikel "HOHES C" drei
       * Zeilen darueber wurde zum Absender. Nur Sterne an BEIDEN Enden sind
       * ein Rahmen - "*000005 Diesel" bleibt ein Posten.
       */
      const ohneRahmen = (zeile: string | undefined) =>
        zeile && /^\*/.test(zeile) && /\*$/.test(zeile)
          ? zeile.replace(/^\*+[^\s*]{0,2}\*+\s*/, '').replace(/\s*[^\s*]{0,2}\*+$/, '').trim()
          : zeile;
      const darueber = [1, 2, 3, 4].map((abstand) => ohneRahmen(zeilen[stelle - abstand])).filter(nameArtig);
      const darunter: string[] = [];
      for (const roheZeile of zeilen.slice(stelle + 1, stelle + 4)) {
        if (/\d,\d{2}\b/.test(roheZeile)) break;
        const zeile = ohneRahmen(roheZeile);
        if (nameArtig(zeile)) darunter.push(zeile);
      }
      const versal = (zeile: string) => {
        const buchstaben = zeile.match(/[A-Za-zÄÖÜäöüß]/g) ?? [];
        const gross = zeile.match(/[A-ZÄÖÜ]/g) ?? [];
        /*
         * ABER KEIN ARTIKEL. Artikel stehen auf dem Bon ebenfalls in
         * Grossbuchstaben, nur abgekuerzt: "HALLOREN 0'S VANI.",
         * "HERZ .BRATK.Z.SP." (Diska, CHOOZY, 28.11.2026 - die Erkennung
         * sortierte den Artikelblock direkt ueber die Anschrift). Ein
         * Ladenname kuerzt nicht mit Punkt ab.
         */
        const abgekuerzt = /[A-Za-zÄÖÜ]\.(?:\s|$|[A-Za-zÄÖÜ])/.test(zeile);
        return buchstaben.length >= 3 && gross.length / buchstaben.length >= 0.8 && !abgekuerzt;
      };
      /*
       * Reihenfolge (seit 5.7.4): Grossbuchstaben DARUEBER, dann die Zeile
       * UNMITTELBAR darueber, dann Grossbuchstaben darunter, dann die
       * naechste darueber oder darunter. Die Erkennung sortiert Bloecke
       * beliebig; unter der Anschrift landete bei Diska "PFAND".
       */
      const direkt = ohneRahmen(zeilen[stelle - 1]);
      const name =
        darueber.find(versal) ??
        (nameArtig(direkt) ? direkt : undefined) ??
        darunter.find(versal) ??
        darueber[0] ??
        darunter[0];

      if (name) {
        // Der Lesefehler-Anhang faellt weg: "Netto O" wird "Netto".
        const sauber = name.replace(/^(Netto)\s+\S{1,2}$/, '$1');
        nimm('absender', heilerName(sauber, name), 'muster', name);
      } else {
        nimm('absender', heilerName(adresse, adresse), 'muster', adresse);
      }
    } else if (adresse.length <= 90) {
      /*
       * Name und Strasse in einer Zeile, ohne Trennzeichen: "Kauf land
       * Lohmener Strasse 13". Dann die ganze Zeile - haesslich, aber richtig.
       * Die Zeile darueber zu nehmen waere schlimmer: Bei einem quer
       * liegenden Bon stand dort "Preis EUR".
       */
      nimm('absender', heilerName(adresse, adresse), 'muster', adresse);
    }
  }

  /* 4. Die USt-IdNr. steht nackt in einer eigenen Zeile. */
  for (const zeile of zeilen) {
    const treffer = zeile.match(/^([A-Z]{2}\s?\d[\d\s]{6,})$/);
    const blank = treffer?.[1]?.replace(/\s/g, '');
    if (blank && isPlausibleVatId(blank) && blank.startsWith('DE') && deutscheUstIdStimmt(blank)) {
      nimm('ustId', blank, 'geprueft', zeile);
      break;
    }
  }

  return abgeleitet;
}

/** Ein Betrag in deutscher Schreibweise mit Komma: "19,45". */
const komma = (zahl: number) => zahl.toFixed(2).replace('.', ',');

/* -------------------------------------------------------------------------
 * DIE STEUERUEBERSICHT EINES BONS, UND DER ABZUG DAHINTER
 *
 * Gemessen am 24.11.2026 an einem Bon von Diska (bestellt von CHOOZY am
 * 27.11.2026). Unten auf dem Bon steht eine Uebersicht ueber den UMSATZ vor
 * Leergut und Rabatt:
 *
 *     NETTO ... 18,18        MwSt ... 1,27        (zusammen 19,45)
 *     -1,26 -0,24 -1,50      (der Abzug: netto, steuer, brutto)
 *
 * Bezahlt wurden 17,95. Wer die Uebersicht nimmt, bucht 19,45 - einen Betrag,
 * den es nie gab. Bisher blieben Netto und Steuer deshalb STILL leer, und der
 * Betreiber sah zwei Luecken ohne Grund.
 *
 * Jetzt gilt:
 * - Passt die Uebersicht zur Summe, wird sie genommen.
 * - Passt sie nicht, wird EINE Abzugszeile gesucht: drei negative Betraege,
 *   von denen sich der dritte aus den beiden anderen zusammensetzt. Geht
 *   (Netto - Abzug) + (Steuer - Abzug) auf den Cent in der bekannten Summe
 *   auf, werden die Differenzen gebucht - eine Stufe unsicherer als die
 *   Uebersicht, denn gedruckt stehen sie nirgends.
 * - Sonst bleibt beides leer, und ein Hinweis nennt die Zahlen. Aus einer
 *   stillen Luecke wird eine Aussage, die man nachpruefen kann.
 *
 * Die Summe selbst entsteht hier nie. Sie muss schon dastehen, sonst prueft
 * die Rechnung nur sich selbst.
 * ------------------------------------------------------------------------- */

const UEBERSICHT_NETTO = /^(?:netto(?:betrag|summe)?|summe\s+netto)\s*:?$/i;
const UEBERSICHT_STEUER = /^(?:mwst\.?|ust\.?|umsatzsteuer|mehrwertsteuer|steuer)\s*:?$/i;
const NUR_CENTBETRAG = /^\d{1,5},\d{2}\s*(?:€|EUR)?$/i;
const ABZUGSZEILE = /^-(\d{1,4},\d{2})\s+-(\d{1,4},\d{2})\s+-(\d{1,4},\d{2})$/;

/** Hoechster deutscher Satz - mehr Steuer als 19 % auf das Netto gibt es nicht. */
const HOECHSTSATZ = 0.19;

/**
 * Der Betrag zu einer Beschriftung, die allein in ihrer Zeile steht. Die
 * Texterkennung zerreisst "NETTO 18,18" in zwei Zeilen, manchmal mit einem
 * Splitter dazwischen ("NETTO", "4", "18,18"). Hoechstens drei Zeilen weit,
 * und uebersprungen wird nur eine nackte ein- oder zweistellige Zahl.
 */
function betragUnter(zeilen: readonly string[], stelle: number): number | undefined {
  for (let i = stelle + 1; i <= stelle + 3 && i < zeilen.length; i += 1) {
    const zeile = zeilen[i] ?? '';
    if (/^\d{1,2}$/.test(zeile)) continue;
    return NUR_CENTBETRAG.test(zeile) ? betragAus(zeile) : undefined;
  }
  return undefined;
}

/** Der eine Wert einer zerrissenen Beschriftung - oder nichts, wenn es mehrere gibt. */
/** Nennen mehrere Beschriftungen verschiedene Werte? */
function widerspruch(zeilen: readonly string[], beschriftung: RegExp): boolean {
  const werte = new Set<number>();
  zeilen.forEach((zeile, stelle) => {
    if (!beschriftung.test(zeile)) return;
    const wert = betragUnter(zeilen, stelle);
    if (wert !== undefined && wert > 0) werte.add(wert);
  });
  return werte.size > 1;
}

function zerrissen(zeilen: readonly string[], beschriftung: RegExp): { wert: number; zeile: string } | undefined {
  const werte = new Map<number, string>();
  zeilen.forEach((zeile, stelle) => {
    if (!beschriftung.test(zeile)) return;
    const wert = betragUnter(zeilen, stelle);
    if (wert !== undefined && wert > 0) werte.set(wert, `${zeile} ${komma(wert)}`);
  });
  const [einziger] = [...werte];
  if (werte.size !== 1 || !einziger) return undefined;
  return { wert: einziger[0], zeile: einziger[1] };
}

/**
 * Die Steuerübersicht eines Bons gegen die Summe halten. Gibt zurueck, ob
 * Netto und Steuer aus der Summe VERRECHNET wurden - dann darf die Rechenprobe
 * in 'liesBeleg' sie nicht noch einmal bestaetigen.
 */
function bonUebersicht(
  zeilen: readonly string[],
  funde: Belegfund[],
  nimm: (feld: Belegfeld, wert: string, sicherheit: Sicherheit, beleg: string) => void,
  hinweise: string[],
): boolean {
  const fund = (feld: Belegfeld) => funde.find((eintrag) => eintrag.feld === feld);
  const bruttoFund = fund('brutto');
  if (!bruttoFund) return false;
  const brutto = Number(bruttoFund.wert);

  /* Die Uebersicht: in einer Zeile gelesen, oder zerrissen. */
  const nettoFund = fund('netto');
  const steuerFund = fund('steuer');
  let x: { wert: number; zeile: string } | undefined;
  let y: { wert: number; zeile: string } | undefined;

  if (nettoFund && steuerFund) {
    x = { wert: Number(nettoFund.wert), zeile: nettoFund.beleg };
    y = { wert: Number(steuerFund.wert), zeile: steuerFund.beleg };
  } else if (!nettoFund && !steuerFund) {
    x = zerrissen(zeilen, UEBERSICHT_NETTO);
    y = zerrissen(zeilen, UEBERSICHT_STEUER);
  }
  if ((!x || !y) && !nettoFund && !steuerFund) {
    /*
     * Ohne Beschriftung nur, wenn die Beschriftungen nichts WIDERSPRUECHLICHES
     * sagen. Nennen zwei "MwSt" verschiedene Werte, bleibt es leer.
     */
    if (widerspruch(zeilen, UEBERSICHT_NETTO) || widerspruch(zeilen, UEBERSICHT_STEUER)) return false;
    return ohneBeschriftung(zeilen, brutto, nimm, hinweise, x?.wert, y?.wert);
  }
  if (!x || !y) return false;

  const umsatz = round(x.wert + y.wert);

  /* Sie passt: Dann gilt sie, wie gelesen. */
  if (Math.abs(umsatz - brutto) <= 0.01) {
    nimm('netto', x.wert.toFixed(2), 'muster', x.zeile);
    nimm('steuer', y.wert.toFixed(2), 'muster', y.zeile);
    return false;
  }

  /* Sie passt nicht: Was in einer Zeile gelesen wurde, kommt wieder heraus. */
  for (const feld of ['netto', 'steuer'] as const) {
    const stelle = funde.findIndex((eintrag) => eintrag.feld === feld);
    if (stelle !== -1) funde.splice(stelle, 1);
  }

  /* Die Abzugszeile - genau eine muss aufgehen. */
  const loesungen: Array<{ netto: number; steuer: number; zeile: string }> = [];
  for (const zeile of zeilen) {
    const treffer = zeile.match(ABZUGSZEILE);
    if (!treffer) continue;
    const [p = 0, q = 0, c = 0] = treffer.slice(1).map((stueck) => betragAus(stueck) ?? 0);
    if (Math.abs(round(p + q) - c) > 0.01) continue;

    /* Welche der beiden die Steuer ist, sagt der Hoechstsatz. */
    for (const [a, b] of [[p, q], [q, p]] as const) {
      const netto = round(x.wert - a);
      const steuer = round(y.wert - b);
      if (b > a * HOECHSTSATZ + 0.01 || netto <= 0 || steuer < 0) continue;
      if (steuer > netto * HOECHSTSATZ + 0.01) continue;
      if (Math.abs(round(netto + steuer) - brutto) > 0.01) continue;
      loesungen.push({ netto, steuer, zeile });
    }
  }

  if (loesungen.length === 1) {
    const [loesung] = loesungen;
    if (!loesung) return false;
    const beleg = `${x.zeile} | ${y.zeile} | ${loesung.zeile}`;
    nimm('netto', loesung.netto.toFixed(2), 'geraten', beleg);
    nimm('steuer', loesung.steuer.toFixed(2), 'geraten', beleg);
    hinweise.push(
      `Netto und Steuer sind verrechnet: Die Steuerübersicht (${komma(x.wert)} + ${komma(y.wert)} = ${komma(umsatz)})`
      + ` abzüglich ${loesung.zeile} ergibt die bezahlte Summe ${komma(brutto)}.`,
    );
    return true;
  }

  hinweise.push(
    `Steuerübersicht passt nicht zur Summe: ${komma(x.wert)} + ${komma(y.wert)} = ${komma(umsatz)}, bezahlt ${komma(brutto)}.`
    + (loesungen.length > 1
      ? ' Mehrere Abzugszeilen kämen in Frage, deshalb bleiben Netto und Steuer leer.'
      : ' Netto und Steuer bleiben leer.'),
  );
  return false;
}

/**
 * Uebersicht und Abzug OHNE Beschriftung - wenn die Erkennung die Woerter
 * "NETTO" und "MwSt" von ihren Zahlen getrennt hat.
 *
 * Gemessen am 28.11.2026 an einem Diska-Bon mit angeklebtem Kartenbeleg
 * (Rohtext von CHOOZY): "UMSATZ / 19,45 / -0,24-1,50 / MwSt / 1,27" und
 * "18,18 / -1,26 / NETTO" - die Beschriftung steht hinter den Zahlen.
 * Bezahlt wurden 17,95.
 *
 * Gesucht wird nur mit Arithmetik, und alles muss zugleich aufgehen:
 *
 *   - Netto n und Steuer s stehen im Text, ihre Summe u ebenfalls
 *     (18,18 + 1,27 = 19,45), und s ist hoechstens 19 % von n.
 *   - Drei Abzuege stehen im Text, negativ: a + b = c (1,26 + 0,24 = 1,50).
 *   - (n - a) + (s - b) ergibt das Bezahlte auf den Cent (16,92 + 1,03).
 *
 * Genau EINE Loesung, sonst nichts. Netto und Steuer gelten als 'geraten':
 * gedruckt stehen sie so nirgends.
 *
 * Die 19,45 werden dabei nie zum Betrag: Der Betrag ist schon das Bezahlte.
 * Eine Steuerprobe auf den Umsatz waere rechnerisch richtig und als Buchung
 * falsch - genau davor warnte CHOOZY.
 */
function ohneBeschriftung(
  zeilen: readonly string[],
  brutto: number,
  nimm: (feld: Belegfeld, wert: string, sicherheit: Sicherheit, beleg: string) => void,
  hinweise: string[],
  nettoGelesen?: number,
  steuerGelesen?: number,
): boolean {
  const positiv = new Set<number>();
  const negativ = new Set<number>();
  for (const zeile of zeilen) {
    for (const treffer of zeile.matchAll(/(-?)(\d{1,5},\d{2})(?!\d)/g)) {
      const zahl = betragAus(treffer[2] ?? '');
      if (zahl === undefined || zahl <= 0) continue;
      (treffer[1] ? negativ : positiv).add(zahl);
    }
  }

  const loesungen: Array<{ netto: number; steuer: number; n: number; s: number; a: number; b: number }> = [];
  for (const n of positiv) {
    for (const s of positiv) {
      if (s >= n || s > n * HOECHSTSATZ + 0.01) continue;
      // Was eine Beschriftung eindeutig nennt, muss passen ("MwSt / 1,27").
      if (nettoGelesen !== undefined && n !== nettoGelesen) continue;
      if (steuerGelesen !== undefined && s !== steuerGelesen) continue;
      const u = round(n + s);
      if (!positiv.has(u) || Math.abs(u - brutto) <= 0.01) continue;

      for (const a of negativ) {
        for (const b of negativ) {
          if (a === b || !negativ.has(round(a + b))) continue;
          // Der Steuerabzug ist hoechstens 19 % des Nettoabzugs.
          if (b > a * HOECHSTSATZ + 0.01) continue;
          const netto = round(n - a);
          const steuer = round(s - b);
          if (netto <= 0 || steuer < 0 || steuer > netto * HOECHSTSATZ + 0.01) continue;
          if (Math.abs(round(netto + steuer) - brutto) > 0.01) continue;
          loesungen.push({ netto, steuer, n, s, a, b });
        }
      }
    }
  }

  const verschieden = new Set(loesungen.map((l) => `${l.netto}|${l.steuer}`));
  if (verschieden.size !== 1) return false;
  const [l] = loesungen;
  if (!l) return false;

  const beleg = `${komma(l.n)} + ${komma(l.s)}, Abzug -${komma(l.a)} -${komma(l.b)}`;
  nimm('netto', l.netto.toFixed(2), 'geraten', beleg);
  nimm('steuer', l.steuer.toFixed(2), 'geraten', beleg);
  hinweise.push(
    `Netto und Steuer sind verrechnet: Umsatz ${komma(l.n)} + ${komma(l.s)} = ${komma(round(l.n + l.s))},`
    + ` abzüglich ${komma(l.a)} und ${komma(l.b)} ergibt die bezahlte Summe ${komma(brutto)}.`,
  );
  return true;
}

/** Liest einen Beleg aus dem erkannten Text. */
export function liesBeleg(text: string, heute?: IsoDate, lesart: Beleglesart = {}): Belegbefund {
  const befund = liesBelegtext(text, heute);
  const roh = lesart.code?.trim();
  if (!roh) return befund;
  return mitKassencode(befund, text, roh);
}

/** Herkunftsangabe fuer alles, was aus dem Code stammt - beide Apps zeigen 'beleg' an. */
const AUS_DEM_CODE = 'QR-Code der Kasse';

/**
 * DER QR-CODE DER KASSE (5.10.0, abgestimmt mit CHOOZY, 29.11.2026).
 *
 * Seine Zahlen hat die Kasse signiert, die im Bild hat eine Texterkennung
 * geraten. Deshalb gewinnen Brutto, Netto, Steuer und Datum aus dem Code,
 * mit Sicherheit 'geprueft' und der Herkunft "QR-Code der Kasse" - eine
 * eigene Stufe bekaeme keine App angezeigt. Nachgerechnet wird der Code
 * nicht.
 *
 * Die Vorgangsnummer der Sicherheitseinrichtung nur, wenn keine gedruckte
 * Nummer gefunden wurde: Auf dem Papier, das die Kanzlei sieht, steht die
 * Bonnummer, und das ist eine andere Zahl. Der Absender kommt aus dem Text,
 * im Code steht keiner.
 *
 * Widerspricht der Text dem Code, steht es in 'hinweise' - so ein Hinweis
 * hat am 28.11. einen Bon mit 4,34 statt 39,12 aus den Buechern gehalten.
 */
function mitKassencode(befund: Belegbefund, text: string, roh: string): Belegbefund {
  const bon = liesKassenbonCode(roh);
  if (!bon) {
    return {
      ...befund,
      hinweise: [...befund.hinweise, 'Der mitgelesene QR-Code ist kein Kassen-Code nach Paragraf 146a AO - übergangen.'],
    };
  }

  const gedruckt = befund.vorschlag.brutto;
  const werte: Array<[Belegfeld, string]> = [
    ['brutto', bon.brutto.toFixed(2)],
    ['netto', bon.netto.toFixed(2)],
    ['steuer', bon.steuer.toFixed(2)],
    ...(bon.datum ? ([['datum', bon.datum]] as Array<[Belegfeld, string]>) : []),
    ...(!befund.vorschlag.nummer && bon.vorgang ? ([['nummer', bon.vorgang]] as Array<[Belegfeld, string]>) : []),
  ];
  const ersetzt = new Set(werte.map(([feld]) => feld));
  const funde: Belegfund[] = [
    ...befund.funde.filter((fund) => !ersetzt.has(fund.feld)),
    ...werte.map(([feld, wert]): Belegfund => ({ feld, wert, sicherheit: 'geprueft', beleg: AUS_DEM_CODE })),
  ];

  // Was der Text vermisste, liefert jetzt der Code - der Hinweis waere falsch.
  const ueberholt = [
    /^Kein Rechnungsbetrag gefunden/,
    ...(bon.datum ? [/^Kein Rechnungsdatum gefunden/] : []),
    ...(ersetzt.has('nummer') ? [/^Keine Rechnungsnummer gefunden/] : []),
  ];
  const hinweise = befund.hinweise.filter((hinweis) => !ueberholt.some((muster) => muster.test(hinweis)));
  if (gedruckt !== undefined && Math.abs(gedruckt - bon.brutto) > 0.01) {
    hinweise.push(
      `Im Text stand ${gedruckt.toFixed(2).replace('.', ',')}, der QR-Code der Kasse nennt ${bon.brutto.toFixed(2).replace('.', ',')} - übernommen ist der Code. Bitte gegen den Bon prüfen.`,
    );
  }
  hinweise.push(...bon.hinweise);

  return {
    ...befund,
    funde,
    hinweise,
    vorschlag: {
      ...befund.vorschlag,
      brutto: bon.brutto,
      netto: bon.netto,
      steuer: bon.steuer,
      ...(bon.datum ? { datum: bon.datum } : {}),
      ...(ersetzt.has('nummer') ? { nummer: bon.vorgang } : {}),
    },
    text: `${text.trim()}

${AUS_DEM_CODE}:
${roh}`,
  };
}

function liesBelegtext(text: string, heute?: IsoDate): Belegbefund {
  /*
   * NUL-ZEICHEN aus dem PDF: Wo die Schrift einen Gedankenstrich, Bindestrich
   * oder Doppelpunkt nicht abbildet, liefert liesPdfText \u0000 -
   * "UIKRIELF\u00000001" (Anthropic, CHOOZY, 17.12.2026). Zwischen zwei
   * Zeichen eines Wortes ist es ein Bindestrich, sonst ein Leerzeichen.
   */
  const roheZeilen = text
    .replace(/([A-Za-z0-9])\u0000+(?=[A-Za-z0-9])/g, '$1-')
    .replace(/\u0000/g, ' ')
    .split(/\r?\n/)
    .map((zeile) => zeile.replace(/\s+/g, ' ').trim())
    .filter((zeile) => zeile.length > 0);

  /*
   * DIE SCHREIBWEISE JE BELEG, nicht je Zahl. Manche Kasse schreibt Betraege
   * mit Punkt: "9.52", "1.79", "0.48" (Wreesmann, 28.11.2026, kein einziges
   * Komma auf dem ganzen Bon). Alle Regeln suchen Betraege am Komma und
   * fanden deshalb nichts.
   *
   * Entschieden wird per MEHRHEIT: mindestens drei Betraege mit Punkt und
   * viermal so viele wie mit Komma. Bis 5.7.0 hiess es "kein einziges
   * Komma" - beim zweiten Foto desselben Bons las die Erkennung ein "1.79"
   * als "1,79", und schon galt wieder das Komma (14 zu 1, CHOOZY,
   * 28.11.2026). Ein Datum wie "13.11.2026" bleibt, weil hinter "13.11" ein
   * weiterer Punkt steht.
   */
  const PUNKTBETRAG = /(^|[^\d.])(\d{1,5})\.(\d{2})(?![\d.])/g;
  /*
   * "0, 78": ein Leerzeichen hinter dem Komma (Netto Marken-Discount,
   * CHOOZY, 28.11.2026). Zusammengezogen, wenn genau zwei Ziffern folgen.
   */
  const gefasst = roheZeilen.map((zeile) =>
    zeile
      .replace(/(\d), (\d{2})(?![\d,])/g, '$1,$2')
      /*
       * Dasselbe mit Punkt, "13. 02" (toom, CHOOZY, 18.12.2026) - aber nur,
       * wenn die Zahl allein in der Zeile steht. "16. 10.26" ist ein Datum,
       * und mitten im Satz koennte "Nr. 3. 12 Stueck" stehen.
       */
      .replace(/^(\d{1,5})\. (\d{2})(\s*(?:€|EUR))?$/i, '$1.$2$3'),
  );
  const mitKomma = gefasst.reduce((anzahl, zeile) => anzahl + (zeile.match(/\d,\d{2}(?!\d)/g)?.length ?? 0), 0);
  const mitPunkt = gefasst.reduce((anzahl, zeile) => anzahl + (zeile.match(PUNKTBETRAG)?.length ?? 0), 0);
  /*
   * Und umgekehrt: Steht das Komma als Dezimalzeichen fest, ist ein Punkt
   * mit GENAU zwei Nachkommastellen ein Lesefehler ("39,12" und "39.12" auf
   * demselben Netto-Bon). Tausender ("1.234,56") und Daten bleiben, weil
   * dort mehr Ziffern oder ein weiterer Punkt folgen.
   */
  const punktIstDezimal = (mitPunkt >= 3 && mitPunkt >= 4 * mitKomma) || mitKomma > 0;
  const zeilen = punktIstDezimal
    ? gefasst.map((zeile) =>
        zeile.replace(PUNKTBETRAG, (treffer, vor: string, ganz: string, cent: string, stelle: number) =>
          /*
           * Kein Datumsteil: "16. 10.26" - davor steht schon "Ziffer Punkt"
           * (Kaufland, 26.11.2026). Ohne Lookbehind, wegen Hermes.
           */
          /\d\.\s?$/.test(zeile.slice(0, stelle + vor.length)) ? treffer : `${vor}${ganz},${cent}`,
        ),
      )
    : gefasst;

  const funde: Belegfund[] = [];
  const hinweise: string[] = [];
  const nimm = (feld: Belegfeld, wert: string, sicherheit: Sicherheit, beleg: string) => {
    if (funde.some((fund) => fund.feld === feld)) return;
    funde.push({ feld, wert, sicherheit, beleg });
  };

  /*
   * Der Bon zuerst: 'nimm' behaelt den ersten Fund, und was der Bondurchgang
   * liest, schlaegt auf einem Bon alles, was die Rechnungsheuristik darunter
   * findet. Auf einer Rechnung laeuft er gar nicht erst an.
   */
  /*
   * EINE SPENDENQUITTUNG (29.11.2026, Wunsch des Betreibers): Betrag hinter
   * "Betrag der Zuwendung", Datum hinter "Tag der Zuwendung", der Verein
   * hinter "Aussteller". Im amtlichen Muster stehen die Werte UNTER ihren
   * Beschriftungen - gesucht wird bis vier Zeilen tiefer.
   */
  const spende = istZuwendungsbestaetigung(zeilen.join('\n'));
  if (spende) {
    const nach = (beschriftung: RegExp, muster: RegExp) => {
      const stelle = zeilen.findIndex((zeile) => beschriftung.test(zeile));
      if (stelle === -1) return undefined;
      for (const zeile of zeilen.slice(stelle, stelle + 5)) {
        const treffer = zeile.replace(beschriftung, ' ').match(muster);
        if (treffer) return { wert: treffer[1] ?? treffer[0], zeile };
      }
      return undefined;
    };
    /*
     * Seit 5.9.1 auch ohne Nachkommastellen (CHOOZY, 29.11.2026: "50
     * fuenfzig"): Man spendet 50, nicht 50,00. Die Regel "eine ganze Zahl ist
     * nie ein Rechnungsbetrag" schuetzt vor Steuernummern in irgendeiner
     * Zeile - hier steht die Zahl unter der einzigen Beschriftung, die einen
     * Betrag meint. Allein stehen muss sie trotzdem, ein Datum zaehlt nicht.
     */
    const betrag = nach(/betrag der zuwendung/i, /(?:^|\s)(\d{1,3}(?:\.\d{3})*(?:,\d{2})?)(?![\d.,/%])/);
    const summe = betrag ? betragAus(betrag.wert) : undefined;
    if (betrag && summe !== undefined && summe > 0) nimm('brutto', summe.toFixed(2), 'muster', betrag.zeile);
    const tag = nach(/tag der zuwendung/i, /\d{1,2}\.\s?\d{1,2}\.\s?\d{2,4}/);
    const iso = tag ? datumAus(tag.wert) : undefined;
    if (tag && iso) nimm('datum', iso, 'muster', tag.zeile);
    const stelle = zeilen.findIndex((zeile) => /aussteller/i.test(zeile));
    const verein =
      stelle === -1
        ? undefined
        : zeilen
            .slice(stelle + 1, stelle + 4)
            .find((zeile) => /[A-Za-zÄÖÜäöüß]{3}/.test(zeile) && !/^\s*\d/.test(zeile) && !/[(:]/.test(zeile));
    if (verein) nimm('absender', verein.trim(), 'muster', verein);
  }

  const istBon = !spende && istKassenbon(zeilen);
  const bonAbgeleitet = istBon ? liesKassenbon(zeilen, nimm, hinweise) : false;

  /*
   * DAS RECHNUNGSDATUM ZUERST. Eine Rechnung von WIRmachenDRUCK nannte das
   * Bestelldatum vor dem Rechnungsdatum, und das erste Datum gewann (Jarvis,
   * 28.11.2026). Bestell-, Liefer- und Leistungsdatum sind nie das Datum des
   * Belegs.
   */
  for (const zeile of zeilen) {
    if (
      (/(?:rechnungs|beleg|ausstellungs)datum/i.test(zeile) || ERSTELLTZEILE.test(zeile)) &&
      !FAELLIGZEILE.test(zeile)
    ) {
      const datum = datumAus(zeile);
      if (datum) nimm('datum', datum, 'muster', zeile);
    }
  }

  for (const zeile of zeilen) {
    /*
     * Die Nummer muss eine Ziffer tragen: "Bei Zahlung bitte Rechnungsnummer
     * angeben:" ergab sonst die Nummer "angeben" (WIRmachenDRUCK).
     */
    const nummer = zeile.match(RECHNUNGSNUMMER);
    if (nummer?.[1] && /\d/.test(nummer[1])) nimm('nummer', nummer[1].replace(/[.,;]$/, ''), 'muster', zeile);
    const kopf = zeile.match(RECHNUNGSKOPF)?.[1];
    // Eine Ziffer muss drin sein, ein Datum ist es nicht ("Rechnung 24.10.2026").
    if (kopf && /\d/.test(kopf) && !datumAus(kopf)) nimm('nummer', kopf.replace(/[.,;]$/, ''), 'muster', zeile);

    if (FAELLIGZEILE.test(zeile)) {
      const datum = datumAus(zeile);
      if (datum) nimm('faellig', datum, 'muster', zeile);
    }

    if (DATUMSZEILE.test(zeile) && !FAELLIGZEILE.test(zeile) && !/(?:bestell|liefer|leistungs|auftrags)datum/i.test(zeile)) {
      const datum = datumAus(zeile);
      if (datum) nimm('datum', datum, 'muster', zeile);
    }

    // "Rechnungsbetrag netto: 12,87" ist kein Brutto (WIRmachenDRUCK).
    /*
     * EIN BETRAG HAT CENT. "USt. -ID: DE 291493807" wurde zur Steuer von
     * 291.493.807 EUR (Netto Pirna, CHOOZY, 29.11.2026) - die Ausnahme fuer
     * die USt-IdNr. kannte den Punkt in "USt." nicht. Brutto, Netto und
     * Steuer verlangen deshalb zwei Nachkommastellen am Zeilenende.
     */
    const mitCent = /\d[.,]\d{2}(?!\d)[^0-9]*$/.test(zeile);

    const vorSteuer = VOR_STEUER.test(zeile);
    if (BRUTTOZEILE.test(zeile) && !KEINE_ZAHL.test(zeile) && !/\bnetto\b/i.test(zeile) && !vorSteuer && mitCent) {
      const betrag = betragAmZeilenende(zeile);
      if (betrag !== undefined) nimm('brutto', betrag.toFixed(2), 'muster', zeile);
    }

    if ((NETTOZEILE.test(zeile) || vorSteuer) && !KEINE_ZAHL.test(zeile) && mitCent) {
      const betrag = betragAmZeilenende(zeile);
      if (betrag !== undefined) nimm('netto', betrag.toFixed(2), 'muster', zeile);
    }

    if (STEUERZEILE.test(zeile) && !KEINE_ZAHL.test(zeile) && !/ust\.?[\s-]*id/i.test(zeile) && mitCent) {
      const betrag = betragAmZeilenende(zeile);
      if (betrag !== undefined) nimm('steuer', betrag.toFixed(2), 'muster', zeile);
    }

    /*
     * Die IBAN steht auf Rechnungen fast immer in Vierergruppen - "DE02 1005
     * 0000 0054 5404 02". Wortweise zu suchen fand sie deshalb nie; gesucht
     * wird in der ganzen Zeile, Leerzeichen eingeschlossen.
     */
    const iban = zeile.match(/\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{2,4}){2,8}\b/i);
    if (iban?.[0]) {
      const blank = iban[0].replace(/\s/g, '').toUpperCase();
      if (isPlausibleIban(blank) && IBAN_LAENGE[blank.slice(0, 2)] === blank.length) nimm('iban', blank, 'geprueft', zeile);
    }

    // Irische Nummern enden auf Buchstaben: "IE4276970QH" (Anthropic, 17.12.2026).
    const ustId = zeile.match(/\b([A-Z]{2}\s?\d[\d\s]{6,}[A-Z]{0,2})\b/);
    if (ustId?.[1] && /ust|vat|umsatzsteuer/i.test(zeile)) {
      const blank = ustId[1].replace(/\s/g, '');
      if (isPlausibleVatId(blank)) nimm('ustId', blank, 'muster', zeile);
    }

    const steuernummer = zeile.match(/steuer(?:nummer|\s?-?nr\.?)\s*[:.]?\s*([\d/\s]{8,})/i);
    if (steuernummer?.[1]) nimm('steuernummer', steuernummer[1].trim(), 'muster', zeile);
  }

  // Die Waehrung steht selten bei sich selbst - gesucht wird im ganzen Text.
  for (const [muster, code] of WAEHRUNGEN) {
    if (muster.test(text)) {
      nimm('waehrung', code, 'muster', zeilen.find((zeile) => muster.test(zeile)) ?? '');
      break;
    }
  }

  /*
   * Der Absender: die oberste Zeile, die nach einem Namen aussieht. Das ist
   * schwach, und es steht auch so da - "geraten". Auf fast jeder Rechnung
   * steht der Briefkopf oben, aber eben nicht auf jeder.
   */
  /*
   * DIE RUECKSENDEZEILE einer DIN-Anschrift: "Max Muster, Musterweg 63,
   * 01833 Musterdorf" - eine Zeile mit Kommas, Strasse und Postleitzahl, oben
   * ueber dem Anschriftenfeld. Sie nennt den Rechnungssteller; die Zeilen
   * darunter sind der EMPFAENGER. Abfotografierte A4-Rechnung, CHOOZY,
   * 28.11.2026: Vorher wurde die Anrede "Herr" zum Absender.
   */
  const ruecksendung = zeilen
    .slice(0, 6)
    // Auch mit senkrechtem Strich: "WIRmachenDRUCK GmbH | Illerstrasse 15 | 71522 Backnang".
    .map((zeile) => zeile.match(/^([^,|]{3,60})\s*[,|]\s*([^,|]+)\s*[,|]\s*\d{5}\s+\S/))
    .find(
      (treffer) =>
        treffer &&
        /(?:stra(?:ß|ss)e|str\.|weg|platz|allee|ring|gasse|damm|chaussee)\s*\d/i.test(treffer[2] ?? '') &&
        !STRASSE.test(treffer[1] ?? ''),
    );
  if (ruecksendung?.[1]) nimm('absender', ruecksendung[1].trim(), 'muster', ruecksendung[0]);

  /*
   * ZWEI SPALTEN NEBENEINANDER: "An Von", darunter Empfaenger und Absender in
   * EINER Zeile zusammengeklebt (Handwerkerrechnung, CHOOZY, 30.11.2026). Was
   * unter so einer Kopfzeile steht, ist kein Name, sondern zwei. Gesucht wird
   * nur darueber - und lieber kein Absender als ein falscher.
   */
  const spaltenkopf = zeilen.findIndex((zeile) =>
    /^(?:an|von|absender|empf(?:ä|ae)nger)\s*:?\s+(?:an|von|absender|empf(?:ä|ae)nger)\s*:?$/i.test(zeile),
  );
  const name = zeilen
    .slice(0, spaltenkopf >= 0 ? Math.min(spaltenkopf, 8) : 8)
    /*
     * ZWEI SPALTEN IN EINER ZEILE, englisch: "Anthropic, PBC @anthropic Bill
     * to" (CHOOZY, 17.12.2026). Abgeschnitten werden der Kopf der rechten
     * Spalte und ein Kuerzel mit @ (auch dem breiten aus dem PDF).
     */
    .map((zeile) =>
      zeile
        .replace(/\s+(?:bill(?:ed)?|ship(?:ped)?|sold|invoice)\s+to\s*:?$/i, '')
        .replace(/\s*[@＠][\w.-]+(?=\s|$)/g, '')
        .trim(),
    )
    .find(
      (zeile) =>
        // Eine Anrede ist kein Absender.
        !/^(?:herrn?|frau|firma|familie|an|z\.\s?hd\.?)$/i.test(zeile) &&
        zeile.length >= 3 &&
        zeile.length <= 60 &&
        /[A-Za-zÄÖÜäöüß]{3}/.test(zeile) &&
        !/rechnung|invoice|datum|seite|kunde|beleg/i.test(zeile) &&
        // "VAT Registration EU VAT IE4276970QH" - eine Kennung, kein Name.
        !/\bvat\b|registration|ust-?\s?id/i.test(zeile) &&
        // Ein Tabellenkopf ist kein Name: "Steuer % Brutto" (CHOOZY, 03.12.2026).
        // Nur das Prozentzeichen: "Netto" ist auch ein Ladenname.
        !/%/.test(zeile) &&
        // Menge oder Groesse: "Paulaner Spezi 20x0,5L", "2X", "87g" - ein Artikel (Netto, 28.11.2026).
        !/\d\s*[x×]\s*\d|\b\d+\s*[x×]\b|\d[\d,.]*\s*(?:l|ml|g|kg|stk)\b/i.test(zeile) &&
        !/^\d/.test(zeile) &&
        /*
         * Kein Datum, kein Betrag, kein "Beschriftung: Wert". Sonst wurde
         * "Zahlungsziel: 07.11.2026" zum Absender (CHOOZY, 30.11.2026).
         */
        !datumAus(zeile) &&
        !/\d[.,]\d{2}(?!\d)/.test(zeile) &&
        !/^[A-Za-zÄÖÜäöüß.\- ]{2,30}\s?:\s*\S/.test(zeile),
    );
  if (name) nimm('absender', name, 'geraten', name);

  const wert = (feld: Belegfeld) => funde.find((fund) => fund.feld === feld)?.wert;

  /*
   * DAS DATUM EINES BONS steht oft ohne das Wort "Datum" daneben.
   *
   * Gemessen am 26.11.2026 an einem Bon von MAEC GEIZ: Das Belegdatum war
   * leer, obwohl es zweimal im Text stand - einmal als Zeitstempel der
   * technischen Sicherheitseinrichtung ("Start: 2026-11-25T12:30:55.000Z")
   * und einmal nackt als "25.11.2026 13:30:55". Beide Male ohne
   * Beschriftung, und darauf wartet die Zeilensuche oben vergeblich.
   *
   * Der Zeitstempel der Sicherheitseinrichtung kommt zuerst: Den hat die
   * Kasse geschrieben, nicht der Setzer des Bons. Er steht in UTC, gefragt
   * ist aber der Kalendertag AM ORT - sonst waere ein Einkauf von 00:30 auf
   * den Vortag datiert.
   */
  if (istBon && !wert('datum')) {
    const stempel = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?/;
    /*
     * Ohne Leerzeichen gelesen: "2026-11- 13T16:39: 10" (Wreesmann,
     * 28.11.2026) - die Erkennung setzt sie mitten in den Zeitstempel.
     */
    const dicht = (zeile: string) => zeile.replace(/\s+/g, '');
    const vonDerKasse = zeilen.find((zeile) => /^start/i.test(zeile) && stempel.test(dicht(zeile)))
      ?? zeilen.find((zeile) => stempel.test(dicht(zeile)));
    const treffer = vonDerKasse ? dicht(vonDerKasse).match(stempel)?.[0] : undefined;
    const wann = treffer ? new Date(treffer) : null;

    if (vonDerKasse && wann && !Number.isNaN(wann.getTime())) {
      const tag = [
        wann.getFullYear(),
        String(wann.getMonth() + 1).padStart(2, '0'),
        String(wann.getDate()).padStart(2, '0'),
      ].join('-') as IsoDate;

      nimm('datum', tag, 'muster', vonDerKasse);
    } else if (zeilen.some((zeile) => /\b\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(zeile))) {
      /*
       * ISO mit Leerzeichen statt "T": "Beg. 2026-07-15 08:38:30" (Netto
       * Pirna, 29.11.2026). Ohne Zeitzone ist es Ortszeit - der Tag steht da.
       */
      const zeile = zeilen.find((z) => /\b\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(z)) ?? '';
      const tag = zeile.match(/\b(\d{4}-\d{2}-\d{2}) \d{2}:\d{2}/)?.[1];
      if (tag) nimm('datum', tag as IsoDate, 'muster', zeile);
    } else {
      /*
       * Sonst eine Zeile, die MIT einem Datum beginnt und eine Uhrzeit
       * dabeihat - "25.11.2026 13:30:55". Die Uhrzeit ist die Bedingung:
       * Ohne sie wuerde auch "Gueltig bis 31.12.2027" durchgehen.
       */
      const MIT_UHR = /\b(\d{1,2}\.\s?\d{1,2}\.\s?\d{2,4})\s+\d{1,2}:\d{2}\b/;
      const mitUhr =
        zeilen.find((zeile) => /^\d{1,2}\.\s?\d{1,2}\.\s?\d{2,4}\s+\d{1,2}:\d{2}/.test(zeile))
        /*
         * Auch mitten in der Zeile - "Beleg-Nr, 9621/015/00002 27.11.2026
         * 15:17" (Tankbeleg, 28.11.2026). Nicht bei Fristen.
         */
        ?? zeilen.find((zeile) => MIT_UHR.test(zeile) && !/bis|g(?:ü|ue)ltig|ablauf|frist/i.test(zeile));
      const nurDatum = mitUhr?.match(MIT_UHR)?.[1];
      const tag = nurDatum ? datumAus(nurDatum) : mitUhr ? datumAus(mitUhr) : undefined;

      if (mitUhr && tag) nimm('datum', tag, 'muster', mitUhr);
    }
  }

  /*
   * EINE ABFOTOGRAFIERTE RECHNUNG (CHOOZY, 28.11.2026): Die Erkennung
   * trennt Beschriftungs- und Wertespalte. "Datum:" steht allein, "30.08.2026"
   * ebenso; "Gesamtbetrag" weit weg von 208,25.
   */
  if (!wert('datum') && zeilen.some((zeile) => /(?:^|\s)datum\s*:?$/i.test(zeile))) {
    const allein = [...new Set(zeilen.filter((zeile) => /^\d{1,2}\.\s?\d{1,2}\.\s?\d{4}$/.test(zeile)))];
    const tag = allein.length === 1 && allein[0] ? datumAus(allein[0]) : undefined;
    if (tag && allein[0]) nimm('datum', tag, 'muster', allein[0]);
  }

  /*
   * DIE ORTSZEILE als letzter Rueckfall: "Pullach, 26.11.2026" - Ort, Komma,
   * Datum, sonst nichts. So steht das Ausstellungsdatum in deutschen
   * Geschaeftsbriefen, ohne Beschriftung (SIXT, CHOOZY, 29.11.2026). Nur
   * wenn sonst kein Datum gefunden wurde und genau eine solche Zeile dasteht.
   */
  if (!wert('datum')) {
    const ortszeilen = [
      ...new Set(zeilen.filter((zeile) => /^[A-ZÄÖÜ][A-Za-zÄÖÜäöüß.\-]+(?: [A-Za-zÄÖÜäöüß.\-]+)?,\s*\d{1,2}\.\s?\d{1,2}\.\s?\d{4}$/.test(zeile))),
    ];
    const tag = ortszeilen.length === 1 && ortszeilen[0] ? datumAus(ortszeilen[0]) : undefined;
    if (tag && ortszeilen[0]) nimm('datum', tag, 'muster', ortszeilen[0]);
  }

  /*
   * DAS LEISTUNGSDATUM als allerletzter Rueckfall. Es ist nicht das
   * Rechnungsdatum, aber bei kleinen Rechnungen meist derselbe Tag - und
   * besser als ein leeres Feld. Deshalb "geraten", der Mensch sieht es.
   */
  if (!wert('datum')) {
    const leistung = zeilen.find((zeile) => /leistungs(?:datum|zeitraum)|lieferdatum/i.test(zeile) && datumAus(zeile));
    const tag = leistung ? datumAus(leistung) : undefined;
    if (leistung && tag) nimm('datum', tag, 'geraten', leistung);
  }

  // Ein Zahlungsziel in Tagen statt eines Datums - "zahlbar innerhalb von 14 Tagen".
  const datum = wert('datum');
  if (!wert('faellig') && datum) {
    const zeile = zeilen.find((z) => ZIELZEILE.test(z));
    const tage = zeile?.match(ZIELZEILE)?.[1];
    if (zeile && tage) {
      nimm('faellig', plusTage(datum as IsoDate, Number(tage)), 'geraten', zeile);
    }
  }

  /* Die USt-IdNr. nackt in einer eigenen Zeile - nur mit gueltiger Pruefziffer. */
  if (!wert('ustId')) {
    for (const zeile of zeilen) {
      const blank = zeile.match(/^([A-Z]{2}\s?\d[\d\s]{6,})$/)?.[1]?.replace(/\s/g, '');
      if (blank && isPlausibleVatId(blank) && blank.startsWith('DE') && deutscheUstIdStimmt(blank)) {
        nimm('ustId', blank, 'geprueft', zeile);
        break;
      }
    }
  }

  /*
   * Die Steuerprobe auch auf einer Rechnung, wenn sonst kein Betrag da ist:
   * 33,25 ist genau 19 % Steuer in 208,25, und 208,25 ist der groesste
   * Betrag. Netto ist dann errechnet - die Rechenprobe unten darf es nicht
   * noch einmal bestaetigen.
   */
  const rechnungsprobe = !istBon && !wert('brutto') ? steuerprobe(zeilen, nimm, hinweise, true) : false;

  const verrechnet = istBon && !bonAbgeleitet ? bonUebersicht(zeilen, funde, nimm, hinweise) : false;

  let brutto = wert('brutto');
  const netto = wert('netto');
  const steuer = wert('steuer');

  /*
   * Die einzige Rechenprobe, die ein Foto zulaesst. Geht sie auf, ist der
   * Betrag kein Muster mehr, sondern bestaetigt - und das ist die Angabe, auf
   * die es ankommt.
   *
   * NICHT beim Bon: Dort sind Netto und Steuer aus dem Brutto zurueckgerechnet,
   * die Probe ginge also immer auf und bestaetigte nur sich selbst.
   */
  if (brutto && netto && steuer && !bonAbgeleitet && !verrechnet && !rechnungsprobe) {
    const summe = round(Number(netto) + Number(steuer));
    const fund = funde.find((f) => f.feld === 'brutto');
    /*
     * DIE GEGENPROBE WAEHLT DEN BETRAG (CHOOZY, 17.12.2026): Geht sie mit
     * dem ersten Betrag nicht auf, steht die Summe aber in einer spaeteren
     * Gesamtzeile, dann war der erste ein Betrag vor der Steuer - etwa ein
     * "Gesamtsumme" ueber "MwSt." und "Zahlbetrag".
     */
    const besser =
      fund && Math.abs(summe - Number(brutto)) > 0.02
        ? zeilen.find((zeile) => {
            if (!BRUTTOZEILE.test(zeile) || VOR_STEUER.test(zeile) || /\bnetto\b/i.test(zeile)) return false;
            const betrag = betragAmZeilenende(zeile);
            return betrag !== undefined && Math.abs(betrag - summe) <= 0.02;
          })
        : undefined;
    if (fund && besser) {
      fund.wert = (betragAmZeilenende(besser) ?? summe).toFixed(2);
      fund.beleg = besser;
      brutto = fund.wert;
    }
    if (fund && Math.abs(summe - Number(brutto)) <= 0.02) {
      fund.sicherheit = 'geprueft';
    } else if (fund) {
      hinweise.push(
        `Netto und Steuer ergeben ${summe.toFixed(2)}, als Rechnungsbetrag wurde ${Number(brutto).toFixed(2)} gelesen.`,
      );
    }
  }

  if (spende) {
    hinweise.push('Als Spendenquittung erkannt: wird als Spende gefuehrt, nicht als Einkauf gebucht.');
  }
  if (!brutto) hinweise.push('Kein Rechnungsbetrag gefunden.');
  // Eine Zuwendungsbestaetigung hat keine Rechnungsnummer - kein Mangel.
  if (!wert('nummer') && !spende) hinweise.push('Keine Rechnungsnummer gefunden.');
  if (!datum) hinweise.push('Kein Rechnungsdatum gefunden.');
  if (!wert('absender')) hinweise.push('Kein Absender gefunden.');

  const faellig = wert('faellig');
  if (faellig && datum && faellig < datum) {
    hinweise.push('Das gelesene Zahlungsziel liegt vor dem Rechnungsdatum.');
  }
  if (heute && datum && datum > heute) {
    hinweise.push('Das gelesene Rechnungsdatum liegt in der Zukunft.');
  }

  const vorschlag: Partial<Belegdaten> = {
    ...(wert('nummer') ? { nummer: wert('nummer') } : {}),
    ...(datum ? { datum: datum as IsoDate } : {}),
    ...(faellig ? { faellig: faellig as IsoDate } : {}),
    ...(wert('absender') ? { absender: wert('absender') } : {}),
    waehrung: wert('waehrung') ?? 'EUR',
    ...(brutto ? { brutto: Number(brutto) } : {}),
    ...(netto ? { netto: Number(netto) } : {}),
    ...(steuer ? { steuer: Number(steuer) } : {}),
    ...(wert('iban') ? { iban: wert('iban') } : {}),
    ...(wert('ustId') ? { ustId: wert('ustId') } : {}),
    ...(wert('steuernummer') ? { steuernummer: wert('steuernummer') } : {}),
  };

  return { funde, hinweise, vorschlag, ...(spende ? { belegart: 'spende' as const } : {}) };
}

/**
 * Reicht das zum Behalten?
 *
 * Nummer, Datum, Absender und Betrag. Weniger ergibt keinen Vorgang, den man
 * spaeter wiederfindet - und einen Beleg ohne Betrag in eine Liste offener
 * Rechnungen zu stellen, waere schlimmer als gar keine Liste.
 */
export function vollstaendig(erfassung: Partial<Belegdaten>): erfassung is Belegdaten {
  return Boolean(
    erfassung.nummer?.trim() &&
      erfassung.datum &&
      erfassung.absender?.trim() &&
      erfassung.waehrung &&
      typeof erfassung.brutto === 'number' &&
      erfassung.brutto > 0,
  );
}
