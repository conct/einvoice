# Änderungen

Jede Fassung ist ein Tag; eingebunden wird über den Tag, nie über `main`:

```
npm install git+https://github.com/conct/einvoice.git#v5.12.3
```

Die Nummern folgen semver. **Bricht** markiert, was bei einem Update ohne
Zutun anders wird – eine Schnittstelle oder ein sichtbares Ergebnis.
Ausführlich steht jede Änderung in der Commit-Nachricht des Tags.

Gepflegt von der Rechnungswerk-Seite (seit 26.11.2026). Wünsche aus anderen
Anwendungen kommen hier hinein; kleine Korrekturen dürfen sie selbst
einbringen.

## v5.12.3 – 18.12.2026 · Kassenbon: gerahmter Ladenname

Gemessen an einem Penny-Bon (CHOOZY).

- Ein gerahmt gedruckter Name, den die Erkennung als „*X* PENNY-MARKT GMBH
  K**“ liest, gilt ohne die Sterne als Ladenname. Vorher galt die Zeile wegen
  des Sterns vorn als Posten, und der Artikel „HOHES C“ wurde zum Absender.
  Nur Sterne an beiden Enden sind ein Rahmen; „*000005 Diesel“ bleibt ein
  Posten.

## v5.12.2 – 18.12.2026 · Kassenbon: kein Posten als Summe

Gemessen an einem Penny-Bon mit spaltenweise gedruckter Steuertabelle
(CHOOZY). 5.12.1 las 1,29 statt 48,45.

- Netto/Steuer-Paare der Steuertabelle: Genommen wird die Auswahl, die die
  mehrfach gedruckte Summe trifft, nicht jedes Paar, das zufällig wie Netto
  und Steuer aussieht (1,29 und 0,25 sind auf den Cent 19 %). Gibt es mehrere
  Auswahlen, gilt die, deren Netto- und Steuersumme auch gedruckt dastehen;
  sonst keine.
- **Bricht (Fehlerkorrektur):** Nennt ein Bon zwei Steuersätze und ergibt
  die Tabelle keinen sicheren Betrag, läuft die Steuerprobe mit einem
  einzelnen Zahlenpaar nicht mehr. Der Betrag bleibt leer, mit Hinweis –
  vorher konnte ein Posten als Summe durchrutschen.

## v5.12.1 – 18.12.2026 · Kassenbon: Beschriftung hinter dem Wert

Gemessen an einem zweispaltigen toom-Bon, den die Texterkennung spaltenweise
las (CHOOZY).

- Steht neben „SUMME“ kein Betrag in derselben Zeile, entscheidet eine
  Rechenprobe zwischen dem Wert davor und dem danach: Belegt ist eine Summe,
  die Netto plus Steuer (7 % oder 19 %) oder Gegeben minus Rückgeld ergibt.
  Vorher wurde blind die Zeile danach genommen – der hingelegte Betrag, 20,00
  statt 15,49. Bleibt es unentschieden, gilt wie bisher der Wert danach, mit
  Hinweis.
- „13. 02“ allein in einer Zeile ist ein Betrag (13,02). Ein Datum wie
  „16. 10.26“ bleibt eins.

## v5.12.0 – 17.12.2026 · liesBeleg: englische Rechnungen, Betrag nach der Steuer

Gemessen an zwei Anthropic-Rechnungen (Claude Pro / Max) als PDF, gemeldet
von CHOOZY.

- Englische Beschriftungen: „Date of issue“, „Invoice date“ als
  Rechnungsdatum, „Date due“ und „… due August 14, 2026“ als Fälligkeit,
  „Amount due“ als Rechnungsbetrag.
- Englische Datumsformen: „August 14, 2026“, „Sep 3, 2026“,
  „December 1st, 2026“, „21 Aug 2026“, „1 May 2026“.
- **Bricht (Fehlerkorrektur):** Ein „Total“ vor der Steuer ist netto.
  „Subtotal“, „Total excluding tax“, „Total excl. VAT“ ergaben bisher den
  Rechnungsbetrag (18,00 statt 21,42); jetzt sind sie Netto.
- Gegenprobe: Ergeben Netto und Steuer nicht den gelesenen Betrag, steht die
  Summe aber in einer späteren Gesamtzeile, gilt diese – auch deutsch,
  „Gesamtsumme“ vor „MwSt.“ und „Zahlbetrag“.
- NUL-Zeichen aus liesPdfText werden zwischen Wortzeichen zum Bindestrich
  („UIKRIELF-0001“), sonst zum Leerzeichen.
- Absender: der Kopf der rechten Spalte („Bill to“) und ein @-Kürzel werden
  abgeschnitten; eine Zeile „VAT Registration …“ ist kein Absender.
- USt-IdNr. mit Buchstaben am Ende („IE4276970QH“).

## v5.11.1 – 03.12.2026 · Kassenbon: keine erfundene Summe

Rückschritt seit 5.8.x, gemeldet von CHOOZY.

- Eine Zahl neben dem Steuersatz wird nicht mehr zur Steuer umgedeutet,
  wenn die Summe der Tabellenzeilen, so wie sie dastehen, gedruckt auf dem Bon
  steht. „A 19,00% 61,51 / B7,00% 4,30 / 65,81“ ergab 127,32, weil 4,30 auf
  einen Cent als 7 % Steuer von 65,81 passte; jetzt 65,81.
- Eine Zeile mit Prozentzeichen („Steuer % Brutto“) wird nicht als Absender
  geraten.

## v5.11.0 – 30.11.2026 · liesBeleg: Monatsnamen, Kopfzeile, Absender

