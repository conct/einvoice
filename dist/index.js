import {
  fromBase64,
  toBase64,
  utf8Decode,
  utf8Encode
} from "./chunk-BJGX7GXP.js";
import {
  AddressSchema,
  AllowanceChargeSchema,
  AttachmentSchema,
  ContactSchema,
  ElectronicAddressSchema,
  InvoiceProfileSchema,
  InvoiceSchema,
  LineSchema,
  PartySchema,
  PaymentSchema,
  VatSchema,
  parseInvoice
} from "./chunk-UZ63KELW.js";
import {
  computeTotals,
  lineNetAmount,
  summarizeTotals
} from "./chunk-74245LUD.js";
import {
  SkontostufeSchema,
  addDays,
  decimal,
  formatAmount,
  formatDate,
  formatQuantity,
  isIsoDate,
  liesZahlungsbedingungen,
  round,
  skontobetrag,
  skontofrist,
  skontosatz,
  skontozeile,
  sum,
  toCiiDate,
  zahlungsbedingungen
} from "./chunk-OBHDUWZ4.js";

// src/model/codes.ts
var INVOICE_TYPE_CODES = {
  /** Handelsrechnung */
  COMMERCIAL_INVOICE: "380",
  /** Gutschrift / Stornorechnung */
  CREDIT_NOTE: "381",
  /** Korrigierte Rechnung */
  CORRECTED_INVOICE: "384",
  /** Selbstfakturierung (Gutschriftverfahren nach §14 Abs. 2 UStG) */
  SELF_BILLED_INVOICE: "389",
  /** Vorausrechnung / Abschlagsrechnung */
  PREPAYMENT_INVOICE: "386"
};
var VAT_CATEGORY = {
  /** Regelsteuersatz / ermaessigter Satz */
  STANDARD: "S",
  /** Nullsatz */
  ZERO: "Z",
  /** Steuerbefreit (z.B. §4 UStG, §19 UStG Kleinunternehmer) */
  EXEMPT: "E",
  /** Reverse Charge (§13b UStG) */
  REVERSE_CHARGE: "AE",
  /** Innergemeinschaftliche Lieferung */
  INTRA_COMMUNITY: "K",
  /** Ausfuhrlieferung ausserhalb EU */
  EXPORT: "G",
  /** Nicht im Anwendungsbereich der Steuer */
  OUT_OF_SCOPE: "O"
};
var ZERO_RATE_CATEGORIES = ["Z", "E", "AE", "K", "G", "O"];
var PAYMENT_MEANS = {
  /** Nicht definiert */
  NOT_DEFINED: "1",
  /** Barzahlung */
  CASH: "10",
  /** Scheck */
  CHEQUE: "20",
  /** Ueberweisung */
  CREDIT_TRANSFER: "30",
  /** SEPA-Ueberweisung */
  SEPA_CREDIT_TRANSFER: "58",
  /** SEPA-Lastschrift */
  SEPA_DIRECT_DEBIT: "59",
  /** Kreditkarte */
  CARD: "48",
  /** Verrechnung / bereits bezahlt */
  SET_OFF: "97"
};
var UNIT = {
  /** Stueck */
  PIECE: "C62",
  /** Stunde */
  HOUR: "HUR",
  /** Tag */
  DAY: "DAY",
  /** Monat */
  MONTH: "MON",
  /** Kilogramm */
  KILOGRAM: "KGM",
  /** Meter */
  METRE: "MTR",
  /** Quadratmeter */
  SQUARE_METRE: "MTK",
  /** Liter */
  LITRE: "LTR",
  /** Pauschal / Einheit */
  LUMP_SUM: "LS",
  /** Kilometer */
  KILOMETRE: "KMT"
};
var EAS = {
  /** Deutsche Leitweg-ID */
  LEITWEG_ID: "0204",
  /** GLN */
  GLN: "0088",
  /** E-Mail */
  EMAIL: "EM",
  /** Umsatzsteuer-Identnummer */
  VAT_ID: "9930"
};
var PROFILE_ID = {
  ZUGFERD_EN16931: "urn:cen.eu:en16931:2017",
  ZUGFERD_EXTENDED: "urn:cen.eu:en16931:2017#conformant#urn:factur-x.eu:1p0:extended",
  XRECHNUNG_CIUS: "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0"
};

// src/model/kleinunternehmer.ts
function istKleinunternehmerRechnung(invoice) {
  if (invoice.lines.length === 0) return false;
  const positionenOhneSteuer = invoice.lines.every(
    (line) => line.vat.category === "E" && line.vat.rate === 0 && Boolean(line.vat.exemptionReason ?? line.vat.exemptionReasonCode)
  );
  if (!positionenOhneSteuer) return false;
  return invoice.allowancesCharges.every(
    (eintrag) => eintrag.vat.category === "E" && eintrag.vat.rate === 0
  );
}

// src/model/waehrung.ts
var ZEICHEN = {
  EUR: "\u20AC",
  GBP: "\xA3",
  USD: "$",
  JPY: "\xA5",
  PLN: "z\u0142",
  CZK: "K\u010D",
  HUF: "Ft",
  RON: "lei",
  BGN: "\u043B\u0432",
  TRY: "\u20BA",
  UAH: "\u20B4",
  RUB: "\u20BD",
  INR: "\u20B9",
  KRW: "\u20A9",
  ILS: "\u20AA",
  THB: "\u0E3F",
  VND: "\u20AB",
  PHP: "\u20B1",
  NGN: "\u20A6",
  BRL: "R$"
};
function waehrungszeichen(code) {
  return ZEICHEN[code.trim().toUpperCase()];
}

// src/model/folgedokument.ts
function folgedokument(invoice, art, heute) {
  const bezug = { number: invoice.number, issueDate: invoice.issueDate };
  return {
    ...invoice,
    // Die Nummer vergibt das Festschreiben, wie bei jeder anderen Rechnung
    // auch. Eine Stornorechnung traegt eine eigene, fortlaufende Nummer - nie
    // die der Ursprungsrechnung.
    number: "",
    typeCode: art === "storno" ? INVOICE_TYPE_CODES.CREDIT_NOTE : INVOICE_TYPE_CODES.CORRECTED_INVOICE,
    issueDate: heute,
    precedingInvoice: bezug,
    // Beim Storno ist die Leistung dieselbe wie in der Ursprungsrechnung; ein
    // eigenes Faelligkeitsdatum ergibt keinen Sinn, gezahlt wird nichts.
    ...art === "storno" ? { dueDate: void 0, paidAmount: 0 } : {},
    notes: [
      {
        text: art === "storno" ? `Storno der Rechnung ${invoice.number} vom ${invoice.issueDate}.` : `Korrektur der Rechnung ${invoice.number} vom ${invoice.issueDate}.`
      },
      ...invoice.notes
    ],
    // Anhaenge der Ursprungsrechnung nicht mitschleppen - sie gehoeren zur
    // urspruenglichen Leistung, nicht zur Korrektur.
    attachments: []
  };
}

// src/model/validate.ts
function validateInvoice(invoice) {
  const issues = [];
  const add = (rule, severity, path, message) => issues.push({ rule, severity, path, message });
  const isXRechnung = invoice.profile !== "zugferd-en16931";
  if (!invoice.number) add("BR-02", "error", "number", "Die Rechnungsnummer fehlt.");
  if (!invoice.issueDate) add("BR-03", "error", "issueDate", "Das Rechnungsdatum fehlt.");
  if (!invoice.typeCode) add("BR-04", "error", "typeCode", "Der Rechnungstyp fehlt.");
  if (!invoice.currency) add("BR-05", "error", "currency", "Die W\xE4hrung fehlt.");
  if (invoice.lines.length === 0) {
    add("BR-16", "error", "lines", "Die Rechnung enth\xE4lt keine Position.");
  }
  if (invoice.vatAccountingCurrency && invoice.vatTotalInAccountingCurrency === void 0) {
    add(
      "BR-53",
      "error",
      "vatTotalInAccountingCurrency",
      "Mit einer Meldewaehrung (BT-6) muss der Steuerbetrag in dieser Waehrung angegeben werden (BT-111)."
    );
  }
  if (invoice.vatTotalInAccountingCurrency !== void 0 && !invoice.vatAccountingCurrency) {
    add(
      "BR-53",
      "error",
      "vatAccountingCurrency",
      "Zum Steuerbetrag in der Meldewaehrung (BT-111) fehlt die Waehrung selbst (BT-6)."
    );
  }
  if (invoice.vatAccountingCurrency && invoice.vatAccountingCurrency === invoice.currency) {
    add(
      "BR-53",
      "warning",
      "vatAccountingCurrency",
      "Die Meldewaehrung entspricht der Rechnungswaehrung - dann ist BT-6 ueberfluessig."
    );
  }
  if (invoice.currency !== "EUR" && !invoice.vatAccountingCurrency && computeTotals(invoice).taxTotal !== 0) {
    add(
      "BT-6",
      "warning",
      "vatAccountingCurrency",
      `Die Rechnung lautet auf ${invoice.currency} und weist Umsatzsteuer aus. Ob der Steuerbetrag zusaetzlich in Euro anzugeben ist (BT-6 und BT-111), klaert der Steuerberater.`
    );
  }
  const ALLOWED_TYPE_CODES = ["326", "380", "381", "384", "386", "389", "875", "876", "877"];
  if (!ALLOWED_TYPE_CODES.includes(invoice.typeCode)) {
    add("BR-DE-17", "error", "typeCode", `Rechnungstyp ${invoice.typeCode} ist nicht zugelassen.`);
  }
  if ((invoice.typeCode === "384" || invoice.typeCode === "381") && !invoice.precedingInvoice) {
    add(
      "BR-55",
      "warning",
      "precedingInvoice",
      "Korrektur und Storno sollten die urspruengliche Rechnung referenzieren."
    );
  }
  if (invoice.dueDate && invoice.dueDate < invoice.issueDate) {
    add("BR-CO-25", "error", "dueDate", "Das F\xE4lligkeitsdatum liegt vor dem Rechnungsdatum.");
  }
  const zahlungsbedingung = Boolean(invoice.payment?.terms || invoice.payment?.skonto?.length);
  if (!invoice.dueDate && !zahlungsbedingung && invoice.paidAmount === 0) {
    add(
      "BR-CO-25",
      "error",
      "dueDate",
      "Es fehlt entweder ein F\xE4lligkeitsdatum oder eine Zahlungsbedingung."
    );
  }
  if (invoice.periodStart && !invoice.periodEnd || !invoice.periodStart && invoice.periodEnd) {
    add("BR-CO-19", "error", "periodStart", "Ein Abrechnungszeitraum braucht Beginn und Ende.");
  }
  checkParty(invoice.seller, "seller", "Verkaeufer", add, isXRechnung);
  checkParty(invoice.buyer, "buyer", "Kaeufer", add, isXRechnung);
  if (!invoice.seller.vatId && !invoice.seller.taxNumber) {
    add(
      "BR-DE-16",
      "error",
      "seller.vatId",
      "Der Verkaeufer braucht eine USt-IdNr. oder eine Steuernummer."
    );
  }
  if (!invoice.seller.vatId && !invoice.seller.legalRegistrationId && !invoice.seller.identifier) {
    add(
      "BR-CO-26",
      "error",
      "seller.identifier",
      "Der Verkaeufer braucht eine USt-IdNr., einen Registereintrag oder eine eigene Kennung. Die Steuernummer allein genuegt hier nicht."
    );
  }
  if (isXRechnung && !invoice.seller.contact?.name) {
    add("BR-DE-6", "error", "seller.contact.name", "XRechnung verlangt einen Ansprechpartner.");
  }
  if (isXRechnung && !invoice.seller.contact?.phone) {
    add("BR-DE-7", "error", "seller.contact.phone", "XRechnung verlangt eine Telefonnummer.");
  }
  if (isXRechnung && !invoice.seller.contact?.email) {
    add("BR-DE-8", "error", "seller.contact.email", "XRechnung verlangt eine E-Mail-Adresse.");
  }
  if (isXRechnung && !invoice.buyerReference) {
    add(
      "BR-DE-15",
      "error",
      "buyerReference",
      "XRechnung verlangt die Leitweg-ID als Kaeuferreferenz."
    );
  }
  if (isXRechnung && invoice.buyerReference && !isPlausibleLeitwegId(invoice.buyerReference)) {
    add(
      "BR-DE-15",
      "warning",
      "buyerReference",
      "Die Kaeuferreferenz sieht nicht wie eine Leitweg-ID aus (Grobstruktur 991-12345-67)."
    );
  }
  const means = invoice.payment?.meansCode;
  if (isXRechnung && !means) {
    add("BR-DE-1", "error", "payment.meansCode", "XRechnung verlangt eine Zahlungsart.");
  }
  if ((means === "58" || means === "59") && !invoice.payment?.iban) {
    add("BR-DE-13", "error", "payment.iban", "Bei SEPA-Zahlungen ist die IBAN Pflicht.");
  }
  if (invoice.payment?.iban && !isPlausibleIban(invoice.payment.iban)) {
    add("BR-DE-13", "error", "payment.iban", "Die IBAN ist formal ungueltig (Pruefsumme).");
  }
  if (means === "59" && !invoice.payment?.mandateReference) {
    add(
      "BR-DE-29",
      "warning",
      "payment.mandateReference",
      "Bei SEPA-Lastschrift sollte die Mandatsreferenz angegeben werden."
    );
  }
  if (invoice.payment?.terms?.split(/\r?\n/).some((zeile) => zeile.trimStart().startsWith("#"))) {
    add(
      "BR-DE-18",
      "error",
      "payment.terms",
      'Keine Zeile der Zahlungsbedingungen darf mit "#" beginnen - dieses Zeichen gehoert der Skonto-Schreibweise.'
    );
  }
  if (invoice.payment?.skonto?.length && !invoice.dueDate) {
    add(
      "BR-DE-18",
      "warning",
      "dueDate",
      "Mit Skonto gehoert ein Faelligkeitstag dazu - sonst steht nicht fest, ab wann der Abzug entfaellt."
    );
  }
  if (!invoice.deliveryDate && !invoice.periodStart) {
    add(
      "UStG-14-4-6",
      "warning",
      "deliveryDate",
      "Es fehlt der Zeitpunkt der Lieferung oder Leistung. Paragraf 14 UStG verlangt ihn, auch wenn er dem Rechnungsdatum entspricht."
    );
  }
  const checkAllowance = (ac, path) => {
    if (ac.percentage !== void 0 && ac.baseAmount === void 0) {
      add(
        "PEPPOL-EN16931-R041",
        "error",
        `${path}.baseAmount`,
        "Wird ein Prozentsatz angegeben, muss auch der Basisbetrag genannt werden."
      );
    }
  };
  invoice.allowancesCharges.forEach(
    (ac, index) => checkAllowance(ac, `allowancesCharges[${index}]`)
  );
  invoice.lines.forEach(
    (line, lineIndex) => line.allowancesCharges.forEach(
      (ac, index) => checkAllowance(ac, `lines[${lineIndex}].allowancesCharges[${index}]`)
    )
  );
  const seenLineIds = /* @__PURE__ */ new Set();
  invoice.lines.forEach((line, index) => {
    const at = `lines[${index}]`;
    if (seenLineIds.has(line.id)) {
      add("BR-21", "error", `${at}.id`, `Die Positionsnummer ${line.id} ist doppelt vergeben.`);
    }
    seenLineIds.add(line.id);
    if (!line.name) add("BR-25", "error", `${at}.name`, "Der Artikelname fehlt.");
    if (!line.unitCode) add("BR-23", "error", `${at}.unitCode`, "Die Mengeneinheit fehlt.");
    if (line.unitPrice < 0) {
      add("BR-27", "error", `${at}.unitPrice`, "Der Einzelpreis darf nicht negativ sein.");
    }
    if (line.periodStart && !line.periodEnd || !line.periodStart && line.periodEnd) {
      add("BR-30", "error", `${at}.periodStart`, "Ein Zeitraum braucht Beginn und Ende.");
    }
  });
  const totals = computeTotals(invoice);
  for (const entry of totals.vatBreakdown) {
    const at = `vat[${entry.category}/${entry.rate}]`;
    if (entry.category === "S" && entry.rate <= 0) {
      add("BR-S-05", "error", at, "Bei Regelbesteuerung muss der Steuersatz groesser als 0 sein.");
    }
    if (ZERO_RATE_CATEGORIES.includes(entry.category) && entry.rate !== 0) {
      add("BR-Z-05", "error", at, `Kategorie ${entry.category} verlangt den Steuersatz 0.`);
    }
    if (entry.category !== "S" && entry.category !== "Z" && !entry.exemptionReason && !entry.exemptionReasonCode) {
      add("BR-E-10", "error", at, `Kategorie ${entry.category} verlangt einen Befreiungsgrund.`);
    }
  }
  const categories = new Set(totals.vatBreakdown.map((e) => e.category));
  if (categories.has("AE") && !invoice.buyer.vatId) {
    add(
      "BR-AE-03",
      "error",
      "buyer.vatId",
      "Reverse Charge setzt die USt-IdNr. des Kaeufers voraus."
    );
  }
  if (categories.has("K")) {
    if (!invoice.buyer.vatId) {
      add(
        "BR-IC-03",
        "error",
        "buyer.vatId",
        "Innergemeinschaftliche Lieferung setzt die USt-IdNr. des Kaeufers voraus."
      );
    }
    if (!invoice.deliveryDate && !invoice.periodStart) {
      add(
        "BR-IC-11",
        "error",
        "deliveryDate",
        "Innergemeinschaftliche Lieferung verlangt ein Lieferdatum oder einen Zeitraum."
      );
    }
  }
  if (totals.duePayable < 0) {
    add(
      "BR-CO-16",
      "warning",
      "paidAmount",
      "Der Zahlbetrag ist negativ - der gezahlte Betrag uebersteigt den Rechnungsbetrag."
    );
  }
  return { valid: !issues.some((i) => i.severity === "error"), issues };
}
function checkParty(party, path, label, add, isXRechnung) {
  if (!party) return;
  if (!party.name) add("BR-06", "error", `${path}.name`, `Der Name des ${label}s fehlt.`);
  if (!party.address?.city) {
    add("BR-DE-4", "error", `${path}.address.city`, `Der Ort des ${label}s fehlt.`);
  }
  if (!party.address?.countryCode) {
    add("BR-09", "error", `${path}.address.countryCode`, `Das Land des ${label}s fehlt.`);
  }
  if (isXRechnung && !party.address?.line1) {
    add("BR-DE-3", "error", `${path}.address.line1`, `Die Strasse des ${label}s fehlt.`);
  }
  if (isXRechnung && !party.address?.postcode) {
    add("BR-DE-5", "error", `${path}.address.postcode`, `Die Postleitzahl des ${label}s fehlt.`);
  }
  if (party.vatId && !isPlausibleVatId(party.vatId)) {
    add(
      "BR-CO-09",
      "error",
      `${path}.vatId`,
      `Die USt-IdNr. "${party.vatId}" beginnt nicht mit einem gueltigen Laenderpraefix.`
    );
  }
}
function isPlausibleVatId(value) {
  return /^[A-Z]{2}[0-9A-Z+*.]{2,13}$/.test(value.replace(/\s/g, "").toUpperCase());
}
function isPlausibleIban(value) {
  const iban = value.replace(/\s/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(iban)) return false;
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let remainder = 0;
  for (const char of rearranged) {
    const value2 = char >= "A" && char <= "Z" ? (char.charCodeAt(0) - 55).toString() : char;
    for (const digit of value2) remainder = (remainder * 10 + Number(digit)) % 97;
  }
  return remainder === 1;
}
function isPlausibleLeitwegId(value) {
  return /^\d{2,12}(-[A-Za-z0-9]{1,30})?-\d{2}$/.test(value.trim());
}

// src/model/specifications.ts
var BUNDLED_SPECIFICATIONS = {
  label: "gebuendelt-2026-08-24",
  publishedAt: "2026-08-24",
  staleAfter: "2027-08-24",
  xrechnung: {
    id: "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0",
    version: "3.0"
  },
  zugferdEn16931: {
    id: "urn:cen.eu:en16931:2017",
    version: "EN 16931"
  },
  zugferdExtended: {
    id: "urn:cen.eu:en16931:2017#conformant#urn:factur-x.eu:1p0:extended",
    version: "EXTENDED"
  },
  validatedAgainst: {
    kositConfiguration: "v2026-01-31",
    validatorTool: "1.6.0",
    zugferdVersion: "2.3"
  }
};
var active = BUNDLED_SPECIFICATIONS;
function activeSpecifications() {
  return active;
}
function setActiveSpecifications(set) {
  active = set;
}
function resetSpecifications() {
  active = BUNDLED_SPECIFICATIONS;
}
function specificationAge(now, set = active) {
  const days = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 864e5);
  const daysUntilStale = days(now, set.staleAfter);
  return {
    stale: daysUntilStale < 0,
    ageInDays: days(set.publishedAt, now),
    daysUntilStale,
    label: set.label
  };
}
function parseSpecificationSet(input) {
  const raw = input;
  if (!raw || typeof raw !== "object") {
    throw new SpecificationError("Kein Objekt.");
  }
  const entry = (value, name) => {
    const candidate = value;
    if (!candidate || typeof candidate.id !== "string" || typeof candidate.version !== "string") {
      throw new SpecificationError(`Eintrag "${name}" fehlt oder ist unvollstaendig.`);
    }
    if (!candidate.id.startsWith("urn:cen.eu:en16931:2017")) {
      throw new SpecificationError(
        `Kennung "${candidate.id}" beginnt nicht mit dem EN-16931-Praefix.`
      );
    }
    if (candidate.id.length > 200) {
      throw new SpecificationError(`Kennung "${name}" ist unplausibel lang.`);
    }
    return { id: candidate.id, version: candidate.version };
  };
  const date = (value, name) => {
    if (typeof value !== "string" || !isIsoDate(value)) {
      throw new SpecificationError(`Feld "${name}" ist kein Datum im Format YYYY-MM-DD.`);
    }
    return value;
  };
  return {
    label: typeof raw.label === "string" && raw.label ? raw.label.slice(0, 64) : "nachgeladen",
    publishedAt: date(raw.publishedAt, "publishedAt"),
    staleAfter: date(raw.staleAfter, "staleAfter"),
    xrechnung: entry(raw.xrechnung, "xrechnung"),
    zugferdEn16931: entry(raw.zugferdEn16931, "zugferdEn16931"),
    zugferdExtended: entry(raw.zugferdExtended, "zugferdExtended"),
    validatedAgainst: raw.validatedAgainst
  };
}
var SpecificationError = class extends Error {
  constructor(message) {
    super(`Spezifikationsstand ungueltig: ${message}`);
    this.name = "SpecificationError";
  }
};

// src/util/xml.ts
var ESCAPES = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&apos;"
};
function escapeXml(value) {
  return value.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char);
}
function sanitizeXmlText(value) {
  let out = "";
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    const allowed = code === 9 || code === 10 || code === 13 || code >= 32 && code <= 55295 || code >= 57344 && code <= 65533 || code >= 65536;
    if (allowed) out += char;
  }
  return out;
}
var XmlWriter = class _XmlWriter {
  constructor(options = {}) {
    this.parts = [];
    this.stack = [];
    this.indentText = options.indent ?? "  ";
    if (options.declaration !== false) {
      this.parts.push('<?xml version="1.0" encoding="UTF-8"?>\n');
    }
  }
  get pad() {
    return this.indentText.repeat(this.stack.length);
  }
  static attrs(attributes) {
    if (!attributes) return "";
    let out = "";
    for (const [key, value] of Object.entries(attributes)) {
      if (value === void 0 || value === null || value === "") continue;
      out += ` ${key}="${escapeXml(String(value))}"`;
    }
    return out;
  }
  open(tag, attributes) {
    this.parts.push(`${this.pad}<${tag}${_XmlWriter.attrs(attributes)}>
`);
    this.stack.push(tag);
    return this;
  }
  close(tag) {
    const open = this.stack.pop();
    if (!open) throw new Error("XmlWriter: close() ohne offenes Element");
    if (tag && tag !== open) {
      throw new Error(`XmlWriter: erwartet </${open}>, bekommen </${tag}>`);
    }
    this.parts.push(`${this.pad}</${open}>
`);
    return this;
  }
  /** Blattelement mit Textinhalt. Leere Werte werden ausgelassen. */
  leaf(tag, value, attributes) {
    if (value === void 0 || value === null || value === "") return this;
    const text2 = escapeXml(sanitizeXmlText(String(value)));
    this.parts.push(`${this.pad}<${tag}${_XmlWriter.attrs(attributes)}>${text2}</${tag}>
`);
    return this;
  }
  /** Element ohne Inhalt, aber mit Attributen. */
  empty(tag, attributes) {
    this.parts.push(`${this.pad}<${tag}${_XmlWriter.attrs(attributes)}/>
`);
    return this;
  }
  /** Oeffnet ein Element, fuehrt den Rumpf aus und schliesst es wieder. */
  element(tag, attributes, body) {
    this.open(tag, attributes);
    body(this);
    return this.close(tag);
  }
  /** Wie element(), wird aber komplett uebersprungen, wenn condition falsch ist. */
  elementIf(condition, tag, attributes, body) {
    if (!condition) return this;
    return this.element(tag, attributes, body);
  }
  toString() {
    if (this.stack.length > 0) {
      throw new Error(`XmlWriter: nicht geschlossene Elemente: ${this.stack.join(" > ")}`);
    }
    return this.parts.join("");
  }
};

// src/xml/cii.ts
var NS = {
  "xmlns:rsm": "urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100",
  "xmlns:qdt": "urn:un:unece:uncefact:data:standard:QualifiedDataType:100",
  "xmlns:ram": "urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100",
  "xmlns:udt": "urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100",
  "xmlns:xsi": "http://www.w3.org/2001/XMLSchema-instance"
};
var BUSINESS_PROCESS = "urn:fdc:peppol.eu:2017:poacc:billing:01:1.0";
function guidelineFor(invoice, options) {
  if (options.guidelineId) return options.guidelineId;
  const specs = activeSpecifications();
  return invoice.profile === "zugferd-en16931" ? specs.zugferdEn16931.id : specs.xrechnung.id;
}
function dateElement(w, tag, value, ns = "udt") {
  if (!value) return;
  w.element(tag, void 0, (x) => {
    x.leaf(`${ns}:DateTimeString`, toCiiDate(value), { format: "102" });
  });
}
function buildCii(invoice, options = {}) {
  const totals = options.totals ?? computeTotals(invoice);
  const w = new XmlWriter();
  w.open("rsm:CrossIndustryInvoice", NS);
  w.element("rsm:ExchangedDocumentContext", void 0, (x) => {
    x.element("ram:BusinessProcessSpecifiedDocumentContextParameter", void 0, (b) => {
      b.leaf("ram:ID", options.businessProcessId ?? BUSINESS_PROCESS);
    });
    x.element("ram:GuidelineSpecifiedDocumentContextParameter", void 0, (b) => {
      b.leaf("ram:ID", guidelineFor(invoice, options));
    });
  });
  w.element("rsm:ExchangedDocument", void 0, (x) => {
    x.leaf("ram:ID", invoice.number);
    x.leaf("ram:TypeCode", invoice.typeCode);
    dateElement(x, "ram:IssueDateTime", invoice.issueDate);
    if (invoice.intro) {
      x.element("ram:IncludedNote", void 0, (n) => {
        n.leaf("ram:Content", invoice.intro);
        n.leaf("ram:SubjectCode", "AAI");
      });
    }
    for (const note of invoice.notes) {
      x.element("ram:IncludedNote", void 0, (n) => {
        n.leaf("ram:Content", note.text);
        n.leaf("ram:SubjectCode", note.subjectCode);
      });
    }
  });
  w.open("rsm:SupplyChainTradeTransaction");
  invoice.lines.forEach((line, index) => {
    writeLine(w, line, totals.lineAmounts[index] ?? 0, invoice.currency);
  });
  w.element("ram:ApplicableHeaderTradeAgreement", void 0, (x) => {
    x.leaf("ram:BuyerReference", invoice.buyerReference);
    writeParty(x, "ram:SellerTradeParty", invoice.seller);
    writeParty(x, "ram:BuyerTradeParty", invoice.buyer);
    x.elementIf(
      invoice.sellerOrderReference,
      "ram:SellerOrderReferencedDocument",
      void 0,
      (d) => d.leaf("ram:IssuerAssignedID", invoice.sellerOrderReference)
    );
    x.elementIf(
      invoice.orderReference,
      "ram:BuyerOrderReferencedDocument",
      void 0,
      (d) => d.leaf("ram:IssuerAssignedID", invoice.orderReference)
    );
    x.elementIf(
      invoice.contractReference,
      "ram:ContractReferencedDocument",
      void 0,
      (d) => d.leaf("ram:IssuerAssignedID", invoice.contractReference)
    );
    for (const attachment of invoice.attachments) {
      x.element("ram:AdditionalReferencedDocument", void 0, (d) => {
        d.leaf("ram:IssuerAssignedID", attachment.id);
        d.leaf("ram:URIID", attachment.uri);
        d.leaf("ram:TypeCode", "916");
        d.leaf("ram:Name", attachment.description);
        if (attachment.data) {
          d.leaf("ram:AttachmentBinaryObject", toBase64(attachment.data), {
            mimeCode: attachment.mimeType ?? "application/octet-stream",
            filename: attachment.filename ?? attachment.id
          });
        }
      });
    }
    x.elementIf(invoice.projectReference, "ram:SpecifiedProcuringProject", void 0, (d) => {
      d.leaf("ram:ID", invoice.projectReference);
      d.leaf("ram:Name", invoice.projectReference);
    });
  });
  const hasDelivery = Boolean(
    invoice.deliveryDate || invoice.deliveryAddress || invoice.deliveryName
  );
  if (!hasDelivery) w.empty("ram:ApplicableHeaderTradeDelivery");
  else w.element("ram:ApplicableHeaderTradeDelivery", void 0, (x) => {
    if (invoice.deliveryAddress || invoice.deliveryName) {
      x.element("ram:ShipToTradeParty", void 0, (p) => {
        p.leaf("ram:Name", invoice.deliveryName ?? invoice.buyer.name);
        if (invoice.deliveryAddress) writeAddress(p, invoice.deliveryAddress);
      });
    }
    if (invoice.deliveryDate) {
      x.element("ram:ActualDeliverySupplyChainEvent", void 0, (e) => {
        dateElement(e, "ram:OccurrenceDateTime", invoice.deliveryDate);
      });
    }
  });
  w.element("ram:ApplicableHeaderTradeSettlement", void 0, (x) => {
    x.leaf("ram:CreditorReferenceID", invoice.payment?.creditorIdentifier);
    x.leaf("ram:PaymentReference", invoice.payment?.remittanceInformation);
    x.leaf("ram:TaxCurrencyCode", invoice.vatAccountingCurrency);
    x.leaf("ram:InvoiceCurrencyCode", invoice.currency);
    if (invoice.payee) {
      writeParty(x, "ram:PayeeTradeParty", {
        ...invoice.payee,
        address: invoice.payee.address ?? invoice.seller.address
      });
    }
    if (invoice.payment) {
      x.element("ram:SpecifiedTradeSettlementPaymentMeans", void 0, (m) => {
        m.leaf("ram:TypeCode", invoice.payment?.meansCode);
        m.leaf("ram:Information", invoice.payment?.meansText);
        if (invoice.payment?.meansCode === "59") {
          m.elementIf(
            invoice.payment?.iban,
            "ram:PayerPartyDebtorFinancialAccount",
            void 0,
            (a) => a.leaf("ram:IBANID", invoice.payment?.iban)
          );
        } else {
          m.elementIf(
            invoice.payment?.iban,
            "ram:PayeePartyCreditorFinancialAccount",
            void 0,
            (a) => {
              a.leaf("ram:IBANID", invoice.payment?.iban);
              a.leaf("ram:AccountName", invoice.payment?.accountName);
            }
          );
          m.elementIf(
            invoice.payment?.bic,
            "ram:PayeeSpecifiedCreditorFinancialInstitution",
            void 0,
            (a) => a.leaf("ram:BICID", invoice.payment?.bic)
          );
        }
      });
    }
    for (const tax of totals.vatBreakdown) {
      x.element("ram:ApplicableTradeTax", void 0, (t) => {
        t.leaf("ram:CalculatedAmount", decimal(tax.taxAmount));
        t.leaf("ram:TypeCode", "VAT");
        t.leaf("ram:ExemptionReason", tax.exemptionReason);
        t.leaf("ram:BasisAmount", decimal(tax.taxableAmount));
        t.leaf("ram:CategoryCode", tax.category);
        t.leaf("ram:ExemptionReasonCode", tax.exemptionReasonCode);
        t.leaf("ram:RateApplicablePercent", decimal(tax.rate, 2));
      });
    }
    if (invoice.periodStart && invoice.periodEnd) {
      x.element("ram:BillingSpecifiedPeriod", void 0, (p) => {
        dateElement(p, "ram:StartDateTime", invoice.periodStart);
        dateElement(p, "ram:EndDateTime", invoice.periodEnd);
      });
    }
    for (const ac of invoice.allowancesCharges) {
      writeAllowanceCharge(x, ac);
    }
    const bedingungen = zahlungsbedingungen({
      terms: invoice.payment?.terms,
      skonto: invoice.payment?.skonto
    });
    if (bedingungen || invoice.dueDate || invoice.payment?.mandateReference) {
      x.element("ram:SpecifiedTradePaymentTerms", void 0, (t) => {
        t.leaf("ram:Description", bedingungen);
        dateElement(t, "ram:DueDateDateTime", invoice.dueDate);
        t.leaf("ram:DirectDebitMandateID", invoice.payment?.mandateReference);
      });
    }
    x.element("ram:SpecifiedTradeSettlementHeaderMonetarySummation", void 0, (s) => {
      s.leaf("ram:LineTotalAmount", decimal(totals.lineTotal));
      if (totals.chargeTotal !== 0) s.leaf("ram:ChargeTotalAmount", decimal(totals.chargeTotal));
      if (totals.allowanceTotal !== 0) {
        s.leaf("ram:AllowanceTotalAmount", decimal(totals.allowanceTotal));
      }
      s.leaf("ram:TaxBasisTotalAmount", decimal(totals.taxBasisTotal));
      s.leaf("ram:TaxTotalAmount", decimal(totals.taxTotal), { currencyID: invoice.currency });
      if (invoice.vatAccountingCurrency && invoice.vatTotalInAccountingCurrency !== void 0) {
        s.leaf("ram:TaxTotalAmount", decimal(invoice.vatTotalInAccountingCurrency), {
          currencyID: invoice.vatAccountingCurrency
        });
      }
      if (totals.roundingAmount !== 0) {
        s.leaf("ram:RoundingAmount", decimal(totals.roundingAmount));
      }
      s.leaf("ram:GrandTotalAmount", decimal(totals.grandTotal));
      if (totals.paidAmount !== 0) s.leaf("ram:TotalPrepaidAmount", decimal(totals.paidAmount));
      s.leaf("ram:DuePayableAmount", decimal(totals.duePayable));
    });
    if (invoice.precedingInvoice) {
      x.element("ram:InvoiceReferencedDocument", void 0, (d) => {
        d.leaf("ram:IssuerAssignedID", invoice.precedingInvoice?.number);
        dateElement(d, "ram:FormattedIssueDateTime", invoice.precedingInvoice?.issueDate, "qdt");
      });
    }
  });
  w.close("rsm:SupplyChainTradeTransaction");
  w.close("rsm:CrossIndustryInvoice");
  return w.toString();
}
function writeLine(w, line, netAmount, currency) {
  w.element("ram:IncludedSupplyChainTradeLineItem", void 0, (x) => {
    x.element("ram:AssociatedDocumentLineDocument", void 0, (d) => {
      d.leaf("ram:LineID", line.id);
      d.elementIf(
        line.description,
        "ram:IncludedNote",
        void 0,
        (n) => n.leaf("ram:Content", line.description)
      );
    });
    x.element("ram:SpecifiedTradeProduct", void 0, (p) => {
      p.leaf("ram:GlobalID", line.globalItemId, { schemeID: "0160" });
      p.leaf("ram:SellerAssignedID", line.sellerItemId);
      p.leaf("ram:Name", line.name);
      for (const attribute of line.attributes) {
        p.element("ram:ApplicableProductCharacteristic", void 0, (c) => {
          c.leaf("ram:Description", attribute.name);
          c.leaf("ram:Value", attribute.value);
        });
      }
    });
    x.element("ram:SpecifiedLineTradeAgreement", void 0, (a) => {
      a.elementIf(
        line.orderLineReference,
        "ram:BuyerOrderReferencedDocument",
        void 0,
        (d) => d.leaf("ram:LineID", line.orderLineReference)
      );
      if (line.grossUnitPrice !== void 0) {
        a.element("ram:GrossPriceProductTradePrice", void 0, (p) => {
          p.leaf("ram:ChargeAmount", decimal(line.grossUnitPrice ?? 0, 4));
          p.leaf("ram:BasisQuantity", decimal(line.priceBaseQuantity ?? 1, 4), {
            unitCode: line.unitCode
          });
          if (line.unitPriceDiscount) {
            p.element("ram:AppliedTradeAllowanceCharge", void 0, (ac) => {
              ac.element("ram:ChargeIndicator", void 0, (i) => i.leaf("udt:Indicator", "false"));
              ac.leaf("ram:ActualAmount", decimal(line.unitPriceDiscount ?? 0, 4));
            });
          }
        });
      }
      a.element("ram:NetPriceProductTradePrice", void 0, (p) => {
        p.leaf("ram:ChargeAmount", decimal(line.unitPrice, 4));
        p.leaf("ram:BasisQuantity", decimal(line.priceBaseQuantity ?? 1, 4), {
          unitCode: line.unitCode
        });
      });
    });
    x.element("ram:SpecifiedLineTradeDelivery", void 0, (d) => {
      d.leaf("ram:BilledQuantity", decimal(line.quantity, 4), { unitCode: line.unitCode });
    });
    x.element("ram:SpecifiedLineTradeSettlement", void 0, (s) => {
      s.element("ram:ApplicableTradeTax", void 0, (t) => {
        t.leaf("ram:TypeCode", "VAT");
        t.leaf("ram:CategoryCode", line.vat.category);
        t.leaf("ram:RateApplicablePercent", decimal(line.vat.rate, 2));
      });
      if (line.periodStart && line.periodEnd) {
        s.element("ram:BillingSpecifiedPeriod", void 0, (p) => {
          dateElement(p, "ram:StartDateTime", line.periodStart);
          dateElement(p, "ram:EndDateTime", line.periodEnd);
        });
      }
      for (const ac of line.allowancesCharges) writeAllowanceCharge(s, ac, false);
      s.element("ram:SpecifiedTradeSettlementLineMonetarySummation", void 0, (m) => {
        m.leaf("ram:LineTotalAmount", decimal(netAmount));
      });
    });
  });
  void currency;
}
function writeAllowanceCharge(w, ac, withTax = true) {
  w.element("ram:SpecifiedTradeAllowanceCharge", void 0, (x) => {
    x.element(
      "ram:ChargeIndicator",
      void 0,
      (i) => i.leaf("udt:Indicator", ac.isCharge ? "true" : "false")
    );
    if (ac.percentage !== void 0) x.leaf("ram:CalculationPercent", decimal(ac.percentage, 2));
    if (ac.baseAmount !== void 0) x.leaf("ram:BasisAmount", decimal(ac.baseAmount));
    x.leaf("ram:ActualAmount", decimal(ac.amount));
    x.leaf("ram:ReasonCode", ac.reasonCode);
    x.leaf("ram:Reason", ac.reason);
    if (withTax) {
      x.element("ram:CategoryTradeTax", void 0, (t) => {
        t.leaf("ram:TypeCode", "VAT");
        t.leaf("ram:CategoryCode", ac.vat.category);
        t.leaf("ram:RateApplicablePercent", decimal(ac.vat.rate, 2));
      });
    }
  });
}
function writeParty(w, tag, party) {
  w.element(tag, void 0, (x) => {
    x.leaf("ram:ID", party.identifier);
    x.leaf("ram:Name", party.name);
    if (party.legalRegistrationId || party.tradingName) {
      x.element("ram:SpecifiedLegalOrganization", void 0, (o) => {
        o.leaf("ram:ID", party.legalRegistrationId, { schemeID: "0002" });
        o.leaf("ram:TradingBusinessName", party.tradingName);
      });
    }
    if (party.contact) {
      x.element("ram:DefinedTradeContact", void 0, (c) => {
        c.leaf("ram:PersonName", party.contact?.name);
        c.elementIf(
          party.contact?.phone,
          "ram:TelephoneUniversalCommunication",
          void 0,
          (t) => t.leaf("ram:CompleteNumber", party.contact?.phone)
        );
        c.elementIf(
          party.contact?.email,
          "ram:EmailURIUniversalCommunication",
          void 0,
          (t) => t.leaf("ram:URIID", party.contact?.email)
        );
      });
    }
    writeAddress(x, party.address);
    if (party.electronicAddress) {
      x.element("ram:URIUniversalCommunication", void 0, (u) => {
        u.leaf("ram:URIID", party.electronicAddress?.value, {
          schemeID: party.electronicAddress?.scheme
        });
      });
    }
    if (party.vatId) {
      x.element(
        "ram:SpecifiedTaxRegistration",
        void 0,
        (t) => t.leaf("ram:ID", party.vatId, { schemeID: "VA" })
      );
    }
    if (party.taxNumber) {
      x.element(
        "ram:SpecifiedTaxRegistration",
        void 0,
        (t) => t.leaf("ram:ID", party.taxNumber, { schemeID: "FC" })
      );
    }
  });
}
function writeAddress(w, address) {
  w.element("ram:PostalTradeAddress", void 0, (a) => {
    a.leaf("ram:PostcodeCode", address.postcode);
    a.leaf("ram:LineOne", address.line1);
    a.leaf("ram:LineTwo", address.line2);
    a.leaf("ram:CityName", address.city);
    a.leaf("ram:CountryID", address.countryCode);
    a.leaf("ram:CountrySubDivisionName", address.subdivision);
  });
}

