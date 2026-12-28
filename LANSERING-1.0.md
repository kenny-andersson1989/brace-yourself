# Brace Yourself 1.0 – lanseringsgenomgång

22 december 2026 · TestFlight 15 · 5c5915b · codex/brace-daily-studio

**Rekommendation – gör ett korrigeringsbygge före granskning.** Prioritera tillförlitlig bärtid, integritet och synk framför nya funktioner. Ingen ändring av appen eller App Store-posten ingår i denna genomgång.

## 1. Reproducerade fel att rätta först

| Område | Test och observation | Godkänt när |
| --- | --- | --- |
| Återställning | www/js/screens/more.js, validateBackup, och www/js/wear.js, day. En syntetisk kopia med pauser 00.00–01.00 och 00.30–01.30 accepterades. Vid 01.30 visade beräkningen −30 min bärtid. | Avvisa överlappande intervall före skrivning. Kontrollera även ordning och att högst en öppen paus finns sist. En ogiltig kopia ska lämna nuvarande bilder och data orörda. |
| Sommartid och vintertid | www/js/routine.js, remaining, utgår från 24 timmar medan returnBy använder faktisk midnatt. Test i Europe/Stockholm den 29 mars och 25 oktober 2026 med mål 22 timmar och inga pauser gav två timmar båda dagarna. Dygnen var 23 respektive 25 timmar. | Vid ett fast mål på 22 timmar ska tillgänglig paus vara en respektive tre timmar för hela dygnet. Kontrollera prognos, widget, första dagen och manuellt inlagda pauser över midnatt. |
| Widget | www/js/device.js, syncWidget. Vid simulerat fel i WidgetData.set följt av samma tillstånd blev det bara ett skrivförsök. lastJson uppdateras innan skrivningen lyckats. | Spara synkstatus först efter lyckat anrop. Kontrollera att nästa synk försöker igen och att äldre svar inte skriver över nyare status. |

## 2. Integritet och export

- Appen och widgeten använder UserDefaults, både lokalt och via appgruppen. Inget eget PrivacyInfo.xcprivacy hittades i Git eller något steg som genererar det i build-ios.sh. Kontrollera den signerade appens och tilläggets integritetsrapport, inklusive SDK:er, och deklarera relevanta användningsskäl. Arkivet har inte inspekterats. [Apples anvisningar](https://developer.apple.com/documentation/bundleresources/describing-use-of-required-reason-api)
- www/js/native.js skriver delade filer till CACHE. Ingen explicit städning sker efter delning. Radera temporära exportfiler efter avslutad eller avbruten delning och hantera äldre exporter vid nästa start. Testa även Radera allt. Kontrollera att mottagaren hinner läsa filen.
- www/js/report.js begränsar skenanteckningar till två rader utan markering. Låt längre text fortsätta på nästa rad eller sida. Kontrollera långa besöksanteckningar, skenor utan startdatum och PDF med båda käkarna.
- Säkerhetskopiering med lösenord och applås via iOS finns. Kontrollera återställning med foton på en separat testprofil. Prova fel lösenord och avbruten import. Verifiera att appradering och återställning hanterar kalender, widget, notiser och klocka enligt texten i appen.

## 3. App Store Connect

Kontrollerat via Apples API. Version 1.0 är PREPARE_FOR_SUBMISSION. Bygge 15 är VALID och IN_BETA_TESTING. App Store-versionen saknar valt bygge. Kontaktuppgifter och granskningsanteckningar finns. Inga skärmbildsgrupper fanns för den enda lokaliseringen, svenska.

- Välj det sluttestade bygget. Fyll i innehållsrättigheter, vars värde nu är tomt. Kontrollera status för publicering av [integritetsuppgifterna](https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-privacy/). Tidigare utkast kunde inte verifieras via denna API-kontroll.
- Fyra svenska PNG-bilder finns lokalt i 1320 × 2868. Ta om Min resa efter 3D-ändringen och jämför övriga med slutbygget. Ladda upp iPhone- och Watch-bilder. Beskriv klockans funktion och behov av kontakt med telefonen. [Bildformat](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/) och [watchOS-information](https://developer.apple.com/help/app-store-connect/create-an-app-record/add-watchos-app-information)
- Lägg till engelska butikstexter, support och integritetspolicy för den internationella lanseringen. Lägg till engelska systemtexter för kamera, bilder, kalender och Face ID. Info.plist innehåller svenska texter och inga InfoPlist.strings hittades.
- [Support](https://github.com/kenny-andersson1989/brace-yourself/blob/support-sv/README.md) och [integritetspolicy](https://github.com/kenny-andersson1989/brace-yourself/blob/support-sv/privacy.md) svarade HTTP 200 utan inloggning. Kontrollera att kontaktadressen bevakas.
- Bekräfta exportdeklarationen för slutbygget och kontrollera eventuella marknadsspecifika krav i App Store Connect före inskick.

## 4. Tester och återstående enhetskontroller

Alla 93 Node-tester passerade i var och en av Europe/Stockholm, America/New_York, Asia/Kathmandu och Pacific/Auckland. De tre extra fallen ovan kördes separat. Inga verkliga patientuppgifter användes.

1. Testa liten och stor iPhone, ljus och mörk bakgrund, större text, VoiceOver och minskad rörelse. Kontrollera särskilt att Min resa ryms med 24 skenor, sidknappar och alla fyra färger. Kontrollera att vald historisk skena tydligt skiljs från den som används.
2. Spara ömhet i överkäken på skena 1 och glapp i underkäken på skena 2. Byt skena, rotera, starta om, ändra och radera. Stäm av höger och vänster mot besöksöversikt och PDF. Prova även kameraguiden och nekad kamerabehörighet.
3. Prova paus, förlängning och återinsättning med skärmen låst, appen stängd, widget, Siri och Apple Watch. Kontrollera Live Activity och Dynamic Island på kompatibel telefon. En avslutad paus ska inte ge kvarvarande påminnelser.
4. Mät animationer och batteri på telefon. I ett lokalt Node-test med 360 × 240, fem uppvärmningsbilder och 30 rotationer per käke tog renderingen ungefär 39–40 ms per bild utan verklig skärmritning. Det säger inte vilken bildfrekvens en iPhone får. Behåll detaljnivån och profilera först. Bärtidsringens kometer pausar i bakgrunden och bakom öppna dialoger enligt koden.

Genomgången omfattar källkod, lokala tester och status hos Apple. Fysisk enhet, signerad apps innehåll och batteriförbrukning återstår att verifiera.