Gemessen an einer Handwerkerrechnung aus einem Rechnungsgenerator (CHOOZY).

- `datumAus` liest Monatsnamen: „24. Okt. 2026“, „7. November 2026“, auch
  „Maerz“/„Marz“. Damit greifen auch Fälligkeit und Zahlungsziel.
- „Erstellt:“ und „Ausgestellt am“ gelten als Rechnungsdatum. Das
  Leistungs- oder Lieferdatum ist nur noch der letzte Rückfall, als `geraten`.
- Die Kopfzeile „RECHNUNG 2026-013“ ohne „Nr.“ ergibt die Nummer, ein
  Datum dahinter nicht.
- Der geratene Absender ist nie eine Zeile mit Datum, Betrag oder
  „Beschriftung: Wert“. Unter einem Spaltenkopf „An Von“ (zwei Spalten
  zusammengeklebt) wird nicht gesucht. Fehlt der Absender, steht neu
  „Kein Absender gefunden.“ in `hinweise` – lieber leer als falsch.

## v5.10.0 – 29.11.2026 · liesBeleg mit QR-Code der Kasse

Abgestimmt mit CHOOZY. Bisher führten beide Apps Code und Text selbst zusammen.

- `liesBeleg(text, heute, { code })`: Ist `code` ein Kassen-Code nach
  § 146a AO, gewinnen daraus Brutto, Netto, Steuer und Datum, als
  `'geprueft'` mit der Herkunft `beleg: 'QR-Code der Kasse'`. Es gibt keine
  neue Sicherheitsstufe. Die Vorgangsnummer wird nur genommen, wenn keine
  gedruckte Nummer erkannt wurde; der Absender bleibt aus dem Text.
- Weicht der Betrag im Text ab, steht es in `hinweise`. Den Code rechnet
  niemand nach, die Kasse hat ihn signiert. Ein anderer Code wird mit einem
  Hinweis übergangen.
- `Belegbefund.text`: Mit Code steht hier der Text zum Aufbewahren, also der
  erkannte Text und darunter der rohe Code.
- Ohne `code` ändert sich nichts.

## v5.9.1 – 29.11.2026 · Spende: ganze Beträge, Zahltag

Gemessen an einer echten Quittung (Förderverein der Feuerwehr, Rohtext von
CHOOZY):

- Der Betrag der Zuwendung gilt auch ohne Nachkommastellen („50 fünfzig“):
  Man spendet 50, nicht 50,00. Nur unter dieser Beschriftung, und die Zahl muss
  allein stehen. Ein Datum zählt nicht.
- `ausFoto` setzt bei `belegart: 'spende'` `bezahltAm` auf den Tag der
  Zuwendung. Für die EÜR zählt der Abfluss (§ 11 EStG), nicht das
  Ausstellungsdatum.

## v5.9.0 – 29.11.2026 · Belegart Spende

Eine Spendenquittung (Zuwendungsbestätigung) ist keine Rechnung: keine
Umsatzsteuer, nie offen, nie als Einkauf zu buchen. Wunsch des Betreibers
von Rechnungswerk.

- `istZuwendungsbestaetigung(text)`: erkennt das amtliche Muster
  („Bestätigung über Geldzuwendungen“, § 10b, „steuerbegünstigte Zwecke“)
  und die Wörter Spendenquittung/-bescheinigung.
- `liesBeleg` liefert dann `belegart: 'spende'`, liest Betrag und Tag der
  Zuwendung unter ihren Beschriftungen und den Verein hinter „Aussteller“.
  Netto und Steuer bleiben leer; „Keine Rechnungsnummer“ entfällt.
- `Eingangsrechnung.belegart?: 'spende'`, durchgereicht von `ausFoto`.
  `zahlungsstand` meldet eine Spende als bezahlt, Skonto gibt es keines.
- **Bricht (sichtbar):** `rechnungen.csv` im Kanzlei-Paket hat eine neue
  letzte Spalte „Belegart“ (Rechnung/Spende). Das Liesmich erklärt sie,
  sobald eine Spende im Paket liegt.

## v5.8.11 – 29.11.2026 · Steuertabelle ohne Brutto-Spalte

Gemessen an einem E-Center-Bon (Edeka, Rohtext von CHOOZY): Die Tabelle nennt
je Satz nur Netto und Steuer, kein Brutto; Satz C zu 0 % ist ein
Telekom-Guthaben.

- Findet die Tabelle keinen Betrag, sucht der Leser Paare Netto/Steuer, deren
  Steuer auf den Cent 7 % oder 19 % des Netto ist. Ihre Summe muss genau die
  mehrfach gedruckte Summe ergeben, wenn die Tabelle einen 0-%-Satz nennt,
  zusammen mit einer gedruckten Restzahl (13,71 + 2,61 + 15,00 = 31,32).
  Sonst bleibt der Betrag leer.

## v5.8.10 – 29.11.2026 · „Netto O“

- „Netto“ über der Anschrift gilt auch mit einem kurzen Lesefehler-Anhang
  als Laden („Netto O“, zweites Foto des Pirna-Bons, CHOOZY); der Anhang
  fällt beim Übernehmen weg. „Netto“ bleibt sonst als Spaltenwort gesperrt.

## v5.8.9 – 29.11.2026 · USt-IdNr. ist nie ein Betrag

Gemessen an einem Netto-Bon aus Pirna (Rohtext von CHOOZY): Die Steuer kam
als 291.493.807 EUR heraus, aus „USt. -ID: DE 291493807“.