// src/xml/ubl.ts
var BUSINESS_PROCESS2 = "urn:fdc:peppol.eu:2017:poacc:billing:01:1.0";
var CREDIT_NOTE_TYPES = /* @__PURE__ */ new Set(["381", "396"]);
function buildUbl(invoice, options = {}) {
  const totals = options.totals ?? computeTotals(invoice);
  const isCreditNote = CREDIT_NOTE_TYPES.has(invoice.typeCode);
  const root = isCreditNote ? "ubl:CreditNote" : "ubl:Invoice";
  const lineTag = isCreditNote ? "cac:CreditNoteLine" : "cac:InvoiceLine";
  const quantityTag = isCreditNote ? "cbc:CreditedQuantity" : "cbc:InvoicedQuantity";
  const currency = invoice.currency;
  const cur = { currencyID: currency };
  const w = new XmlWriter();
  w.open(root, {
    "xmlns:ubl": isCreditNote ? "urn:oasis:names:specification:ubl:schema:xsd:CreditNote-2" : "urn:oasis:names:specification:ubl:schema:xsd:Invoice-2",
    "xmlns:cac": "urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2",
    "xmlns:cbc": "urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2"
  });
  w.leaf("cbc:CustomizationID", options.customizationId ?? activeSpecifications().xrechnung.id);
  w.leaf("cbc:ProfileID", options.profileId ?? BUSINESS_PROCESS2);
  w.leaf("cbc:ID", invoice.number);
  w.leaf("cbc:IssueDate", invoice.issueDate);
  if (!isCreditNote) w.leaf("cbc:DueDate", invoice.dueDate);
  w.leaf(isCreditNote ? "cbc:CreditNoteTypeCode" : "cbc:InvoiceTypeCode", invoice.typeCode);
  for (const note of invoice.notes) w.leaf("cbc:Note", note.text);
  w.leaf("cbc:TaxPointDate", invoice.deliveryDate);
  w.leaf("cbc:DocumentCurrencyCode", currency);
  w.leaf("cbc:TaxCurrencyCode", invoice.vatAccountingCurrency);
  w.leaf("cbc:BuyerReference", invoice.buyerReference);
  if (invoice.periodStart && invoice.periodEnd) {
    w.element("cac:InvoicePeriod", void 0, (x) => {
      x.leaf("cbc:StartDate", invoice.periodStart);
      x.leaf("cbc:EndDate", invoice.periodEnd);
    });
  }
  if (invoice.orderReference || invoice.sellerOrderReference) {
    w.element("cac:OrderReference", void 0, (x) => {
      x.leaf("cbc:ID", invoice.orderReference ?? invoice.sellerOrderReference);
      if (invoice.orderReference) x.leaf("cbc:SalesOrderID", invoice.sellerOrderReference);
    });
  }
  if (invoice.precedingInvoice) {
    w.element("cac:BillingReference", void 0, (x) => {
      x.element("cac:InvoiceDocumentReference", void 0, (d) => {
        d.leaf("cbc:ID", invoice.precedingInvoice?.number);
        d.leaf("cbc:IssueDate", invoice.precedingInvoice?.issueDate);
      });
    });
  }
  w.elementIf(
    invoice.contractReference,
    "cac:ContractDocumentReference",
    void 0,
    (x) => x.leaf("cbc:ID", invoice.contractReference)
  );
  w.elementIf(
    invoice.projectReference,
    "cac:ProjectReference",
    void 0,
    (x) => x.leaf("cbc:ID", invoice.projectReference)
  );
  for (const attachment of invoice.attachments) {
    w.element("cac:AdditionalDocumentReference", void 0, (x) => {
      x.leaf("cbc:ID", attachment.id);
      x.leaf("cbc:DocumentDescription", attachment.description);
      if (attachment.data || attachment.uri) {
        x.element("cac:Attachment", void 0, (a) => {
          if (attachment.data) {
            a.leaf("cbc:EmbeddedDocumentBinaryObject", toBase64(attachment.data), {
              mimeCode: attachment.mimeType ?? "application/octet-stream",
              filename: attachment.filename ?? attachment.id
            });
          }
          if (attachment.uri) {
            a.element("cac:ExternalReference", void 0, (e) => e.leaf("cbc:URI", attachment.uri));
          }
        });
      }
    });
  }
  w.element("cac:AccountingSupplierParty", void 0, (x) => writeParty2(x, invoice.seller, true));
  w.element("cac:AccountingCustomerParty", void 0, (x) => writeParty2(x, invoice.buyer, false));
  if (invoice.payee) {
    w.element("cac:PayeeParty", void 0, (x) => {
      x.element("cac:PartyName", void 0, (n) => n.leaf("cbc:Name", invoice.payee?.name));
      x.elementIf(
        invoice.payee?.legalRegistrationId,
        "cac:PartyLegalEntity",
        void 0,
        (l) => l.leaf("cbc:CompanyID", invoice.payee?.legalRegistrationId)
      );
    });
  }
  if (invoice.deliveryDate || invoice.deliveryAddress || invoice.deliveryName) {
    w.element("cac:Delivery", void 0, (x) => {
      x.leaf("cbc:ActualDeliveryDate", invoice.deliveryDate);
      x.elementIf(invoice.deliveryAddress, "cac:DeliveryLocation", void 0, (l) => {
        if (invoice.deliveryAddress) {
          l.element("cac:Address", void 0, (a) => writeAddressBody(a, invoice.deliveryAddress));
        }
      });
      x.elementIf(
        invoice.deliveryName,
        "cac:DeliveryParty",
        void 0,
        (p) => p.element("cac:PartyName", void 0, (n) => n.leaf("cbc:Name", invoice.deliveryName))
      );
    });
  }
  if (invoice.payment) {
    w.element("cac:PaymentMeans", void 0, (x) => {
      x.leaf("cbc:PaymentMeansCode", invoice.payment?.meansCode, {
        name: invoice.payment?.meansText
      });
      x.leaf("cbc:PaymentID", invoice.payment?.remittanceInformation);
      if (invoice.payment?.meansCode === "59") {
        x.elementIf(invoice.payment?.mandateReference, "cac:PaymentMandate", void 0, (m) => {
          m.leaf("cbc:ID", invoice.payment?.mandateReference);
          m.elementIf(
            invoice.payment?.iban,
            "cac:PayerFinancialAccount",
            void 0,
            (a) => a.leaf("cbc:ID", invoice.payment?.iban)
          );
        });
      } else if (invoice.payment?.iban) {
        x.element("cac:PayeeFinancialAccount", void 0, (a) => {
          a.leaf("cbc:ID", invoice.payment?.iban);
          a.leaf("cbc:Name", invoice.payment?.accountName);
          a.elementIf(
            invoice.payment?.bic,
            "cac:FinancialInstitutionBranch",
            void 0,
            (b) => b.leaf("cbc:ID", invoice.payment?.bic)
          );
        });
      }
    });
    const bedingungen = zahlungsbedingungen({
      terms: invoice.payment.terms,
      skonto: invoice.payment.skonto
    });
    w.elementIf(bedingungen, "cac:PaymentTerms", void 0, (x) => x.leaf("cbc:Note", bedingungen));
  }
  for (const ac of invoice.allowancesCharges) {
    w.element("cac:AllowanceCharge", void 0, (x) => {
      x.leaf("cbc:ChargeIndicator", ac.isCharge ? "true" : "false");
      x.leaf("cbc:AllowanceChargeReasonCode", ac.reasonCode);
      x.leaf("cbc:AllowanceChargeReason", ac.reason);
      if (ac.percentage !== void 0) x.leaf("cbc:MultiplierFactorNumeric", decimal(ac.percentage, 2));
      x.leaf("cbc:Amount", decimal(ac.amount), cur);
      if (ac.baseAmount !== void 0) x.leaf("cbc:BaseAmount", decimal(ac.baseAmount), cur);
      x.element("cac:TaxCategory", void 0, (t) => {
        t.leaf("cbc:ID", ac.vat.category);
        t.leaf("cbc:Percent", decimal(ac.vat.rate, 2));
        t.element("cac:TaxScheme", void 0, (s) => s.leaf("cbc:ID", "VAT"));
      });
    });
  }
  w.element("cac:TaxTotal", void 0, (x) => {
    x.leaf("cbc:TaxAmount", decimal(totals.taxTotal), cur);
    for (const tax of totals.vatBreakdown) {
      x.element("cac:TaxSubtotal", void 0, (s) => {
        s.leaf("cbc:TaxableAmount", decimal(tax.taxableAmount), cur);
        s.leaf("cbc:TaxAmount", decimal(tax.taxAmount), cur);
        s.element("cac:TaxCategory", void 0, (c) => {
          c.leaf("cbc:ID", tax.category);
          c.leaf("cbc:Percent", decimal(tax.rate, 2));
          c.leaf("cbc:TaxExemptionReasonCode", tax.exemptionReasonCode);
          c.leaf("cbc:TaxExemptionReason", tax.exemptionReason);
          c.element("cac:TaxScheme", void 0, (t) => t.leaf("cbc:ID", "VAT"));
        });
      });
    }
  });
  const steuerInMeldewaehrung = invoice.vatTotalInAccountingCurrency;
  if (invoice.vatAccountingCurrency && steuerInMeldewaehrung !== void 0) {
    const meldewaehrung = invoice.vatAccountingCurrency;
    w.element(
      "cac:TaxTotal",
      void 0,
      (x) => x.leaf("cbc:TaxAmount", decimal(steuerInMeldewaehrung), { currencyID: meldewaehrung })
    );
  }
  w.element("cac:LegalMonetaryTotal", void 0, (x) => {
    x.leaf("cbc:LineExtensionAmount", decimal(totals.lineTotal), cur);
    x.leaf("cbc:TaxExclusiveAmount", decimal(totals.taxBasisTotal), cur);
    x.leaf("cbc:TaxInclusiveAmount", decimal(totals.grandTotal), cur);
    if (totals.allowanceTotal !== 0) {
      x.leaf("cbc:AllowanceTotalAmount", decimal(totals.allowanceTotal), cur);
    }
    if (totals.chargeTotal !== 0) {
      x.leaf("cbc:ChargeTotalAmount", decimal(totals.chargeTotal), cur);
    }
    if (totals.paidAmount !== 0) x.leaf("cbc:PrepaidAmount", decimal(totals.paidAmount), cur);
    if (totals.roundingAmount !== 0) {
      x.leaf("cbc:PayableRoundingAmount", decimal(totals.roundingAmount), cur);
    }
    x.leaf("cbc:PayableAmount", decimal(totals.duePayable), cur);
  });
  invoice.lines.forEach((line, index) => {
    writeLine2(w, line, totals.lineAmounts[index] ?? 0, currency, lineTag, quantityTag);
  });
  w.close(root);
  return w.toString();
}
function writeLine2(w, line, netAmount, currency, lineTag, quantityTag) {
  w.element(lineTag, void 0, (x) => {
    x.leaf("cbc:ID", line.id);
    x.leaf("cbc:Note", line.description);
    x.leaf(quantityTag, decimal(line.quantity, 4), { unitCode: line.unitCode });
    x.leaf("cbc:LineExtensionAmount", decimal(netAmount), { currencyID: currency });
    if (line.periodStart && line.periodEnd) {
      x.element("cac:InvoicePeriod", void 0, (p) => {
        p.leaf("cbc:StartDate", line.periodStart);
        p.leaf("cbc:EndDate", line.periodEnd);
      });
    }
    x.elementIf(
      line.orderLineReference,
      "cac:OrderLineReference",
      void 0,
      (r) => r.leaf("cbc:LineID", line.orderLineReference)
    );
    for (const ac of line.allowancesCharges) writeLineAllowanceCharge(x, ac, currency);
    x.element("cac:Item", void 0, (item) => {
      item.leaf("cbc:Description", line.description);
      item.leaf("cbc:Name", line.name);
      item.elementIf(
        line.sellerItemId,
        "cac:SellersItemIdentification",
        void 0,
        (i) => i.leaf("cbc:ID", line.sellerItemId)
      );
      item.elementIf(
        line.globalItemId,
        "cac:StandardItemIdentification",
        void 0,
        (i) => i.leaf("cbc:ID", line.globalItemId, { schemeID: "0160" })
      );
      item.element("cac:ClassifiedTaxCategory", void 0, (t) => {
        t.leaf("cbc:ID", line.vat.category);
        t.leaf("cbc:Percent", decimal(line.vat.rate, 2));
        t.element("cac:TaxScheme", void 0, (s) => s.leaf("cbc:ID", "VAT"));
      });
      for (const attribute of line.attributes) {
        item.element("cac:AdditionalItemProperty", void 0, (p) => {
          p.leaf("cbc:Name", attribute.name);
          p.leaf("cbc:Value", attribute.value);
        });
      }
    });
    x.element("cac:Price", void 0, (p) => {
      p.leaf("cbc:PriceAmount", decimal(line.unitPrice, 4), { currencyID: currency });
      p.leaf("cbc:BaseQuantity", decimal(line.priceBaseQuantity ?? 1, 4), {
        unitCode: line.unitCode
      });
      if (line.unitPriceDiscount) {
        p.element("cac:AllowanceCharge", void 0, (ac) => {
          ac.leaf("cbc:ChargeIndicator", "false");
          ac.leaf("cbc:Amount", decimal(line.unitPriceDiscount ?? 0, 4), { currencyID: currency });
          if (line.grossUnitPrice !== void 0) {
            ac.leaf("cbc:BaseAmount", decimal(line.grossUnitPrice, 4), { currencyID: currency });
          }
        });
      }
    });
  });
}
function writeLineAllowanceCharge(w, ac, currency) {
  w.element("cac:AllowanceCharge", void 0, (x) => {
    x.leaf("cbc:ChargeIndicator", ac.isCharge ? "true" : "false");
    x.leaf("cbc:AllowanceChargeReasonCode", ac.reasonCode);
    x.leaf("cbc:AllowanceChargeReason", ac.reason);
    if (ac.percentage !== void 0) x.leaf("cbc:MultiplierFactorNumeric", decimal(ac.percentage, 2));
    x.leaf("cbc:Amount", decimal(ac.amount), { currencyID: currency });
    if (ac.baseAmount !== void 0) {
      x.leaf("cbc:BaseAmount", decimal(ac.baseAmount), { currencyID: currency });
    }
  });
}
function writeParty2(w, party, isSeller) {
  w.element("cac:Party", void 0, (x) => {
    if (party.electronicAddress) {
      x.leaf("cbc:EndpointID", party.electronicAddress.value, {
        schemeID: party.electronicAddress.scheme
      });
    }
    x.elementIf(
      party.identifier,
      "cac:PartyIdentification",
      void 0,
      (i) => i.leaf("cbc:ID", party.identifier)
    );
    x.elementIf(
      party.tradingName,
      "cac:PartyName",
      void 0,
      (n) => n.leaf("cbc:Name", party.tradingName)
    );
    x.element("cac:PostalAddress", void 0, (a) => writeAddressBody(a, party.address));
    if (party.vatId) {
      x.element("cac:PartyTaxScheme", void 0, (t) => {
        t.leaf("cbc:CompanyID", party.vatId);
        t.element("cac:TaxScheme", void 0, (s) => s.leaf("cbc:ID", "VAT"));
      });
    }
    if (isSeller && party.taxNumber) {
      x.element("cac:PartyTaxScheme", void 0, (t) => {
        t.leaf("cbc:CompanyID", party.taxNumber);
        t.element("cac:TaxScheme", void 0, (s) => s.leaf("cbc:ID", "FC"));
      });
    }
    x.element("cac:PartyLegalEntity", void 0, (l) => {
      l.leaf("cbc:RegistrationName", party.name);
      l.leaf("cbc:CompanyID", party.legalRegistrationId);
    });
    if (party.contact) {
      x.element("cac:Contact", void 0, (c) => {
        c.leaf("cbc:Name", party.contact?.name);
        c.leaf("cbc:Telephone", party.contact?.phone);
        c.leaf("cbc:ElectronicMail", party.contact?.email);
      });
    }
  });
}
function writeAddressBody(w, address) {
  w.leaf("cbc:StreetName", address.line1);
  w.leaf("cbc:AdditionalStreetName", address.line2);
  w.leaf("cbc:CityName", address.city);
  w.leaf("cbc:PostalZone", address.postcode);
  w.leaf("cbc:CountrySubentity", address.subdivision);
  w.element("cac:Country", void 0, (c) => c.leaf("cbc:IdentificationCode", address.countryCode));
}

// src/pdf/pdfa3.ts
import {
  rgb as rgb4,
  AFRelationship,
  PDFDocument as PDFDocument2,
  PDFHexString as PDFHexString2,
  PDFName as PDFName2,
  PDFString
} from "pdf-lib";
import fontkit3 from "@pdf-lib/fontkit";

// src/pdf/kerning.ts
import fontkit from "@pdf-lib/fontkit";
import {
  beginText,
  endText,
  popGraphicsState,
  pushGraphicsState,
  setFillingColor,
  setFontAndSize,
  setTextMatrix,
  PDFOperator,
  PDFOperatorNames
} from "pdf-lib";
var quellen = /* @__PURE__ */ new WeakMap();
function merkeSchriftquelle(schrift, bytes, merkmale) {
  try {
    quellen.set(schrift, { schrift: fontkit.create(bytes), merkmale });
  } catch {
  }
}
function unterschneidungen(schrift, text2) {
  const quelle = quellen.get(schrift);
  if (!quelle) return [];
  try {
    const lauf = quelle.schrift.layout(text2, quelle.merkmale);
    const einheit = 1e3 / quelle.schrift.unitsPerEm;
    const werte = [];
    for (const [nummer, glyphe] of lauf.glyphs.entries()) {
      const gesetzt = lauf.positions[nummer]?.xAdvance ?? glyphe.advanceWidth;
      werte.push(Math.round((glyphe.advanceWidth - gesetzt) * einheit * 100) / 100);
    }
    werte.pop();
    return werte;
  } catch {
    return [];
  }
}
function gekernteBreite(schrift, text2, groesse) {
  const roh = schrift.widthOfTextAtSize(text2, groesse);
  const abzug = unterschneidungen(schrift, text2).reduce((summe, wert) => summe + wert, 0);
  return roh - abzug / 1e3 * groesse;
}
var schluessel = /* @__PURE__ */ new WeakMap();
function schriftschluessel(seite, schrift) {
  let jeSeite = schluessel.get(seite);
  if (!jeSeite) {
    jeSeite = /* @__PURE__ */ new Map();
    schluessel.set(seite, jeSeite);
  }
  let name = jeSeite.get(schrift);
  if (name === void 0) {
    name = seite.node.newFontDictionary(schrift.name, schrift.ref).asString().slice(1);
    jeSeite.set(schrift, name);
  }
  return name;
}
function zeichneGekernt(seite, text2, x, y, schrift, groesse, farbe2) {
  const werte = unterschneidungen(schrift, text2);
  const zeichen = [...text2];
  if (werte.length === 0 || werte.length !== zeichen.length - 1) return false;
  if (werte.every((wert) => wert === 0)) return false;
  const teile = [];
  let stueck = zeichen[0] ?? "";
  for (let i = 0; i + 1 < zeichen.length; i += 1) {
    const wert = werte[i] ?? 0;
    if (wert === 0) {
      stueck += zeichen[i + 1];
      continue;
    }
    teile.push(schrift.encodeText(stueck).toString(), String(wert));
    stueck = zeichen[i + 1] ?? "";
  }
  teile.push(schrift.encodeText(stueck).toString());
  seite.pushOperators(
    pushGraphicsState(),
    beginText(),
    setFontAndSize(schriftschluessel(seite, schrift), groesse),
    setFillingColor(farbe2),
    setTextMatrix(1, 0, 0, 1, x, y),
    PDFOperator.of(PDFOperatorNames.ShowTextAdjusted, [`[${teile.join(" ")}]`]),
    endText(),
    popGraphicsState()
  );
  return true;
}

// src/pdf/briefpapier.ts
import { PDFNumber, PDFOperator as PDFOperator3, PDFOperatorNames as PDFOperatorNames3, rgb as rgb3 } from "pdf-lib";

// src/pdf/gestaltung.ts
import { rgb as rgb2 } from "pdf-lib";

// src/pdf/layout.ts
import {
  rgb
} from "pdf-lib";

// src/pdf/beschriftungen.ts
var STANDARD_BESCHRIFTUNGEN = {
  rechnungsnummer: "Rechnungsnummer",
  rechnungsdatum: "Rechnungsdatum",
  leistungsdatum: "Leistungsdatum",
  leistungszeitraum: "Leistungszeitraum",
  faelligAm: "F\xE4llig am",
  kundennummer: "Kundennummer",
  leitwegId: "Leitweg-ID",
  bestellnummer: "Bestellnummer",
  projekt: "Projekt",
  pos: "Pos.",
  bezeichnung: "Bezeichnung",
  menge: "Menge",
  einzelpreis: "Einzelpreis",
  umsatzsteuer: "USt.",
  betrag: "Betrag",
  zwischensummeNetto: "Zwischensumme netto",
  gesamtsummeNetto: "Gesamtsumme netto",
  zuschlag: "Zuschlag",
  abschlag: "Abschlag",
  rundung: "Rundung",
  bereitsGezahlt: "abzgl. bereits gezahlt",
  zahlbetrag: "Zahlbetrag",
  gesamtbetrag: "Rechnungsbetrag",
  steuerkuerzel: "USt.",
  zahlung: "Zahlung"
};
var MAX_LAENGE = 40;
function istBrauchbareBeschriftung(wert) {
  if (typeof wert !== "string") return false;
  const sauber = wert.trim();
  return sauber.length > 0 && sauber.length <= MAX_LAENGE && !/[\r\n\t]/.test(sauber);
}
function beschriftungenMit(eigene) {
  if (!eigene) return STANDARD_BESCHRIFTUNGEN;
  const ergebnis = { ...STANDARD_BESCHRIFTUNGEN };
  for (const schluessel2 of Object.keys(STANDARD_BESCHRIFTUNGEN)) {
    const wert = eigene[schluessel2];
    if (istBrauchbareBeschriftung(wert)) ergebnis[schluessel2] = wert.trim();
  }
  return ergebnis;
}
function nurAbweichungen(eigene) {
  const abweichend = {};
  for (const schluessel2 of Object.keys(STANDARD_BESCHRIFTUNGEN)) {
    const wert = eigene[schluessel2];
    if (istBrauchbareBeschriftung(wert) && wert.trim() !== STANDARD_BESCHRIFTUNGEN[schluessel2]) {
      abweichend[schluessel2] = wert.trim();
    }
  }
  return abweichend;
}