- Die Ausnahme für die USt-IdNr. kennt jetzt auch „USt.-ID“ mit Punkt.
- Brutto, Netto und Steuer aus beschrifteten Zeilen verlangen zwei
  Nachkommastellen; eine ganze Zahl ist nie ein Rechnungsbetrag.
- Tabellenzeile „19% AUS 39,27 EUR 6,27 EUR“ wird gelesen.
- „TrNr:“ und „SigZ:“ (Zähler der TSE) sind starke Bon-Merkmale.
- TSE-Zeitstempel auch mit Leerzeichen statt „T“ („2026-07-15 08:38:30“).
- „Netto“ allein über der Anschrift ist der Laden, keine Spaltenüberschrift.

## v5.8.8 – 29.11.2026 · Bonnummer unter ihrer Beschriftung

- „BonNr“ allein in einer Zeile, die Nummer in der nächsten („721885“,
  Wreesmann, Rohtext von CHOOZY). Die Folgezeile muss nur aus der Nummer
  bestehen; Ziffernfolgen wie „01000202621507218856“ werden nicht angetastet.
  „BNr“ vom Kartenterminal zählt weiterhin nicht als Bonnummer.

## v5.8.7 – 29.11.2026 · Ortszeile als Rechnungsdatum

- Als letzter Rückfall gilt eine Zeile, die nur aus Ort, Komma und Datum
  besteht („Pullach, 26.11.2026“), als Rechnungsdatum. Nur wenn kein anderes
  Datum gefunden wurde und genau eine solche Zeile dasteht. Gemessen an der
  SIXT-Rechnung (CHOOZY), deren übrige Daten Abholung, Rückgabe und Zahlung
  sind.

## v5.8.6 – 29.11.2026 · Grafikmatrix in liesPdfText, Spaltenprobe ohne Tabelle

Gemeldet von CHOOZY an einer SIXT-Rechnung: `liesPdfText` lieferte eine
einzige Zeile je Seite, Rechnungsdatum und -nummer klebten zu
„26.11.20261001020004043601“. Die Datei ließ sich nicht schwärzen; der
Fall ist im Test nachgebaut.

- `liesPdfText` führt die Grafikmatrix: `q`/`Q` als Stapel, `cm`, und die
  `/Matrix` von Form-XObjects. Setzt ein Erzeuger jede Zeile mit
  „q 1 0 0 1 x y cm BT … 0 0 Td (…) Tj ET Q“, liegen die Stücke jetzt an
  ihrer Stelle statt alle bei (0, 0). Schriftgröße und Breite werden mit
  skaliert.
- Rechnungsnummer auch nach „Rechn. Nr.“.
- Spaltenprobe auch dann, wenn die Steuertabelle gar kein Ergebnis liefert
  (fünftes Netto-Foto, „19%“ ohne Zahl). Gruppen werden nach Netto und Steuer
  unterschieden, nicht nach dem Brutto: Zwei Sätze mit gleichem Brutto
  (Kaufland: 4,00 zu 19 % und 4,00 zu 7 %) gingen sonst zu einer zusammen.
- Eine Zeile mit Menge oder Größe („2X“, „20x0,5L“, „87g“) ist nie der
  Absender.

## v5.8.5 – 28.11.2026 · Eurozeichen aus mPDF, Rechnungsdatum vor Bestelldatum

Gemeldet vom Betreiber über Jarvis: eine digitale PDF-Rechnung von
WIRmachenDRUCK (mPDF 8.2.6). Vier Fehler auf einmal.

- **Eurozeichen:** mPDF schreibt die ToUnicode-Tabelle als einen einzigen
  Bereich „<0000> <FFFF> <0000>“. Angelegt wurde nur bis 0x2000, „€“ (0x20AC)
  kam als U+FFFD. Große Bereiche werden jetzt beim Nachschlagen gerechnet;
  neu exportiert: `zeichenFuer(karte, code)`.
- **Rechnungsnummer** muss eine Ziffer tragen („bitte Rechnungsnummer
  angeben:“ ergab „angeben“).
- **Datum:** Rechnungs-, Beleg- und Ausstellungsdatum gehen vor; Bestell-,
  Liefer-, Leistungs- und Auftragsdatum sind nie das Belegdatum.
- **Brutto:** „Rechnungsbetrag netto: 12,87“ ist keine Bruttozeile mehr. Die
  15,32 werden gelesen und über Netto + Steuer geprüft.
- **Absender:** Die Rücksendezeile darf auch mit „|“ getrennt sein
  („WIRmachenDRUCK GmbH | Illerstraße 15 | 71522 Backnang“).

## v5.8.4 – 28.11.2026 · Spaltenprobe

Viertes Foto des Netto-Bons (CHOOZY): „7%“ als „78“ verlesen, aber alle
sechs Zahlen der Steuertabelle stehen im Text.

- Hat die Gegenprobe angeschlagen, sucht der Leser Dreiergruppen
  Netto + Steuer = Brutto, deren Steuer genau 7 % oder 19 % des Netto ist.
  Trifft die Summe aller Gruppen die mehrfach gedruckte Zahl, gilt sie
  (Brutto `muster`, mit Hinweis). Fehlt eine Spaltenzahl, bleibt es leer.
- Das zweite Netto-Foto, bisher absichtlich leer, ergibt damit ebenfalls
  39,12.

## v5.8.3 – 28.11.2026 · IBAN nur aus IBAN-Ländern, verirrte Ziffer vor dem Satz

- **v5.8.2 war fehlerhaft gebaut:** Eine Testdatei ließ sich nicht übersetzen,
  das Release-Skript brach vor dem Bau ab, und der Tag v5.8.2 enthält in
  `dist/` noch den Stand von 5.8.1. Bitte v5.8.3 verwenden.
- Die gezieltere Gegenprobe aus 5.8.2 ist damit tatsächlich enthalten.
- Der Belegleser nimmt eine IBAN nur noch, wenn ihr Land IBANs vergibt und
  die Länge stimmt (SWIFT-Register). Die verlesene Kartenkennung
  „AU00000004 1010“ ergab vorher eine IBAN aus Australien.
  `isPlausibleIban` selbst bleibt unverändert.
- Eine verirrte Ziffer vor dem Steuersatz („8 7% 0,78“) wird übergangen.

## v5.8.2 – 28.11.2026 · Gegenprobe gezielter

Am echten Diska-Bon mit Leergut und Barzahlung (CHOOZY) verwarf die
Gegenprobe aus 5.7.7 das richtige Ergebnis 19,58: „Bar € 20,00“ und
„31,98“ (Tabellenwert, auch im Payback-Satz) standen mehrfach da.

- Bestätigt eine Summenzeile das Tabellenergebnis, entfällt die Gegenprobe.
- Werte, die die Tabelle selbst verwendet, zählen nicht.
- Zahlen in Zahlungszeilen („Bar“, „gegeben“, „Rückgeld“, „Kartenzahlung“,
  Kartenmarken) zählen nicht.
- Der gefährliche Netto-Bon aus 5.7.7 bleibt weiterhin leer.

## v5.8.1 – 28.11.2026 · Negative Zeilen in der Steuertabelle

- Eine Steuerzeile darf negativ sein, etwa bei Leergutrückgabe zu 19 %
  („B 19% -10,42 -1,98 -12,40“, Diska, Rohtext von CHOOZY). Genommen wird sie
  nur, wenn Netto und Steuer das Brutto ergeben. Netto ist der betragsmäßig
  größere Teil. Ergibt die ganze Tabelle nichts Positives, bleibt sie
  unbenutzt.

## v5.8.0 – 28.11.2026 · Text und Bilder in Form-XObjects

Gemessen an einem digitalen Kassenbon von Diska als PDF (iText 2.1.3,
geschwärzt von CHOOZY): Der ganze Seiteninhalt steht in Form-XObjects, die
Seite zeichnet nur „/Xf1 Do“. `liesPdfText` lieferte daraus: leer.

- `liesPdfText` folgt `Do` in Form-XObjects und liest deren Inhalt mit den
  eigenen Schriften des Formulars, verschachtelt bis zur achten Tiefe. Der
  Diska-Bon ergibt jetzt einen vollständigen Beleg ohne einen einzigen
  Lesefehler (81,66 EUR, Bon 2507, Steuernummer).
- `alleSeitenbilder` und `liesSeitenbilder` finden Bilder auch in den
  Ressourcen von Form-XObjects.
- `liefereBreiten` nimmt optional ein eigenes Ressourcen-Wörterbuch.
- Formularmatrix und `cm` werden weiterhin nicht verrechnet; für die
  Reihenfolge der Zeilen genügt das.

## v5.7.7 – 28.11.2026 · Gegenprobe gegen Teilsummen, Steuer neben dem Satz

Gemessen an einem zweiten Foto des Netto-Bons (CHOOZY): v5.7.6 lieferte
4,34 statt 39,12, ohne Warnung. Die Kasse druckt neben den Satz die Steuer
(„19% 4,34“), und die 7-%-Zeile war als „73“ verlesen.

- **Gegenprobe:** Steht ein größerer Betrag mehrfach frei auf dem Bon, wird
  kein kleineres Ergebnis der Steuertabelle genommen. Der Betrag bleibt leer,
  ein Hinweis nennt beide Zahlen. Bei allen gelungenen Belegen ist die
  mehrfach gedruckte Summe selbst das Ergebnis.
- **Steuer neben dem Satz:** Steht neben einem Satz nur eine Zahl, deren
  Netto (als Brutto gelesen) nirgends steht, die aber genau die Steuer eines
  gedruckten Betrags ist, gilt sie als Steuer („19% 4,34“ zu 27,18).

## v5.7.6 – 28.11.2026 · Gemischte Lesefehler bei Komma und Punkt

Gemessen an einem Bon von Netto Marken-Discount (Rohtext von CHOOZY): Die
Erkennung las dieselbe Kasse mal mit Komma, mal mit Punkt („39,12“ und
„39.12“, „11.16“, „4.34“, „0, 78“).

- Steht auf einem Beleg das Komma als Dezimalzeichen, gilt ein Punkt mit
  genau zwei Nachkommastellen als Lesefehler und wird ebenfalls zum Komma.
  Tausenderpunkte („1.234,56“) und Daten („16. 10.26“) bleiben unberührt.
- „0, 78“ mit Leerzeichen hinter dem Komma wird zu „0,78“.

## v5.7.5 – 28.11.2026 · Posten ohne Steuer auch ohne Betrag am Satz

- Trägt kein Steuersatz seinen Betrag („A 19,00%“ und „B 7,00%“ allein), ordnet
  der Leser die Beträge rechnerisch zu. Dabei darf die gedruckte Summe jetzt
  auch erst zusammen mit Posten ohne Steuer („15,00 D“) aufgehen. Zweites
  Foto von Kaufland-Bon 15645 (CHOOZY): 23,92 + 5,96 + 15,00 = 44,88.

## v5.7.4 – 28.11.2026 · Artikel sind kein Ladenname