// src/pdf/layout.ts
var A4 = { width: 595.28, height: 841.89 };
var MM = 2.834645669;
var DEFAULT_THEME = {
  accent: rgb(0.06, 0.32, 0.55),
  text: rgb(0.11, 0.12, 0.14),
  muted: rgb(0.42, 0.45, 0.5),
  hairline: rgb(0.82, 0.84, 0.87),
  zebra: rgb(0.965, 0.972, 0.98)
};
var satzLinks = (ctx) => ctx.satzspiegel?.links ?? PAGE.left;
var satzRechts = (ctx) => ctx.satzspiegel?.rechts ?? PAGE.right;
var inhaltLinks = (ctx) => ctx.inhaltLinks ?? satzLinks(ctx);
var grundgroesse = (ctx) => ctx.inhaltGroesse ?? 9;
var grundzeile = (ctx) => ctx.inhaltZeile ?? 11;
var grundabsatz = (ctx) => ctx.inhaltAbsatz ?? grundzeile(ctx);
var METAFELDER = [
  "rechnungsnummer",
  "rechnungsdatum",
  "leistungsdatum",
  "leistungszeitraum",
  "faelligAm",
  "kundennummer",
  "leitwegId",
  "bestellnummer",
  "projekt"
];
var KENNZAHLENZEILE = 12;
var ZEILE_OBEN = 8;
var ZEILE_UNTEN = 7;
var ZELLENLUFT = 6;
var SUMMENBREITE = 80 * MM;
var BETRAGSSPALTE = 38 * MM;
var SUMMENZEILE_SCHLICHT = 18;
var SUMMENZEILE_SCHLICHT_STARK = 22;
var MINDESTBREITE_NAME = 165;
var QUERSPALTEN = 4;
function anschriftenhoehe(wunsch) {
  const oben = A4.height - 45 * MM;
  const unten = A4.height - 90 * MM;
  if (wunsch === void 0) return oben;
  return Math.max(unten, Math.min(oben, wunsch));
}
var PAGE = {
  left: 20 * MM,
  right: A4.width - 20 * MM,
  top: A4.height - 15 * MM,
  bottom: 22 * MM
};
var PASSUNGSSPIEL = 0.05;
var POS_BREITE = 26;
var COLUMNS = [
  { key: "pos", beschriftung: "pos", width: POS_BREITE, align: "left" },
  { key: "name", beschriftung: "bezeichnung", width: 0, align: "left" },
  { key: "qty", beschriftung: "menge", width: 58, align: "right" },
  { key: "price", beschriftung: "einzelpreis", width: 72, align: "right" },
  { key: "vat", beschriftung: "umsatzsteuer", width: 38, align: "right" },
  { key: "total", beschriftung: "betrag", width: 76, align: "right" }
];
function drawInvoice(addPage, invoice, totals, context) {
  const pages = [];
  const cursor = { page: addPage(), y: PAGE.top, pageIndex: 0 };
  pages.push(cursor.page);
  const seitenanfang = context.folgeseiteOben ?? context.anschriftOben ?? PAGE.top;
  const nextPage = () => {
    cursor.page = addPage();
    cursor.pageIndex += 1;
    cursor.y = seitenanfang;
    pages.push(cursor.page);
    drawContinuationHeader(cursor, invoice, context);
  };
  const boden = context.inhaltUnten ?? PAGE.bottom + 40;
  const ensure = (needed) => {
    if (cursor.y - needed < boden) nextPage();
  };
  if (!context.eigenerBriefbogen) drawLetterhead(cursor, invoice, context);
  drawAddressAndMeta(cursor, invoice, context);
  drawTitle(cursor, invoice, context);
  if (context.textOben !== void 0 && context.textOben < cursor.y) {
    cursor.y = context.textOben;
  }
  drawIntro(cursor, invoice, context, ensure);
  drawLineTable(cursor, invoice, totals, context, ensure, nextPage);
  drawTotals(cursor, invoice, totals, context, ensure);
  drawVatBreakdown(cursor, invoice, totals, context, ensure);
  if (context.zahlungsblock !== false) drawPaymentBlock(cursor, invoice, totals, context, ensure);
  if (context.hinweise !== false) drawNotes(cursor, invoice, context, ensure);
  pages.forEach((page, index) => drawFooter(page, index, pages.length, invoice, context));
  return pages;
}
function drawLetterhead(cursor, invoice, ctx) {
  const { page } = cursor;
  const seller = invoice.seller;
  let kopfhoehe = 28;
  if (ctx.logo) {
    const maxWidth = 150;
    const maxHeight = 48;
    const scale = Math.min(maxWidth / ctx.logo.width, maxHeight / ctx.logo.height, 1);
    const width = ctx.logo.width * scale;
    const height = ctx.logo.height * scale;
    page.drawImage(ctx.logo, { x: satzRechts(ctx) - width, y: PAGE.top - height, width, height });
    kopfhoehe = height + 8;
  } else {
    drawRight(page, seller.tradingName ?? seller.name, satzRechts(ctx), PAGE.top - 12, {
      font: ctx.fonts.bold,
      size: 13,
      color: ctx.theme.accent
    });
  }
  const lines = [
    seller.address.line1,
    seller.address.line2,
    [seller.address.postcode, seller.address.city].filter(Boolean).join(" "),
    seller.contact?.phone ? `Tel. ${seller.contact.phone}` : void 0,
    seller.contact?.email
  ].filter((value) => Boolean(value));
  let y = PAGE.top - kopfhoehe;
  for (const line of lines) {
    drawRight(page, line, satzRechts(ctx), y, {
      font: ctx.fonts.regular,
      size: 8,
      color: ctx.theme.muted
    });
    y -= 10;
  }
  cursor.y = Math.min(cursor.y, y) - 6;
}
function drawAddressAndMeta(cursor, invoice, ctx) {
  const { page } = cursor;
  const addressTop = anschriftenhoehe(ctx.anschriftOben);
  if (!ctx.eigenerBriefbogen) {
    drawText(
      page,
      `${invoice.seller.name} - ${invoice.seller.address.line1} - ${invoice.seller.address.postcode ?? ""} ${invoice.seller.address.city}`,
      satzLinks(ctx),
      addressTop + 14,
      { font: ctx.fonts.regular, size: 6.5, color: ctx.theme.muted }
    );
    page.drawLine({
      start: { x: satzLinks(ctx), y: addressTop + 11 },
      end: { x: satzLinks(ctx) + 85 * MM, y: addressTop + 11 },
      thickness: 0.4,
      color: ctx.theme.hairline
    });
  }
  let y = addressTop;
  for (const line of addressLines(invoice.buyer)) {
    drawText(page, line, satzLinks(ctx), y, {
      font: ctx.fonts.regular,
      size: 10,
      color: ctx.theme.text
    });
    y -= ctx.inhaltZeile ?? 12.5;
  }
  const wort = beschriftungenMit(ctx.beschriftungen);
  const datum = (wert) => ctx.datumOhneNullen ? formatDate(wert).replace(/\b0(\d)\./g, "$1.") : formatDate(wert);
  const metaRows = [
    [wort.rechnungsnummer, invoice.number],
    [wort.rechnungsdatum, datum(invoice.issueDate)],
    [wort.leistungsdatum, invoice.deliveryDate ? datum(invoice.deliveryDate) : void 0],
    [
      wort.leistungszeitraum,
      invoice.periodStart && invoice.periodEnd ? `${datum(invoice.periodStart)} - ${datum(invoice.periodEnd)}` : void 0
    ],
    [wort.faelligAm, invoice.dueDate ? datum(invoice.dueDate) : void 0],
    [wort.kundennummer, invoice.buyer.identifier],
    [wort.leitwegId, invoice.buyerReference],
    [wort.bestellnummer, invoice.orderReference],
    [wort.projekt, invoice.projectReference]
  ];
  const erlaubt = ctx.kennzahlenfelder;
  const reihenfolge = erlaubt ?? METAFELDER;
  const gefuellt = reihenfolge.map((feld) => {
    const zeile = metaRows[METAFELDER.indexOf(feld)];
    return zeile?.[1] ? { feld, label: zeile[0], wert: zeile[1] } : void 0;
  }).filter((eintrag) => Boolean(eintrag));
  const metaY = zeichneKennzahlen(page, gefuellt, ctx, addressTop, cursor.y);
  cursor.y = Math.min(y, metaY) - 22;
}
function zeichneKennzahlen(page, zeilen, ctx, addressTop, cursorY) {
  const istFett = (feld) => ctx.kennzahlenFett ? ctx.kennzahlenFett.includes(feld) : true;
  if (zeilen.length === 0) return cursorY;
  const stellung = ctx.kennzahlen ?? "neben-anschrift";
  if (stellung === "unter-anschrift") {
    let oben = ctx.kennzahlenOben ?? addressTop - 45 * MM;
    for (let anfang = 0; anfang < zeilen.length; anfang += QUERSPALTEN) {
      const reihe = zeilen.slice(anfang, anfang + QUERSPALTEN);
      const spalten = Math.min(QUERSPALTEN, zeilen.length);
      const gleichmass = (satzRechts(ctx) - inhaltLinks(ctx)) / spalten;
      const kanten = reihe.map(({ feld }) => ctx.kennzahlenSpalten?.[feld]);
      const ausVorlage = kanten.every((kante2) => kante2 !== void 0) ? kanten : void 0;
      const kante = (nummer) => ausVorlage ? ausVorlage[nummer] : inhaltLinks(ctx) + nummer * gleichmass;
      const platzFuer = (nummer) => {
        const x = kante(nummer);
        const bis = ausVorlage ? ausVorlage[nummer + 1] ?? satzRechts(ctx) : x + gleichmass;
        return bis - x - (nummer === reihe.length - 1 ? 0 : 6);
      };
      const reihengroesse = reihe.reduce((klein, { feld, label, wert }, nummer) => {
        const schrift = istFett(feld) ? ctx.fonts.bold : ctx.fonts.regular;
        return Math.min(
          klein,
          passeGroesseEin(`${label} ${wert}`, schrift, klein, platzFuer(nummer))
        );
      }, ctx.inhaltGroesse ?? 8.5);
      for (const [nummer, { feld, label, wert }] of reihe.entries()) {
        const x = kante(nummer);
        const breite = platzFuer(nummer);
        const fett = istFett(feld);
        if (ctx.kennzahlenInline) {
          const font = fett ? ctx.fonts.bold : ctx.fonts.regular;
          const inhalt = `${label} ${wert}`;
          drawText(page, kuerzeAufBreite(inhalt, font, reihengroesse, breite), x, oben, {
            font,
            size: reihengroesse,
            /*
             * Schwarz auch ohne Auszeichnung, wenn die Vorlage schlicht ist -
             * aus demselben Grund wie im Summenblock: Sie setzt "Rechnungs-
             * datum: 12.8.2026" mager, aber in reinem Schwarz. Grau daneben
             * las sich, als sei das Datum eine Nebenangabe.
             */
            color: fett || ctx.schlichteTabelle ? ctx.theme.text : ctx.theme.muted
          });
          continue;
        }
        drawText(page, kuerzeAufBreite(label, ctx.fonts.regular, 8, breite), x, oben, {
          font: ctx.fonts.regular,
          size: 8,
          color: ctx.theme.muted
        });
        drawText(
          page,
          kuerzeAufBreite(wert, fett ? ctx.fonts.bold : ctx.fonts.regular, 8.5, breite),
          x,
          oben - 11,
          {
            font: fett ? ctx.fonts.bold : ctx.fonts.regular,
            size: 8.5,
            color: ctx.theme.text
          }
        );
      }
      oben -= 26;
    }
    return oben + 26 - 11;
  }
  const metaX = inhaltLinks(ctx) + 105 * MM;
  let metaY = stellung === "ueber-anschrift" ? Math.min(addressTop + 20 * MM, cursorY) : Math.min(addressTop + 6, cursorY);
  for (const { feld, label, wert } of zeilen) {
    drawText(page, label, metaX, metaY, {
      font: ctx.fonts.regular,
      size: 8,
      color: ctx.theme.muted
    });
    drawRight(page, wert, satzRechts(ctx), metaY, {
      font: istFett(feld) ? ctx.fonts.bold : ctx.fonts.regular,
      size: 8.5,
      color: ctx.theme.text
    });
    metaY -= KENNZAHLENZEILE;
  }
  return metaY;
}
function drawTitle(cursor, invoice, ctx) {
  const label = documentLabel(invoice.typeCode);
  if (ctx.ohneTitel === true && invoice.typeCode === "380") {
    if (ctx.inhaltZeile === void 0) cursor.y -= 6;
    return;
  }
  drawText(cursor.page, `${label} ${invoice.number}`, inhaltLinks(ctx), cursor.y, {
    font: ctx.fonts.bold,
    size: 16,
    color: ctx.theme.accent
  });
  cursor.y -= 12;
  if (invoice.precedingInvoice) {
    drawText(
      cursor.page,
      `Bezug: Rechnung ${invoice.precedingInvoice.number}` + (invoice.precedingInvoice.issueDate ? ` vom ${formatDate(invoice.precedingInvoice.issueDate)}` : ""),
      inhaltLinks(ctx),
      cursor.y,
      { font: ctx.fonts.regular, size: 8.5, color: ctx.theme.muted }
    );
    cursor.y -= 12;
  }
  cursor.y -= 10;
}
function drawIntro(cursor, invoice, ctx, ensure) {
  if (!invoice.intro) return;
  const breite = satzRechts(ctx) - inhaltLinks(ctx);
  const groesse = grundgroesse(ctx);
  const hoehe = grundzeile(ctx);
  const zeilen = wrapText(invoice.intro, ctx.fonts.regular, groesse, breite);
  ensure(zeilen.length * hoehe + grundabsatz(ctx));
  for (const zeile of zeilen) {
    if (zeile.length > 0) {
      drawText(cursor.page, zeile, inhaltLinks(ctx), cursor.y, {
        font: ctx.fonts.regular,
        size: groesse,
        color: ctx.theme.text
      });
    }
    cursor.y -= hoehe;
  }
  cursor.y -= grundabsatz(ctx);
}
function columnLayout(wort, ctx) {
  const einzug = ctx.positionsEinzug !== void 0 ? Math.max(0, ctx.positionsEinzug - ZELLENLUFT) : ctx.positionsnummern === false ? 0 : POS_BREITE;
  const stumm = /* @__PURE__ */ new Set();
  if (ctx.mengenspalten === false) stumm.add("qty").add("price");
  if (ctx.steuerspalte === false) stumm.add("vat");
  const spalten = COLUMNS.flatMap((column) => {
    if (stumm.has(column.key)) return [];
    if (column.key !== "pos") return [column];
    return einzug > 0 ? [{ ...column, width: einzug }] : [];
  });
  const fixed = spalten.reduce((acc, column) => acc + column.width, 0);
  const vorhanden = satzRechts(ctx) - inhaltLinks(ctx);
  const fehlt = MINDESTBREITE_NAME - (vorhanden - fixed);
  const faktor = fehlt > 0 ? Math.max(0.75, (fixed - fehlt) / fixed) : 1;
  const flexible = vorhanden - fixed * faktor;
  let x = inhaltLinks(ctx);
  return spalten.map((column) => {
    const width = column.width === 0 ? flexible : column.width * faktor;
    const entry = {
      key: column.key,
      label: wort[column.beschriftung],
      x,
      width,
      align: column.align
    };
    x += width;
    return entry;
  });
}
function drawTableHead(cursor, ctx) {
  if (ctx.tabellenkopf === false) {
    if (ctx.inhaltZeile === void 0) cursor.y -= 6;
    return;
  }
  const columns = columnLayout(beschriftungenMit(ctx.beschriftungen), ctx);
  const { page } = cursor;
  const schlicht = ctx.schlichteTabelle === true;
  if (schlicht) {
    page.drawLine({
      start: { x: inhaltLinks(ctx), y: cursor.y - 4 },
      end: { x: satzRechts(ctx), y: cursor.y - 4 },
      thickness: 0.6,
      color: ctx.theme.text
    });
  } else {
    page.drawRectangle({
      x: inhaltLinks(ctx),
      y: cursor.y - 4,
      width: satzRechts(ctx) - inhaltLinks(ctx),
      height: 18,
      color: ctx.theme.accent
    });
  }
  for (const column of columns) {
    if (column.key === "pos" && ctx.positionsnummern === false) continue;
    const options = {
      font: ctx.fonts.bold,
      size: 8,
      color: schlicht ? ctx.theme.text : rgb(1, 1, 1)
    };
    if (column.align === "right") {
      drawRight(page, column.label, column.x + column.width - ZELLENLUFT, cursor.y + 1, options);
    } else {
      drawText(page, column.label, column.x + ZELLENLUFT, cursor.y + 1, options);
    }
  }
  cursor.y -= 20;
}
function drawLineTable(cursor, invoice, totals, ctx, ensure, _nextPage) {
  const columns = columnLayout(beschriftungenMit(ctx.beschriftungen), ctx);
  const nameColumn = columns.find((c) => c.key === "name");
  drawTableHead(cursor, ctx);
  const auszeichnung = ctx.positionsauszeichnung !== false;
  const nameSchrift = auszeichnung ? ctx.fonts.bold : ctx.fonts.regular;
  const nameGroesse = grundgroesse(ctx);
  const nameHoehe = grundzeile(ctx);
  const zusatzGroesse = auszeichnung ? nameGroesse - 1 : nameGroesse;
  const zusatzHoehe = auszeichnung ? nameHoehe - 1.5 : nameHoehe;
  const zusatzFarbe = auszeichnung ? ctx.theme.muted : ctx.theme.text;
  invoice.lines.forEach((line, index) => {
    const nameWidth = (nameColumn?.width ?? 200) - 8;
    const nameLines = wrapText(line.name, nameSchrift, nameGroesse, nameWidth);
    const descriptionLines = line.description ? wrapText(line.description, ctx.fonts.regular, zusatzGroesse, nameWidth) : [];
    const periodText = line.periodStart && line.periodEnd ? `Zeitraum ${formatDate(line.periodStart)} - ${formatDate(line.periodEnd)}` : void 0;
    const extraLines = [
      ...descriptionLines,
      ...periodText ? [periodText] : [],
      ...line.attributes.map((a) => `${a.name}: ${a.value}`)
    ];
    const trennluft = auszeichnung || extraLines.length === 0 ? 0 : grundabsatz(ctx);
    const inhaltHoehe = nameLines.length * nameHoehe + trennluft + extraLines.length * zusatzHoehe;
    const rowHeight = ctx.inhaltAbsatz !== void 0 && ctx.schlichteTabelle === true ? inhaltHoehe + grundabsatz(ctx) - grundzeile(ctx) : ZEILE_OBEN + inhaltHoehe + ZEILE_UNTEN;
    ensure(rowHeight + 4);
    if (cursor.y === PAGE.top) drawTableHead(cursor, ctx);
    if (index % 2 === 1 && ctx.schlichteTabelle !== true) {
      cursor.page.drawRectangle({
        x: inhaltLinks(ctx),
        y: cursor.y - rowHeight + 10,
        width: satzRechts(ctx) - inhaltLinks(ctx),
        height: rowHeight,
        color: ctx.theme.zebra
      });
    }
    const baseY = cursor.y;
    const untenSetzen = ctx.betragUnten === true && ctx.mengenspalten === false;
    const zahlenY = untenSetzen ? baseY - (nameLines.length - 1) * nameHoehe - trennluft - extraLines.length * zusatzHoehe : baseY;
    const cell = (key, text2, bold = false, size = nameGroesse) => {
      const column = columns.find((c) => c.key === key);
      if (!column) return;
      const options = {
        font: bold ? ctx.fonts.bold : ctx.fonts.regular,
        size,
        color: ctx.theme.text
      };
      if (column.align === "right") {
        const kante = column.key === "total" && ctx.schlichteTabelle === true ? satzRechts(ctx) : column.x + column.width - ZELLENLUFT;
        drawRight(cursor.page, text2, kante, zahlenY, options);
      } else {
        drawText(cursor.page, text2, column.x + ZELLENLUFT, zahlenY, options);
      }
    };
    if (ctx.positionsnummern !== false) cell("pos", line.id);
    cell("qty", `${formatQuantity(line.quantity)} ${unitLabel(line.unitCode)}`);
    cell("price", formatAmount(line.unitPrice, void 0, line.unitPrice % 1 === 0 ? 2 : 2));
    cell(
      "vat",
      line.vat.category === "S" ? `${formatQuantity(line.vat.rate)} %` : line.vat.category
    );
    cell(
      "total",
      formatAmount(totals.lineAmounts[index] ?? 0, ctx.waehrungswort),
      auszeichnung
    );
    let textY = baseY;
    for (const text2 of nameLines) {
      drawText(cursor.page, text2, (nameColumn?.x ?? inhaltLinks(ctx)) + ZELLENLUFT, textY, {
        font: nameSchrift,
        size: nameGroesse,
        color: ctx.theme.text
      });
      textY -= nameHoehe;
    }
    textY -= trennluft;
    for (const text2 of extraLines) {
      drawText(cursor.page, text2, (nameColumn?.x ?? inhaltLinks(ctx)) + ZELLENLUFT, textY, {
        font: ctx.fonts.regular,
        size: zusatzGroesse,
        color: zusatzFarbe
      });
      textY -= zusatzHoehe;
    }
    cursor.y -= rowHeight;
    if (ctx.schlichteTabelle !== true) {
      cursor.page.drawLine({
        start: { x: inhaltLinks(ctx), y: cursor.y + 7 },
        end: { x: satzRechts(ctx), y: cursor.y + 7 },
        thickness: 0.4,
        color: ctx.theme.hairline
      });
    }
  });
  cursor.y -= ctx.inhaltAbsatz !== void 0 && ctx.schlichteTabelle === true ? grundabsatz(ctx) : 10;
}
function drawTotals(cursor, invoice, totals, ctx, ensure) {
  const wort = beschriftungenMit(ctx.beschriftungen);
  const waehrung = ctx.waehrungswort ?? invoice.currency;
  const rows = [];
  rows.push([wort.zwischensummeNetto, formatAmount(totals.lineTotal, waehrung), false]);
  for (const ac of invoice.allowancesCharges) {
    rows.push([
      `${ac.isCharge ? wort.zuschlag : wort.abschlag}${ac.reason ? ` (${ac.reason})` : ""}`,
      formatAmount(ac.isCharge ? ac.amount : -ac.amount, waehrung),
      false
    ]);
  }
  if (totals.allowanceTotal !== 0 || totals.chargeTotal !== 0) {
    rows.push([wort.gesamtsummeNetto, formatAmount(totals.taxBasisTotal, waehrung), false]);
  }
  for (const tax of totals.vatBreakdown) {
    const label = tax.category === "S" ? `zzgl. ${formatQuantity(tax.rate)} % ${wort.steuerkuerzel}` + (ctx.steuergrundlage === false ? "" : ` auf ${formatAmount(tax.taxableAmount)}`) : `${vatCategoryLabel(tax.category)} auf ${formatAmount(tax.taxableAmount)}`;
    rows.push([label, formatAmount(tax.taxAmount, waehrung), false]);
  }
  if (totals.roundingAmount !== 0) {
    rows.push([wort.rundung, formatAmount(totals.roundingAmount, waehrung), false]);
  }
  const endsumme = invoice.typeCode === "380" && wort.gesamtbetrag !== STANDARD_BESCHRIFTUNGEN.gesamtbetrag ? wort.gesamtbetrag : `${documentLabel(invoice.typeCode)}sbetrag`;
  rows.push([endsumme, formatAmount(totals.grandTotal, waehrung), true]);
  if (totals.paidAmount !== 0) {
    rows.push([wort.bereitsGezahlt, formatAmount(-totals.paidAmount, waehrung), false]);
    rows.push([wort.zahlbetrag, formatAmount(totals.duePayable, waehrung), true]);
  }
  const zeilenhoehe = (emphasised) => ctx.schlichteTabelle ? ctx.inhaltAbsatz ?? (emphasised ? SUMMENZEILE_SCHLICHT_STARK : SUMMENZEILE_SCHLICHT) : emphasised ? 16 : 13;
  const boxLeft = ctx.schlichteTabelle ? inhaltLinks(ctx) : Math.max(inhaltLinks(ctx), satzRechts(ctx) - SUMMENBREITE);
  const schlicht = ctx.schlichteTabelle === true;
  const betragslinks = satzRechts(ctx) - BETRAGSSPALTE;
  const gesetzt = rows.map(([label, value, emphasised]) => {
    const font = emphasised ? ctx.fonts.bold : ctx.fonts.regular;
    const labelfont = emphasised ? ctx.fonts.bold : (ctx.summenlabelKraeftig ? ctx.fonts.kraeftig : void 0) ?? ctx.fonts.regular;
    const size = ctx.inhaltGroesse ?? (emphasised ? 10 : 8.5);
    const rechteKante = schlicht ? ctx.summenlabelRechts ?? betragslinks - 10 : satzRechts(ctx);
    const platz = schlicht ? rechteKante - boxLeft : satzRechts(ctx) - gekernteBreite(font, value, size) - 8 - boxLeft;
    const zeilen = wrapText(label, labelfont, size, Math.max(40, platz));
    return {
      value,
      emphasised,
      font,
      labelfont,
      size,
      rechteKante,
      zeilen,
      hoehe: zeilenhoehe(emphasised) + (zeilen.length - 1) * (size + 2)
    };
  });
  ensure(gesetzt.reduce((summe, zeile) => summe + zeile.hoehe, 0) + 24);
  const fein = ctx.striche?.fein ?? 0.4;
  const stark = ctx.striche?.stark ?? 0.8;
  if (schlicht) {
    const strichhoehe = ctx.striche?.abstand ?? 13;
    cursor.page.drawLine({
      start: { x: boxLeft, y: cursor.y + strichhoehe },
      end: { x: satzRechts(ctx), y: cursor.y + strichhoehe },
      thickness: fein,
      color: ctx.theme.hairline
    });
  }
  for (const { value, emphasised, font, labelfont, size, rechteKante, zeilen, hoehe } of gesetzt) {
    if (emphasised && !schlicht) {
      cursor.page.drawLine({
        start: { x: boxLeft, y: cursor.y + 11 },
        end: { x: satzRechts(ctx), y: cursor.y + 11 },
        thickness: 0.8,
        color: ctx.theme.accent
      });
    }
    const farbe2 = emphasised || schlicht ? ctx.theme.text : ctx.theme.muted;
    for (const [nummer, teil] of zeilen.entries()) {
      const y = cursor.y - nummer * (size + 2);
      if (schlicht) {
        drawRight(cursor.page, teil, rechteKante, y, { font: labelfont, size, color: farbe2 });
      } else {
        drawText(cursor.page, teil, boxLeft, y, { font: labelfont, size, color: farbe2 });
      }
    }
    drawRight(cursor.page, value, satzRechts(ctx), cursor.y, { font, size, color: ctx.theme.text });
    if (schlicht) {
      const staerke = emphasised ? stark : fein;
      const strichY = cursor.y - hoehe + 12 + staerke / 2;
      cursor.page.drawLine({
        start: { x: betragslinks, y: strichY },
        end: { x: satzRechts(ctx), y: strichY },
        thickness: staerke,
        color: emphasised ? ctx.theme.text : ctx.theme.hairline
      });
    }
    cursor.y -= hoehe;
  }
  cursor.y -= 8;
}
function drawVatBreakdown(cursor, invoice, totals, ctx, ensure) {
  const reasons = totals.vatBreakdown.filter((tax) => tax.exemptionReason);
  if (reasons.length === 0) return;
  ensure(reasons.length * 12 + 16);
  for (const tax of reasons) {
    drawText(
      cursor.page,
      `${vatCategoryLabel(tax.category)}: ${tax.exemptionReason}`,
      inhaltLinks(ctx),
      cursor.y,
      {
        font: ctx.fonts.regular,
        size: 8,
        color: ctx.theme.muted
      }
    );
    cursor.y -= 11;
  }
  cursor.y -= 8;
  void invoice;
}
function drawPaymentBlock(cursor, invoice, totals, ctx, ensure) {
  const payment = invoice.payment;
  const lines = [];
  if (!ctx.zahlungszielImBriefpapier) {
    const skonto = payment?.skonto?.length ? skontosatz(payment.skonto, {
      rechnungsdatum: invoice.issueDate,
      zahlbetrag: totals.duePayable,
      waehrung: ctx.waehrungswort ?? invoice.currency,
      faelligAm: invoice.dueDate
    }) : void 0;
    if (skonto) lines.push(skonto);
    if (payment?.terms) lines.push(payment.terms);
    else if (!skonto && invoice.dueDate) {
      lines.push(
        `Zahlbar ohne Abzug bis zum ${formatDate(invoice.dueDate)} auf das unten genannte Konto.`
      );
    }
  }
  if (payment?.iban) {
    lines.push(
      [
        payment.accountName ? `Kontoinhaber: ${payment.accountName}` : void 0,
        `IBAN: ${formatIban(payment.iban)}`,
        payment.bic ? `BIC: ${payment.bic}` : void 0
      ].filter(Boolean).join("   ")
    );
  }
  if (payment?.remittanceInformation) {
    lines.push(`Verwendungszweck: ${payment.remittanceInformation}`);
  } else if (payment?.iban) {
    lines.push(`Verwendungszweck: ${invoice.number}`);
  }
  if (payment?.meansCode === "59") {
    lines.push(
      `Der Betrag von ${formatAmount(totals.duePayable, ctx.waehrungswort ?? invoice.currency)} wird per SEPA-Lastschrift eingezogen.` + (payment.mandateReference ? ` Mandatsreferenz: ${payment.mandateReference}` : "")
    );
  }
  if (lines.length === 0) return;
  ensure(lines.length * 12 + 30);
  drawText(cursor.page, beschriftungenMit(ctx.beschriftungen).zahlung, inhaltLinks(ctx), cursor.y, {
    font: ctx.fonts.bold,
    size: 9,
    color: ctx.theme.text
  });
  cursor.y -= 13;
  for (const line of lines) {
    for (const wrapped of wrapText(
      line,
      ctx.fonts.regular,
      8.5,
      satzRechts(ctx) - inhaltLinks(ctx)
    )) {
      drawText(cursor.page, wrapped, inhaltLinks(ctx), cursor.y, {
        font: ctx.fonts.regular,
        size: 8.5,
        color: ctx.theme.text
      });
      cursor.y -= 11;
    }
  }
  cursor.y -= 8;
}
function drawNotes(cursor, invoice, ctx, ensure) {
  if (invoice.notes.length === 0) return;
  ensure(invoice.notes.length * 14 + 10);
  for (const note of invoice.notes) {
    for (const wrapped of wrapText(
      note.text,
      ctx.fonts.regular,
      8.5,
      satzRechts(ctx) - inhaltLinks(ctx)
    )) {
      drawText(cursor.page, wrapped, inhaltLinks(ctx), cursor.y, {
        font: ctx.fonts.regular,
        size: 8.5,
        color: ctx.theme.muted
      });
      cursor.y -= 11;
    }
    cursor.y -= 4;
  }
}
function drawContinuationHeader(cursor, invoice, ctx) {
  const oben = cursor.y;
  drawText(
    cursor.page,
    `${documentLabel(invoice.typeCode)} ${invoice.number} - Fortsetzung`,
    inhaltLinks(ctx),
    oben - 6,
    {
      font: ctx.fonts.bold,
      size: grundgroesse(ctx),
      // Schwarz, wo die Vorlage nicht ueber Grauwerte staffelt.
      color: ctx.schlichteTabelle ? ctx.theme.text : ctx.theme.muted
    }
  );
  cursor.y = oben - 6 - (ctx.inhaltAbsatz !== void 0 ? grundabsatz(ctx) : 24);
}
function drawFooter(page, index, total, invoice, ctx) {
  const seller = invoice.seller;
  const y = PAGE.bottom;
  if (ctx.eigeneFusszeile === false) {
    if (total > 1) {
      drawRight(page, `Seite ${index + 1} von ${total}`, satzRechts(ctx), y + 16, {
        font: ctx.fonts.regular,
        size: 7,
        color: ctx.theme.muted
      });
    }
    return;
  }
  page.drawLine({
    start: { x: satzLinks(ctx), y: y + 26 },
    end: { x: satzRechts(ctx), y: y + 26 },
    thickness: 0.4,
    color: ctx.theme.hairline
  });
  const identity = [
    seller.name,
    seller.legalRegistrationId ? `Register: ${seller.legalRegistrationId}` : void 0,
    seller.vatId ? `USt-IdNr.: ${seller.vatId}` : void 0,
    seller.taxNumber ? `Steuernummer: ${seller.taxNumber}` : void 0
  ].filter(Boolean).join("  |  ");
  const options = { font: ctx.fonts.regular, size: 7, color: ctx.theme.muted };
  drawText(page, identity, satzLinks(ctx), y + 16, options);
  if (ctx.footerNote) drawText(page, ctx.footerNote, satzLinks(ctx), y + 7, options);
  drawRight(page, `Seite ${index + 1} von ${total}`, satzRechts(ctx), y + 16, options);
  drawRight(
    page,
    "Diese Rechnung enth\xE4lt strukturierte Daten nach ZUGFeRD 2.3.",
    satzRechts(ctx),
    y + 7,
    {
      ...options,
      size: 6.5
    }
  );
}
function drawText(page, text2, x, y, options) {
  if (zeichneGekernt(page, text2, x, y, options.font, options.size, options.color)) return;
  page.drawText(text2, { x, y, font: options.font, size: options.size, color: options.color });
}
function drawRight(page, text2, right, y, options) {
  const width = gekernteBreite(options.font, text2, options.size);
  drawText(page, text2, right - width, y, options);
}
function kennzahlenrahmen(stellung, zeilen, obergrenze = PAGE.top, anschriftOben, satzspiegel) {
  const ctx = { satzspiegel };
  const addressTop = anschriftenhoehe(anschriftOben);
  if (stellung === "unter-anschrift") {
    const oben = addressTop - 45 * MM;
    const reihen = Math.ceil(Math.max(1, zeilen) / QUERSPALTEN);
    return {
      x1: satzLinks(ctx),
      y1: oben - (reihen - 1) * 26 - KENNZAHLENZEILE,
      x2: satzRechts(ctx),
      y2: oben + 9
    };
  }
  const start = stellung === "ueber-anschrift" ? Math.min(addressTop + 20 * MM, obergrenze) : Math.min(addressTop + 6, obergrenze);
  return {
    x1: satzLinks(ctx) + 105 * MM,
    y1: start - zeilen * KENNZAHLENZEILE,
    x2: satzRechts(ctx),
    y2: start + 9
  };
}
function kuerzeAufBreite(text2, font, size, maxWidth) {
  if (maxWidth <= 0 || gekernteBreite(font, text2, size) <= maxWidth + PASSUNGSSPIEL) return text2;
  let gekuerzt = text2;
  while (gekuerzt.length > 1 && gekernteBreite(font, `${gekuerzt}\u2026`, size) > maxWidth) {
    gekuerzt = gekuerzt.slice(0, -1);
  }
  return `${gekuerzt.trimEnd()}\u2026`;
}
function passeGroesseEin(text2, font, wunsch, maxWidth, mindest = wunsch * 0.85) {
  if (maxWidth <= 0) return wunsch;
  const spiel = PASSUNGSSPIEL;
  let groesse = wunsch;
  while (groesse > mindest && gekernteBreite(font, text2, groesse) > maxWidth + spiel) {
    groesse -= 0.1;
  }
  return Math.round(groesse * 10) / 10;
}
function wrapText(text2, font, size, maxWidth) {
  if (/[\r\n]/.test(text2)) {
    return text2.split(/\r?\n/).flatMap(
      (absatz) => absatz.trim().length === 0 ? [""] : wrapText(absatz, font, size, maxWidth)
    );
  }
  const words = text2.split(/\s+/).filter(Boolean);
  const lines = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (gekernteBreite(font, candidate, size) <= maxWidth) {
      current = candidate;
      continue;
    }
    if (current) lines.push(current);
    if (gekernteBreite(font, word, size) <= maxWidth) {
      current = word;
      continue;
    }
    let chunk = "";
    for (const char of word) {
      if (gekernteBreite(font, chunk + char, size) > maxWidth) {
        lines.push(chunk);
        chunk = char;
      } else chunk += char;
    }
    current = chunk;
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [""];
}
function addressLines(party) {
  return [
    party.name,
    party.tradingName && party.tradingName !== party.name ? party.tradingName : void 0,
    party.contact?.name,
    party.address.line1,
    party.address.line2,
    [party.address.postcode, party.address.city].filter(Boolean).join(" "),
    party.address.countryCode !== "DE" ? party.address.countryCode : void 0
  ].filter((value) => Boolean(value));
}
function formatIban(iban) {
  return iban.replace(/\s/g, "").replace(/(.{4})/g, "$1 ").trim();
}
function documentLabel(typeCode) {
  switch (typeCode) {
    case "381":
      return "Gutschrift";
    case "384":
      return "Rechnungskorrektur";
    case "386":
      return "Abschlagsrechnung";
    case "389":
      return "Gutschrift (Selbstfakturierung)";
    default:
      return "Rechnung";
  }
}
function vatCategoryLabel(category) {
  switch (category) {
    case "AE":
      return "Steuerschuldnerschaft des Leistungsempfaengers";
    case "K":
      return "Innergemeinschaftliche Lieferung";
    case "G":
      return "Ausfuhrlieferung";
    case "E":
      return "Steuerbefreit";
    case "O":
      return "Nicht steuerbar";
    case "Z":
      return "Nullsatz";
    default:
      return "Umsatzsteuer";
  }
}
function unitLabel(unitCode) {
  switch (unitCode) {
    case "C62":
      return "Stk.";
    case "HUR":
      return "Std.";
    case "DAY":
      return "Tage";
    case "MON":
      return "Mon.";
    case "KGM":
      return "kg";
    case "MTR":
      return "m";
    case "MTK":
      return "qm";
    case "LTR":
      return "l";
    case "KMT":
      return "km";
    case "LS":
      return "pausch.";
    default:
      return unitCode;
  }
}

// src/pdf/gestaltung.ts
function farbeAusHex(hex) {
  const sauber = hex.trim().replace(/^#/, "");
  const voll = sauber.length === 3 ? sauber.split("").map((z) => z + z).join("") : sauber;
  if (!/^[0-9a-fA-F]{6}$/.test(voll)) return void 0;
  const wert = parseInt(voll, 16);
  return rgb2((wert >> 16 & 255) / 255, (wert >> 8 & 255) / 255, (wert & 255) / 255);
}
function themaMitAkzent(hex) {
  if (!hex) return DEFAULT_THEME;
  const akzent = farbeAusHex(hex);
  return akzent ? { ...DEFAULT_THEME, accent: akzent } : DEFAULT_THEME;
}
function istPng(bytes) {
  const kennung = [137, 80, 78, 71, 13, 10, 26, 10];
  if (bytes.length < kennung.length) return false;
  return kennung.every((byte, i) => bytes[i] === byte);
}
function pngFarbtyp(bytes) {
  const stelle = 8 + 4 + 4 + 4 + 4 + 1;
  if (bytes.length <= stelle) return void 0;
  if (String.fromCharCode(...bytes.subarray(12, 16)) !== "IHDR") return void 0;
  return bytes[stelle];
}
function alsHex(farbe2) {
  const teil = (v) => Math.max(0, Math.min(255, Math.round(v * 255))).toString(16).padStart(2, "0").toUpperCase();
  return `#${teil(farbe2.r)}${teil(farbe2.g)}${teil(farbe2.b)}`;
}

// src/pdf/briefpapier.ts
var farbe = (f) => rgb3(f.r, f.g, f.b);
var gedreht = (y, hoehe) => hoehe - y;
var geschuetzt = (text2) => text2.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function alsSvg(papier, schriftfamilie = "Inter, Helvetica, sans-serif") {
  const { breite, hoehe } = papier.seite;
  const zeilen = [];
  zeilen.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${breite.toFixed(2)}" height="${hoehe.toFixed(2)}" viewBox="0 0 ${breite.toFixed(2)} ${hoehe.toFixed(2)}">`
  );
  zeilen.push(`  <rect width="${breite.toFixed(2)}" height="${hoehe.toFixed(2)}" fill="#FFFFFF"/>`);
  for (const p of papier.pfade) {
    const fuellung = p.fuellung ? `fill="${alsHex(p.fuellung)}"` : 'fill="none"';
    const strich = p.strich ? ` stroke="${alsHex(p.strich)}" stroke-width="${Math.max(0.1, p.staerke).toFixed(2)}"` : "";
    zeilen.push(`  <path d="${p.d}" ${fuellung}${strich}/>`);
  }
  for (const t of papier.texte) {
    const mass = t.breite > 0 ? ` textLength="${t.breite.toFixed(2)}" lengthAdjust="spacing"` : "";
    zeilen.push(
      `  <text x="${t.x.toFixed(2)}" y="${gedreht(t.y, hoehe).toFixed(2)}" font-family="${schriftfamilie}" font-size="${t.groesse.toFixed(2)}"${mass}>${geschuetzt(t.text)}</text>`
    );
  }
  zeilen.push("</svg>");
  return zeilen.join("\n");
}
function zeichneBriefpapier(seite, papier, schrift, versatz = { x: 0, y: 0 }) {
  const ursprung = { x: versatz.x, y: papier.seite.hoehe + versatz.y };
  for (const p of papier.pfade) {
    if (p.beschnitt) {
      seite.pushOperators(
        PDFOperator3.of(PDFOperatorNames3.PushGraphicsState),
        PDFOperator3.of(PDFOperatorNames3.AppendRectangle, [
          PDFNumber.of(p.beschnitt.x + versatz.x),
          PDFNumber.of(p.beschnitt.y + versatz.y),
          PDFNumber.of(p.beschnitt.breite),
          PDFNumber.of(p.beschnitt.hoehe)
        ]),
        PDFOperator3.of(PDFOperatorNames3.ClipNonZero),
        PDFOperator3.of(PDFOperatorNames3.EndPath)
      );
    }
    seite.drawSvgPath(p.d, {
      ...ursprung,
      color: p.fuellung ? farbe(p.fuellung) : void 0,
      borderColor: p.strich ? farbe(p.strich) : void 0,
      borderWidth: p.strich ? Math.max(0.1, p.staerke) : void 0
    });
    if (p.beschnitt) {
      seite.pushOperators(PDFOperator3.of(PDFOperatorNames3.PopGraphicsState));
    }
  }
  const fehlend = /* @__PURE__ */ new Set();
  const zeichenbar = (text2) => {
    let sauber = "";
    for (const zeichen of text2) {
      try {
        schrift.widthOfTextAtSize(zeichen, 10);
        sauber += zeichen;
      } catch {
        fehlend.add(zeichen);
      }
    }
    return sauber;
  };
  const schluessel2 = seite.node.newFontDictionaryKey(schrift.name);
  seite.node.setFontDictionary(schluessel2, schrift.ref);
  const befehle = [];
  let gezeichnet = 0;
  let gestreckt = 0;
  for (const t of papier.texte) {
    const text2 = zeichenbar(t.text);
    if (!text2.trim()) continue;
    const groesse = Math.max(1, t.groesse);
    const ist = schrift.widthOfTextAtSize(text2, groesse);
    let streckung = 100;
    if (t.breite > 0 && ist > 0) {
      const verhaeltnis = t.breite / ist * 100;
      if (verhaeltnis >= 50 && verhaeltnis <= 200) {
        streckung = verhaeltnis;
        gestreckt += 1;
      }
    }
    befehle.push(
      PDFOperator3.of(PDFOperatorNames3.PushGraphicsState),
      PDFOperator3.of(PDFOperatorNames3.BeginText),
      PDFOperator3.of(PDFOperatorNames3.SetFontAndSize, [schluessel2, PDFNumber.of(groesse)]),
      PDFOperator3.of(PDFOperatorNames3.SetTextHorizontalScaling, [
        PDFNumber.of(Number(streckung.toFixed(3)))
      ]),
      PDFOperator3.of(PDFOperatorNames3.SetTextMatrix, [
        PDFNumber.of(1),
        PDFNumber.of(0),
        PDFNumber.of(0),
        PDFNumber.of(1),
        PDFNumber.of(Number((t.x + versatz.x).toFixed(3))),
        PDFNumber.of(Number((t.y + versatz.y).toFixed(3)))
      ]),
      PDFOperator3.of(PDFOperatorNames3.ShowText, [schrift.encodeText(text2)]),
      PDFOperator3.of(PDFOperatorNames3.EndText),
      PDFOperator3.of(PDFOperatorNames3.PopGraphicsState)
    );
    gezeichnet += 1;
  }
  seite.pushOperators(...befehle);
  return {
    pfade: papier.pfade.length,
    texte: gezeichnet,
    eingepasst: gestreckt,
    fehlendeZeichen: [...fehlend]
  };
}