Gemessen an einem Diska-Bon (Rohtext von CHOOZY): Die Erkennung sortierte den
Artikelblock direkt über die Anschrift, und der Artikel „HALLOREN 0'S VANI.“
wurde zum Absender. Großbuchstaben hatten Vorrang.

- Eine Zeile in Großbuchstaben zählt nur noch als Ladenname, wenn sie nicht
  mit Punkt abgekürzt ist („VANI.“, „BRATK.Z.SP.“). So kürzen Kassen
  Artikel, keine Läden.
- Neue Reihenfolge im Fenster um die Straße: Großbuchstaben darüber, dann die
  Zeile unmittelbar darüber, dann Großbuchstaben darunter, dann die nächste
  Zeile darüber oder darunter. Unter der Anschrift landen oft Artikel
  („PFAND“).

**Bricht:** Bei manchen Bons ändert sich der vorgeschlagene Absender.

## v5.7.3 – 28.11.2026 · Posten ohne Steuer auf dem Bon

Gemessen an einem Kaufland-Bon (Rohtext von CHOOZY): 44,88 EUR = 23,92 A
(19 %) + 5,96 B (7 %) + 15,00 D. „D“ ist eine Guthabenkarte, verkauft im
Namen eines anderen Anbieters, ohne Umsatzsteuer und nicht in der
Steuertabelle.

- Beträge mit einem Kennbuchstaben, den die Steuertabelle nicht führt
  („15,00 D“), zählen als Posten zu 0 %, aber nur, wenn erst mit ihnen die
  gedruckte Summe aufgeht. Netto und Steuer bleiben korrekt (40,67 und 4,21).
- **Sicherer:** Gibt es solche Posten und geht die Summe auch mit ihnen nicht
  auf, bleibt der Betrag leer. Bis 5.7.2 kam bei vollständiger A/B-Tabelle
  die Teilsumme ohne den D-Posten heraus.

## v5.7.2 – 28.11.2026 · Abfotografierte A4-Rechnung

Gemessen an einer Dienstleisterrechnung (Rohtext von CHOOZY, geschwärzt).
Die Erkennung trennt Beschriftungs- und Wertespalte. Vorher kam nur die
Nummer, und als Absender die Anrede „Herr“.

- Die **Steuerprobe** läuft auch auf Rechnungen, wenn sonst kein Betrag
  gefunden wird: 33,25 ist 19 % Steuer in 208,25. Auf einer Rechnung muss
  der Kandidat zusätzlich der größte Betrag sein, damit keine Zwischensumme
  durchrutscht. Netto gilt dann als `geraten`, die Rechenprobe bestätigt sich
  nicht selbst.
- **Datum** neben einer allein stehenden Beschriftung „Datum:“, wenn genau
  ein Datum allein in einer Zeile steht.
- **USt-IdNr.** nackt in eigener Zeile auch auf Rechnungen, wie bisher nur
  mit gültiger Prüfziffer.
- **Absender:** Eine Anrede („Herr“, „Frau“, „Firma“) ist nie ein Absender.
  Die Rücksendezeile über dem Anschriftenfeld („Name, Straße Nr., PLZ Ort“)
  nennt den Rechnungssteller und hat Vorrang.
- Der Hinweis der Steuerprobe sagt „Beleg“ statt „Bon“.

## v5.7.1 – 28.11.2026 · Mehrheit statt Ausschluss beim Dezimalzeichen

- Der Punkt gilt als Dezimalzeichen eines Belegs, wenn mindestens drei
  Beträge einen Punkt tragen und es mindestens viermal so viele sind wie mit
  Komma. Bis 5.7.0 durfte kein einziges Komma vorkommen. Beim zweiten Foto
  desselben Wreesmann-Bons las die Erkennung ein „1.79“ als „1,79“, und
  der ganze Bon fiel durch (14 zu 1). Beide Fotos liegen als Test bei.

## v5.7.0 – 28.11.2026 · Seitenbilder aus gescannten PDFs

Wunsch aus CHOOZY: Edeka-Belege kommen als PDF, das nur ein Bild enthält.
Für die Texterkennung des Geräts braucht es dieses Bild.

- Neu: `alleSeitenbilder(bytes)` liefert je Seite die eingebetteten Bilder,
  das geeignetste zuerst, und die **ausgelassenen** mit Grund
  (`{ seite, bilder, ausgelassen }`). Steht etwas in `ausgelassen` und ist
  `bilder` leer, kann die Anwendung sagen, warum nichts gelesen wurde.
- Neu: `liesSeitenbilder(bytes, seite)` für eine Seite,
  `entschluesseleCcitt`, `alsGraustufenPng`, `maskeAlsGrau`.
- Herausgegeben werden: JPEG unverändert (auch hinter Flate verschachtelt),
  Fax Gruppe 4 und 8-Bit-Graustufen als PNG. Die Textmaske eines Scans hat
  Vorrang vor dem Hintergrundbild. Fax Gruppe 3, JPEG 2000, JBIG2 und
  Farbbilder ohne Kompression werden ausgelassen und gemeldet.
- Reines JavaScript ohne Rendern, läuft unter Hermes (React Native).
- Übernommen aus Rechnungswerk, wo es seit November in der App läuft
  (Scans eines Canon iR-ADV).

## v5.6.5 – 28.11.2026 · Bon mit Punkt als Dezimalzeichen

Gemessen an einem Bon von Wreesmann Sonderposten (Rohtext von CHOOZY):
Kaufsumme 9.52, kein einziges Komma auf dem ganzen Beleg.

- **Schreibweise je Beleg:** Trägt ein Text keinen Betrag mit Komma, aber
  mindestens drei mit Punkt („9.52“), gilt der Punkt als Dezimalzeichen.
  Ein Datum wie „13.11.2026“ bleibt unberührt.
- **Ein Prozentsatz ist kein Betrag:** „MwSt 7%“ wurde bis 5.6.4 zu einer
  Steuer von 7,00 EUR. Eine Zahl mit `%` dahinter wird nie als Betrag am
  Zeilenende gelesen.
- Steuersätze auch mit vorangestelltem „MwSt“, „USt“ oder dem Lesefehler
  „MuSt“ („MwSt 7%“), nicht nur mit Kennbuchstaben.
- Die rechnerische Zuordnung von Beträgen zu Steuersätzen nimmt nur noch
  Beträge mit zwei Nachkommastellen. Ganze Zahlen aus Artikelzeilen
  („Zigarettenhülsen 100“) erfanden sonst Lösungen.
- TSE-Zeitstempel auch mit Leerzeichen darin („2026-11- 13T16:39: 10“).

**Bricht:** „MwSt 7%“ und ähnliche Zeilen liefern keine Steuer mehr; bei
Belegen ohne Komma ändern sich die gelesenen Beträge.

## v5.6.4 – 28.11.2026 · Bon mit Kartenbeleg aus CHOOZY

Gemessen an einem Diska-Bon mit angeklebtem Kartenbeleg, zwei Steuersätzen
und Rabatt. Bezahlt wurden 17,95 EUR, die Übersicht nennt den Umsatz vor
Rabatt (18,18 + 1,27 = 19,45).

- Neue starke Bon-Merkmale aus dem Kartenbeleg: „BNr 1757“, Terminal-ID und
  „TA-Nr“. Schwach dazu: „Posten: 15“. Vorher galt der Text nicht als Bon.
  „BNr“ ist die Belegnummer des Terminals und wird **nicht** als Bonnummer
  genommen.
- Netto und Steuer auch ohne lesbare Beschriftung: Netto und Steuer stehen im
  Text, ihre Summe ebenfalls, drei Abzüge mit a + b = c, und Umsatz minus
  Abzug trifft das Bezahlte auf den Cent (16,92 + 1,03). Genau eine Lösung,
  sonst nichts; Ergebnis `geraten`. Nennen zwei Beschriftungen verschiedene
  Werte, bleibt es leer.
- Kein Lookbehind mehr in regulären Ausdrücken.
- Testdaten: Namen, Kartenziffern, Terminal- und Genehmigungsnummern
  geschwärzt.

## v5.6.3 – 28.11.2026 · Gemischter Bon aus CHOOZY

- Kommt die Steuertabelle eines Bons nur halb an („A 19,00%“ ohne Betrag,
  „B7,00% 4,00“ mit), wird der fehlende Betrag erschlossen. Gesucht wird der
  eine Bruttobetrag, dessen Netto **und** Steuer im Text stehen (4,00 – 3,36
  und 0,64), und die Summe aller Sätze muss als Zahl dastehen (8,00). Gibt es
  mehr als einen Kandidaten oder fehlt die Summe, bleibt der Betrag leer, wie
  bisher mit Hinweis. Gemessen an einem Kaufland-Bon (Rohtext von CHOOZY).
- Der ungekürzte Shell-Tankbeleg liegt als zweiter Testfall bei.

## v5.6.2 – 28.11.2026 · Rohtext aus CHOOZY

Gemessen an einem Shell-Tankbeleg: Die Erkennung (ML Kit) gab die Blöcke
durcheinander aus, Beschriftungen und Beträge standen weit auseinander.

- Eine Zeile mit Datum **und** Uhrzeit („27.11.2026 15:17“) ist jetzt ein
  starkes Merkmal für einen Kassenbon. Der Tankbeleg hatte vorher keines und
  wurde gar nicht als Bon gelesen.
- Neue **Steuerprobe** für den Betrag, wenn weder Steuertabelle noch Summenzeile
  greifen: Genommen wird der Betrag, zu dem eine andere Zahl des Textes genau
  die Steuer zu 19 % oder 7 % ist (67,54 mit 10,78). Das gegebene Geld (70,54)
  fällt damit heraus. Passen zwei Beträge gleich gut, wird nichts genommen.
  Brutto und Steuer gelten als `muster`, Netto als `geraten`, und ein Hinweis
  nennt die Rechnung.
- Belegnummer auch aus „Beleg-Nr, 9621/015/00002“ (Komma statt Punkt,
  Schrägstriche in der Nummer).
- Datum mit Uhrzeit auch mitten in der Zeile, nicht bei Fristen („gültig bis“).
- Absender: Gesucht wird in einem Fenster von vier Zeilen über und drei unter
  der Straße. Eine Zeile in Großbuchstaben („SHELL STATION“, „MÄC GEIZ“) hat
  Vorrang, dann die nächste darüber, dann die nächste darunter. Zeilen mit
  Preis, mit vier Ziffern am Stück oder mit `*`/`#` am Anfang zählen nicht als
  Name. Hausnummern mit Bereich („28-30“) gelten als reine Straßenzeile.

**Bricht:** Mehr Texte gelten als Kassenbon, und bei manchen Bons ändert sich
der vorgeschlagene Absender.

## v5.6.1 – 28.11.2026 · Meldung aus CHOOZY