// src/pdf/vorlagenschrift.ts
import {
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber as PDFNumber2,
  PDFObjectCopier,
  PDFOperator as PDFOperator4,
  PDFOperatorNames as PDFOperatorNames4,
  PDFRef
} from "pdf-lib";
var zahl = (wert) => PDFNumber2.of(Number(wert.toFixed(4)));
var alsHexString = (bytes) => PDFHexString.of(bytes.map((b) => (b & 255).toString(16).padStart(2, "0")).join(""));
async function bereiteVorlagenschrift(zielDoc, papier, quelle, quellseite = 0) {
  const quellDoc = await PDFDocument.load(quelle, { throwOnInvalidObject: false });
  const quellRessourcen = quellDoc.getPage(quellseite).node.Resources();
  const quellSchriften = quellRessourcen?.lookupMaybe(PDFName.of("Font"), PDFDict);
  const kopierer = PDFObjectCopier.for(quellDoc.context, zielDoc.context);
  const verweise = /* @__PURE__ */ new Map();
  const namen = [];
  for (const name of new Set(papier.laeufe.map((lauf) => lauf.schrift))) {
    const verweis = quellSchriften?.get(PDFName.of(name));
    if (!verweis) continue;
    const kopie = kopierer.copy(verweis);
    verweise.set(name, kopie instanceof PDFRef ? kopie : zielDoc.context.register(kopie));
    namen.push(name);
  }
  return {
    schriften: namen,
    setze: (seite, bogen, versatz = { x: 0, y: 0 }) => setzeAufSeite(seite, bogen, verweise, versatz)
  };
}
function setzeAufSeite(seite, papier, verweise, versatz) {
  const schluessel2 = /* @__PURE__ */ new Map();
  for (const [name, ref] of verweise) {
    const zielname = seite.node.newFontDictionaryKey("BP");
    seite.node.setFontDictionary(zielname, ref);
    schluessel2.set(name, zielname);
  }
  const befehle = [];
  let gesetzt = 0;
  let uebersprungen = 0;
  let letzteFarbe;
  for (const lauf of papier.laeufe) {
    const schrift = schluessel2.get(lauf.schrift);
    if (!schrift) {
      uebersprungen += 1;
      continue;
    }
    befehle.push(PDFOperator4.of(PDFOperatorNames4.PushGraphicsState));
    if (!letzteFarbe || letzteFarbe.r !== lauf.farbe.r || letzteFarbe.g !== lauf.farbe.g || letzteFarbe.b !== lauf.farbe.b) {
      befehle.push(
        PDFOperator4.of(PDFOperatorNames4.NonStrokingColorRgb, [
          zahl(lauf.farbe.r),
          zahl(lauf.farbe.g),
          zahl(lauf.farbe.b)
        ])
      );
      letzteFarbe = lauf.farbe;
    }
    const matrix = [...lauf.matrix];
    matrix[4] = (matrix[4] ?? 0) + versatz.x;
    matrix[5] = (matrix[5] ?? 0) + versatz.y;
    befehle.push(
      PDFOperator4.of(PDFOperatorNames4.BeginText),
      PDFOperator4.of(PDFOperatorNames4.SetFontAndSize, [schrift, zahl(lauf.groesse)]),
      /*
       * Zeichen- und Wortabstand muessen mit, sonst geht der Blocksatz
       * verloren: Die Vorlage gleicht ihre Fusszeile ueber `Tw` aus, und ohne
       * ihn endet die Zeile zu frueh - der Trennstrich am rechten Rand steht
       * dann frei.
       */
      PDFOperator4.of(PDFOperatorNames4.SetCharacterSpacing, [zahl(lauf.zeichenabstand)]),
      PDFOperator4.of(PDFOperatorNames4.SetWordSpacing, [zahl(lauf.wortabstand)]),
      PDFOperator4.of(PDFOperatorNames4.SetTextHorizontalScaling, [zahl(lauf.streckung * 100)]),
      PDFOperator4.of(PDFOperatorNames4.SetTextMatrix, matrix.map(zahl)),
      PDFOperator4.of(PDFOperatorNames4.ShowTextAdjusted, [
        seite.doc.context.obj(
          lauf.stuecke.map(
            (teil) => Array.isArray(teil) ? alsHexString(teil) : zahl(teil)
          )
        )
      ]),
      PDFOperator4.of(PDFOperatorNames4.EndText),
      PDFOperator4.of(PDFOperatorNames4.PopGraphicsState)
    );
    gesetzt += 1;
  }
  seite.pushOperators(...befehle);
  return { laeufe: gesetzt, schriften: [...verweise.keys()], uebersprungen };
}
async function setzeMitVorlagenschrift(zielSeite, papier, quelle, quellseite = 0) {
  const setzer = await bereiteVorlagenschrift(zielSeite.doc, papier, quelle, quellseite);
  return setzer.setze(zielSeite, papier);
}
function schriftenImBriefkopf(laeufe) {
  return [...new Set(laeufe.map((lauf) => lauf.schrift))].sort();
}

// src/pdf/xmp.ts
var BOM = String.fromCharCode(65279);
var FX_PROPERTIES = [
  ["DocumentFileName", "name of the embedded XML invoice file"],
  ["DocumentType", "INVOICE"],
  ["Version", "The actual version of the standard applying to the embedded XML document"],
  ["ConformanceLevel", "The conformance level of the embedded XML document"]
];
function buildXmp(options) {
  const part = options.pdfaPart ?? 3;
  const conformance = options.pdfaConformance ?? "B";
  const version = options.facturxVersion ?? "1.0";
  const e = escapeXml;
  const properties = FX_PROPERTIES.map(
    ([name, description]) => `          <rdf:li rdf:parseType="Resource">
           <pdfaProperty:name>${e(name)}</pdfaProperty:name>
           <pdfaProperty:valueType>Text</pdfaProperty:valueType>
           <pdfaProperty:category>external</pdfaProperty:category>
           <pdfaProperty:description>${e(description)}</pdfaProperty:description>
          </rdf:li>`
  ).join("\n");
  return `<?xpacket begin="${BOM}" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="erechnung-core">
 <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
  <rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/">
   <dc:title>
    <rdf:Alt>
     <rdf:li xml:lang="x-default">${e(options.title)}</rdf:li>
    </rdf:Alt>
   </dc:title>
   <dc:creator>
    <rdf:Seq>
     <rdf:li>${e(options.author)}</rdf:li>
    </rdf:Seq>
   </dc:creator>
   <dc:description>
    <rdf:Alt>
     <rdf:li xml:lang="x-default">${e(options.subject)}</rdf:li>
    </rdf:Alt>
   </dc:description>
  </rdf:Description>
  <rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/">
   <xmp:CreatorTool>${e(options.creatorTool)}</xmp:CreatorTool>
   <xmp:CreateDate>${e(options.createDate)}</xmp:CreateDate>
   <xmp:ModifyDate>${e(options.modifyDate)}</xmp:ModifyDate>
  </rdf:Description>
  <rdf:Description rdf:about="" xmlns:pdf="http://ns.adobe.com/pdf/1.3/">
   <pdf:Producer>${e(options.producer)}</pdf:Producer>
   <pdf:Keywords>${e(options.keywords ?? "")}</pdf:Keywords>
  </rdf:Description>
  <rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/">
   <pdfaid:part>${part}</pdfaid:part>
   <pdfaid:conformance>${conformance}</pdfaid:conformance>
  </rdf:Description>
  <rdf:Description rdf:about=""
    xmlns:pdfaExtension="http://www.aiim.org/pdfa/ns/extension/"
    xmlns:pdfaSchema="http://www.aiim.org/pdfa/ns/schema#"
    xmlns:pdfaProperty="http://www.aiim.org/pdfa/ns/property#">
   <pdfaExtension:schemas>
    <rdf:Bag>
     <rdf:li rdf:parseType="Resource">
      <pdfaSchema:schema>Factur-X PDFA Extension Schema</pdfaSchema:schema>
      <pdfaSchema:namespaceURI>urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#</pdfaSchema:namespaceURI>
      <pdfaSchema:prefix>fx</pdfaSchema:prefix>
      <pdfaSchema:property>
       <rdf:Seq>
${properties}
       </rdf:Seq>
      </pdfaSchema:property>
     </rdf:li>
    </rdf:Bag>
   </pdfaExtension:schemas>
  </rdf:Description>
  <rdf:Description rdf:about="" xmlns:fx="urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#">
   <fx:DocumentType>INVOICE</fx:DocumentType>
   <fx:DocumentFileName>${e(options.documentFileName)}</fx:DocumentFileName>
   <fx:Version>${e(version)}</fx:Version>
   <fx:ConformanceLevel>${e(options.conformanceLevel)}</fx:ConformanceLevel>
  </rdf:Description>
 </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>
`;
}
function xmpDate(date) {
  const pad = (n, size = 2) => String(Math.floor(Math.abs(n))).padStart(size, "0");
  const offset = -date.getTimezoneOffset();
  const sign = offset >= 0 ? "+" : "-";
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}${sign}${pad(offset / 60)}:${pad(offset % 60)}`;
}

// src/pdf/zeichenvorrat.ts
import fontkit2 from "@pdf-lib/fontkit";
var ZeichenvorratFehler = class extends Error {
  constructor(nachricht) {
    super(nachricht);
    this.name = "ZeichenvorratFehler";
  }
};
var UNSICHTBAR = /* @__PURE__ */ new Set([
  173,
  // weiches Trennzeichen
  8203,
  // unsichtbares Leerzeichen
  8204,
  // Nichtverbinder
  8205,
  // Verbinder
  8206,
  // Schreibrichtung links-nach-rechts
  8207,
  // Schreibrichtung rechts-nach-links
  8288,
  // Wortverbinder
  65279
  // Bytereihenfolge-Markierung
]);
function ohneUnsichtbare(text2) {
  let sauber = "";
  for (const zeichen of text2) {
    const nummer = zeichen.codePointAt(0);
    if (nummer !== void 0 && UNSICHTBAR.has(nummer)) continue;
    sauber += zeichen;
  }
  return sauber;
}
var Zeichenpruefung = class {
  constructor(schriften) {
    this.fehlend = /* @__PURE__ */ new Map();
    this.vorrat = schriften.map((schrift) => new Set(fontkit2.create(schrift).characterSet)).reduce((a, b) => new Set([...a].filter((zeichen) => b.has(zeichen))));
  }
  /**
   * Kann die Schrift diesen Text zeichnen?
   *
   * Fragt, statt zu melden - fuer Stellen, an denen es eine Ausweichmoeglichkeit
   * gibt. Das Waehrungszeichen ist der Fall, fuer den das hier steht: Kennt die
   * eingebettete Schrift kein "zł", wird der Code "PLN" gesetzt, statt die
   * Rechnung an einem Zeichen scheitern zu lassen, das nur die Anzeige betrifft.
   */
  kennt(text2) {
    for (const zeichen of text2) {
      const nummer = zeichen.codePointAt(0);
      if (nummer === void 0) continue;
      if (!this.vorrat.has(nummer)) return false;
    }
    return true;
  }
  /** Merkt sich jedes Zeichen des Textes, das die Schrift nicht kennt. */
  pruefe(text2) {
    for (const zeichen of text2) {
      const nummer = zeichen.codePointAt(0);
      if (nummer === void 0 || this.vorrat.has(nummer)) continue;
      if (nummer === 10 || nummer === 13 || nummer === 9) continue;
      if (UNSICHTBAR.has(nummer)) continue;
      this.fehlend.set(nummer, zeichen);
    }
  }
  /**
   * Bricht ab, wenn Zeichen fehlen - mit allen auf einmal, nicht mit dem
   * ersten. Wer einen Kundenstamm einliest, will nicht zehnmal nacheinander
   * erfahren, dass noch ein Zeichen fehlt.
   */
  wirfBeiLuecken() {
    if (this.fehlend.size === 0) return;
    const liste = [...this.fehlend.entries()].sort(([a], [b]) => a - b).map(
      ([nummer, zeichen]) => `${zeichen} (U+${nummer.toString(16).toUpperCase().padStart(4, "0")})`
    ).join(", ");
    throw new ZeichenvorratFehler(
      `Die eingebettete Schrift kennt folgende Zeichen nicht: ${liste}. Sie wuerden im PDF nicht falsch, sondern gar nicht erscheinen, deshalb wird die Rechnung nicht erzeugt. Abhilfe: die Zeichen im Rechnungstext ersetzen, oder den Zeichenvorrat der Schrift erweitern (siehe tools/schrift-erzeugen.mjs).`
    );
  }
};
function mitZeichenpruefung(seite, pruefung) {
  const zeichnen = seite.drawText.bind(seite);
  seite.drawText = (text2, optionen) => {
    const sauber = ohneUnsichtbare(text2);
    pruefung.pruefe(sauber);
    zeichnen(sauber, optionen);
  };
  return seite;
}

// src/pdf/pdfa3.ts
var ANSCHRIFT_LUFT = 11;
function folgeseitenanfang(bogen, versatz) {
  const mitte = A4.height / 2;
  const imWeg = (x2) => x2 + versatz.x > (bogen.inhaltLinks ?? 0) + versatz.x;
  let tiefstes = Number.POSITIVE_INFINITY;
  for (const pfad of bogen.pfade) {
    const y = pfad.rahmen.y1 + versatz.y;
    if (y > mitte && y < tiefstes && imWeg(pfad.rahmen.x2)) tiefstes = y;
  }
  for (const text2 of bogen.texte) {
    const y = text2.y + versatz.y;
    if (y > mitte && y < tiefstes && imWeg(text2.x + text2.breite)) tiefstes = y;
  }
  return Number.isFinite(tiefstes) ? tiefstes - FOLGESEITE_LUFT : A4.height * 0.85;
}
var FUSSLUFT = 18;
var FOLGESEITE_LUFT = 16;
var DEFAULT_PRODUCER = "erechnung-core (pdf-lib)";
function laufweitenfaktor(schrift, proben) {
  const brauchbar = proben.filter((probe) => {
    if (probe.fett) return false;
    const ziffern = [...probe.text].filter((zeichen) => zeichen >= "0" && zeichen <= "9").length;
    return ziffern / probe.text.length <= 0.3;
  });
  const faktoren = [];
  for (const probe of brauchbar.length >= 3 ? brauchbar : proben) {
    let unser = 0;
    try {
      unser = schrift.widthOfTextAtSize(probe.text, probe.groesse);
    } catch {
      continue;
    }
    if (unser > 0 && probe.breite > 0) faktoren.push(probe.breite / unser);
  }
  if (faktoren.length < 3) return 1;
  faktoren.sort((eins, zwei) => eins - zwei);
  const median = faktoren[Math.floor(faktoren.length / 2)] ?? 1;
  return median >= 0.75 && median <= 1.15 ? median : 1;
}
async function renderZugferdPdf(invoice, options) {
  const now = options.now ?? /* @__PURE__ */ new Date();
  const totals = options.totals ?? computeTotals(invoice);
  const xml = options.xml ?? buildCii(invoice, { totals });
  const attachmentName = options.attachmentName ?? "factur-x.xml";
  const producer = options.producer ?? DEFAULT_PRODUCER;
  const creatorTool = options.creatorTool ?? producer;
  const doc = await PDFDocument2.create();
  doc.registerFontkit(fontkit3);
  const subset = options.subsetFonts ?? false;
  const merkmale = ["tnum"];
  const regular = await doc.embedFont(options.assets.fontRegular, {
    subset,
    features: merkmale
  });
  const bold = await doc.embedFont(options.assets.fontBold, {
    subset,
    features: merkmale
  });
  merkeSchriftquelle(regular, options.assets.fontRegular, merkmale);
  merkeSchriftquelle(bold, options.assets.fontBold, merkmale);
  const kraeftig = options.assets.fontKraeftig ? await doc.embedFont(options.assets.fontKraeftig, { subset, features: merkmale }) : void 0;
  if (kraeftig && options.assets.fontKraeftig) {
    merkeSchriftquelle(kraeftig, options.assets.fontKraeftig, merkmale);
  }
  const logo = options.assets.logoPng ? await doc.embedPng(options.assets.logoPng) : void 0;
  const pruefung = new Zeichenpruefung([options.assets.fontRegular, options.assets.fontBold]);
  const bogen = options.briefpapier;
  const versatz = bogen ? {
    x: (A4.width - bogen.seite.breite) / 2,
    y: (A4.height - bogen.seite.hoehe) / 2
  } : { x: 0, y: 0 };
  const befunde = [];
  const waehrungsanzeige = (() => {
    if (bogen?.waehrungswort && invoice.currency === "EUR") return bogen.waehrungswort;
    if (options.waehrungsdarstellung === "code") return void 0;
    const zeichen = waehrungszeichen(invoice.currency);
    if (!zeichen) {
      befunde.push(
        `Fuer ${invoice.currency} gibt es kein eindeutiges Waehrungszeichen, auf dem Blatt steht der Kode.`
      );
      return void 0;
    }
    if (!pruefung.kennt(zeichen)) {
      befunde.push(
        `Die eingebettete Schrift kennt "${zeichen}" nicht, auf dem Blatt steht ${invoice.currency}.`
      );
      return void 0;
    }
    return zeichen;
  })();
  const schriftquelle = options.briefpapierVorlage ?? (bogen?.schriftbogen ? fromBase64(bogen.schriftbogen) : void 0);
  const setzer = bogen && schriftquelle ? await bereiteVorlagenschrift(doc, bogen, schriftquelle) : void 0;
  const addPage = () => {
    const seite = mitZeichenpruefung(doc.addPage([A4.width, A4.height]), pruefung);
    if (!bogen) return seite;
    zeichneBriefpapier(seite, setzer ? { ...bogen, texte: [] } : bogen, regular, versatz);
    setzer?.setze(seite, bogen, versatz);
    return seite;
  };
  const schlicht = Boolean(bogen) && bogen.inhaltFuellungen === 0;
  const ohneTitel = Boolean(bogen) && bogen.inhaltSchrift.median > 0 && bogen.inhaltSchrift.groesste <= bogen.inhaltSchrift.median * 1.25;
  const stummeMengen = invoice.lines.every(
    (zeile, nummer) => zeile.quantity === 1 && zeile.unitCode === "C62" && Math.abs(zeile.unitPrice - (totals.lineAmounts[nummer] ?? Number.NaN)) < 5e-3
  );
  const einSteuersatz = new Set(invoice.lines.map((zeile) => `${zeile.vat.category}-${zeile.vat.rate ?? ""}`)).size === 1;
  const grundgroesse2 = (() => {
    if (!bogen) return void 0;
    const median = bogen.inhaltSchrift.median;
    if (!(median >= 7 && median <= 14)) return void 0;
    return Math.round(median * laufweitenfaktor(regular, bogen.inhaltProben) * 10) / 10;
  })();
  const grundthema = options.theme ?? (bogen?.akzent ? themaMitAkzent(bogen.akzent) : DEFAULT_THEME);
  const strichfarbe = bogen?.inhaltStriche?.farbe;
  const mitFarbe = !options.theme && (bogen?.textfarbe || strichfarbe) ? {
    ...grundthema,
    ...bogen?.textfarbe ? { text: rgb4(bogen.textfarbe.r, bogen.textfarbe.g, bogen.textfarbe.b) } : {},
    /*
     * Und die Haarlinie. Unsere ist ein helles Grau; die Vorlage zieht
     * ihre Summenlinien voll deckend, und unsere standen daneben kaum
     * sichtbar.
     */
    ...strichfarbe ? { hairline: rgb4(strichfarbe.r, strichfarbe.g, strichfarbe.b) } : {}
  } : grundthema;
  const thema = schlicht && !options.theme ? { ...mitFarbe, accent: mitFarbe.text } : mitFarbe;
  drawInvoice(addPage, invoice, totals, {
    fonts: { regular, bold, ...kraeftig ? { kraeftig } : {} },
    theme: thema,
    logo,
    footerNote: options.footerNote,
    eigenerBriefbogen: Boolean(bogen),
    // Bringt der Bogen eine Fusszeile mit, entfaellt unsere - sonst stehen
    // zwei uebereinander.
    ...bogen && bogen.fussgrenze > 0 ? {
      eigeneFusszeile: false,
      // Ohne eigene Fusszeile darf der Inhalt bis kurz ueber die des
      // Bogens reichen - der Platz dazwischen gehoert niemandem.
      inhaltUnten: bogen.fussgrenze + versatz.y + FUSSLUFT
    } : {},
    /*
     * Und das Anschriftenfeld beginnt dort, wo der Bogen es vorsieht: `grenze`
     * markiert genau die Kante unter seiner Rueckabsenderzeile. Ohne das lag
     * die Empfaengeranschrift auf ihr.
     */
    /*
     * Das Anschriftenfeld: wo die Vorlage ihre erste Zeile hat, sonst ein
     * fester Abstand unter der Kante. Der feste war elf Punkt, ihrer ist
     * zehn - alle vier Zeilen standen einen Punkt zu tief.
     */
    ...bogen ? {
      anschriftOben: (bogen.anschriftZeile ?? bogen.grenze - ANSCHRIFT_LUFT) + versatz.y
    } : {},
    ...schlicht ? { schlichteTabelle: true } : {},
    ...ohneTitel ? { ohneTitel: true } : {},
    /*
     * Und der Satzspiegel des Bogens. Ohne ihn stand unser Inhalt fuenf
     * Millimeter links neben seiner Rueckabsenderzeile und zehn Millimeter
     * innerhalb seiner Trennlinien - nichts fluchtete.
     */
    ...bogen?.satzspiegel ? {
      satzspiegel: {
        links: bogen.satzspiegel.links + versatz.x,
        rechts: bogen.satzspiegel.rechts + versatz.x
      }
    } : {},
    /*
     * Und die Einrueckung des Inhalts, falls die Vorlage eine hat. Getrennt
     * vom Satzspiegel: Das Anschriftenfeld bleibt an der linken Kante, sonst
     * verlaesst es das Fenster des Umschlags.
     */
    ...bogen?.inhaltLinks !== void 0 ? { inhaltLinks: bogen.inhaltLinks + versatz.x } : {},
    ...bogen ? { folgeseiteOben: folgeseitenanfang(bogen, versatz) } : {},
    /*
     * Das Waehrungswort nur, wenn es zur Waehrung der Rechnung passt. "Euro"
     * unter Betraegen in Franken waere schlimmer als der ISO-Kode.
     */
    ...waehrungsanzeige ? { waehrungswort: waehrungsanzeige } : {},
    ...options.beschriftungen ? { beschriftungen: options.beschriftungen } : {},
    ...options.kennzahlen ? { kennzahlen: options.kennzahlen } : {},
    ...options.tabellenkopf !== void 0 ? { tabellenkopf: options.tabellenkopf } : {},
    ...options.kennzahlenfelder ? { kennzahlenfelder: options.kennzahlenfelder } : {},
    ...options.kennzahlenInline !== void 0 ? { kennzahlenInline: options.kennzahlenInline } : {},
    ...options.kennzahlenFett ? { kennzahlenFett: options.kennzahlenFett } : {},
    ...options.positionsnummern !== void 0 ? { positionsnummern: options.positionsnummern } : {},
    ...options.positionsEinzug !== void 0 ? { positionsEinzug: options.positionsEinzug } : {},
    ...options.positionsauszeichnung !== void 0 ? { positionsauszeichnung: options.positionsauszeichnung } : {},
    ...options.betragUnten !== void 0 ? { betragUnten: options.betragUnten } : {},
    ...options.summenlabelKraeftig !== void 0 ? { summenlabelKraeftig: options.summenlabelKraeftig } : {},
    mengenspalten: options.mengenspalten ?? !stummeMengen,
    steuerspalte: options.steuerspalte ?? !einSteuersatz,
    /*
     * Die Strichstaerken des Summenblocks kommen aus der Vorlage: Sie zieht
     * 0,25 pt unter den gewoehnlichen Zeilen und 1,00 pt unter der Endsumme.
     */
    ...bogen?.inhaltStriche ? { striche: bogen.inhaltStriche } : {},
    /*
     * Und das senkrechte Raster des Rumpfes. Die Schriftgroesse nur, wenn sie
     * plausibel ist: Ein Median aus zwei Zeilen Kleingedrucktem saehe aus wie
     * eine Grundgroesse und setzte die ganze Rechnung in Sechspunkt.
     */
    ...grundgroesse2 !== void 0 ? { inhaltGroesse: grundgroesse2 } : {},
    ...bogen?.inhaltRaster.zeile !== void 0 ? { inhaltZeile: bogen.inhaltRaster.zeile } : {},
    ...bogen?.inhaltRaster.absatz !== void 0 ? { inhaltAbsatz: bogen.inhaltRaster.absatz } : {},
    ...bogen && options.kennzahlenOben !== void 0 ? { kennzahlenOben: options.kennzahlenOben + versatz.y } : {},
    ...bogen && options.textOben !== void 0 ? { textOben: options.textOben + versatz.y } : {},
    ...bogen && options.summenlabelRechts !== void 0 ? { summenlabelRechts: options.summenlabelRechts + versatz.x } : {},
    ...bogen && options.kennzahlenSpalten ? {
      kennzahlenSpalten: Object.fromEntries(
        Object.entries(options.kennzahlenSpalten).map(([feld, x]) => [feld, x + versatz.x])
      )
    } : {},
    ...options.datumOhneNullen !== void 0 ? { datumOhneNullen: options.datumOhneNullen } : {},
    ...options.steuergrundlage !== void 0 ? { steuergrundlage: options.steuergrundlage } : {},
    ...options.hinweise !== void 0 ? { hinweise: options.hinweise } : {},
    /*
     * Der Zahlungsblock entfaellt, wenn die Bankverbindung schon im Bogen
     * steht - sonst nicht. Er ist der einzige dieser Bloecke, dessen Inhalt
     * nirgends sonst auf dem Blatt stehen koennte, und eine Rechnung ohne
     * Kontoangabe waere fuer den Empfaenger nicht zu bezahlen.
     */
    zahlungsblock: options.zahlungsblock ?? true,
    zahlungszielImBriefpapier: options.zahlungszielImBriefpapier
  });
  pruefung.wirfBeiLuecken();
  const title = `Rechnung ${invoice.number}`;
  const subject = `Rechnung ${invoice.number} vom ${formatDate(invoice.issueDate)} ueber ${formatAmount(totals.grandTotal, invoice.currency)}`;
  doc.setTitle(title);
  doc.setAuthor(invoice.seller.name);
  doc.setSubject(subject);
  doc.setKeywords([invoice.number, "ZUGFeRD", "Factur-X", "E-Rechnung"]);
  doc.setProducer(producer);
  doc.setCreator(creatorTool);
  doc.setCreationDate(now);
  doc.setModificationDate(now);
  doc.setLanguage("de-DE");
  await doc.attach(utf8Encode(xml), attachmentName, {
    mimeType: "text/xml",
    description: "Rechnungsdaten im ZUGFeRD-Format (UN/CEFACT CII)",
    creationDate: now,
    modificationDate: now,
    afRelationship: AFRelationship.Alternative
  });
  for (const attachment of invoice.attachments) {
    if (!attachment.data) continue;
    await doc.attach(attachment.data, attachment.filename ?? `${attachment.id}.bin`, {
      mimeType: attachment.mimeType ?? "application/octet-stream",
      description: attachment.description ?? attachment.id,
      creationDate: now,
      modificationDate: now,
      afRelationship: AFRelationship.Supplement
    });
  }
  addOutputIntent(doc, options.assets.iccProfile);
  addXmpMetadata(doc, {
    title,
    author: invoice.seller.name,
    subject,
    keywords: `${invoice.number}, ZUGFeRD, Factur-X, E-Rechnung`,
    creatorTool,
    producer,
    createDate: xmpDate(now),
    modifyDate: xmpDate(now),
    pdfaConformance: options.pdfaConformance ?? "B",
    documentFileName: attachmentName,
    conformanceLevel: options.conformanceLevel ?? "EN 16931"
  });
  ensureFileIdentifier(doc, `${invoice.number}|${invoice.issueDate}|${now.getTime()}`);
  const pdf = await doc.save({ useObjectStreams: false });
  return { pdf, xml, totals, ...befunde.length > 0 ? { befunde } : {} };
}
function addOutputIntent(doc, iccProfile) {
  const profileStream = doc.context.flateStream(iccProfile, {
    N: 3,
    Alternate: "DeviceRGB"
  });
  const profileRef = doc.context.register(profileStream);
  const outputIntent = doc.context.obj({
    Type: "OutputIntent",
    S: "GTS_PDFA1",
    OutputConditionIdentifier: PDFString.of("sRGB"),
    OutputCondition: PDFString.of("sRGB IEC61966-2.1"),
    Info: PDFString.of("sRGB IEC61966-2.1"),
    RegistryName: PDFString.of("http://www.color.org"),
    DestOutputProfile: profileRef
  });
  doc.catalog.set(PDFName2.of("OutputIntents"), doc.context.obj([outputIntent]));
}
function addXmpMetadata(doc, options) {
  const xmp = buildXmp(options);
  const stream = doc.context.stream(utf8Encode(xmp), {
    Type: "Metadata",
    Subtype: "XML"
  });
  doc.catalog.set(PDFName2.of("Metadata"), doc.context.register(stream));
}
function ensureFileIdentifier(doc, seed) {
  const id = PDFHexString2.of(hash128(seed));
  doc.context.trailerInfo.ID = doc.context.obj([id, id]);
}
function hash128(seed) {
  let out = "";
  for (let round2 = 0; round2 < 4; round2++) {
    let hash = 2166136261 ^ round2;
    const input = `${seed}#${round2}`;
    for (let i = 0; i < input.length; i++) {
      hash ^= input.charCodeAt(i);
      hash = Math.imul(hash, 16777619) >>> 0;
    }
    out += hash.toString(16).padStart(8, "0");
  }
  return out.toUpperCase();
}

// src/parse/pdf-text.ts
import { PDFArray as PDFArray2, PDFDict as PDFDict3, PDFDocument as PDFDocument3, PDFName as PDFName4, PDFNumber as PDFNumber4, PDFRawStream, decodePDFRawStream } from "pdf-lib";

// src/parse/pdf-breiten.ts
import { PDFArray, PDFDict as PDFDict2, PDFName as PDFName3, PDFNumber as PDFNumber3 } from "pdf-lib";
var DW_VORGABE = 1e3;
function leseW(feld) {
  const breiten = /* @__PURE__ */ new Map();
  if (!feld) return breiten;
  const werte = feld.asArray();
  let i = 0;
  while (i < werte.length) {
    const erstes = werte[i];
    if (!(erstes instanceof PDFNumber3)) break;
    const von = erstes.asNumber();
    const zweites = werte[i + 1];
    if (zweites instanceof PDFArray) {
      for (const [versatz, wert] of zweites.asArray().entries()) {
        if (wert instanceof PDFNumber3) breiten.set(von + versatz, wert.asNumber());
      }
      i += 2;
      continue;
    }
    const drittes = werte[i + 2];
    if (zweites instanceof PDFNumber3 && drittes instanceof PDFNumber3) {
      const bis = zweites.asNumber();
      const wert = drittes.asNumber();
      for (let code = von; code <= bis && code - von < 65536; code += 1) {
        breiten.set(code, wert);
      }
      i += 3;
      continue;
    }
    break;
  }
  return breiten;
}
function zahl2(dict, name) {
  const wert = dict?.lookupMaybe(PDFName3.of(name), PDFNumber3);
  return wert ? wert.asNumber() : void 0;
}
function liefereBreiten(doc, seite, eigene) {
  const alle = /* @__PURE__ */ new Map();
  const ressourcen = eigene ?? doc.getPage(seite).node.Resources();
  const fonts = ressourcen?.lookupMaybe(PDFName3.of("Font"), PDFDict2);
  if (!fonts) return alle;
  for (const [name] of fonts.asMap()) {
    const dict = fonts.lookupMaybe(name, PDFDict2);
    if (!dict) continue;
    const art = dict.lookupMaybe(PDFName3.of("Subtype"), PDFName3)?.asString();
    const schluessel2 = name.asString().replace(/^\//, "");
    if (art === "/Type0") {
      const nachfahren = dict.lookupMaybe(PDFName3.of("DescendantFonts"), PDFArray);
      const kind = nachfahren ? doc.context.lookupMaybe(nachfahren.get(0), PDFDict2) : void 0;
      const vorgabe = zahl2(kind, "DW") ?? DW_VORGABE;
      const tabelle2 = leseW(kind?.lookupMaybe(PDFName3.of("W"), PDFArray));
      alle.set(schluessel2, {
        breit: true,
        breite: (code) => tabelle2.get(code) ?? vorgabe
      });
      continue;
    }
    const ersterCode = zahl2(dict, "FirstChar") ?? 0;
    const liste = dict.lookupMaybe(PDFName3.of("Widths"), PDFArray);
    const deskriptor = dict.lookupMaybe(PDFName3.of("FontDescriptor"), PDFDict2);
    const fehlend = zahl2(deskriptor, "MissingWidth") ?? 0;
    const tabelle = /* @__PURE__ */ new Map();
    for (const [versatz, wert] of liste?.asArray().entries() ?? []) {
      if (wert instanceof PDFNumber3) tabelle.set(ersterCode + versatz, wert.asNumber());
    }
    alle.set(schluessel2, {
      breit: false,
      breite: (code) => tabelle.get(code) ?? fehlend
    });
  }
  return alle;
}
function laufbreite(stuecke, breiten, groesse, zeichenabstand = 0, wortabstand = 0, streckung = 1) {
  if (!breiten) return 0;
  let summe = 0;
  for (const teil of stuecke) {
    if (typeof teil === "number") {
      summe -= teil / 1e3 * groesse * streckung;
      continue;
    }
    const schritt = breiten.breit ? 2 : 1;
    for (let i = 0; i + schritt <= teil.length; i += schritt) {
      const code = breiten.breit ? (teil[i] ?? 0) << 8 | (teil[i + 1] ?? 0) : teil[i] ?? 0;
      const wort = !breiten.breit && code === 32 ? wortabstand : 0;
      summe += (breiten.breite(code) / 1e3 * groesse + zeichenabstand + wort) * streckung;
    }
  }
  return summe;
}

// src/parse/pdf-text.ts
var hexZeichen = (hex) => {
  let zeichen = "";
  for (let i = 0; i + 4 <= hex.length; i += 4) {
    zeichen += String.fromCharCode(parseInt(hex.slice(i, i + 4), 16));
  }
  return zeichen;
};
var GROSSE_BEREICHE = /* @__PURE__ */ new WeakMap();
function zeichenFuer(karte, code) {
  if (!karte) return void 0;
  const direkt = karte.get(code);
  if (direkt !== void 0) return direkt;
  for (const bereich of GROSSE_BEREICHE.get(karte) ?? []) {
    if (code < bereich.von || code > bereich.bis) continue;
    const punkt = bereich.ziel + (code - bereich.von);
    return punkt <= 1114111 ? String.fromCodePoint(punkt) : void 0;
  }
  return void 0;
}
function leseToUnicode(text2) {
  const karte = /* @__PURE__ */ new Map();
  for (const block of text2.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    for (const eintrag of (block[1] ?? "").matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g)) {
      const ziel = eintrag[2] ?? "";
      let zeichen = "";
      for (let i = 0; i + 4 <= ziel.length; i += 4) {
        zeichen += String.fromCodePoint(parseInt(ziel.slice(i, i + 4), 16));
      }
      karte.set(parseInt(eintrag[1] ?? "0", 16), zeichen);
    }
  }
  for (const block of text2.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const eintrag of (block[1] ?? "").matchAll(
      /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g
    )) {
      const von = parseInt(eintrag[1] ?? "0", 16);
      const bis = parseInt(eintrag[2] ?? "0", 16);
      const ziel = parseInt((eintrag[3] ?? "").slice(0, 4), 16);
      if (bis - von >= 8192) {
        const liste = GROSSE_BEREICHE.get(karte) ?? [];
        liste.push({ von, bis, ziel });
        GROSSE_BEREICHE.set(karte, liste);
        continue;
      }
      for (let i = von; i <= bis; i += 1) {
        karte.set(i, String.fromCodePoint(ziel + (i - von)));
      }
    }
    for (const eintrag of (block[1] ?? "").matchAll(
      /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*\[([^\]]*)\]/g
    )) {
      const von = parseInt(eintrag[1] ?? "0", 16);
      const ziele = [...(eintrag[3] ?? "").matchAll(/<([0-9A-Fa-f]+)>/g)].map((t) => t[1] ?? "");
      ziele.forEach((hex, i) => karte.set(von + i, hexZeichen(hex)));
    }
  }
  return karte;
}
var FETTE_SCHNITTE = /bold|semibold|black|heavy|extrabold|demibold|medium/i;
function lieferSchriften(doc, seite, eigene) {
  const schriften = /* @__PURE__ */ new Map();
  const ressourcen = eigene ?? doc.getPage(seite).node.Resources();
  const fonts = ressourcen?.lookupMaybe(PDFName4.of("Font"), PDFDict3);
  if (!fonts) return schriften;
  for (const [name, verweis] of fonts.asMap()) {
    const dict = doc.context.lookupMaybe(verweis, PDFDict3);
    if (!dict) continue;
    const subtype = dict.lookupMaybe(PDFName4.of("Subtype"), PDFName4)?.asString();
    const roh = dict.lookup(PDFName4.of("ToUnicode"));
    const strom = roh instanceof PDFRawStream ? roh : void 0;
    const grundname = dict.lookupMaybe(PDFName4.of("BaseFont"), PDFName4)?.asString() ?? "";
    schriften.set(name.asString().replace(/^\//, ""), {
      breit: subtype === "/Type0",
      fett: FETTE_SCHNITTE.test(grundname),
      name: grundname.replace(/^\//, "").replace(/^[A-Z]{6}\+/, ""),
      ...strom ? { karte: leseToUnicode(latin1(decodePDFRawStream(strom).decode())) } : {}
    });
  }
  return schriften;
}
var latin1 = (bytes) => {
  let text2 = "";
  for (let i = 0; i < bytes.length; i += 8192) {
    text2 += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return text2;
};
var UNLESBAR = "\uFFFD";
function entschluessle(roh, schrift) {
  if (!schrift) return roh.map((byte) => String.fromCharCode(byte)).join("");
  if (schrift.breit) {
    let text2 = "";
    for (let i = 0; i + 1 < roh.length; i += 2) {
      const code = (roh[i] ?? 0) << 8 | (roh[i + 1] ?? 0);
      text2 += zeichenFuer(schrift.karte, code) ?? UNLESBAR;
    }
    return text2;
  }
  return roh.map((byte) => zeichenFuer(schrift.karte, byte) ?? winAnsi(byte)).join("");
}
var WIN_ANSI_80 = {
  128: "\u20AC",
  130: "\u201A",
  131: "\u0192",
  132: "\u201E",
  133: "\u2026",
  134: "\u2020",
  135: "\u2021",
  136: "\u02C6",
  137: "\u2030",
  138: "\u0160",
  139: "\u2039",
  140: "\u0152",
  142: "\u017D",
  145: "\u2018",
  146: "\u2019",
  147: "\u201C",
  148: "\u201D",
  149: "\u2022",
  150: "\u2013",
  151: "\u2014",
  152: "\u02DC",
  153: "\u2122",
  154: "\u0161",
  155: "\u203A",
  156: "\u0153",
  158: "\u017E",
  159: "\u0178"
};
var winAnsi = (byte) => WIN_ANSI_80[byte] ?? String.fromCharCode(byte);
function leseInhalt(quelle, aufOperator) {
  let i = 0;
  let operanden = [];
  const istLeer = (zeichen) => " 	\r\n\f\0".includes(zeichen);
  const istTrenner = (zeichen) => "()<>[]{}/%".includes(zeichen);
  const leseZeichenkette = () => {
    const bytes = [];
    let tiefe = 1;
    i += 1;
    while (i < quelle.length && tiefe > 0) {
      const zeichen = quelle[i] ?? "";
      if (zeichen === "\\") {
        const naechstes = quelle[i + 1] ?? "";
        const einfach = { n: 10, r: 13, t: 9, b: 8, f: 12 };
        if (naechstes in einfach) {
          bytes.push(einfach[naechstes]);
          i += 2;
        } else if (naechstes >= "0" && naechstes <= "7") {
          let oktal = "";
          i += 1;
          while (oktal.length < 3 && (quelle[i] ?? "") >= "0" && (quelle[i] ?? "") <= "7") {
            oktal += quelle[i];
            i += 1;
          }
          bytes.push(parseInt(oktal, 8) & 255);
        } else {
          bytes.push(naechstes.charCodeAt(0));
          i += 2;
        }
        continue;
      }
      if (zeichen === "(") tiefe += 1;
      if (zeichen === ")") {
        tiefe -= 1;
        if (tiefe === 0) {
          i += 1;
          break;
        }
      }
      bytes.push(zeichen.charCodeAt(0));
      i += 1;
    }
    return bytes;
  };
  const leseHex = () => {
    i += 1;
    let ziffern = "";
    while (i < quelle.length && quelle[i] !== ">") {
      const zeichen = quelle[i] ?? "";
      if (/[0-9A-Fa-f]/.test(zeichen)) ziffern += zeichen;
      i += 1;
    }
    i += 1;
    if (ziffern.length % 2 === 1) ziffern += "0";
    const bytes = [];
    for (let stelle = 0; stelle < ziffern.length; stelle += 2) {
      bytes.push(parseInt(ziffern.slice(stelle, stelle + 2), 16));
    }
    return bytes;
  };
  while (i < quelle.length) {
    const zeichen = quelle[i] ?? "";
    if (istLeer(zeichen)) {
      i += 1;
      continue;
    }
    if (zeichen === "%") {
      while (i < quelle.length && quelle[i] !== "\n") i += 1;
      continue;
    }
    if (zeichen === "(") {
      operanden.push(leseZeichenkette());
      continue;
    }
    if (zeichen === "<") {
      if (quelle[i + 1] === "<") {
        let tiefe = 0;
        while (i < quelle.length) {
          if (quelle[i] === "<" && quelle[i + 1] === "<") {
            tiefe += 1;
            i += 2;
            continue;
          }
          if (quelle[i] === ">" && quelle[i + 1] === ">") {
            tiefe -= 1;
            i += 2;
            if (tiefe === 0) break;
            continue;
          }
          i += 1;
        }
        continue;
      }
      operanden.push(leseHex());
      continue;
    }
    if (zeichen === "[") {
      i += 1;
      operanden.push("[");
      continue;
    }
    if (zeichen === "]") {
      i += 1;
      const inhalt = [];
      while (operanden.length > 0 && operanden[operanden.length - 1] !== "[") {
        inhalt.unshift(operanden.pop());
      }
      operanden.pop();
      operanden.push(inhalt);
      continue;
    }
    if (zeichen === "/") {
      i += 1;
      let name = "";
      while (i < quelle.length && !istLeer(quelle[i] ?? "") && !istTrenner(quelle[i] ?? "")) {
        name += quelle[i];
        i += 1;
      }
      operanden.push(`/${name}`);
      continue;
    }
    let wort = "";
    while (i < quelle.length && !istLeer(quelle[i] ?? "") && !istTrenner(quelle[i] ?? "")) {
      wort += quelle[i];
      i += 1;
    }
    if (!wort) {
      i += 1;
      continue;
    }
    if (/^[-+.\d]/.test(wort) && Number.isFinite(Number(wort))) {
      operanden.push(Number(wort));
      continue;
    }
    aufOperator(wort, operanden);
    operanden = [];
  }
}
function seiteninhalt(doc, seite) {
  const inhalt = doc.getPage(seite).node.Contents();
  if (!inhalt) return "";
  const stroeme = inhalt instanceof PDFArray2 ? inhalt.asArray().map((verweis) => doc.context.lookup(verweis)) : [inhalt];
  let roh = "";
  for (const strom of stroeme) {
    if (strom instanceof PDFRawStream) roh += latin1(decodePDFRawStream(strom).decode());
  }
  return roh;
}
var ZEILENTOLERANZ = 3;
var WORTLUECKE = 0.2;
async function liesPdfText(bytes) {
  const doc = await PDFDocument3.load(bytes, { throwOnInvalidObject: false });
  const seiten = [];
  for (let nummer = 0; nummer < doc.getPageCount(); nummer += 1) {
    let schriften = lieferSchriften(doc, nummer);
    let ressourcen = doc.getPage(nummer).node.Resources();
    let tiefe = 0;
    const stuecke = [];
    let schrift;
    let ma = 1;
    let mb = 0;
    let mc = 0;
    let md = 1;
    let tx = 0;
    let ty = 0;
    let zx = 0;
    let zy = 0;
    let durchschuss = 0;
    let schriftgroesse = 0;
    let zeichenabstand = 0;
    let wortabstand = 0;
    let streckung = 1;
    let breitenTabelle = liefereBreiten(doc, nummer);
    let breiten;
    const mal = (m, n) => [
      m[0] * n[0] + m[1] * n[2],
      m[0] * n[1] + m[1] * n[3],
      m[2] * n[0] + m[3] * n[2],
      m[2] * n[1] + m[3] * n[3],
      m[4] * n[0] + m[5] * n[2] + n[4],
      m[4] * n[1] + m[5] * n[3] + n[5]
    ];
    let ctm = [1, 0, 0, 1, 0, 0];
    const stapel = [];
    const matrixAus = (werte) => {
      const zahlen = werte.slice(-6).map(Number);
      return zahlen.length === 6 && zahlen.every(Number.isFinite) ? zahlen : void 0;
    };
    const messe = (teile) => laufbreite(teile, breiten, schriftgroesse, zeichenabstand, wortabstand, streckung) * ma;
    const schiebe = (schub) => {
      tx += schub;
      ty += schub / (ma || 1) * mb;
    };
    const ruecke = (dx, dy) => {
      zx += dx * ma + dy * mc;
      zy += dx * mb + dy * md;
      tx = zx;
      ty = zy;
    };
    const zeige = (roh, breite) => {
      const text3 = entschluessle(roh, schrift);
      if (text3.trim()) {
        const [a, b, c, d, e, f] = ctm;
        const senkrecht = Math.hypot(c, d) || 1;
        stuecke.push({
          x: a * tx + c * ty + e,
          y: b * tx + d * ty + f,
          groesse: schriftgroesse * (md || 1) * senkrecht,
          breite: breite * (Math.hypot(a, b) || 1),
          fett: schrift?.fett === true,
          schnitt: schrift?.name ?? "",
          text: text3
        });
      }
    };
    const aufOperator = (operator, operanden) => {
      switch (operator) {
        /*
         * FORMULARE: Manche Erzeuger setzen den ganzen Seiteninhalt in ein
         * Form-XObject und zeichnen auf der Seite nur "/Xf1 Do" - so iText
         * 2.1.3 bei digitalen Kassenbons von Diska (CHOOZY, 28.11.2026).
         * Ohne diesen Schritt kam aus drei Seiten Text keine einzige Zeile.
         *
         * Gelesen wird der Inhalt des Formulars mit SEINEN Schriften und
         * seiner Matrix (/Matrix), verrechnet mit der Grafikmatrix.
         */
        case "q":
          stapel.push(ctm);
          break;
        case "Q":
          ctm = stapel.pop() ?? ctm;
          break;
        case "cm": {
          const m = matrixAus(operanden);
          if (m) ctm = mal(m, ctm);
          break;
        }
        case "Do": {
          const name = String(operanden[operanden.length - 1] ?? "").replace(/^\//, "");
          const xobjekte = ressourcen?.lookupMaybe(PDFName4.of("XObject"), PDFDict3);
          const strom = xobjekte?.lookup(PDFName4.of(name));
          if (!(strom instanceof PDFRawStream) || tiefe >= 8) break;
          if (strom.dict.lookupMaybe(PDFName4.of("Subtype"), PDFName4)?.asString() !== "/Form") break;
          const eigene = strom.dict.lookupMaybe(PDFName4.of("Resources"), PDFDict3) ?? ressourcen;
          const vorher = { schriften, breitenTabelle, ressourcen, schrift, breiten, ctm, tiefeStapel: stapel.length };
          schriften = lieferSchriften(doc, nummer, eigene);
          breitenTabelle = liefereBreiten(doc, nummer, eigene);
          ressourcen = eigene;
          const formular = strom.dict.lookupMaybe(PDFName4.of("Matrix"), PDFArray2);
          const fm = formular ? matrixAus(formular.asArray().map((z) => z instanceof PDFNumber4 ? z.asNumber() : 0)) : void 0;
          if (fm) ctm = mal(fm, ctm);
          tiefe += 1;
          leseInhalt(latin1(decodePDFRawStream(strom).decode()), aufOperator);
          tiefe -= 1;
          stapel.length = vorher.tiefeStapel;
          ({ schriften, breitenTabelle, ressourcen, schrift, breiten, ctm } = vorher);
          break;
        }
        case "BT":
          tx = zx = 0;
          ty = zy = 0;
          ma = md = 1;
          mb = mc = 0;
          break;
        case "Tc":
          zeichenabstand = Number(operanden[operanden.length - 1] ?? 0);
          break;
        case "Tw":
          wortabstand = Number(operanden[operanden.length - 1] ?? 0);
          break;
        case "Tz":
          streckung = Number(operanden[operanden.length - 1] ?? 100) / 100;
          break;
        case "Tf": {
          schriftgroesse = Number(operanden[operanden.length - 1] ?? 0);
          const name = String(operanden[operanden.length - 2] ?? "").replace(/^\//, "");
          schrift = schriften.get(name);
          breiten = breitenTabelle.get(name);
          break;
        }
        case "TL":
          durchschuss = Number(operanden[operanden.length - 1] ?? 0);
          break;
        case "Td":
        case "TD": {
          const [dx, dy] = operanden.slice(-2).map(Number);
          if (operator === "TD") durchschuss = -(dy ?? 0);
          ruecke(dx ?? 0, dy ?? 0);
          break;
        }
        case "Tm": {
          const werte = operanden.slice(-6).map(Number);
          ma = werte[0] ?? 1;
          mb = werte[1] ?? 0;
          mc = werte[2] ?? 0;
          md = werte[3] ?? 1;
          zx = tx = werte[4] ?? 0;
          zy = ty = werte[5] ?? 0;
          break;
        }
        case "T*":
          ruecke(0, -durchschuss);
          break;
        case "Tj":
        case "'":
        case '"': {
          if (operator !== "Tj") ruecke(0, -durchschuss);
          const letzte = operanden[operanden.length - 1];
          if (Array.isArray(letzte)) {
            const schub = messe([letzte]);
            zeige(letzte, schub);
            schiebe(schub);
          }
          break;
        }
        case "TJ": {
          const liste = operanden[operanden.length - 1];
          if (!Array.isArray(liste)) break;
          const roh = [];
          for (const teil of liste) {
            if (Array.isArray(teil)) roh.push(...teil);
          }
          const schub = messe(
            liste.filter((teil) => Array.isArray(teil) || typeof teil === "number")
          );
          zeige(roh, schub);
          schiebe(schub);
          break;
        }
        default:
          break;
      }
    };
    leseInhalt(seiteninhalt(doc, nummer), aufOperator);
    seiten.push({ zeilen: zuZeilen(stuecke) });
  }
  const text2 = seiten.flatMap((seite) => seite.zeilen.map((zeile) => zeile.text)).join("\n");
  return { seiten, text: text2, leer: text2.trim().length === 0 };
}
function zuZeilen(stuecke) {
  const zeilen = [];
  for (const stueck of [...stuecke].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const passend = zeilen.find((zeile) => Math.abs(zeile.y - stueck.y) <= ZEILENTOLERANZ);
    if (passend) passend.stuecke.push(stueck);
    else zeilen.push({ y: stueck.y, stuecke: [stueck], text: "" });
  }
  for (const zeile of zeilen) {
    zeile.stuecke.sort((a, b) => a.x - b.x);
    let text2 = "";
    let ende;
    for (const stueck of zeile.stuecke) {
      const inhalt = stueck.text;
      if (!inhalt.trim()) continue;
      if (text2 && ende !== void 0) {
        const luecke = stueck.x - ende;
        if (luecke > Math.max(stueck.groesse, 1) * WORTLUECKE) text2 += " ";
      }
      text2 += inhalt;
      ende = stueck.x + stueck.breite;
    }
    zeile.text = text2.replace(/\s+/g, " ").trim();
  }
  return zeilen.filter((zeile) => zeile.text.length > 0);
}

// src/parse/seitenbilder.ts
import { unzlibSync } from "fflate";
import { PDFArray as PDFArray3, PDFBool, PDFDict as PDFDict4, PDFDocument as PDFDocument4, PDFName as PDFName5, PDFNumber as PDFNumber5, PDFRawStream as PDFRawStream2 } from "pdf-lib";

// src/parse/ccitt.ts
var WEISS_ENDE = {
  "00110101": 0,
  "000111": 1,
  "0111": 2,
  "1000": 3,
  "1011": 4,
  "1100": 5,
  "1110": 6,
  "1111": 7,
  "10011": 8,
  "10100": 9,
  "00111": 10,
  "01000": 11,
  "001000": 12,
  "000011": 13,
  "110100": 14,
  "110101": 15,
  "101010": 16,
  "101011": 17,
  "0100111": 18,
  "0001100": 19,
  "0001000": 20,
  "0010111": 21,
  "0000011": 22,
  "0000100": 23,
  "0101000": 24,
  "0101011": 25,
  "0010011": 26,
  "0100100": 27,
  "0011000": 28,
  "00000010": 29,
  "00000011": 30,
  "00011010": 31,
  "00011011": 32,
  "00010010": 33,
  "00010011": 34,
  "00010100": 35,
  "00010101": 36,
  "00010110": 37,
  "00010111": 38,
  "00101000": 39,
  "00101001": 40,
  "00101010": 41,
  "00101011": 42,
  "00101100": 43,
  "00101101": 44,
  "00000100": 45,
  "00000101": 46,
  "00001010": 47,
  "00001011": 48,
  "01010010": 49,
  "01010011": 50,
  "01010100": 51,
  "01010101": 52,
  "00100100": 53,
  "00100101": 54,
  "01011000": 55,
  "01011001": 56,
  "01011010": 57,
  "01011011": 58,
  "01001010": 59,
  "01001011": 60,
  "00110010": 61,
  "00110011": 62,
  "00110100": 63
};
var WEISS_ZUSATZ = {
  "11011": 64,
  "10010": 128,
  "010111": 192,
  "0110111": 256,
  "00110110": 320,
  "00110111": 384,
  "01100100": 448,
  "01100101": 512,
  "01101000": 576,
  "01100111": 640,
  "011001100": 704,
  "011001101": 768,
  "011010010": 832,
  "011010011": 896,
  "011010100": 960,
  "011010101": 1024,
  "011010110": 1088,
  "011010111": 1152,
  "011011000": 1216,
  "011011001": 1280,
  "011011010": 1344,
  "011011011": 1408,
  "010011000": 1472,
  "010011001": 1536,
  "010011010": 1600,
  "011000": 1664,
  "010011011": 1728
};
var SCHWARZ_ENDE = {
  "0000110111": 0,
  "010": 1,
  "11": 2,
  "10": 3,
  "011": 4,
  "0011": 5,
  "0010": 6,
  "00011": 7,
  "000101": 8,
  "000100": 9,
  "0000100": 10,
  "0000101": 11,
  "0000111": 12,
  "00000100": 13,
  "00000111": 14,
  "000011000": 15,
  "0000010111": 16,
  "0000011000": 17,
  "0000001000": 18,
  "00001100111": 19,
  "00001101000": 20,
  "00001101100": 21,
  "00000110111": 22,
  "00000101000": 23,
  "00000010111": 24,
  "00000011000": 25,
  "000011001010": 26,
  "000011001011": 27,
  "000011001100": 28,
  "000011001101": 29,
  "000001101000": 30,
  "000001101001": 31,
  "000001101010": 32,
  "000001101011": 33,
  "000011010010": 34,
  "000011010011": 35,
  "000011010100": 36,
  "000011010101": 37,
  "000011010110": 38,
  "000011010111": 39,
  "000001101100": 40,
  "000001101101": 41,
  "000011011010": 42,
  "000011011011": 43,
  "000001010100": 44,
  "000001010101": 45,
  "000001010110": 46,
  "000001010111": 47,
  "000001100100": 48,
  "000001100101": 49,
  "000001010010": 50,
  "000001010011": 51,
  "000000100100": 52,
  "000000110111": 53,
  "000000111000": 54,
  "000000100111": 55,
  "000000101000": 56,
  "000001011000": 57,
  "000001011001": 58,
  "000000101011": 59,
  "000000101100": 60,
  "000001011010": 61,
  "000001100110": 62,
  "000001100111": 63
};
var SCHWARZ_ZUSATZ = {
  "0000001111": 64,
  "000011001000": 128,
  "000011001001": 192,
  "000001011011": 256,
  "000000110011": 320,
  "000000110100": 384,
  "000000110101": 448,
  "0000001101100": 512,
  "0000001101101": 576,
  "0000001001010": 640,
  "0000001001011": 704,
  "0000001001100": 768,
  "0000001001101": 832,
  "0000001110010": 896,
  "0000001110011": 960,
  "0000001110100": 1024,
  "0000001110101": 1088,
  "0000001110110": 1152,
  "0000001110111": 1216,
  "0000001010010": 1280,
  "0000001010011": 1344,
  "0000001010100": 1408,
  "0000001010101": 1472,
  "0000001011010": 1536,
  "0000001011011": 1600,
  "0000001100100": 1664,
  "0000001100101": 1728
};
var GEMEINSAM_ZUSATZ = {
  "00000001000": 1792,
  "00000001100": 1856,
  "00000001101": 1920,
  "000000010010": 1984,
  "000000010011": 2048,
  "000000010100": 2112,
  "000000010101": 2176,
  "000000010110": 2240,
  "000000010111": 2304,
  "000000011100": 2368,
  "000000011101": 2432,
  "000000011110": 2496,
  "000000011111": 2560
};
var MAX_KODELAENGE = 14;
var Bitstrom = class {
  constructor(daten) {
    this.daten = daten;
    this.stelle = 0;
  }
  get amEnde() {
    return this.stelle >= this.daten.length * 8;
  }
  naechstesBit() {
    const byte = this.daten[this.stelle >> 3] ?? 0;
    const bit = byte >> 7 - (this.stelle & 7) & 1;
    this.stelle += 1;
    return bit;
  }
  /** Setzt den Lesezeiger zurueck - noetig, wenn ein Kode nicht aufgeht. */
  zurueck(bits) {
    this.stelle -= bits;
  }
};
function leseLauf(strom, schwarz) {
  let summe = 0;
  for (let runde = 0; runde < 64; runde += 1) {
    let kode = "";
    let gefunden;
    while (kode.length < MAX_KODELAENGE) {
      if (strom.amEnde) return void 0;
      kode += String(strom.naechstesBit());
      const ende = schwarz ? SCHWARZ_ENDE[kode] : WEISS_ENDE[kode];
      if (ende !== void 0) return summe + ende;
      const zusatz = (schwarz ? SCHWARZ_ZUSATZ[kode] : WEISS_ZUSATZ[kode]) ?? GEMEINSAM_ZUSATZ[kode];
      if (zusatz !== void 0) {
        gefunden = zusatz;
        break;
      }
    }
    if (gefunden === void 0) return void 0;
    summe += gefunden;
  }
  return void 0;
}
function entschluesseleCcitt(daten, angaben) {
  const breite = angaben.breite;
  const strom = new Bitstrom(daten);
  const zeilen = [];
  let vorzeile = [];
  let gestoerteZeilen = 0;
  const hoechstens = angaben.hoehe ?? 1e5;
  for (let zeile = 0; zeile < hoechstens; zeile += 1) {
    if (strom.amEnde) break;
    const wechsel = [];
    let a0 = -1;
    let schwarz = false;
    let gestoert = false;
    while (a0 < breite) {
      let b1 = breite;
      let b2 = breite;
      for (let i = 0; i < vorzeile.length; i += 1) {
        const stelle = vorzeile[i];
        if (stelle > a0 && i % 2 === (schwarz ? 1 : 0)) {
          b1 = stelle;
          b2 = vorzeile[i + 1] ?? breite;
          break;
        }
      }
      const modus = leseModus(strom);
      if (!modus) {
        gestoert = true;
        break;
      }
      if (modus.art === "ende") {
        gestoert = wechsel.length === 0;
        break;
      }
      if (modus.art === "pass") {
        a0 = b2;
        continue;
      }
      if (modus.art === "senkrecht") {
        const a12 = Math.max(0, Math.min(breite, b1 + modus.versatz));
        wechsel.push(a12);
        a0 = a12;
        schwarz = !schwarz;
        continue;
      }
      const erster = leseLauf(strom, schwarz);
      const zweiter = leseLauf(strom, !schwarz);
      if (erster === void 0 || zweiter === void 0) {
        gestoert = true;
        break;
      }
      const anfang = a0 < 0 ? 0 : a0;
      const a1 = Math.min(breite, anfang + erster);
      const a2 = Math.min(breite, a1 + zweiter);
      wechsel.push(a1, a2);
      a0 = a2;
    }
    if (gestoert) {
      gestoerteZeilen += 1;
      if (wechsel.length === 0 && zeilen.length > 0) break;
    }
    zeilen.push(wechsel);
    vorzeile = wechsel;
  }
  return { ...zuPunkten(zeilen, breite, angaben.hoehe), gestoerteZeilen };
}
function leseModus(strom) {
  let kode = "";
  while (kode.length < 14) {
    if (strom.amEnde) return kode.length > 0 ? { art: "ende", versatz: 0 } : void 0;
    kode += String(strom.naechstesBit());
    switch (kode) {
      case "1":
        return { art: "senkrecht", versatz: 0 };
      case "011":
        return { art: "senkrecht", versatz: 1 };
      case "010":
        return { art: "senkrecht", versatz: -1 };
      case "001":
        return { art: "waagerecht", versatz: 0 };
      case "0001":
        return { art: "pass", versatz: 0 };
      case "000011":
        return { art: "senkrecht", versatz: 2 };
      case "000010":
        return { art: "senkrecht", versatz: -2 };
      case "0000011":
        return { art: "senkrecht", versatz: 3 };
      case "0000010":
        return { art: "senkrecht", versatz: -3 };
      case "000000000001":
        return { art: "ende", versatz: 0 };
      default:
        break;
    }
  }
  return void 0;
}
function zuPunkten(zeilen, breite, sollhoehe) {
  const hoehe = sollhoehe ?? zeilen.length;
  const punkte = new Uint8Array(breite * hoehe);
  for (let zeile = 0; zeile < Math.min(hoehe, zeilen.length); zeile += 1) {
    const wechsel = zeilen[zeile];
    const versatz = zeile * breite;
    let schwarz = false;
    let stelle = 0;
    for (const wechselstelle of wechsel) {
      const bis = Math.min(breite, wechselstelle);
      if (schwarz) punkte.fill(1, versatz + stelle, versatz + bis);
      stelle = bis;
      schwarz = !schwarz;
    }
    if (schwarz && stelle < breite) punkte.fill(1, versatz + stelle, versatz + breite);
  }
  return { breite, hoehe, punkte };
}

// src/parse/png-grau.ts
import { zlibSync } from "fflate";
var SIGNATUR = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
var CRC_TABELLE = (() => {
  const tabelle = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let wert = i;
    for (let bit = 0; bit < 8; bit += 1) {
      wert = wert & 1 ? 3988292384 ^ wert >>> 1 : wert >>> 1;
    }
    tabelle[i] = wert >>> 0;
  }
  return tabelle;
})();
function crc32(daten) {
  let wert = 4294967295;
  for (const byte of daten) {
    wert = (CRC_TABELLE[(wert ^ byte) & 255] ^ wert >>> 8) >>> 0;
  }
  return (wert ^ 4294967295) >>> 0;
}
function zahl32(wert) {
  return new Uint8Array([wert >>> 24 & 255, wert >>> 16 & 255, wert >>> 8 & 255, wert & 255]);
}
function abschnitt(art, inhalt) {
  const kennung = new Uint8Array([...art].map((zeichen) => zeichen.charCodeAt(0)));
  const koerper = new Uint8Array(kennung.length + inhalt.length);
  koerper.set(kennung);
  koerper.set(inhalt, kennung.length);
  const ganz = new Uint8Array(4 + koerper.length + 4);
  ganz.set(zahl32(inhalt.length));
  ganz.set(koerper, 4);
  ganz.set(zahl32(crc32(koerper)), 4 + koerper.length);
  return ganz;
}
function alsGraustufenPng(breite, hoehe, grau) {
  if (grau.length < breite * hoehe) {
    throw new Error(`Zu wenige Bildpunkte: ${grau.length} statt ${breite * hoehe}`);
  }
  const zeilen = new Uint8Array((breite + 1) * hoehe);
  for (let zeile = 0; zeile < hoehe; zeile += 1) {
    zeilen[zeile * (breite + 1)] = 0;
    zeilen.set(grau.subarray(zeile * breite, (zeile + 1) * breite), zeile * (breite + 1) + 1);
  }
  const kopf = new Uint8Array(13);
  kopf.set(zahl32(breite), 0);
  kopf.set(zahl32(hoehe), 4);
  kopf[8] = 8;
  kopf[9] = 0;
  kopf[10] = 0;
  kopf[11] = 0;
  kopf[12] = 0;
  const teile = [
    SIGNATUR,
    abschnitt("IHDR", kopf),
    abschnitt("IDAT", zlibSync(zeilen, { level: 6 })),
    abschnitt("IEND", new Uint8Array(0))
  ];
  const gesamt = new Uint8Array(teile.reduce((summe, teil) => summe + teil.length, 0));
  let stelle = 0;
  for (const teil of teile) {
    gesamt.set(teil, stelle);
    stelle += teil.length;
  }
  return gesamt;
}
function maskeAlsGrau(punkte) {
  const grau = new Uint8Array(punkte.length);
  for (let i = 0; i < punkte.length; i += 1) grau[i] = punkte[i] ? 0 : 255;
  return grau;
}

// src/parse/seitenbilder.ts
var GANZSEITIG_AB = 0.5;
function zahl3(dict, name) {
  return dict.lookupMaybe(PDFName5.of(name), PDFNumber5)?.asNumber();
}
function filterkette(dict) {
  const roh = dict.lookup(PDFName5.of("Filter"));
  if (roh instanceof PDFName5) return [roh.asString()];
  if (roh instanceof PDFArray3) {
    return roh.asArray().map((eintrag) => String(eintrag));
  }
  return [];
}
function decodeParms(doc, dict) {
  const roh = dict.lookup(PDFName5.of("DecodeParms"));
  if (roh instanceof PDFDict4) return roh;
  if (roh instanceof PDFArray3) {
    for (const eintrag of roh.asArray()) {
      const aufgeloest = doc.context.lookup(eintrag);
      if (aufgeloest instanceof PDFDict4) return aufgeloest;
    }
  }
  return void 0;
}
function packeAus(bytes, kette) {
  let daten = bytes;
  let stelle = 0;
  while (stelle < kette.length && kette[stelle] === "/FlateDecode") {
    try {
      daten = unzlibSync(daten);
    } catch {
      return { rest: kette.slice(stelle), bytes: daten };
    }
    stelle += 1;
  }
  return { rest: kette.slice(stelle), bytes: daten };
}
async function liesSeitenbilder(bytes, seite = 0) {
  const doc = await PDFDocument4.load(bytes, { throwOnInvalidObject: false });
  return bilderDerSeite(doc, seite).bilder;
}
async function alleSeitenbilder(bytes) {
  const doc = await PDFDocument4.load(bytes, { throwOnInvalidObject: false });
  return doc.getPages().map((_, index) => ({ seite: index + 1, ...bilderDerSeite(doc, index) }));
}
function bilderDerSeite(doc, seite) {
  const blatt = doc.getPage(seite);
  const { width: seitenbreite, height: seitenhoehe } = blatt.getSize();
  const ausgelassen = [];
  const bilder = [];
  const gefunden = [];
  const sammle = (ressourcen, tiefe) => {
    const xobjekte = ressourcen?.lookupMaybe(PDFName5.of("XObject"), PDFDict4);
    if (!xobjekte || tiefe > 4) return;
    for (const [name] of xobjekte.asMap()) {
      const strom = xobjekte.lookup(name);
      if (!(strom instanceof PDFRawStream2)) continue;
      if (strom.dict.lookupMaybe(PDFName5.of("Subtype"), PDFName5)?.asString() === "/Form") {
        sammle(strom.dict.lookupMaybe(PDFName5.of("Resources"), PDFDict4), tiefe + 1);
      } else {
        gefunden.push([name, strom]);
      }
    }
  };
  sammle(blatt.node.Resources(), 0);
  for (const [name, strom] of gefunden) {
    const dict = strom.dict;
    if (dict.lookupMaybe(PDFName5.of("Subtype"), PDFName5)?.asString() !== "/Image") continue;
    const breite = zahl3(dict, "Width") ?? 0;
    const hoehe = zahl3(dict, "Height") ?? 0;
    if (breite < 1 || hoehe < 1) continue;
    const istMaske = dict.lookup(PDFName5.of("ImageMask")) instanceof PDFBool;
    const { rest, bytes: roh } = packeAus(strom.contents, filterkette(dict));
    const schluessel2 = name.asString().replace(/^\//, "");
    const deckung = Math.min(
      1,
      breite * hoehe / Math.max(1, seitenbreite * seitenhoehe * 9)
    );
    if (rest[0] === "/DCTDecode") {
      bilder.push({ name: schluessel2, art: "jpeg", bytes: roh, breite, hoehe, istMaske, deckung });
      continue;
    }
    if (rest[0] === "/CCITTFaxDecode") {
      const parms = decodeParms(doc, dict);
      const k = parms ? zahl3(parms, "K") ?? 0 : 0;
      if (k >= 0) {
        ausgelassen.push({ name: schluessel2, grund: "Faxbild nach Gruppe 3 (CCITT K >= 0)" });
        continue;
      }
      const bild = entschluesseleCcitt(roh, {
        breite: parms ? zahl3(parms, "Columns") ?? breite : breite,
        hoehe
      });
      bilder.push({
        name: schluessel2,
        art: "png",
        bytes: alsGraustufenPng(bild.breite, bild.hoehe, maskeAlsGrau(bild.punkte)),
        breite: bild.breite,
        hoehe: bild.hoehe,
        istMaske,
        deckung
      });
      continue;
    }
    const farbraum = dict.lookup(PDFName5.of("ColorSpace"));
    const grau = !(farbraum instanceof PDFName5) || farbraum.asString() === "/DeviceGray";
    if (rest.length === 0 && !istMaske && zahl3(dict, "BitsPerComponent") === 8 && grau) {
      const erwartet = breite * hoehe;
      if (roh.length < erwartet) {
        ausgelassen.push({ name: schluessel2, grund: "Graustufenbild unvollstaendig" });
      } else {
        bilder.push({
          name: schluessel2,
          art: "png",
          bytes: alsGraustufenPng(breite, hoehe, roh.subarray(0, erwartet)),
          breite,
          hoehe,
          istMaske,
          deckung
        });
      }
      continue;
    }
    ausgelassen.push({
      name: schluessel2,
      grund: rest.length ? `Bildformat ${rest.join(" ").replace(/\//g, "")}` : "Unkomprimiertes Bild in Farbe oder mit anderer Bittiefe"
    });
  }
  return { bilder: bilder.sort((eins, zwei) => bewertung(zwei) - bewertung(eins)), ausgelassen };
}
function bewertung(bild) {
  const ganzseitig = bild.deckung >= GANZSEITIG_AB;
  return (bild.istMaske && ganzseitig ? 3e6 : 0) + (ganzseitig ? 1e6 : 0) + bild.breite * bild.hoehe;
}

// src/parse/extract.ts
import { PDFArray as PDFArray4, PDFDict as PDFDict5, PDFDocument as PDFDocument5, PDFName as PDFName6, PDFRawStream as PDFRawStream3, decodePDFRawStream as decodePDFRawStream2 } from "pdf-lib";
var KNOWN_INVOICE_FILENAMES = [
  "factur-x.xml",
  "zugferd-invoice.xml",
  "xrechnung.xml",
  "ZUGFeRD-invoice.xml",
  "order-x.xml"
];
async function extractAttachments(pdf) {
  const doc = await PDFDocument5.load(pdf, {
    ignoreEncryption: true,
    updateMetadata: false,
    throwOnInvalidObject: false
  });
  const found = [];
  const seen = /* @__PURE__ */ new Set();
  const readFileSpec = (spec) => {
    if (seen.has(spec)) return;
    seen.add(spec);
    const ef = spec.lookupMaybe(PDFName6.of("EF"), PDFDict5);
    const stream = ef?.lookup(PDFName6.of("F")) ?? ef?.lookup(PDFName6.of("UF"));
    if (!(stream instanceof PDFRawStream3)) return;
    const nameEntry = spec.lookup(PDFName6.of("UF")) ?? spec.lookup(PDFName6.of("F"));
    const filename = decodePdfText(nameEntry) ?? "anhang.bin";
    const subtype = stream.dict.lookup(PDFName6.of("Subtype"));
    found.push({
      filename,
      mimeType: subtype instanceof PDFName6 ? subtype.decodeText() : void 0,
      relationship: nameOf(spec.lookup(PDFName6.of("AFRelationship"))),
      description: decodePdfText(spec.lookup(PDFName6.of("Desc"))),
      data: decodePDFRawStream2(stream).decode()
    });
  };
  const walkNameTree = (node, depth = 0) => {
    if (!node || depth > 32) return;
    const names2 = node.lookupMaybe(PDFName6.of("Names"), PDFArray4);
    if (names2) {
      for (let i = 1; i < names2.size(); i += 2) {
        const spec = names2.lookupMaybe(i, PDFDict5);
        if (spec) readFileSpec(spec);
      }
    }
    const kids = node.lookupMaybe(PDFName6.of("Kids"), PDFArray4);
    if (kids) {
      for (let i = 0; i < kids.size(); i++) {
        walkNameTree(kids.lookupMaybe(i, PDFDict5), depth + 1);
      }
    }
  };
  const names = doc.catalog.lookupMaybe(PDFName6.of("Names"), PDFDict5);
  walkNameTree(names?.lookupMaybe(PDFName6.of("EmbeddedFiles"), PDFDict5));
  const af = doc.catalog.lookupMaybe(PDFName6.of("AF"), PDFArray4);
  if (af) {
    for (let i = 0; i < af.size(); i++) {
      const spec = af.lookupMaybe(i, PDFDict5);
      if (spec) readFileSpec(spec);
    }
  }
  return found;
}
async function extractInvoiceXml(pdf) {
  const attachments = await extractAttachments(pdf);
  const byName = KNOWN_INVOICE_FILENAMES.map(
    (name) => attachments.find((a) => a.filename.toLowerCase() === name.toLowerCase())
  ).find(Boolean);
  const candidate = byName ?? attachments.find((a) => a.relationship === "Alternative" && isXml(a)) ?? attachments.find(isXml);
  if (!candidate) return void 0;
  return { filename: candidate.filename, xml: utf8Decode(candidate.data) };
}
function isXml(attachment) {
  return attachment.filename.toLowerCase().endsWith(".xml") || (attachment.mimeType ?? "").includes("xml");
}
function nameOf(value) {
  return value instanceof PDFName6 ? value.decodeText() : void 0;
}
function decodePdfText(value) {
  if (value && typeof value.decodeText === "function") {
    return value.decodeText();
  }
  return void 0;
}

// src/parse/xml.ts
import { XMLParser } from "fast-xml-parser";

// src/parse/error.ts
var EInvoiceError = class extends Error {
  constructor(message, code, detail) {
    super(message);
    this.code = code;
    this.detail = detail;
    this.name = "EInvoiceError";
  }
};
function asEInvoiceError(fehler, message, code) {
  if (fehler instanceof EInvoiceError) return fehler;
  return new EInvoiceError(message, code, fehler instanceof Error ? fehler.message : void 0);
}

// src/parse/xml.ts
var parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  removeNSPrefix: true,
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true
});
function parseInvoiceXml(xml) {
  const doc = parser.parse(xml);
  if (doc.CrossIndustryInvoice) return parseCii(doc.CrossIndustryInvoice);
  if (doc.Invoice) return parseUbl(doc.Invoice, false);
  if (doc.CreditNote) return parseUbl(doc.CreditNote, true);
  throw new EInvoiceError(
    "Die Datei ist kein Rechnungsdokument. Erwartet wird eine CrossIndustryInvoice (ZUGFeRD, XRechnung CII) oder eine Invoice bzw. CreditNote (UBL).",
    "unknown-format"
  );
}
function parseCii(root) {
  const warnings = [];
  const document = obj(root.ExchangedDocument);
  const transaction = obj(root.SupplyChainTradeTransaction);
  const agreement = obj(transaction.ApplicableHeaderTradeAgreement);
  const delivery = obj(transaction.ApplicableHeaderTradeDelivery);
  const settlement = obj(transaction.ApplicableHeaderTradeSettlement);
  const summation = obj(settlement.SpecifiedTradeSettlementHeaderMonetarySummation);
  const paymentMeans = first(settlement.SpecifiedTradeSettlementPaymentMeans);
  const paymentTerms = first(settlement.SpecifiedTradePaymentTerms);
  const profileId = text(
    obj(obj(root.ExchangedDocumentContext).GuidelineSpecifiedDocumentContextParameter).ID
  );
  const lines = list(transaction.IncludedSupplyChainTradeLineItem).map((raw, index) => {
    const item = obj(raw);
    const product = obj(item.SpecifiedTradeProduct);
    const lineAgreement = obj(item.SpecifiedLineTradeAgreement);
    const lineDelivery = obj(item.SpecifiedLineTradeDelivery);
    const lineSettlement = obj(item.SpecifiedLineTradeSettlement);
    const netPrice = obj(lineAgreement.NetPriceProductTradePrice);
    const grossPrice = obj(lineAgreement.GrossPriceProductTradePrice);
    const tax = obj(first(lineSettlement.ApplicableTradeTax));
    const period = obj(lineSettlement.BillingSpecifiedPeriod);
    return {
      id: text(obj(item.AssociatedDocumentLineDocument).LineID) ?? String(index + 1),
      name: text(product.Name) ?? "Position",
      description: text(obj(first(obj(item.AssociatedDocumentLineDocument).IncludedNote)).Content),
      sellerItemId: text(product.SellerAssignedID),
      globalItemId: text(product.GlobalID),
      quantity: num(lineDelivery.BilledQuantity) ?? 0,
      unitCode: attr(lineDelivery.BilledQuantity, "unitCode") ?? "C62",
      unitPrice: num(netPrice.ChargeAmount) ?? 0,
      priceBaseQuantity: num(netPrice.BasisQuantity),
      grossUnitPrice: num(grossPrice.ChargeAmount),
      vat: vatFrom(tax),
      allowancesCharges: list(lineSettlement.SpecifiedTradeAllowanceCharge).map(allowanceFrom),
      periodStart: ciiDate(obj(period.StartDateTime).DateTimeString),
      periodEnd: ciiDate(obj(period.EndDateTime).DateTimeString),
      attributes: list(product.ApplicableProductCharacteristic).map((raw2) => ({
        name: text(obj(raw2).Description) ?? "",
        value: text(obj(raw2).Value) ?? ""
      }))
    };
  });
  const taxGroups = list(settlement.ApplicableTradeTax).map(obj);
  const exemptionByRate = /* @__PURE__ */ new Map();
  for (const tax of taxGroups) {
    exemptionByRate.set(`${text(tax.CategoryCode)}:${num(tax.RateApplicablePercent) ?? 0}`, {
      reason: text(tax.ExemptionReason),
      code: text(tax.ExemptionReasonCode)
    });
  }
  for (const line of lines) {
    const found = exemptionByRate.get(`${line.vat.category}:${line.vat.rate}`);
    if (found?.reason) line.vat.exemptionReason = found.reason;
    if (found?.code) line.vat.exemptionReasonCode = found.code;
  }
  const invoiceReference = obj(settlement.InvoiceReferencedDocument);
  const input = {
    profile: profileId?.includes("xrechnung") ? "xrechnung-cii" : "zugferd-en16931",
    number: text(document.ID) ?? "",
    typeCode: text(document.TypeCode) ?? "380",
    issueDate: ciiDate(obj(document.IssueDateTime).DateTimeString) ?? "1970-01-01",
    dueDate: ciiDate(obj(paymentTerms?.DueDateDateTime).DateTimeString),
    deliveryDate: ciiDate(
      obj(obj(delivery.ActualDeliverySupplyChainEvent).OccurrenceDateTime).DateTimeString
    ),
    periodStart: ciiDate(obj(obj(settlement.BillingSpecifiedPeriod).StartDateTime).DateTimeString),
    periodEnd: ciiDate(obj(obj(settlement.BillingSpecifiedPeriod).EndDateTime).DateTimeString),
    currency: text(settlement.InvoiceCurrencyCode) ?? "EUR",
    vatAccountingCurrency: text(settlement.TaxCurrencyCode),
    vatTotalInAccountingCurrency: betragZurWaehrung(
      summation.TaxTotalAmount,
      text(settlement.TaxCurrencyCode)
    ),
    buyerReference: text(agreement.BuyerReference),
    orderReference: text(obj(agreement.BuyerOrderReferencedDocument).IssuerAssignedID),
    sellerOrderReference: text(obj(agreement.SellerOrderReferencedDocument).IssuerAssignedID),
    contractReference: text(obj(agreement.ContractReferencedDocument).IssuerAssignedID),
    projectReference: text(obj(agreement.SpecifiedProcuringProject).ID),
    seller: ciiParty(obj(agreement.SellerTradeParty)),
    buyer: ciiParty(obj(agreement.BuyerTradeParty)),
    lines,
    allowancesCharges: list(settlement.SpecifiedTradeAllowanceCharge).map(allowanceFrom),
    notes: list(document.IncludedNote).map((raw) => ({ text: text(obj(raw).Content) ?? "", subjectCode: text(obj(raw).SubjectCode) })).filter((note) => note.text.length > 0),
    paidAmount: num(summation.TotalPrepaidAmount) ?? 0,
    roundingAmount: num(summation.RoundingAmount) ?? 0
  };
  if (text(invoiceReference.IssuerAssignedID)) {
    input.precedingInvoice = {
      number: text(invoiceReference.IssuerAssignedID) ?? "",
      issueDate: ciiDate(obj(invoiceReference.FormattedIssueDateTime).DateTimeString)
    };
  }
  if (paymentMeans || paymentTerms) {
    const creditorAccount = obj(paymentMeans?.PayeePartyCreditorFinancialAccount);
    const debtorAccount = obj(paymentMeans?.PayerPartyDebtorFinancialAccount);
    input.payment = {
      meansCode: text(paymentMeans?.TypeCode) ?? "1",
      meansText: text(paymentMeans?.Information),
      iban: text(creditorAccount.IBANID) ?? text(debtorAccount.IBANID),
      bic: text(obj(paymentMeans?.PayeeSpecifiedCreditorFinancialInstitution).BICID),
      accountName: text(creditorAccount.AccountName),
      remittanceInformation: text(settlement.PaymentReference),
      mandateReference: text(paymentTerms?.DirectDebitMandateID),
      creditorIdentifier: text(settlement.CreditorReferenceID),
      ...liesZahlungsbedingungen(text(paymentTerms?.Description))
    };
  }
  const declaredTotals = {
    lineTotal: num(summation.LineTotalAmount),
    taxBasisTotal: num(summation.TaxBasisTotalAmount),
    taxTotal: betragMitVorgabe(summation.TaxTotalAmount, text(settlement.InvoiceCurrencyCode)),
    grandTotal: num(summation.GrandTotalAmount),
    paidAmount: num(summation.TotalPrepaidAmount),
    duePayable: num(summation.DuePayableAmount)
  };
  return finish(input, "cii", profileId, declaredTotals, warnings);
}
function ciiParty(node) {
  const address = obj(node.PostalTradeAddress);
  const contact = obj(node.DefinedTradeContact);
  const registrations = list(node.SpecifiedTaxRegistration).map(obj);
  const legal = obj(node.SpecifiedLegalOrganization);
  const registrationFor = (scheme) => registrations.map((entry) => attr(entry.ID, "schemeID") === scheme ? text(entry.ID) : void 0).find(Boolean);
  return {
    name: text(node.Name) ?? "",
    tradingName: text(legal.TradingBusinessName),
    identifier: text(node.ID),
    legalRegistrationId: text(legal.ID),
    vatId: registrationFor("VA"),
    taxNumber: registrationFor("FC"),
    address: {
      line1: text(address.LineOne) ?? "",
      line2: text(address.LineTwo),
      city: text(address.CityName) ?? "",
      postcode: text(address.PostcodeCode),
      subdivision: text(address.CountrySubDivisionName),
      countryCode: text(address.CountryID) ?? "DE"
    },
    electronicAddress: text(obj(node.URIUniversalCommunication).URIID) ? {
      value: text(obj(node.URIUniversalCommunication).URIID) ?? "",
      scheme: attr(obj(node.URIUniversalCommunication).URIID, "schemeID") ?? "EM"
    } : void 0,
    contact: contact.PersonName || contact.TelephoneUniversalCommunication ? {
      name: text(contact.PersonName),
      phone: text(obj(contact.TelephoneUniversalCommunication).CompleteNumber),
      email: text(obj(contact.EmailURIUniversalCommunication).URIID)
    } : void 0
  };
}
function allowanceFrom(raw) {
  const node = obj(raw);
  const tax = obj(node.CategoryTradeTax);
  return {
    isCharge: text(obj(node.ChargeIndicator).Indicator) === "true",
    amount: num(node.ActualAmount) ?? 0,
    baseAmount: num(node.BasisAmount),
    percentage: num(node.CalculationPercent),
    reason: text(node.Reason),
    reasonCode: text(node.ReasonCode),
    vat: vatFrom(tax)
  };
}
function vatFrom(tax) {
  return {
    category: text(tax.CategoryCode) ?? "S",
    rate: num(tax.RateApplicablePercent) ?? 0,
    exemptionReason: text(tax.ExemptionReason),
    exemptionReasonCode: text(tax.ExemptionReasonCode)
  };
}
function parseUbl(root, isCreditNote) {
  const warnings = [];
  const profileId = text(root.CustomizationID);
  const monetary = obj(root.LegalMonetaryTotal);
  const taxTotal = obj(first(root.TaxTotal));
  const paymentMeans = obj(first(root.PaymentMeans));
  const lineTag = isCreditNote ? root.CreditNoteLine : root.InvoiceLine;
  const lines = list(lineTag).map((raw, index) => {
    const node = obj(raw);
    const item = obj(node.Item);
    const price = obj(node.Price);
    const category = obj(item.ClassifiedTaxCategory);
    const period = obj(node.InvoicePeriod);
    const quantity = isCreditNote ? node.CreditedQuantity : node.InvoicedQuantity;
    return {
      id: text(node.ID) ?? String(index + 1),
      name: text(item.Name) ?? "Position",
      description: text(item.Description) ?? text(node.Note),
      sellerItemId: text(obj(item.SellersItemIdentification).ID),
      globalItemId: text(obj(item.StandardItemIdentification).ID),
      quantity: num(quantity) ?? 0,
      unitCode: attr(quantity, "unitCode") ?? "C62",
      unitPrice: num(price.PriceAmount) ?? 0,
      priceBaseQuantity: num(price.BaseQuantity),
      vat: {
        category: text(category.ID) ?? "S",
        rate: num(category.Percent) ?? 0
      },
      allowancesCharges: list(node.AllowanceCharge).map((entry) => {
        const ac = obj(entry);
        return {
          isCharge: text(ac.ChargeIndicator) === "true",
          amount: num(ac.Amount) ?? 0,
          baseAmount: num(ac.BaseAmount),
          percentage: num(ac.MultiplierFactorNumeric),
          reason: text(ac.AllowanceChargeReason),
          reasonCode: text(ac.AllowanceChargeReasonCode),
          vat: { category: text(category.ID) ?? "S", rate: num(category.Percent) ?? 0 }
        };
      }),
      periodStart: text(period.StartDate),
      periodEnd: text(period.EndDate),
      attributes: list(item.AdditionalItemProperty).map((entry) => ({
        name: text(obj(entry).Name) ?? "",
        value: text(obj(entry).Value) ?? ""
      }))
    };
  });
  for (const subtotal of list(taxTotal.TaxSubtotal).map(obj)) {
    const category = obj(subtotal.TaxCategory);
    const key = `${text(category.ID)}:${num(category.Percent) ?? 0}`;
    for (const line of lines) {
      if (`${line.vat.category}:${line.vat.rate}` !== key) continue;
      line.vat.exemptionReason = text(category.TaxExemptionReason);
      line.vat.exemptionReasonCode = text(category.TaxExemptionReasonCode);
    }
  }
  const delivery = obj(first(root.Delivery));
  const billingReference = obj(obj(first(root.BillingReference)).InvoiceDocumentReference);
  const input = {
    profile: "xrechnung-ubl",
    number: text(root.ID) ?? "",
    typeCode: text(isCreditNote ? root.CreditNoteTypeCode : root.InvoiceTypeCode) ?? "380",
    issueDate: text(root.IssueDate) ?? "1970-01-01",
    dueDate: text(root.DueDate),
    deliveryDate: text(delivery.ActualDeliveryDate) ?? text(root.TaxPointDate),
    periodStart: text(obj(root.InvoicePeriod).StartDate),
    periodEnd: text(obj(root.InvoicePeriod).EndDate),
    currency: text(root.DocumentCurrencyCode) ?? "EUR",
    vatAccountingCurrency: text(root.TaxCurrencyCode),
    /*
     * In UBL steht BT-111 in einem zweiten cac:TaxTotal, das nur den Betrag
     * traegt. Gesucht wird es an der Waehrung, nicht an der Stelle - die
     * Reihenfolge schreibt die Norm nicht fest.
     */
    vatTotalInAccountingCurrency: (() => {
      const meldewaehrung = text(root.TaxCurrencyCode);
      if (!meldewaehrung) return void 0;
      for (const block of list(root.TaxTotal).map(obj)) {
        const gefunden = betragZurWaehrung(block.TaxAmount, meldewaehrung);
        if (gefunden !== void 0) return gefunden;
      }
      return void 0;
    })(),
    buyerReference: text(root.BuyerReference),
    orderReference: text(obj(root.OrderReference).ID),
    sellerOrderReference: text(obj(root.OrderReference).SalesOrderID),
    contractReference: text(obj(root.ContractDocumentReference).ID),
    projectReference: text(obj(root.ProjectReference).ID),
    seller: ublParty(obj(obj(root.AccountingSupplierParty).Party)),
    buyer: ublParty(obj(obj(root.AccountingCustomerParty).Party)),
    lines,
    allowancesCharges: list(root.AllowanceCharge).map((entry) => {
      const ac = obj(entry);
      const category = obj(ac.TaxCategory);
      return {
        isCharge: text(ac.ChargeIndicator) === "true",
        amount: num(ac.Amount) ?? 0,
        baseAmount: num(ac.BaseAmount),
        percentage: num(ac.MultiplierFactorNumeric),
        reason: text(ac.AllowanceChargeReason),
        reasonCode: text(ac.AllowanceChargeReasonCode),
        vat: {
          category: text(category.ID) ?? "S",
          rate: num(category.Percent) ?? 0
        }
      };
    }),
    notes: list(root.Note).map((entry) => ({ text: typeof entry === "string" ? entry : text(entry) ?? "" })).filter((note) => note.text.length > 0),
    paidAmount: num(monetary.PrepaidAmount) ?? 0,
    roundingAmount: num(monetary.PayableRoundingAmount) ?? 0
  };
  if (text(billingReference.ID)) {
    input.precedingInvoice = {
      number: text(billingReference.ID) ?? "",
      issueDate: text(billingReference.IssueDate)
    };
  }
  if (paymentMeans.PaymentMeansCode) {
    const account = obj(paymentMeans.PayeeFinancialAccount);
    const mandate = obj(paymentMeans.PaymentMandate);
    input.payment = {
      meansCode: text(paymentMeans.PaymentMeansCode) ?? "1",
      meansText: attr(paymentMeans.PaymentMeansCode, "name"),
      iban: text(account.ID) ?? text(obj(mandate.PayerFinancialAccount).ID),
      bic: text(obj(account.FinancialInstitutionBranch).ID),
      accountName: text(account.Name),
      remittanceInformation: text(paymentMeans.PaymentID),
      mandateReference: text(mandate.ID),
      ...liesZahlungsbedingungen(text(obj(first(root.PaymentTerms)).Note))
    };
  }
  const declaredTotals = {
    lineTotal: num(monetary.LineExtensionAmount),
    taxBasisTotal: num(monetary.TaxExclusiveAmount),
    taxTotal: num(taxTotal.TaxAmount),
    grandTotal: num(monetary.TaxInclusiveAmount),
    paidAmount: num(monetary.PrepaidAmount),
    duePayable: num(monetary.PayableAmount)
  };
  return finish(input, "ubl", profileId, declaredTotals, warnings);
}
function ublParty(node) {
  const address = obj(node.PostalAddress);
  const contact = obj(node.Contact);
  const legal = obj(first(node.PartyLegalEntity));
  const schemes = list(node.PartyTaxScheme).map(obj);
  const companyIdFor = (scheme) => schemes.map((entry) => text(obj(entry.TaxScheme).ID) === scheme ? text(entry.CompanyID) : void 0).find(Boolean);
  return {
    name: text(legal.RegistrationName) ?? text(obj(first(node.PartyName)).Name) ?? "",
    tradingName: text(obj(first(node.PartyName)).Name),
    identifier: text(obj(first(node.PartyIdentification)).ID),
    legalRegistrationId: text(legal.CompanyID),
    vatId: companyIdFor("VAT"),
    taxNumber: companyIdFor("FC"),
    address: {
      line1: text(address.StreetName) ?? "",
      line2: text(address.AdditionalStreetName),
      city: text(address.CityName) ?? "",
      postcode: text(address.PostalZone),
      subdivision: text(address.CountrySubentity),
      countryCode: text(obj(address.Country).IdentificationCode) ?? "DE"
    },
    electronicAddress: text(node.EndpointID) ? { value: text(node.EndpointID) ?? "", scheme: attr(node.EndpointID, "schemeID") ?? "EM" } : void 0,
    contact: contact.Name || contact.Telephone || contact.ElectronicMail ? {
      name: text(contact.Name),
      phone: text(contact.Telephone),
      email: text(contact.ElectronicMail)
    } : void 0
  };
}
function finish(input, syntax, profileId, declaredTotals, warnings) {
  const result = parseInvoice(input);
  if (!input.number) warnings.push("Die Rechnung enthaelt keine Rechnungsnummer.");
  if (result.lines.length === 0) warnings.push("Die Rechnung enthaelt keine Positionen.");
  return { invoice: result, syntax, profileId, declaredTotals, warnings };
}
function obj(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}
function list(value) {
  if (value === void 0 || value === null) return [];
  return Array.isArray(value) ? value : [value];
}
function first(value) {
  const entries = list(value);
  return entries.length > 0 ? obj(entries[0]) : void 0;
}
function text(value) {
  if (value === void 0 || value === null) return void 0;
  if (typeof value === "string") return value.length > 0 ? value : void 0;
  if (typeof value === "number") return String(value);
  if (typeof value === "object") {
    const inner = value["#text"];
    if (typeof inner === "string") return inner.length > 0 ? inner : void 0;
    if (typeof inner === "number") return String(inner);
  }
  return void 0;
}
function num(value) {
  const raw = text(value);
  if (raw === void 0) return void 0;
  const parsed = Number(raw.replace(",", "."));
  return Number.isFinite(parsed) ? parsed : void 0;
}
function betragZurWaehrung(value, waehrung) {
  if (!waehrung) return void 0;
  for (const eintrag of list(value)) {
    if (attr(eintrag, "currencyID") === waehrung) return num(eintrag);
  }
  return void 0;
}
function betragMitVorgabe(value, waehrung) {
  const gefunden = betragZurWaehrung(value, waehrung);
  if (gefunden !== void 0) return gefunden;
  const eintraege = list(value);
  return eintraege.length > 0 ? num(eintraege[0]) : num(value);
}
function attr(value, name) {
  if (!value || typeof value !== "object") return void 0;
  const raw = value[`@_${name}`];
  return typeof raw === "string" && raw.length > 0 ? raw : void 0;
}
function ciiDate(value) {
  const raw = text(value);
  if (!raw) return void 0;
  if (/^\d{8}$/.test(raw)) return `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`;
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  return void 0;
}

// src/parse/kassenbon.ts
var SAETZE = [19, 7, 10.7, 5.5, 0];
function zahl4(text2) {
  if (!/^-?\d+(?:\.\d+)?$/.test(text2.trim())) return void 0;
  const wert = Number(text2.trim());
  return Number.isFinite(wert) ? round(wert) : void 0;
}
function tagAus(zeitpunkt) {
  const wann = new Date(zeitpunkt);
  if (Number.isNaN(wann.getTime())) return void 0;
  return [
    wann.getFullYear(),
    String(wann.getMonth() + 1).padStart(2, "0"),
    String(wann.getDate()).padStart(2, "0")
  ].join("-");
}
function istKassenbonCode(text2) {
  return /^V\d+;[^;]*;Kassenbeleg-V\d/i.test(text2.trim());
}
function liesKassenbonCode(text2) {
  const roh = (text2 ?? "").trim();
  if (!istKassenbonCode(roh)) return void 0;
  const felder = roh.split(";");
  const [, kasse = "", , vorgangsdaten = "", vorgang = "", , startzeit = "", logzeit = ""] = felder;
  const teile = vorgangsdaten.split("^");
  if (teile.length < 2 || !/^beleg$/i.test((teile[0] ?? "").trim())) return void 0;
  const hinweise = [];
  const betraege = (teile[1] ?? "").split("_").map((stueck) => zahl4(stueck));
  const saetze = [];
  betraege.forEach((brutto2, stelle) => {
    const satz = SAETZE[stelle];
    if (brutto2 === void 0 || satz === void 0 || brutto2 === 0) return;
    const netto2 = round(brutto2 / (1 + satz / 100));
    saetze.push({ satz, brutto: brutto2, netto: netto2, steuer: round(brutto2 - netto2) });
  });
  if (betraege.length > SAETZE.length) {
    hinweise.push("Der Code nennt mehr Steuersaetze, als das Format kennt - die zusaetzlichen bleiben liegen.");
  }
  const zahlungen = [];
  for (const stueck of (teile[2] ?? "").split("_")) {
    if (!stueck.trim()) continue;
    const [betrag = "", art = ""] = stueck.split(":");
    const wert = zahl4(betrag);
    if (wert !== void 0) zahlungen.push({ betrag: wert, art: art.trim() || "unbekannt" });
  }
  const brutto = round(saetze.reduce((summe, satz) => summe + satz.brutto, 0));
  const netto = round(saetze.reduce((summe, satz) => summe + satz.netto, 0));
  const steuer = round(saetze.reduce((summe, satz) => summe + satz.steuer, 0));
  const gezahlt = round(zahlungen.reduce((summe, zahlung) => summe + zahlung.betrag, 0));
  if (zahlungen.length && Math.abs(gezahlt - brutto) > 0.02) {
    hinweise.push(
      `Die Zahlungen ergeben ${gezahlt.toFixed(2)}, die Steuersaetze ${brutto.toFixed(2)}.`
    );
  }
  const zeitpunkt = logzeit.trim() || startzeit.trim();
  const datum = tagAus(zeitpunkt);
  if (zeitpunkt && !datum) hinweise.push("Der Zeitstempel des Codes liess sich nicht lesen.");
  return {
    kasse: kasse.trim(),
    vorgang: vorgang.trim(),
    zeitpunkt,
    ...datum ? { datum } : {},
    brutto,
    netto,
    steuer,
    saetze,
    zahlungen,
    hinweise
  };
}

// src/parse/beleg.ts
function istZuwendungsbestaetigung(text2) {
  return /zuwendungsbest(?:ä|ae)tigung|best(?:ä|ae)tigung (?:ü|ue)ber (?:geld|sach)zuwendung|spendenquittung|spendenbescheinigung|spendenbest(?:ä|ae)tigung|§\s*10b|steuerbeg(?:ü|ue)nstigte(?:n)? zwecke/i.test(
    text2
  );
}
var WAEHRUNGEN = [
  [/€|\bEUR\b|\bEuro\b/i, "EUR"],
  [/\bCHF\b|\bSFr\.?/i, "CHF"],
  [/\bGBP\b|£/, "GBP"],
  [/\bUSD\b/, "USD"]
];
function betragAus(text2) {
  const treffer = text2.match(/-?\d[\d.,]*\d|-?\d/g);
  if (!treffer) return void 0;
  const roh = treffer[treffer.length - 1];
  if (!roh) return void 0;
  const ohneLeer = roh.replace(/\s/g, "");
  const letztesKomma = ohneLeer.lastIndexOf(",");
  const letzterPunkt = ohneLeer.lastIndexOf(".");
  const trenner = Math.max(letztesKomma, letzterPunkt);
  let zahl5;
  if (trenner === -1) {
    zahl5 = ohneLeer;
  } else if (ohneLeer.length - trenner - 1 <= 2 && ohneLeer.length - trenner - 1 > 0) {
    zahl5 = `${ohneLeer.slice(0, trenner).replace(/[.,]/g, "")}.${ohneLeer.slice(trenner + 1)}`;
  } else {
    zahl5 = ohneLeer.replace(/[.,]/g, "");
  }
  const wert = Number(zahl5);
  return Number.isFinite(wert) ? round(wert) : void 0;
}
function betragAmZeilenende(zeile) {
  const treffer = zeile.match(/(-?\d[\d.,]*\d|-?\d)\s*(?:€|EUR|CHF|GBP|USD)?[^0-9A-Za-zÄÖÜäöüß]*$/i);
  if (treffer?.[0] && /^\s*%/.test(treffer[0].slice((treffer[1] ?? "").length))) return void 0;
  return treffer?.[1] ? betragAus(treffer[1]) : void 0;
}
function datumAus(text2) {
  const deutsch = text2.match(/(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{2,4})/);
  if (deutsch) {
    const [, tag = "", monat = "", jahr = ""] = deutsch;
    const volljahr = jahr.length === 2 ? `20${jahr}` : jahr;
    return pruefeDatum(Number(volljahr), Number(monat), Number(tag));
  }
  const iso = text2.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    const [, jahr = "", monat = "", tag = ""] = iso;
    return pruefeDatum(Number(jahr), Number(monat), Number(tag));
  }
  const genannt = text2.match(
    /(\d{1,2})\.?\s*(jan|feb|m(?:ä|ae|a)rz?|mrz|apr|mai|may|jun|jul|aug|sep|okt|oct|nov|dez|dec)[a-zäöü]*\.?\s*(\d{4})(?!\d)/i
  );
  if (genannt) {
    const [, tag = "", name = "", jahr = ""] = genannt;
    const monat = monatAus(name);
    if (monat > 0) return pruefeDatum(Number(jahr), monat, Number(tag));
  }
  const englisch = text2.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})(?!\d)/i
  );
  if (englisch) {
    const [, name = "", tag = "", jahr = ""] = englisch;
    const monat = monatAus(name);
    if (monat > 0) return pruefeDatum(Number(jahr), monat, Number(tag));
  }
  return void 0;
}
var MONATE = [/^jan/, /^feb/, /^(?:mar|mrz)/, /^apr/, /^(?:mai|may)/, /^jun/, /^jul/, /^aug/, /^sep/, /^(?:okt|oct)/, /^nov/, /^(?:dez|dec)/];
function monatAus(name) {
  const kurz = name.toLowerCase().replace(/ä|ae/, "a");
  return MONATE.findIndex((muster) => muster.test(kurz)) + 1;
}
function pruefeDatum(jahr, monat, tag) {
  if (monat < 1 || monat > 12 || tag < 1 || tag > 31) return void 0;
  const datum = new Date(Date.UTC(jahr, monat - 1, tag));
  if (datum.getUTCMonth() !== monat - 1 || datum.getUTCDate() !== tag) return void 0;
  return datum.toISOString().slice(0, 10);
}
function plusTage(datum, tage) {
  const d = /* @__PURE__ */ new Date(`${datum}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + tage);
  return d.toISOString().slice(0, 10);
}
var RECHNUNGSNUMMER = (
  // "Rechn. Nr." - so kuerzt SIXT ab (28.11.2026).
  /(?:rechn(?:ung(?:s)?)?\.?[\s-]*(?:nummer|nr\.?|no\.?)|beleg[\s-]*(?:nummer|nr\.?)|invoice\s*(?:number|no\.?))\s*[:.#]?\s*([A-Za-z0-9][A-Za-z0-9/\-.]{2,})/i
);
var DATUMSZEILE = /(?:rechnungsdatum|belegdatum|datum|ausstellungsdatum|vom|\bdate)\b/i;
var ERSTELLTZEILE = /^\s*(?:(?:erstellt|ausgestellt)(?:\s+am)?\s*:?|date\s+of\s+(?:issue|invoice)|(?:invoice|issue)\s+date|date\s+issued)/i;
var RECHNUNGSKOPF = /^\s*(?:rechnung|invoice)\s*[:#]?\s*([A-Za-z0-9][A-Za-z0-9/\-.]{2,})\s*$/i;
var FAELLIGZEILE = /(?:f(?:ä|ae)llig|zahlbar\s+bis|zahlungsziel|due\s+date|\bdue\b)/i;
var ZIELZEILE = /zahlbar\s+(?:innerhalb\s+von\s+)?(\d{1,3})\s*tagen?/i;
var BRUTTOZEILE = /(?:gesamtbetrag|rechnungsbetrag|gesamtsumme|endbetrag|zahlbetrag|brutto(?:betrag|summe)?|zu\s+zahlen|total|amount\s+due)/i;
var VOR_STEUER = /(?:sub-?\s?total|excl(?:uding|\.|usive)?\s+(?:of\s+)?(?:tax|vat)|before\s+(?:tax|vat)|without\s+(?:tax|vat)|net\s+(?:total|amount))/i;
var NETTOZEILE = /(?:netto(?:betrag|summe)?|summe\s+netto|zwischensumme|gesamt\s+netto)/i;
var STEUERZEILE = /(?:umsatzsteuer|mehrwertsteuer|\bmwst\.?|\bust\.?|\bvat\b)/i;
var KEINE_ZAHL = /^\D*$/;
var STRASSE = /(?:stra(?:ß|ss)e|str\.|\bweg\b|\bplatz\b|\ballee\b|\bring\b|\bgasse\b|\bchaussee\b|\bdamm\b)/i;
var NUR_STRASSE = /^\s*(?:[A-Za-zÄÖÜäöüß.'-]+\s+){0,3}[A-Za-zÄÖÜäöüß.'-]*(?:stra(?:ß|ss)e|str\.|weg|platz|allee|ring|gasse|damm|chaussee)\s*\d+\s*[a-zA-Z]?(?:\s*[-–/]\s*\d+\s*[a-zA-Z]?)?\s*$/i;
var BONKOPF = /^(?:datum|uhrzeit|filiale|markt\s*nr|kasse|kassierer|bediener|summe|bon|beleg\w*|mwst|netto|steuer|brutto|tel|telefon|fax|www\.|e-?mail|ust|steuer-?nr|vielen\s+dank)\b/i;
var BON_STARK = [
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
  /\bterminal\S*[-\s]?id\b|\bta[-\s]?nr\.?\s*\d/i
];
var BON_SCHWACH = [
  /steuer\s*%/i,
  /\bkassenbon\b|\bkassenbeleg\b/i,
  /\bgegeben\b|\bbar\s+gegeben\b/i,
  /\btse\b|signaturz(?:ä|ae)hler/i,
  /\bposten\s*:\s*\d/i
];
function istKassenbon(zeilen) {
  const stark = BON_STARK.filter((muster) => zeilen.some((zeile) => muster.test(zeile))).length;
  const schwach = BON_SCHWACH.filter((muster) => zeilen.some((zeile) => muster.test(zeile))).length;
  return stark >= 1 && stark + schwach >= 2;
}
function deutscheUstIdStimmt(id) {
  const ziffern = id.slice(2);
  if (!/^\d{9}$/.test(ziffern)) return false;
  let p = 10;
  for (const stelle of ziffern.slice(0, 8)) {
    const m = (Number(stelle) + p) % 10 || 10;
    p = 2 * m % 11;
  }
  return (11 - p) % 10 === Number(ziffern[8]);
}
var BON_STEUERSATZ = (
  // "MwSt 7%", "MuSt 19%" (Lesefehler) - Wreesmann, 28.11.2026.
  // "8 7% 0,78": eine verirrte Ziffer davor, oft ein verlesenes "B" (Netto, 28.11.2026).
  /^\s*(?:\(\s*\d{1,2}\s*\)\s*)?(?:\d\s+(?=\d{1,2}(?:[.,]\d{1,2})?\s*%))?(?:m[wu]st\.?|ust\.?)?\s*([A-Z])?\s*(\d{1,2}(?:[.,]\d{1,2})?)\s*%(.*)$/i
);
var IBAN_LAENGE = {
  AD: 24,
  AE: 23,
  AL: 28,
  AT: 20,
  AZ: 28,
  BA: 20,
  BE: 16,
  BG: 22,
  BH: 22,
  BI: 27,
  BR: 29,
  BY: 28,
  CH: 21,
  CR: 22,
  CY: 28,
  CZ: 24,
  DE: 22,
  DJ: 27,
  DK: 18,
  DO: 28,
  EE: 20,
  EG: 29,
  ES: 24,
  FI: 18,
  FK: 18,
  FO: 18,
  FR: 27,
  GB: 22,
  GE: 22,
  GI: 23,
  GL: 18,
  GR: 27,
  GT: 28,
  HN: 28,
  HR: 21,
  HU: 28,
  IE: 22,
  IL: 23,
  IQ: 23,
  IS: 26,
  IT: 27,
  JO: 30,
  KW: 30,
  KZ: 20,
  LB: 28,
  LC: 32,
  LI: 21,
  LT: 20,
  LU: 20,
  LV: 21,
  LY: 25,
  MC: 27,
  MD: 24,
  ME: 22,
  MK: 19,
  MN: 20,
  MR: 27,
  MT: 31,
  MU: 30,
  NI: 28,
  NL: 18,
  NO: 15,
  OM: 23,
  PK: 24,
  PL: 28,
  PS: 29,
  PT: 25,
  QA: 29,
  RO: 24,
  RS: 22,
  RU: 33,
  SA: 24,
  SC: 31,
  SD: 18,
  SE: 24,
  SI: 19,
  SK: 24,
  SM: 27,
  SO: 23,
  ST: 25,
  SV: 28,
  TL: 23,
  TN: 24,
  TR: 26,
  UA: 29,
  VA: 22,
  VG: 24,
  XK: 20,
  YE: 30
};
var GRENZE = (wort) => new RegExp("\\b" + wort + "\\b", "i");
var DEUTSCHE_SAETZE = [0, 5, 5.5, 7, 9, 9.5, 10.7, 16, 19];
function steuerprobe(zeilen, nimm, hinweise, groessterBetrag = false) {
  const vorkommen = /* @__PURE__ */ new Map();
  for (const zeile of zeilen) {
    for (const treffer2 of zeile.matchAll(/(?:^|[^\d.,])(\d{1,3}(?:\.\d{3})*,\d{2})(?![\d,])/g)) {
      const wert = betragAus(treffer2[1] ?? "");
      if (wert === void 0 || wert <= 0) continue;
      const alt = vorkommen.get(wert);
      vorkommen.set(wert, { anzahl: (alt?.anzahl ?? 0) + 1, zeile: alt?.zeile ?? zeile });
    }
  }
  const treffer = [];
  for (const [brutto, { anzahl, zeile }] of vorkommen) {
    for (const satz of [19, 7]) {
      const soll = Math.round(brutto * satz / (100 + satz) * 100) / 100;
      if (soll > 0 && soll !== brutto && vorkommen.has(soll)) treffer.push({ brutto, steuer: soll, satz, anzahl, zeile });
    }
  }
  if (!treffer.length) return false;
  treffer.sort((a, b) => b.anzahl - a.anzahl);
  const [erster, zweiter] = treffer;
  if (!erster || zweiter && zweiter.anzahl === erster.anzahl && zweiter.brutto !== erster.brutto) return false;
  if (groessterBetrag && Math.max(...vorkommen.keys()) !== erster.brutto) return false;
  const netto = Math.round((erster.brutto - erster.steuer) * 100) / 100;
  nimm("brutto", erster.brutto.toFixed(2), "muster", erster.zeile);
  nimm("steuer", erster.steuer.toFixed(2), "muster", erster.zeile);
  nimm("netto", netto.toFixed(2), "geraten", erster.zeile);
  hinweise.push(
    `Betrag aus der Steuerprobe: ${erster.steuer.toFixed(2).replace(".", ",")} ist ${erster.satz} % Steuer in ${erster.brutto.toFixed(2).replace(".", ",")}. Bitte mit dem Beleg vergleichen.`
  );
  return true;
}
function liesKassenbon(zeilen, nimmAussen, hinweise) {
  const genommen = /* @__PURE__ */ new Set();
  const nimm = (feld, wert, sicherheit, beleg) => {
    genommen.add(feld);
    nimmAussen(feld, wert, sicherheit, beleg);
  };
  const gefunden = (feld) => genommen.has(feld);
  let nummerDa = false;
  for (const zeile of zeilen) {
    const treffer = zeile.match(/\bbon\s*(?:nr\.?)?\s*[:.#]?\s*(\d{2,})/i);
    if (treffer?.[1]) {
      nimm("nummer", treffer[1], "muster", zeile);
      nummerDa = true;
      break;
    }
  }
  if (!nummerDa) {
    zeilen.some((zeile, stelle) => {
      const folgt = zeilen[stelle + 1] ?? "";
      if (!/^bon[\s-]*nr\.?:?$/i.test(zeile) || !/^\d{3,10}$/.test(folgt)) return false;
      nimm("nummer", folgt, "muster", `${zeile} | ${folgt}`);
      nummerDa = true;
      return true;
    });
  }
  if (!nummerDa) {
    for (const zeile of zeilen) {
      const treffer = zeile.match(/\bbeleg\s*-?\s*nr\.?\s*[:.,#]?\s*(\d[\d/-]{2,}\d)/i);
      if (treffer?.[1]) {
        nimm("nummer", treffer[1], "muster", zeile);
        nummerDa = true;
        break;
      }
    }
  }
  if (!nummerDa) {
    for (let i = 0; i < zeilen.length - 1; i += 1) {
      const kopf = (zeilen[i] ?? "").split(/\s+/).filter(Boolean);
      const stelle = kopf.findIndex((wort) => /^bon(?:[-\s]?nr\.?)?:?$/i.test(wort));
      if (stelle === -1 || kopf.length < 3) continue;
      if (!kopf.some((wort) => /^(datum|uhrzeit|zeit|filiale|markt|pos|kasse|bed|bediener)$/i.test(wort))) continue;
      const werte = (zeilen[i + 1] ?? "").split(/\s+/).filter(Boolean);
      if (werte.length !== kopf.length) continue;
      const nummer = (werte[stelle] ?? "").replace(/[^\dA-Za-z-]/g, "");
      if (/^\d{2,}$/.test(nummer)) {
        nimm("nummer", nummer, "muster", `${zeilen[i]} | ${zeilen[i + 1]}`);
        nummerDa = true;
        break;
      }
    }
  }
  if (!nummerDa) {
    for (const zeile of zeilen) {
      const treffer = zeile.match(/transaktionsnummer\s*[:.#]?\s*(\d{2,})/i);
      if (treffer?.[1]) {
        nimm("nummer", treffer[1], "muster", zeile);
        break;
      }
    }
  }
  const spalteNetto = zeilen.some((zeile) => /steuer\s*%\s*netto/i.test(zeile) && !/brutto/i.test(zeile));
  const nurBetrag = (zeile) => {
    if (!/^\d[\d.,]*\s*(?:€|EUR)?$/i.test(zeile)) return void 0;
    const zahl5 = betragAus(zeile);
    return zahl5 !== void 0 && zahl5 > 0 ? zahl5 : void 0;
  };
  const roh = [];
  zeilen.forEach((zeile, stelle) => {
    const treffer = zeile.match(BON_STEUERSATZ);
    if (!treffer) return;
    const satz = betragAus(treffer[2] ?? "");
    const rest = treffer[3] ?? "";
    if (satz === void 0 || satz > 30) return;
    const worte = rest.replace(/-?\d[\d.,]*/g, " ").replace(/\b(?:EUR|CHF|USD|GBP)\b/gi, " ").replace(/\baus\b/gi, " ").replace(/[€%*.,;:|_-]/g, " ").replace(/\b[A-Za-z]\b/g, " ").trim();
    if (worte) return;
    const betraege = (rest.match(/-?\d[\d.,]*\d|-?\d/g) ?? []).map((stueck) => betragAus(stueck)).filter((zahl5) => zahl5 !== void 0);
    roh.push({ satz, betraege, zeile, stelle, kennung: (treffer[1] ?? "").toUpperCase() || void 0 });
  });
  if (roh.length > 1 && roh.every((satz) => !satz.betraege.length)) {
    const je = /* @__PURE__ */ new Map();
    for (const eintrag of roh) je.set(eintrag.satz, eintrag);
    roh.length = 0;
    roh.push(...je.values());
  }
  const gedruckt = /* @__PURE__ */ new Set();
  for (const zeile of zeilen) {
    for (const treffer of zeile.matchAll(/(?:^|[^\d.,])(\d{1,5},\d{2})(?![\d,])/g)) {
      const zahl5 = betragAus(treffer[1] ?? "");
      if (zahl5 !== void 0 && zahl5 > 0) gedruckt.add(zahl5);
    }
  }
  const steht = (betrag) => [...gedruckt].some((zahl5) => Math.abs(zahl5 - betrag) <= 0.02);
  const kennungen = new Set(roh.map((satz) => satz.kennung).filter(Boolean));
  let fremd = 0;
  const fremdZeilen = [];
  if (kennungen.size) {
    for (const zeile of zeilen) {
      const treffer = zeile.match(/^(\d{1,5},\d{2})\s*([A-Z])$/);
      if (!treffer?.[2] || kennungen.has(treffer[2])) continue;
      fremd = round(fremd + (betragAus(treffer[1] ?? "") ?? 0));
      fremdZeilen.push(zeile);
    }
  }
  let mehrdeutig = false;
  const ohneZahl = roh.filter((satz) => !satz.betraege.length);
  if (ohneZahl.length && ohneZahl.length === roh.length && roh.length <= 3 && roh.every((satz) => satz.satz > 0)) {
    const vorrat = /* @__PURE__ */ new Map();
    for (const zeile of zeilen) {
      for (const stueck of zeile.match(/-?\d[\d.,]*\d|-?\d/g) ?? []) {
        if (!/,\d{2}$/.test(stueck)) continue;
        const zahl5 = betragAus(stueck);
        if (zahl5 === void 0 || zahl5 <= 0 || zahl5 >= 1e5) continue;
        vorrat.set(zahl5, (vorrat.get(zahl5) ?? 0) + 1);
      }
    }
    const werte = [...vorrat.keys()];
    const loesungen = [];
    const benutzt = /* @__PURE__ */ new Map();
    const suche = (stelle, gewaehlt) => {
      if (loesungen.length > 1) return;
      if (stelle === roh.length) {
        const summe = round(gewaehlt.reduce((zwischen, betrag) => zwischen + betrag, 0));
        if (werte.some((wert) => Math.abs(wert - summe) <= 0.02 || fremd > 0 && Math.abs(wert - round(summe + fremd)) <= 0.02)) {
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
  const ohneBetrag = roh.filter((satz) => !satz.betraege.length);
  if (ohneBetrag.length && ohneBetrag.length === roh.length && !mehrdeutig) {
    const nachschub = [];
    const letzte = ohneBetrag[ohneBetrag.length - 1]?.stelle ?? -1;
    for (let i = letzte + 1; i < zeilen.length && nachschub.length < ohneBetrag.length; i += 1) {
      const zahl5 = nurBetrag(zeilen[i] ?? "");
      if (zahl5 === void 0) break;
      nachschub.push(zahl5);
    }
    if (nachschub.length === ohneBetrag.length) {
      ohneBetrag.forEach((satz, stelle) => satz.betraege.push(nachschub[stelle] ?? 0));
    }
  }
  const ohneBetragTeil = roh.filter((satz) => !satz.betraege.length);
  if (ohneBetragTeil.length && ohneBetragTeil.length < roh.length && ohneBetragTeil.every((satz) => satz.satz > 0)) {
    const vorrat = /* @__PURE__ */ new Set();
    for (const zeile of zeilen) {
      for (const treffer of zeile.matchAll(/(?:^|[^\d.,])(\d{1,5},\d{2})(?![\d,])/g)) {
        const zahl5 = betragAus(treffer[1] ?? "");
        if (zahl5 !== void 0 && zahl5 > 0) vorrat.add(zahl5);
      }
    }
    const vorschlaege = ohneBetragTeil.map(
      (eintrag) => [...vorrat].filter((brutto) => {
        const netto = round(brutto / (1 + eintrag.satz / 100));
        const steuer = round(brutto - netto);
        return netto !== brutto && steuer > 0 && vorrat.has(netto) && vorrat.has(steuer);
      })
    );
    if (vorschlaege.every((liste) => liste.length === 1)) {
      const bekannt = roh.filter((satz) => satz.betraege.length).reduce((summe, satz) => summe + Math.max(...satz.betraege), 0);
      const gesamt = round(bekannt + vorschlaege.reduce((summe, liste) => summe + (liste[0] ?? 0), 0));
      if (steht(gesamt) || fremd > 0 && steht(round(gesamt + fremd))) {
        ohneBetragTeil.forEach((satz, stelle) => satz.betraege.push(vorschlaege[stelle]?.[0] ?? 0));
      }
    }
  }
  const saetze = [];
  const belegzeilen = [];
  const wieGedruckt = round(
    roh.filter((satz) => satz.betraege.length).reduce((summe, satz) => summe + Math.max(...satz.betraege), 0)
  );
  const alsBruttoBestaetigt = roh.length > 1 && wieGedruckt > 0 && (steht(wieGedruckt) || fremd > 0 && steht(round(wieGedruckt + fremd)));
  for (const eintrag of roh) {
    const zahlen = eintrag.betraege;
    if (!zahlen.length) continue;
    const faktor = 1 + eintrag.satz / 100;
    let brutto = Math.max(...zahlen);
    let netto;
    if (zahlen.length === 1 && spalteNetto) {
      netto = zahlen[0];
      brutto = round((zahlen[0] ?? 0) * faktor);
    } else if (zahlen.length === 1 && eintrag.satz > 0 && !alsBruttoBestaetigt && !steht(round((zahlen[0] ?? 0) / faktor))) {
      const steuerBetrag = zahlen[0] ?? 0;
      const passend = [...gedruckt].find(
        (kandidat) => kandidat > steuerBetrag && Math.abs(round(kandidat * eintrag.satz / (100 + eintrag.satz)) - steuerBetrag) <= 0.01
      );
      if (passend !== void 0) {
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
      for (let i = 0; i < zahlen.length; i += 1) {
        for (let j = i + 1; j < zahlen.length; j += 1) {
          const paar = round((zahlen[i] ?? 0) + (zahlen[j] ?? 0));
          const dritte = zahlen.find((_, k) => k !== i && k !== j && Math.abs((zahlen[k] ?? 0) - paar) <= 0.02);
          if (dritte !== void 0) {
            brutto = dritte;
            const a = zahlen[i] ?? 0;
            const b = zahlen[j] ?? 0;
            netto = Math.abs(a) >= Math.abs(b) ? a : b;
          }
        }
      }
    }
    if (brutto === 0 || brutto < 0 && netto === void 0) continue;
    const errechnet = netto ?? round(brutto / faktor);
    saetze.push({ satz: eintrag.satz, brutto, netto: errechnet, steuer: round(brutto - errechnet) });
    belegzeilen.push(eintrag.zeile);
  }
  if (saetze.length && round(saetze.reduce((summe, zeile) => summe + zeile.brutto, 0)) <= 0) {
    saetze.length = 0;
    belegzeilen.length = 0;
  }
  if (fremd > 0 && saetze.length) {
    const summe = round(saetze.reduce((zwischen, zeile) => zwischen + zeile.brutto, 0));
    if (!steht(summe) && steht(round(summe + fremd))) {
      saetze.push({ satz: 0, brutto: fremd, netto: fremd, steuer: 0 });
      belegzeilen.push(fremdZeilen.join(" | "));
    }
  }
  const genannt = /* @__PURE__ */ new Set();
  for (const zeile of zeilen) {
    for (const treffer of zeile.matchAll(/(\d{1,2}(?:[.,]\d{1,2})?)\s*%/g)) {
      const satz = betragAus(treffer[1] ?? "");
      if (satz !== void 0 && satz > 0 && DEUTSCHE_SAETZE.includes(satz)) genannt.add(satz);
    }
  }
  const gelesen = new Set(saetze.map((satz) => satz.satz));
  const fehlendeSaetze = [...genannt].filter((satz) => !gelesen.has(satz));
  let abgeleitet = false;
  const ersterSatz = roh.length ? Math.min(...roh.map((satz) => satz.stelle)) : -1;
  const fuss = (() => {
    if (ersterSatz === -1) return void 0;
    for (const zeile of zeilen.slice(ersterSatz + 1)) {
      const treffer = zeile.trim().match(/^(\d{1,5},\d{2})\s+(\d{1,5},\d{2})\s+(\d{1,5},\d{2})$/);
      if (!treffer) continue;
      const [a = 0, b = 0, c = 0] = [treffer[1], treffer[2], treffer[3]].map((stueck) => betragAus(stueck ?? "") ?? 0);
      if (c <= 0 || Math.abs(a + b - c) > 5e-3) continue;
      const steuer = Math.min(a, b);
      const netto = Math.max(a, b);
      if (steuer <= 0 || steuer > netto * HOECHSTSATZ + 0.01) continue;
      return { brutto: c, netto, steuer, zeile };
    }
    return void 0;
  })();
  const spaltenprobe = (ziel) => {
    const zahlen = [...gedruckt];
    const gruppen = /* @__PURE__ */ new Map();
    for (const n of zahlen) {
      for (const s of zahlen) {
        if (s >= n || ![7, 19].some((satz) => Math.abs(round(n * satz / 100) - s) <= 0.01)) continue;
        const b = round(n + s);
        if (gedruckt.has(b)) gruppen.set(`${n}|${s}`, { netto: n, steuer: s, brutto: b });
      }
    }
    const werte = [...gruppen.values()];
    const summe = round(werte.reduce((zwischen, g) => zwischen + g.brutto, 0));
    if (werte.length < 1 || Math.abs(summe - ziel) > 0.02) return void 0;
    return {
      brutto: ziel,
      netto: round(werte.reduce((zwischen, g) => zwischen + g.netto, 0)),
      steuer: round(werte.reduce((zwischen, g) => zwischen + g.steuer, 0)),
      teile: werte.map((g) => g.brutto)
    };
  };
  const mehrfachGedruckt = () => {
    const zaehler = /* @__PURE__ */ new Map();
    for (const zeile of zeilen) {
      if (/\b(?:bar|gegeben|r(?:ü|ue)ckgeld|wechselgeld)\b/i.test(zeile)) continue;
      for (const treffer of zeile.matchAll(/(?:^|[^\d.,])(\d{1,5},\d{2})(?![\d,])/g)) {
        const zahl5 = betragAus(treffer[1] ?? "");
        if (zahl5 !== void 0) zaehler.set(zahl5, (zaehler.get(zahl5) ?? 0) + 1);
      }
    }
    const kandidaten = [...zaehler].filter(([, anzahl]) => anzahl >= 2).map(([zahl5]) => zahl5);
    return kandidaten.length ? Math.max(...kandidaten) : void 0;
  };
  const nimmSpalten = (spalten) => {
    const beleg = spalten.teile.map((b) => b.toFixed(2).replace(".", ",")).join(" + ");
    nimm("brutto", spalten.brutto.toFixed(2), "muster", beleg);
    nimm("netto", spalten.netto.toFixed(2), "muster", beleg);
    nimm("steuer", spalten.steuer.toFixed(2), "muster", beleg);
    abgeleitet = true;
    hinweise.push(
      `Betrag aus den Spalten der Steuertabelle: ${beleg} = ${spalten.brutto.toFixed(2).replace(".", ",")}. Ein Steuersatz war nicht lesbar; bitte mit dem Bon vergleichen.`
    );
  };
  if ((!saetze.length || fehlendeSaetze.length) && fuss) {
    nimm("brutto", fuss.brutto.toFixed(2), "muster", fuss.zeile);
    nimm("netto", fuss.netto.toFixed(2), "muster", fuss.zeile);
    nimm("steuer", fuss.steuer.toFixed(2), "muster", fuss.zeile);
    abgeleitet = true;
    hinweise.push("Als Kassenbon gelesen, Betrag aus der Summenzeile der Steuertabelle.");
  } else if (saetze.length && fehlendeSaetze.length) {
    const ziel = mehrfachGedruckt();
    const spalten = ziel !== void 0 ? spaltenprobe(ziel) : void 0;
    if (spalten) nimmSpalten(spalten);
    else hinweise.push(
      `Der Bon nennt ${fehlendeSaetze.map((satz) => satz.toFixed(2).replace(".", ",")).join(" % und ")} %, dazu wurde keine Zeile der Steuertabelle gefunden. Der Betrag bleibt leer, damit keine Teilsumme in die Buchhaltung geraet.`
    );
  } else if (saetze.length && fremd > 0 && !steht(round(saetze.reduce((zwischen, zeile) => zwischen + zeile.brutto, 0)))) {
    hinweise.push(
      `Der Bon fuehrt Posten ohne Steuersatz (${fremdZeilen.join(", ")}), und die Summe geht nicht auf. Der Betrag bleibt leer, damit keine Teilsumme in die Buchhaltung geraet.`
    );
  } else if (saetze.length) {
    const brutto = round(saetze.reduce((summe, zeile) => summe + zeile.brutto, 0));
    const netto = round(saetze.reduce((summe, zeile) => summe + zeile.netto, 0));
    const steuer = round(saetze.reduce((summe, zeile) => summe + zeile.steuer, 0));
    const beleg = belegzeilen.join(" | ");
    const nahe = (wert) => wert !== void 0 && Math.abs(wert - brutto) <= 0.02;
    const zeuge = zeilen.filter((zeile) => /^[\d.,]+\s*(?:€|EUR)?$/i.test(zeile)).map((zeile) => betragAus(zeile)).find(nahe) ?? zeilen.filter((zeile) => /sum(?:m)?e|gesamt|total/i.test(zeile)).map((zeile) => betragAmZeilenende(zeile)).find(nahe);
    const betrag = zeuge ?? brutto;
    const ausSumme = zeilen.filter((zeile) => /sum(?:m)?e|gesamt|total/i.test(zeile)).map((zeile) => betragAmZeilenende(zeile)).some((wert) => wert !== void 0 && Math.abs(wert - betrag) <= 0.02);
    const ausTabelle = new Set(saetze.flatMap((zeile) => [zeile.brutto, zeile.netto, zeile.steuer].map((wert) => Math.abs(wert))));
    const ZAHLUNG = /\b(?:bar|gegeben|r(?:ü|ue)ckgeld|kartenzahlung|mastercard|visa|maestro|girocard|ec[- ]?cash|wechselgeld)\b/i;
    const vorkommen = /* @__PURE__ */ new Map();
    for (const zeile of zeilen) {
      if (ZAHLUNG.test(zeile)) continue;
      for (const treffer of zeile.matchAll(/(?:^|[^\d.,])(\d{1,5},\d{2})(?![\d,])/g)) {
        const zahl5 = betragAus(treffer[1] ?? "");
        if (zahl5 !== void 0 && !ausTabelle.has(zahl5)) vorkommen.set(zahl5, (vorkommen.get(zahl5) ?? 0) + 1);
      }
    }
    const groesser = ausSumme ? [] : [...vorkommen].filter(([zahl5, anzahl]) => anzahl >= 2 && zahl5 > betrag + 0.02).map(([zahl5]) => zahl5);
    const spalten = groesser.length ? spaltenprobe(Math.max(...groesser)) : void 0;
    if (spalten) {
      nimmSpalten(spalten);
    } else if (groesser.length) {
      hinweise.push(
        `Die Steuertabelle ergibt ${betrag.toFixed(2).replace(".", ",")}, aber ${groesser.map((zahl5) => zahl5.toFixed(2).replace(".", ",")).join(" und ")} steht mehrfach auf dem Bon. Der Betrag bleibt leer, damit keine Teilsumme in die Buchhaltung geraet.`
      );
    } else {
      nimm("brutto", betrag.toFixed(2), zeuge !== void 0 ? "geprueft" : "muster", beleg);
      nimm("netto", netto.toFixed(2), "muster", beleg);
      nimm("steuer", round(betrag - netto).toFixed(2), "muster", beleg);
      abgeleitet = true;
      hinweise.push(
        `Als Kassenbon gelesen, Betrag aus der Steuertabelle: ${saetze.map((zeile) => `${zeile.satz.toFixed(2).replace(".", ",")} % auf ${zeile.brutto.toFixed(2).replace(".", ",")}`).join(", ")}.`
      );
    }
  } else {
    const stelle = zeilen.findIndex((zeile) => /^(?:sum(?:m)?e|gesamt|total)\b/i.test(zeile));
    if (stelle !== -1) {
      const kopf = zeilen[stelle] ?? "";
      const daneben = (schritt) => {
        let i = stelle + schritt;
        if (/^(?:€|eur)$/i.test(zeilen[i] ?? "")) i += schritt;
        return nurBetrag(zeilen[i] ?? "");
      };
      const zahlen = [...gedruckt];
      const zerlegung = (summe2) => {
        for (const n of zahlen) {
          for (const s of zahlen) {
            if (s >= n || Math.abs(round(n + s) - summe2) > 0.02) continue;
            if ([7, 19].some((satz) => Math.abs(round(n * satz / 100) - s) <= 0.01)) return { netto: n, steuer: s };
          }
        }
        return void 0;
      };
      const wechsel = (summe2) => zahlen.some((g) => g > summe2 && zahlen.some((r) => Math.abs(round(g - r) - summe2) <= 0.01));
      const belegt = (summe2) => Boolean(zerlegung(summe2)) || wechsel(summe2);
      const geld = (zahl5) => zahl5.toFixed(2).replace(".", ",");
      const imKopf = betragAmZeilenende(kopf);
      const nach = imKopf ?? daneben(1);
      const vor = imKopf === void 0 ? daneben(-1) : void 0;
      let summe = nach;
      if (vor !== void 0 && vor !== nach) {
        if (belegt(vor) && (nach === void 0 || !belegt(nach))) {
          summe = vor;
          const teile = zerlegung(vor);
          if (teile) {
            const beleg = `${geld(teile.netto)} + ${geld(teile.steuer)} = ${geld(vor)}`;
            nimm("netto", teile.netto.toFixed(2), "muster", beleg);
            nimm("steuer", teile.steuer.toFixed(2), "muster", beleg);
          }
        } else if (nach === void 0) {
          summe = vor;
          hinweise.push(`Der Betrag ${geld(vor)} steht vor \u201E${kopf}\u201C, nicht dahinter. Bitte mit dem Bon vergleichen.`);
        } else if (nach !== void 0) {
          hinweise.push(
            `Neben \u201E${kopf}\u201C stehen ${geld(vor)} davor und ${geld(nach)} dahinter; genommen ist ${geld(nach)}. Bitte mit dem Bon vergleichen.`
          );
        }
      }
      if (summe !== void 0 && summe > 0) {
        nimm("brutto", summe.toFixed(2), "muster", kopf);
      }
    }
    if (!gefunden("brutto")) {
      const ziel = mehrfachGedruckt();
      if (ziel !== void 0) {
        const paare = /* @__PURE__ */ new Map();
        for (const n of gedruckt) {
          for (const s of gedruckt) {
            if (s >= n || ![7, 19].some((satz) => Math.abs(round(n * satz / 100) - s) <= 0.01)) continue;
            paare.set(`${n}|${s}`, { netto: n, steuer: s });
          }
        }
        const nullSatz = roh.some((eintrag) => eintrag.satz === 0);
        const probe = (auswahl) => {
          const netto2 = round(auswahl.reduce((zwischen, p) => zwischen + p.netto, 0));
          const steuer2 = round(auswahl.reduce((zwischen, p) => zwischen + p.steuer, 0));
          const rest2 = round(ziel - netto2 - steuer2);
          const passt2 = Math.abs(rest2) <= 0.02 || nullSatz && rest2 > 0 && gedruckt.has(rest2);
          return { netto: netto2, steuer: steuer2, rest: rest2, passt: passt2 };
        };
        const alle = [...paare.values()];
        let werte = probe(alle).passt ? alle : [];
        if (!werte.length && alle.length > 1 && alle.length <= 12) {
          const passend = [];
          for (let maske = 1; maske < 1 << alle.length; maske += 1) {
            const auswahl = alle.filter((_, i) => maske & 1 << i);
            const zahlen = auswahl.flatMap((p) => [p.netto, p.steuer]);
            if (new Set(zahlen).size !== zahlen.length) continue;
            if (probe(auswahl).passt) passend.push(auswahl);
          }
          const belegt = passend.filter((auswahl) => {
            const { netto: netto2, steuer: steuer2, rest: rest2 } = probe(auswahl);
            return Math.abs(rest2) <= 0.02 && gedruckt.has(netto2) && gedruckt.has(steuer2);
          });
          werte = (passend.length === 1 ? passend[0] : belegt.length === 1 ? belegt[0] : void 0) ?? [];
        }
        const { netto, steuer, rest, passt } = probe(werte);
        if (werte.length && passt) {
          const gesamtNetto = Math.abs(rest) <= 0.02 ? netto : round(netto + rest);
          const beleg = werte.map((p) => `${p.netto.toFixed(2)} + ${p.steuer.toFixed(2)}`.replace(/\./g, ",")).join("; ");
          nimm("brutto", ziel.toFixed(2), "muster", beleg);
          nimm("netto", gesamtNetto.toFixed(2), "muster", beleg);
          nimm("steuer", steuer.toFixed(2), "muster", beleg);
          abgeleitet = true;
          hinweise.push(
            `Betrag aus Netto und Steuer der Steuertabelle (${beleg}${Math.abs(rest) > 0.02 ? `, dazu ${rest.toFixed(2).replace(".", ",")} zu 0 %` : ""}) = ${ziel.toFixed(2).replace(".", ",")}. Bitte mit dem Bon vergleichen.`
          );
        }
      }
    }
    if (!gefunden("brutto") && genannt.size >= 2) {
      hinweise.push(
        `Der Bon nennt ${[...genannt].map((satz) => satz.toFixed(2).replace(".", ",")).join(" % und ")} %, die Steuertabelle ergab keinen sicheren Betrag. Er bleibt leer, damit keine Teilsumme in die Buchhaltung geraet.`
      );
    } else if (!gefunden("brutto")) {
      abgeleitet = steuerprobe(zeilen, nimm, hinweise) || abgeleitet;
    }
  }
  const heilerName = (name, eigeneZeile) => {
    const woerter = name.split(/\s+/);
    for (let i = 0; i < woerter.length - 1; i += 1) {
      const zusammen = (woerter[i] ?? "") + (woerter[i + 1] ?? "");
      if (zusammen.length < 5 || !/^[A-Za-zÄÖÜäöüß]+$/.test(zusammen)) continue;
      const kommtVor = zeilen.some(
        (zeile) => zeile !== eigeneZeile && GRENZE(zusammen).test(zeile)
      );
      if (kommtVor) return [...woerter.slice(0, i), zusammen, ...woerter.slice(i + 2)].join(" ");
    }
    return name;
  };
  const nameArtig = (zeile) => {
    if (!zeile) return false;
    const rein = zeile.replace(/^[|\s]+/, "");
    const ziffern = (rein.match(/\d/g) ?? []).length;
    return rein.length >= 3 && rein.length <= 60 && /[A-Za-zÄÖÜäöüß]{3}/.test(rein) && !/^\d/.test(rein) && // "*000005 Diesel", "#A" - Posten und Kennzeichen, kein Name.
    !/^[*#•+=~]/.test(rein) && !/\d{4}/.test(rein) && // Ein Preis macht eine Zeile zum Posten: "MINI ROMANA 0,99".
    !/\d,\d{2}\b/.test(rein) && !rein.includes(":") && ziffern <= rein.length / 4 && !STRASSE.test(rein) && // "Netto" allein ist der Laden (Netto Marken-Discount), keine Spaltenueberschrift -
    // auch mit kurzem Lesefehler-Anhang ("Netto O", CHOOZY, 29.11.2026).
    (!BONKOPF.test(rein) || /^Netto(?:\s+Marken-?\s?Discount|\s+\S{1,2})?$/.test(rein));
  };
  const adresse = zeilen.slice(0, 12).find((zeile) => STRASSE.test(zeile)) ?? zeilen.find((zeile) => STRASSE.test(zeile));
  if (adresse) {
    const teile = adresse.split(/\s*[-–—|]\s+|\s+[-–—|]\s*|\s*,\s+/);
    const kopf = (teile[0] ?? "").trim();
    if (teile.length > 1 && kopf.length >= 3 && !STRASSE.test(kopf) && /[A-Za-zÄÖÜäöüß]{3}/.test(kopf)) {
      nimm("absender", heilerName(kopf, adresse), "muster", adresse);
    } else if (NUR_STRASSE.test(adresse)) {
      const stelle = zeilen.indexOf(adresse);
      const ohneRahmen = (zeile) => zeile && /^\*/.test(zeile) && /\*$/.test(zeile) ? zeile.replace(/^\*+[^\s*]{0,2}\*+\s*/, "").replace(/\s*[^\s*]{0,2}\*+$/, "").trim() : zeile;
      const darueber = [1, 2, 3, 4].map((abstand) => ohneRahmen(zeilen[stelle - abstand])).filter(nameArtig);
      const darunter = [];
      for (const roheZeile of zeilen.slice(stelle + 1, stelle + 4)) {
        if (/\d,\d{2}\b/.test(roheZeile)) break;
        const zeile = ohneRahmen(roheZeile);
        if (nameArtig(zeile)) darunter.push(zeile);
      }
      const versal = (zeile) => {
        const buchstaben = zeile.match(/[A-Za-zÄÖÜäöüß]/g) ?? [];
        const gross = zeile.match(/[A-ZÄÖÜ]/g) ?? [];
        const abgekuerzt = /[A-Za-zÄÖÜ]\.(?:\s|$|[A-Za-zÄÖÜ])/.test(zeile);
        return buchstaben.length >= 3 && gross.length / buchstaben.length >= 0.8 && !abgekuerzt;
      };
      const direkt = ohneRahmen(zeilen[stelle - 1]);
      const name = darueber.find(versal) ?? (nameArtig(direkt) ? direkt : void 0) ?? darunter.find(versal) ?? darueber[0] ?? darunter[0];
      if (name) {
        const sauber = name.replace(/^(Netto)\s+\S{1,2}$/, "$1");
        nimm("absender", heilerName(sauber, name), "muster", name);
      } else {
        nimm("absender", heilerName(adresse, adresse), "muster", adresse);
      }
    } else if (adresse.length <= 90) {
      nimm("absender", heilerName(adresse, adresse), "muster", adresse);
    }
  }
  for (const zeile of zeilen) {
    const treffer = zeile.match(/^([A-Z]{2}\s?\d[\d\s]{6,})$/);
    const blank = treffer?.[1]?.replace(/\s/g, "");
    if (blank && isPlausibleVatId(blank) && blank.startsWith("DE") && deutscheUstIdStimmt(blank)) {
      nimm("ustId", blank, "geprueft", zeile);
      break;
    }
  }
  return abgeleitet;
}
var komma = (zahl5) => zahl5.toFixed(2).replace(".", ",");
var UEBERSICHT_NETTO = /^(?:netto(?:betrag|summe)?|summe\s+netto)\s*:?$/i;
var UEBERSICHT_STEUER = /^(?:mwst\.?|ust\.?|umsatzsteuer|mehrwertsteuer|steuer)\s*:?$/i;
var NUR_CENTBETRAG = /^\d{1,5},\d{2}\s*(?:€|EUR)?$/i;
var ABZUGSZEILE = /^-(\d{1,4},\d{2})\s+-(\d{1,4},\d{2})\s+-(\d{1,4},\d{2})$/;
var HOECHSTSATZ = 0.19;
function betragUnter(zeilen, stelle) {
  for (let i = stelle + 1; i <= stelle + 3 && i < zeilen.length; i += 1) {
    const zeile = zeilen[i] ?? "";
    if (/^\d{1,2}$/.test(zeile)) continue;
    return NUR_CENTBETRAG.test(zeile) ? betragAus(zeile) : void 0;
  }
  return void 0;
}
function widerspruch(zeilen, beschriftung) {
  const werte = /* @__PURE__ */ new Set();
  zeilen.forEach((zeile, stelle) => {
    if (!beschriftung.test(zeile)) return;
    const wert = betragUnter(zeilen, stelle);
    if (wert !== void 0 && wert > 0) werte.add(wert);
  });
  return werte.size > 1;
}
function zerrissen(zeilen, beschriftung) {
  const werte = /* @__PURE__ */ new Map();
  zeilen.forEach((zeile, stelle) => {
    if (!beschriftung.test(zeile)) return;
    const wert = betragUnter(zeilen, stelle);
    if (wert !== void 0 && wert > 0) werte.set(wert, `${zeile} ${komma(wert)}`);
  });
  const [einziger] = [...werte];
  if (werte.size !== 1 || !einziger) return void 0;
  return { wert: einziger[0], zeile: einziger[1] };
}
function bonUebersicht(zeilen, funde, nimm, hinweise) {
  const fund = (feld) => funde.find((eintrag) => eintrag.feld === feld);
  const bruttoFund = fund("brutto");
  if (!bruttoFund) return false;
  const brutto = Number(bruttoFund.wert);
  const nettoFund = fund("netto");
  const steuerFund = fund("steuer");
  let x;
  let y;
  if (nettoFund && steuerFund) {
    x = { wert: Number(nettoFund.wert), zeile: nettoFund.beleg };
    y = { wert: Number(steuerFund.wert), zeile: steuerFund.beleg };
  } else if (!nettoFund && !steuerFund) {
    x = zerrissen(zeilen, UEBERSICHT_NETTO);
    y = zerrissen(zeilen, UEBERSICHT_STEUER);
  }
  if ((!x || !y) && !nettoFund && !steuerFund) {
    if (widerspruch(zeilen, UEBERSICHT_NETTO) || widerspruch(zeilen, UEBERSICHT_STEUER)) return false;
    return ohneBeschriftung(zeilen, brutto, nimm, hinweise, x?.wert, y?.wert);
  }
  if (!x || !y) return false;
  const umsatz = round(x.wert + y.wert);
  if (Math.abs(umsatz - brutto) <= 0.01) {
    nimm("netto", x.wert.toFixed(2), "muster", x.zeile);
    nimm("steuer", y.wert.toFixed(2), "muster", y.zeile);
    return false;
  }
  for (const feld of ["netto", "steuer"]) {
    const stelle = funde.findIndex((eintrag) => eintrag.feld === feld);
    if (stelle !== -1) funde.splice(stelle, 1);
  }
  const loesungen = [];
  for (const zeile of zeilen) {
    const treffer = zeile.match(ABZUGSZEILE);
    if (!treffer) continue;
    const [p = 0, q = 0, c = 0] = treffer.slice(1).map((stueck) => betragAus(stueck) ?? 0);
    if (Math.abs(round(p + q) - c) > 0.01) continue;
    for (const [a, b] of [[p, q], [q, p]]) {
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
    nimm("netto", loesung.netto.toFixed(2), "geraten", beleg);
    nimm("steuer", loesung.steuer.toFixed(2), "geraten", beleg);
    hinweise.push(
      `Netto und Steuer sind verrechnet: Die Steuer\xFCbersicht (${komma(x.wert)} + ${komma(y.wert)} = ${komma(umsatz)}) abz\xFCglich ${loesung.zeile} ergibt die bezahlte Summe ${komma(brutto)}.`
    );
    return true;
  }
  hinweise.push(
    `Steuer\xFCbersicht passt nicht zur Summe: ${komma(x.wert)} + ${komma(y.wert)} = ${komma(umsatz)}, bezahlt ${komma(brutto)}.` + (loesungen.length > 1 ? " Mehrere Abzugszeilen k\xE4men in Frage, deshalb bleiben Netto und Steuer leer." : " Netto und Steuer bleiben leer.")
  );
  return false;
}
function ohneBeschriftung(zeilen, brutto, nimm, hinweise, nettoGelesen, steuerGelesen) {
  const positiv = /* @__PURE__ */ new Set();
  const negativ = /* @__PURE__ */ new Set();
  for (const zeile of zeilen) {
    for (const treffer of zeile.matchAll(/(-?)(\d{1,5},\d{2})(?!\d)/g)) {
      const zahl5 = betragAus(treffer[2] ?? "");
      if (zahl5 === void 0 || zahl5 <= 0) continue;
      (treffer[1] ? negativ : positiv).add(zahl5);
    }
  }
  const loesungen = [];
  for (const n of positiv) {
    for (const s of positiv) {
      if (s >= n || s > n * HOECHSTSATZ + 0.01) continue;
      if (nettoGelesen !== void 0 && n !== nettoGelesen) continue;
      if (steuerGelesen !== void 0 && s !== steuerGelesen) continue;
      const u = round(n + s);
      if (!positiv.has(u) || Math.abs(u - brutto) <= 0.01) continue;
      for (const a of negativ) {
        for (const b of negativ) {
          if (a === b || !negativ.has(round(a + b))) continue;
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
  const verschieden = new Set(loesungen.map((l2) => `${l2.netto}|${l2.steuer}`));
  if (verschieden.size !== 1) return false;
  const [l] = loesungen;
  if (!l) return false;
  const beleg = `${komma(l.n)} + ${komma(l.s)}, Abzug -${komma(l.a)} -${komma(l.b)}`;
  nimm("netto", l.netto.toFixed(2), "geraten", beleg);
  nimm("steuer", l.steuer.toFixed(2), "geraten", beleg);
  hinweise.push(
    `Netto und Steuer sind verrechnet: Umsatz ${komma(l.n)} + ${komma(l.s)} = ${komma(round(l.n + l.s))}, abz\xFCglich ${komma(l.a)} und ${komma(l.b)} ergibt die bezahlte Summe ${komma(brutto)}.`
  );
  return true;
}
function liesBeleg(text2, heute, lesart = {}) {
  const befund = liesBelegtext(text2, heute);
  const roh = lesart.code?.trim();
  if (!roh) return befund;
  return mitKassencode(befund, text2, roh);
}
var AUS_DEM_CODE = "QR-Code der Kasse";
function mitKassencode(befund, text2, roh) {
  const bon = liesKassenbonCode(roh);
  if (!bon) {
    return {
      ...befund,
      hinweise: [...befund.hinweise, "Der mitgelesene QR-Code ist kein Kassen-Code nach Paragraf 146a AO - \xFCbergangen."]
    };
  }
  const gedruckt = befund.vorschlag.brutto;
  const werte = [
    ["brutto", bon.brutto.toFixed(2)],
    ["netto", bon.netto.toFixed(2)],
    ["steuer", bon.steuer.toFixed(2)],
    ...bon.datum ? [["datum", bon.datum]] : [],
    ...!befund.vorschlag.nummer && bon.vorgang ? [["nummer", bon.vorgang]] : []
  ];
  const ersetzt = new Set(werte.map(([feld]) => feld));
  const funde = [
    ...befund.funde.filter((fund) => !ersetzt.has(fund.feld)),
    ...werte.map(([feld, wert]) => ({ feld, wert, sicherheit: "geprueft", beleg: AUS_DEM_CODE }))
  ];
  const ueberholt = [
    /^Kein Rechnungsbetrag gefunden/,
    ...bon.datum ? [/^Kein Rechnungsdatum gefunden/] : [],
    ...ersetzt.has("nummer") ? [/^Keine Rechnungsnummer gefunden/] : []
  ];
  const hinweise = befund.hinweise.filter((hinweis) => !ueberholt.some((muster) => muster.test(hinweis)));
  if (gedruckt !== void 0 && Math.abs(gedruckt - bon.brutto) > 0.01) {
    hinweise.push(
      `Im Text stand ${gedruckt.toFixed(2).replace(".", ",")}, der QR-Code der Kasse nennt ${bon.brutto.toFixed(2).replace(".", ",")} - \xFCbernommen ist der Code. Bitte gegen den Bon pr\xFCfen.`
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
      ...bon.datum ? { datum: bon.datum } : {},
      ...ersetzt.has("nummer") ? { nummer: bon.vorgang } : {}
    },
    text: `${text2.trim()}

${AUS_DEM_CODE}:
${roh}`
  };
}
function liesBelegtext(text2, heute) {
  const roheZeilen = text2.replace(/([A-Za-z0-9])\u0000+(?=[A-Za-z0-9])/g, "$1-").replace(/\u0000/g, " ").split(/\r?\n/).map((zeile) => zeile.replace(/\s+/g, " ").trim()).filter((zeile) => zeile.length > 0);
  const PUNKTBETRAG = /(^|[^\d.])(\d{1,5})\.(\d{2})(?![\d.])/g;
  const gefasst = roheZeilen.map(
    (zeile) => zeile.replace(/(\d), (\d{2})(?![\d,])/g, "$1,$2").replace(/^(\d{1,5})\. (\d{2})(\s*(?:€|EUR))?$/i, "$1.$2$3")
  );
  const mitKomma = gefasst.reduce((anzahl, zeile) => anzahl + (zeile.match(/\d,\d{2}(?!\d)/g)?.length ?? 0), 0);
  const mitPunkt = gefasst.reduce((anzahl, zeile) => anzahl + (zeile.match(PUNKTBETRAG)?.length ?? 0), 0);
  const punktIstDezimal = mitPunkt >= 3 && mitPunkt >= 4 * mitKomma || mitKomma > 0;
  const zeilen = punktIstDezimal ? gefasst.map(
    (zeile) => zeile.replace(
      PUNKTBETRAG,
      (treffer, vor, ganz, cent, stelle) => (
        /*
         * Kein Datumsteil: "16. 10.26" - davor steht schon "Ziffer Punkt"
         * (Kaufland, 26.11.2026). Ohne Lookbehind, wegen Hermes.
         */
        /\d\.\s?$/.test(zeile.slice(0, stelle + vor.length)) ? treffer : `${vor}${ganz},${cent}`
      )
    )
  ) : gefasst;
  const funde = [];
  const hinweise = [];
  const nimm = (feld, wert2, sicherheit, beleg) => {
    if (funde.some((fund) => fund.feld === feld)) return;
    funde.push({ feld, wert: wert2, sicherheit, beleg });
  };
  const spende = istZuwendungsbestaetigung(zeilen.join("\n"));
  if (spende) {
    const nach = (beschriftung, muster) => {
      const stelle2 = zeilen.findIndex((zeile) => beschriftung.test(zeile));
      if (stelle2 === -1) return void 0;
      for (const zeile of zeilen.slice(stelle2, stelle2 + 5)) {
        const treffer = zeile.replace(beschriftung, " ").match(muster);
        if (treffer) return { wert: treffer[1] ?? treffer[0], zeile };
      }
      return void 0;
    };
    const betrag = nach(/betrag der zuwendung/i, /(?:^|\s)(\d{1,3}(?:\.\d{3})*(?:,\d{2})?)(?![\d.,/%])/);
    const summe = betrag ? betragAus(betrag.wert) : void 0;
    if (betrag && summe !== void 0 && summe > 0) nimm("brutto", summe.toFixed(2), "muster", betrag.zeile);
    const tag = nach(/tag der zuwendung/i, /\d{1,2}\.\s?\d{1,2}\.\s?\d{2,4}/);
    const iso = tag ? datumAus(tag.wert) : void 0;
    if (tag && iso) nimm("datum", iso, "muster", tag.zeile);
    const stelle = zeilen.findIndex((zeile) => /aussteller/i.test(zeile));
    const verein = stelle === -1 ? void 0 : zeilen.slice(stelle + 1, stelle + 4).find((zeile) => /[A-Za-zÄÖÜäöüß]{3}/.test(zeile) && !/^\s*\d/.test(zeile) && !/[(:]/.test(zeile));
    if (verein) nimm("absender", verein.trim(), "muster", verein);
  }
  const istBon = !spende && istKassenbon(zeilen);
  const bonAbgeleitet = istBon ? liesKassenbon(zeilen, nimm, hinweise) : false;
  for (const zeile of zeilen) {
    if ((/(?:rechnungs|beleg|ausstellungs)datum/i.test(zeile) || ERSTELLTZEILE.test(zeile)) && !FAELLIGZEILE.test(zeile)) {
      const datum2 = datumAus(zeile);
      if (datum2) nimm("datum", datum2, "muster", zeile);
    }
  }
  for (const zeile of zeilen) {
    const nummer = zeile.match(RECHNUNGSNUMMER);
    if (nummer?.[1] && /\d/.test(nummer[1])) nimm("nummer", nummer[1].replace(/[.,;]$/, ""), "muster", zeile);
    const kopf = zeile.match(RECHNUNGSKOPF)?.[1];
    if (kopf && /\d/.test(kopf) && !datumAus(kopf)) nimm("nummer", kopf.replace(/[.,;]$/, ""), "muster", zeile);
    if (FAELLIGZEILE.test(zeile)) {
      const datum2 = datumAus(zeile);
      if (datum2) nimm("faellig", datum2, "muster", zeile);
    }
    if (DATUMSZEILE.test(zeile) && !FAELLIGZEILE.test(zeile) && !/(?:bestell|liefer|leistungs|auftrags)datum/i.test(zeile)) {
      const datum2 = datumAus(zeile);
      if (datum2) nimm("datum", datum2, "muster", zeile);
    }
    const mitCent = /\d[.,]\d{2}(?!\d)[^0-9]*$/.test(zeile);
    const vorSteuer = VOR_STEUER.test(zeile);
    if (BRUTTOZEILE.test(zeile) && !KEINE_ZAHL.test(zeile) && !/\bnetto\b/i.test(zeile) && !vorSteuer && mitCent) {
      const betrag = betragAmZeilenende(zeile);
      if (betrag !== void 0) nimm("brutto", betrag.toFixed(2), "muster", zeile);
    }
    if ((NETTOZEILE.test(zeile) || vorSteuer) && !KEINE_ZAHL.test(zeile) && mitCent) {
      const betrag = betragAmZeilenende(zeile);
      if (betrag !== void 0) nimm("netto", betrag.toFixed(2), "muster", zeile);
    }
    if (STEUERZEILE.test(zeile) && !KEINE_ZAHL.test(zeile) && !/ust\.?[\s-]*id/i.test(zeile) && mitCent) {
      const betrag = betragAmZeilenende(zeile);
      if (betrag !== void 0) nimm("steuer", betrag.toFixed(2), "muster", zeile);
    }
    const iban = zeile.match(/\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{2,4}){2,8}\b/i);
    if (iban?.[0]) {
      const blank = iban[0].replace(/\s/g, "").toUpperCase();
      if (isPlausibleIban(blank) && IBAN_LAENGE[blank.slice(0, 2)] === blank.length) nimm("iban", blank, "geprueft", zeile);
    }
    const ustId = zeile.match(/\b([A-Z]{2}\s?\d[\d\s]{6,}[A-Z]{0,2})\b/);
    if (ustId?.[1] && /ust|vat|umsatzsteuer/i.test(zeile)) {
      const blank = ustId[1].replace(/\s/g, "");
      if (isPlausibleVatId(blank)) nimm("ustId", blank, "muster", zeile);
    }
    const steuernummer = zeile.match(/steuer(?:nummer|\s?-?nr\.?)\s*[:.]?\s*([\d/\s]{8,})/i);
    if (steuernummer?.[1]) nimm("steuernummer", steuernummer[1].trim(), "muster", zeile);
  }
  for (const [muster, code] of WAEHRUNGEN) {
    if (muster.test(text2)) {
      nimm("waehrung", code, "muster", zeilen.find((zeile) => muster.test(zeile)) ?? "");
      break;
    }
  }
  const ruecksendung = zeilen.slice(0, 6).map((zeile) => zeile.match(/^([^,|]{3,60})\s*[,|]\s*([^,|]+)\s*[,|]\s*\d{5}\s+\S/)).find(
    (treffer) => treffer && /(?:stra(?:ß|ss)e|str\.|weg|platz|allee|ring|gasse|damm|chaussee)\s*\d/i.test(treffer[2] ?? "") && !STRASSE.test(treffer[1] ?? "")
  );
  if (ruecksendung?.[1]) nimm("absender", ruecksendung[1].trim(), "muster", ruecksendung[0]);
  const spaltenkopf = zeilen.findIndex(
    (zeile) => /^(?:an|von|absender|empf(?:ä|ae)nger)\s*:?\s+(?:an|von|absender|empf(?:ä|ae)nger)\s*:?$/i.test(zeile)
  );
  const name = zeilen.slice(0, spaltenkopf >= 0 ? Math.min(spaltenkopf, 8) : 8).map(
    (zeile) => zeile.replace(/\s+(?:bill(?:ed)?|ship(?:ped)?|sold|invoice)\s+to\s*:?$/i, "").replace(/\s*[@＠][\w.-]+(?=\s|$)/g, "").trim()
  ).find(
    (zeile) => (
      // Eine Anrede ist kein Absender.
      !/^(?:herrn?|frau|firma|familie|an|z\.\s?hd\.?)$/i.test(zeile) && zeile.length >= 3 && zeile.length <= 60 && /[A-Za-zÄÖÜäöüß]{3}/.test(zeile) && !/rechnung|invoice|datum|seite|kunde|beleg/i.test(zeile) && // "VAT Registration EU VAT IE4276970QH" - eine Kennung, kein Name.
      !/\bvat\b|registration|ust-?\s?id/i.test(zeile) && // Ein Tabellenkopf ist kein Name: "Steuer % Brutto" (CHOOZY, 03.12.2026).
      // Nur das Prozentzeichen: "Netto" ist auch ein Ladenname.
      !/%/.test(zeile) && // Menge oder Groesse: "Paulaner Spezi 20x0,5L", "2X", "87g" - ein Artikel (Netto, 28.11.2026).
      !/\d\s*[x×]\s*\d|\b\d+\s*[x×]\b|\d[\d,.]*\s*(?:l|ml|g|kg|stk)\b/i.test(zeile) && !/^\d/.test(zeile) && /*
       * Kein Datum, kein Betrag, kein "Beschriftung: Wert". Sonst wurde
       * "Zahlungsziel: 07.11.2026" zum Absender (CHOOZY, 30.11.2026).
       */
      !datumAus(zeile) && !/\d[.,]\d{2}(?!\d)/.test(zeile) && !/^[A-Za-zÄÖÜäöüß.\- ]{2,30}\s?:\s*\S/.test(zeile)
    )
  );
  if (name) nimm("absender", name, "geraten", name);
  const wert = (feld) => funde.find((fund) => fund.feld === feld)?.wert;
  if (istBon && !wert("datum")) {
    const stempel = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?/;
    const dicht = (zeile) => zeile.replace(/\s+/g, "");
    const vonDerKasse = zeilen.find((zeile) => /^start/i.test(zeile) && stempel.test(dicht(zeile))) ?? zeilen.find((zeile) => stempel.test(dicht(zeile)));
    const treffer = vonDerKasse ? dicht(vonDerKasse).match(stempel)?.[0] : void 0;
    const wann = treffer ? new Date(treffer) : null;
    if (vonDerKasse && wann && !Number.isNaN(wann.getTime())) {
      const tag = [
        wann.getFullYear(),
        String(wann.getMonth() + 1).padStart(2, "0"),
        String(wann.getDate()).padStart(2, "0")
      ].join("-");
      nimm("datum", tag, "muster", vonDerKasse);
    } else if (zeilen.some((zeile) => /\b\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(zeile))) {
      const zeile = zeilen.find((z) => /\b\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(z)) ?? "";
      const tag = zeile.match(/\b(\d{4}-\d{2}-\d{2}) \d{2}:\d{2}/)?.[1];
      if (tag) nimm("datum", tag, "muster", zeile);
    } else {
      const MIT_UHR = /\b(\d{1,2}\.\s?\d{1,2}\.\s?\d{2,4})\s+\d{1,2}:\d{2}\b/;
      const mitUhr = zeilen.find((zeile) => /^\d{1,2}\.\s?\d{1,2}\.\s?\d{2,4}\s+\d{1,2}:\d{2}/.test(zeile)) ?? zeilen.find((zeile) => MIT_UHR.test(zeile) && !/bis|g(?:ü|ue)ltig|ablauf|frist/i.test(zeile));
      const nurDatum = mitUhr?.match(MIT_UHR)?.[1];
      const tag = nurDatum ? datumAus(nurDatum) : mitUhr ? datumAus(mitUhr) : void 0;
      if (mitUhr && tag) nimm("datum", tag, "muster", mitUhr);
    }
  }
  if (!wert("datum") && zeilen.some((zeile) => /(?:^|\s)datum\s*:?$/i.test(zeile))) {
    const allein = [...new Set(zeilen.filter((zeile) => /^\d{1,2}\.\s?\d{1,2}\.\s?\d{4}$/.test(zeile)))];
    const tag = allein.length === 1 && allein[0] ? datumAus(allein[0]) : void 0;
    if (tag && allein[0]) nimm("datum", tag, "muster", allein[0]);
  }
  if (!wert("datum")) {
    const ortszeilen = [
      ...new Set(zeilen.filter((zeile) => /^[A-ZÄÖÜ][A-Za-zÄÖÜäöüß.\-]+(?: [A-Za-zÄÖÜäöüß.\-]+)?,\s*\d{1,2}\.\s?\d{1,2}\.\s?\d{4}$/.test(zeile)))
    ];
    const tag = ortszeilen.length === 1 && ortszeilen[0] ? datumAus(ortszeilen[0]) : void 0;
    if (tag && ortszeilen[0]) nimm("datum", tag, "muster", ortszeilen[0]);
  }
  if (!wert("datum")) {
    const leistung = zeilen.find((zeile) => /leistungs(?:datum|zeitraum)|lieferdatum/i.test(zeile) && datumAus(zeile));
    const tag = leistung ? datumAus(leistung) : void 0;
    if (leistung && tag) nimm("datum", tag, "geraten", leistung);
  }
  const datum = wert("datum");
  if (!wert("faellig") && datum) {
    const zeile = zeilen.find((z) => ZIELZEILE.test(z));
    const tage = zeile?.match(ZIELZEILE)?.[1];
    if (zeile && tage) {
      nimm("faellig", plusTage(datum, Number(tage)), "geraten", zeile);
    }
  }
  if (!wert("ustId")) {
    for (const zeile of zeilen) {
      const blank = zeile.match(/^([A-Z]{2}\s?\d[\d\s]{6,})$/)?.[1]?.replace(/\s/g, "");
      if (blank && isPlausibleVatId(blank) && blank.startsWith("DE") && deutscheUstIdStimmt(blank)) {
        nimm("ustId", blank, "geprueft", zeile);
        break;
      }
    }
  }
  const rechnungsprobe = !istBon && !wert("brutto") ? steuerprobe(zeilen, nimm, hinweise, true) : false;
  const verrechnet = istBon && !bonAbgeleitet ? bonUebersicht(zeilen, funde, nimm, hinweise) : false;
  let brutto = wert("brutto");
  const netto = wert("netto");
  const steuer = wert("steuer");
  if (brutto && netto && steuer && !bonAbgeleitet && !verrechnet && !rechnungsprobe) {
    const summe = round(Number(netto) + Number(steuer));
    const fund = funde.find((f) => f.feld === "brutto");
    const besser = fund && Math.abs(summe - Number(brutto)) > 0.02 ? zeilen.find((zeile) => {
      if (!BRUTTOZEILE.test(zeile) || VOR_STEUER.test(zeile) || /\bnetto\b/i.test(zeile)) return false;
      const betrag = betragAmZeilenende(zeile);
      return betrag !== void 0 && Math.abs(betrag - summe) <= 0.02;
    }) : void 0;
    if (fund && besser) {
      fund.wert = (betragAmZeilenende(besser) ?? summe).toFixed(2);
      fund.beleg = besser;
      brutto = fund.wert;
    }
    if (fund && Math.abs(summe - Number(brutto)) <= 0.02) {
      fund.sicherheit = "geprueft";
    } else if (fund) {
      hinweise.push(
        `Netto und Steuer ergeben ${summe.toFixed(2)}, als Rechnungsbetrag wurde ${Number(brutto).toFixed(2)} gelesen.`
      );
    }
  }
  if (spende) {
    hinweise.push("Als Spendenquittung erkannt: wird als Spende gefuehrt, nicht als Einkauf gebucht.");
  }
  if (!brutto) hinweise.push("Kein Rechnungsbetrag gefunden.");
  if (!wert("nummer") && !spende) hinweise.push("Keine Rechnungsnummer gefunden.");
  if (!datum) hinweise.push("Kein Rechnungsdatum gefunden.");
  if (!wert("absender")) hinweise.push("Kein Absender gefunden.");
  const faellig = wert("faellig");
  if (faellig && datum && faellig < datum) {
    hinweise.push("Das gelesene Zahlungsziel liegt vor dem Rechnungsdatum.");
  }
  if (heute && datum && datum > heute) {
    hinweise.push("Das gelesene Rechnungsdatum liegt in der Zukunft.");
  }
  const vorschlag = {
    ...wert("nummer") ? { nummer: wert("nummer") } : {},
    ...datum ? { datum } : {},
    ...faellig ? { faellig } : {},
    ...wert("absender") ? { absender: wert("absender") } : {},
    waehrung: wert("waehrung") ?? "EUR",
    ...brutto ? { brutto: Number(brutto) } : {},
    ...netto ? { netto: Number(netto) } : {},
    ...steuer ? { steuer: Number(steuer) } : {},
    ...wert("iban") ? { iban: wert("iban") } : {},
    ...wert("ustId") ? { ustId: wert("ustId") } : {},
    ...wert("steuernummer") ? { steuernummer: wert("steuernummer") } : {}
  };
  return { funde, hinweise, vorschlag, ...spende ? { belegart: "spende" } : {} };
}
function vollstaendig(erfassung) {
  return Boolean(
    erfassung.nummer?.trim() && erfassung.datum && erfassung.absender?.trim() && erfassung.waehrung && typeof erfassung.brutto === "number" && erfassung.brutto > 0
  );
}

// src/parse/receive.ts
async function readEInvoice(bytes, filename) {
  const kind = detectKind(bytes);
  if (kind === "pdf-hybrid" || kind === "pdf-without-xml") {
    try {
      const attachments = await extractAttachments(bytes);
      const found = await extractInvoiceXml(bytes);
      if (!found) {
        throw new EInvoiceError(
          "Das PDF enthaelt keine eingebettete XML-Rechnung. Es ist damit keine E-Rechnung, sondern ein reines Bilddokument.",
          "no-embedded-xml"
        );
      }
      return finish2(parseInvoiceXml(found.xml), "pdf-hybrid", found.filename, attachments);
    } catch (fehler) {
      throw asEInvoiceError(
        fehler,
        "Das PDF liess sich nicht lesen. Moeglicherweise ist die Datei unvollstaendig oder beim Uebertragen beschaedigt worden.",
        "parse-failed"
      );
    }
  }
  if (kind === "xml") {
    try {
      return finish2(parseInvoiceXml(utf8Decode(bytes)), "xml", filename, []);
    } catch (fehler) {
      throw asEInvoiceError(
        fehler,
        "Die XML-Datei liess sich nicht auswerten. Moeglicherweise ist sie unvollstaendig oder kein Rechnungsdokument.",
        "parse-failed"
      );
    }
  }
  throw new EInvoiceError(
    "Unbekanntes Dateiformat - erwartet wird ein PDF oder eine XML-Datei.",
    "unknown-format"
  );
}
function finish2(parsed, kind, sourceFilename, attachments) {
  const computed = computeTotals(parsed.invoice);
  const declared = parsed.declaredTotals;
  const comparisons = [
    ["Positionssumme", declared.lineTotal, computed.lineTotal],
    ["Gesamtsumme netto", declared.taxBasisTotal, computed.taxBasisTotal],
    ["Umsatzsteuer", declared.taxTotal, computed.taxTotal],
    ["Bruttobetrag", declared.grandTotal, computed.grandTotal],
    ["Zahlbetrag", declared.duePayable, computed.duePayable]
  ];
  const totalMismatches = comparisons.filter(([, value]) => value !== void 0).map(([field, value, computedValue]) => ({
    field,
    declared: round(value ?? 0, 2),
    computed: round(computedValue, 2)
  })).filter((entry) => Math.abs(entry.declared - entry.computed) > 5e-3);
  return {
    ...parsed,
    kind,
    sourceFilename,
    attachments: attachments.filter((a) => a.filename !== sourceFilename),
    totalMismatches,
    issues: validateInvoice(parsed.invoice).issues
  };
}
function detectKind(bytes) {
  if (bytes.length >= 5) {
    const head = String.fromCharCode(...bytes.subarray(0, 5));
    if (head === "%PDF-") return "pdf-hybrid";
  }
  const start = bytes[0] === 239 && bytes[1] === 187 && bytes[2] === 191 ? 3 : 0;
  const probe = utf8Decode(bytes.subarray(start, Math.min(bytes.length, start + 512))).trimStart();
  if (probe.startsWith("<?xml") || probe.startsWith("<")) return "xml";
  return "unknown";
}

// src/pdf/eigenschrift.ts
import fontkit4 from "@pdf-lib/fontkit";
var RECHNUNGSZEICHEN = `abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ\xE4\xF6\xFC\xC4\xD6\xDC\xDF0123456789 .,;:!?-\u2013/()[]%&+*=@\u20AC\xA7#"'`;
var MAX_SCHRIFT_BYTES = 2 * 1024 * 1024;
function pruefeSchrift(bytes) {
  if (bytes.length > MAX_SCHRIFT_BYTES) {
    return {
      name: "",
      zeichen: 0,
      fehlend: "",
      mangel: "zu-gross"
    };
  }
  let schrift;
  try {
    schrift = fontkit4.create(bytes);
  } catch {
    return { name: "", zeichen: 0, fehlend: "", mangel: "unlesbar" };
  }
  const vorrat = new Set(schrift.characterSet ?? []);
  if (vorrat.size === 0) {
    return { name: "", zeichen: 0, fehlend: "", mangel: "keine-umrisse" };
  }
  const name = schrift.familyName ?? schrift.fullName ?? "";
  const fehlend = [...RECHNUNGSZEICHEN].filter((zeichen) => {
    const nummer = zeichen.codePointAt(0);
    return nummer !== void 0 && !vorrat.has(nummer);
  }).join("");
  return {
    name,
    zeichen: vorrat.size,
    fehlend,
    ...fehlend.length > 0 ? { mangel: "zeichen-fehlen" } : {}
  };
}
var SCHNITTWOERTER = [
  "extralight",
  "ultralight",
  "semilight",
  "demilight",
  "extrabold",
  "ultrabold",
  "semibold",
  "demibold",
  "extrablack",
  "italic",
  "oblique",
  "medium",
  "regular",
  "normal",
  "light",
  "black",
  "heavy",
  "thin",
  "book",
  "bold",
  "roman",
  "text"
];
function familienkern(name) {
  let kern = name.toLowerCase();
  for (const wort of SCHNITTWOERTER) kern = kern.split(wort).join(" ");
  return kern.replace(/[^a-z0-9]+/g, "");
}
function pruefeSchriftpaar(regular, fett) {
  const einer = pruefeSchrift(regular);
  if (!fett) return { regular: einer, ...einer.mangel ? { mangel: einer.mangel } : {} };
  const zwei = pruefeSchrift(fett);
  const kernEins = familienkern(einer.name);
  const kernZwei = familienkern(zwei.name);
  const verschieden = !einer.mangel && !zwei.mangel && kernEins.length > 0 && kernZwei.length > 0 && kernEins !== kernZwei;
  const mangel = einer.mangel ?? zwei.mangel ?? (verschieden ? "schnitte-verschieden" : void 0);
  return { regular: einer, fett: zwei, ...mangel ? { mangel } : {} };
}
function schriftmangelText(befund) {
  const fehlend = [befund.regular.fehlend, befund.fett?.fehlend ?? ""].join("");
  switch (befund.mangel) {
    case void 0:
      return void 0;
    case "unlesbar":
      return "Die Datei lie\xDF sich nicht als Schrift lesen. Gebraucht wird eine TrueType- oder OpenType-Datei (.ttf oder .otf).";
    case "zu-gross":
      return `Die Datei ist gr\xF6\xDFer als ${Math.round(MAX_SCHRIFT_BYTES / 1024 / 1024)} MB. Sie steckt in jeder erzeugten Rechnung \u2014 das w\xE4ren sehr gro\xDFe Dateien.`;
    case "keine-umrisse":
      return "Die Datei enth\xE4lt keine lesbaren Zeichen. Schriftsammlungen (.ttc) und Bitmapschriften lassen sich nicht einbetten.";
    case "schnitte-verschieden":
      return `Magerer und fetter Schnitt stammen aus verschiedenen Familien ("${befund.regular.name}" und "${befund.fett?.name}"). Auf der Rechnung st\xFCnde eine Auszeichnung aus einer fremden Schrift.`;
    case "zeichen-fehlen":
      return `Der Schrift fehlen Zeichen, die auf einer Rechnung vorkommen: ${[...new Set(fehlend)].join(" ")}. Stammt die Datei aus einem PDF? Dort ist meist nur eine Teilmenge eingebettet.`;
  }
}

// src/index.ts
function buildInvoiceXml(invoice) {
  const totals = computeTotals(invoice);
  switch (invoice.profile) {
    case "xrechnung-ubl":
      return {
        xml: buildUbl(invoice, { totals }),
        filename: `${invoice.number}-xrechnung-ubl.xml`
      };
    case "xrechnung-cii":
      return {
        xml: buildCii(invoice, { totals }),
        filename: `${invoice.number}-xrechnung-cii.xml`
      };
    default:
      return { xml: buildCii(invoice, { totals }), filename: "factur-x.xml" };
  }
}
export {
  A4,
  AddressSchema,
  AllowanceChargeSchema,
  AttachmentSchema,
  BUNDLED_SPECIFICATIONS,
  ContactSchema,
  DEFAULT_THEME,
  EAS,
  EInvoiceError,
  ElectronicAddressSchema,
  INVOICE_TYPE_CODES,
  InvoiceProfileSchema,
  InvoiceSchema,
  LineSchema,
  MAX_SCHRIFT_BYTES,
  PAYMENT_MEANS,
  PROFILE_ID,
  PartySchema,
  PaymentSchema,
  RECHNUNGSZEICHEN,
  STANDARD_BESCHRIFTUNGEN,
  SkontostufeSchema,
  SpecificationError,
  UNIT,
  VAT_CATEGORY,
  VatSchema,
  XmlWriter,
  ZERO_RATE_CATEGORIES,
  Zeichenpruefung,
  ZeichenvorratFehler,
  activeSpecifications,
  addDays,
  alleSeitenbilder,
  alsGraustufenPng,
  alsHex,
  alsSvg,
  beschriftungenMit,
  betragAmZeilenende,
  betragAus,
  buildCii,
  buildInvoiceXml,
  buildUbl,
  buildXmp,
  computeTotals,
  datumAus,
  decimal,
  detectKind,
  entschluesseleCcitt,
  escapeXml,
  extractAttachments,
  extractInvoiceXml,
  familienkern,
  farbeAusHex,
  folgedokument,
  formatAmount,
  formatDate,
  formatQuantity,
  fromBase64,
  isIsoDate,
  isPlausibleIban,
  isPlausibleLeitwegId,
  isPlausibleVatId,
  istBrauchbareBeschriftung,
  istKassenbon,
  istKassenbonCode,
  istKleinunternehmerRechnung,
  istPng,
  istZuwendungsbestaetigung,
  kennzahlenrahmen,
  laufbreite,
  leseInhalt,
  liefereBreiten,
  liesBeleg,
  liesKassenbonCode,
  liesPdfText,
  liesSeitenbilder,
  liesZahlungsbedingungen,
  lineNetAmount,
  maskeAlsGrau,
  nurAbweichungen,
  ohneUnsichtbare,
  parseInvoice,
  parseInvoiceXml,
  parseSpecificationSet,
  pngFarbtyp,
  pruefeSchrift,
  pruefeSchriftpaar,
  readEInvoice,
  renderZugferdPdf,
  resetSpecifications,
  round,
  sanitizeXmlText,
  schriftenImBriefkopf,
  schriftmangelText,
  seiteninhalt,
  setActiveSpecifications,
  setzeMitVorlagenschrift,
  skontobetrag,
  skontofrist,
  skontosatz,
  skontozeile,
  specificationAge,
  sum,
  summarizeTotals,
  themaMitAkzent,
  toBase64,
  toCiiDate,
  utf8Decode,
  utf8Encode,
  validateInvoice,
  vollstaendig,
  waehrungszeichen,
  wrapText,
  xmpDate,
  zahlungsbedingungen,
  zeichneBriefpapier
};