- `liesBeleg` sucht auf einem Kassenbon den Ladennamen auch **unter** der
  Anschrift. Bei Mäc-Geiz steht über der Straße die Belegnummer, der Name
  folgt nach Ort und Telefon. Bisher wurde die Straße zum Absender
  („Dohnal sche Str. 68“), jetzt ist es „MÄC GEIZ“. Gesucht wird zuerst eine
  Zeile darüber, dann bis zu drei darunter, bis die erste Preiszeile kommt.
  Überschriften wie „Filiale“, „Kasse“ oder „Tel“ zählen nicht als Name.
- Name und Straße werden auch am langen Gedankenstrich getrennt
  („Kaufland — Lohmener Straße 13“).
- Reichen die Zeilen je Steuersatz nicht für den Betrag, gilt die
  Summenzeile der Steuertabelle („3,01 16,80 19,81“). Dafür müssen drei
  Beträge unter einem Steuersatz stehen, zwei davon müssen den dritten
  ergeben, und die kleinere Zahl darf höchstens 19 % der größeren sein. Der
  Betrag gilt als `muster`, nicht als `geprueft`.

## v5.6.0 – 27.11.2026 · Wunsch aus CHOOZY

- `liesBeleg` hält auf einem Kassenbon die Steuerübersicht gegen die Summe.
  Auch zerrissene Zeilen zählen („NETTO“, dann „18,18“). Gemessen an einem
  Bon von Diska: Die Übersicht nennt den Umsatz vor Leergut und Rabatt
  (18,18 + 1,27 = 19,45), bezahlt wurden 17,95.
- Passt die Übersicht zur Summe, werden Netto und Steuer genommen (`muster`).
- Passt sie nicht, wird genau **eine** Abzugszeile gesucht: drei negative
  Beträge, der dritte die Summe der beiden anderen („-1,26 -0,24 -1,50“).
  Trifft (Netto − Abzug) + (Steuer − Abzug) die Summe auf den Cent, werden
  die Differenzen gebucht, als `geraten`: gedruckt stehen sie nirgends. Die
  Summe wird dadurch nicht `geprueft`.
- Geht nichts auf, bleiben beide Felder leer, und ein Hinweis nennt die
  Zahlen: „Steuerübersicht passt nicht zur Summe: 18,18 + 1,27 = 19,45,
  bezahlt 17,95.“
- **Bricht:** Hatte ein Bon Netto und Steuer in derselben Zeile und passten
  sie nicht zur Summe, kamen sie bisher mit einem Hinweis zurück. Jetzt
  bleiben sie leer, mit dem neuen Hinweis. Rechnungen sind nicht betroffen.

## v5.5.0 – 26.11.2026 · Wunsch aus CHOOZY

- `/kanzlei`: Eine abgelesene Quelle (`art: 'foto'`) sagt mit dem neuen,
  optionalen `vorlage`, wovon abgelesen wurde: `'foto'` (Vorgabe), `'pdf'`
  (Textebene einer PDF ohne E-Rechnung) oder `'datensatz'` (Felder aus einer
  E-Rechnung, deren Dokument nicht aufbewahrt wird). `ausFoto` nimmt dafür
  `vorlage` und `sicherheit` gleich mit entgegen.
- Die Spalte „Herkunft“ der Liste nennt es: „PDF, …“ und „E-Rechnung
  (Felder), …“ statt immer „Foto, …“. Die Beilage erklärt die neuen Werte.
- Ohne `vorlage` bleibt alles wie bisher. Die Typen-Union `Quelle` ist
  unverändert, eine Weiche über `art` bricht nicht.
- Die Spalte „Bezahlt am“ (aus `bezahltAm`) gibt es seit 5.2.0; jetzt mit
  eigenem Test.

## v5.4.5 – 26.11.2026

- **Ursache hinter v5.4.4:** Text aus PDF-Dateien verlor das Eurozeichen.
  Einfache Schriften ohne ToUnicode-Tabelle (etwa Helvetica als
  Standardschrift) wurden als Latin-1 gelesen statt als WinAnsi; das Byte
  0x80 kam als Steuerzeichen statt als „€“. Ebenso Anführungszeichen „“ und
  Gedankenstriche. Nachgemessen an Angeboten der H2 Solutions GmbH: vorher
  „Gesamtbetrag 2500,00 “, jetzt „Gesamtbetrag 2500,00 €“.
- ToUnicode-Tabellen, die einen Bereich als Liste schreiben
  (`<0020> <0022> [<0034> <20AC> …]`), werden gelesen. Bisher kam jeder so
  beschriebene Glyph als U+FFFD heraus.
- Betrifft `liesPdfText` und alles, was darauf aufbaut. Sichtbar anders
  wird nur Text, der vorher falsch war.

## v5.4.4 – 26.11.2026 · Korrektur aus CHOOZY

- `betragAmZeilenende`: Hinter dem Betrag darf jetzt stehen, was weder Ziffer
  noch Buchstabe ist. An einer echten PDF-Rechnung aus einem Postfach bildet
  die Schrift das Eurozeichen nicht ab, die Textschicht liefert
  „Gesamtbetrag 409,50 �“ – und der Betrag der ganzen Rechnung blieb
  leer. Die Schranke bleibt, wo sie gebraucht wird: „… gemäß Paragraf 19
  UStG.“ endet auf Buchstaben und ergibt weiterhin keine Steuer von 19,00.
- **Für Rechnungswerk, nicht behoben:** Dass das Eurozeichen gar nicht erst
  ankommt, ist ein Mangel der Zeichenentschlüsselung in `parse/pdf-text.ts` –
  die Schrift des Dokuments hat keine brauchbare `ToUnicode`-Tabelle, oder
  sie wird nicht gelesen. Hier ist nur die Folge abgefangen, nicht die
  Ursache.

## v5.4.3 – 26.11.2026

- `validateInvoice`: Skonto zählt für **BR-CO-25** als Zahlungsbedingung.
  Die Stufen stehen ohnehin in BT-20; eine Rechnung mit Skonto und ohne
  Fälligkeit und ohne freien Text meldete bisher einen Fehler, den der
  KoSIT-Prüfer am fertigen Dokument nicht sah. (Verhalten: eine Meldung
  weniger, keine neue.)
- `liesBeleg`: Steht der Händlername auf einer eigenen Zeile über einer
  mehrteiligen Straße („Rottwerndorfer Str. 45“, „Lohmener Straße 13“),
  wird der Name genommen statt der Straße. Sieht die Zeile darüber nicht nach
  einem Namen aus (Doppelpunkt, viele Ziffern), bleibt die Straßenzeile.
- `liesBeleg`: Getrennt wird auch an einem Bindestrich, der am Namen klebt
  („Kauf land- Lohmener Straße 13“ ergibt „Kauf land“). „Rewe-Markt“ bleibt
  ganz.

## v5.4.2 – 26.11.2026

- `liesBeleg`: Die Bonnummer wird auch als Spalte einer Tabelle gefunden
  (Überschrift „Bon“, Zahl eine Zeile tiefer), zuletzt aus der
  Vorgangsnummer der Sicherheitseinrichtung.
- Von der Erkennung zerrissene Namen („Kauf land“) werden nur
  zusammengezogen, wenn derselbe Text das Wort anderswo heil führt.

## v5.4.1 – 26.11.2026

- **Bricht (Verhalten):** `liesBeleg` lässt `brutto` **leer**, wenn der Bon
  einen Steuersatz nennt, zu dem keine Zeile der Steuertabelle gefunden
  wurde, und sagt das in `hinweise`. Vorher kam eine Teilsumme heraus, teils
  mit `geprueft`. Wer `vorschlag.brutto` ungeprüft übernimmt, muss mit
  `undefined` rechnen.
- Steuersätze mit Klammervorsatz („(1) 19,00 %“), mehrfach genannte Sätze,
  die gedruckte Summe vor der eigenen Addition (Rundung je Zeile).
- Belegdatum ohne Beschriftung: TSE-Zeitstempel, sonst eine Zeile mit Datum
  **und** Uhrzeit.

## v5.4.0 – 26.11.2026

- Neu: `liesKassenbonCode`, `istKassenbonCode` – der QR-Code der
  Sicherheitseinrichtung (§ 146a AO, DSFinV-K): Umsätze je Satz, Zahlungen,
  Vorgangsnummer, Zeitpunkt, Datum als Ortstag. Die Signatur wird nicht
  geprüft.
- `liesBeleg` sucht die eine Zuordnung von Brutto zu Netto zu Summe, die der
  Bon selbst bestätigt; ist sie nicht eindeutig, wird nichts genommen. Der
  Briefkopf wird auch am Ende des Textes gefunden (quer liegender Bon).

## v5.3.1 – 26.11.2026

- `liesBeleg` liest die Steuertabelle auch spaltenweise; eine Nettospalte
  wird auf Brutto hochgerechnet; die Summenzeile darf zerlegt sein.

## v5.3.0 – 26.11.2026

- Neu: `istKassenbon`. `liesBeleg` erkennt Kassenbons: Händler aus der
  Adresszeile statt des ersten Artikels, Brutto aus der Steuertabelle,
  Bonnummer, nackte USt-IdNr. nur mit gültiger Prüfziffer.
- `dist/`: fehlender Typ-Brocken nachgereicht.

## v5.2.0 – 26.11.2026

- Neu: eigener Einstieg **`@erechnung/core/kanzlei`** – Eingangsrechnungen
  als Vorgang (`ausEInvoice`, `ausFoto`, `uebersicht`), Zahlungsstand
  (`zahlungsstand`, `ueberfaelligTage`, `skontochance`, `offeneSummen`) und
  `paketplan` für die Lieferung an den Steuerberater. Gewachsen in
  Rechnungswerk.
- `quelle.sicherheit` (optional): Herkunft eines Fotos in Worten statt
  Prozent.
- **Bricht (Verhalten), nur `/kanzlei`:** `heute` und der Paketplan rechnen
  mit dem Kalendertag am Ort statt UTC.
- `liesmich`/`paketplan`: optionales `werkzeug` (Vorgabe „Rechnungswerk“)
  für den Namen in der Beilage.

## v5.1.0 – 26.11.2026

- Neu: `liesBeleg`, `vollstaendig`, `betragAus`, `datumAus`,
  `betragAmZeilenende` – Felder aus dem Text eines Fotos, jedes mit
  Sicherheit (`geprueft`, `muster`, `geraten`) und Fundzeile. Die
  Texterkennung selbst bleibt in der Anwendung.

## v5.0.0 – 26.11.2026

- **Bricht (sichtbares Ergebnis):** `renderZugferdPdf` setzt Beträge
  vorgabemäßig mit Zeichen („119,00 €“). Wer den Kode will, gibt
  `waehrungsdarstellung: 'code'` an. Das XML trägt unverändert den Kode
  (BT-5).

## v4.2.0 und früher

Siehe die Commit-Nachrichten der Tags: Währung je Rechnung und
`waehrungsdarstellung` (4.2.0), Skonto in BT-20 (4.1.0), Zahlungsblock
entscheidet der Aufrufer (4.0.0).
