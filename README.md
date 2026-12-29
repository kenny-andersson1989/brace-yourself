# Brace Yourself

iPhone-app för den som har genomskinliga tandskenor. Den håller koll på schemat, påminner i tid,
räknar bärtiden och sparar foton av tänderna inför varje ny skena.

Allt sparas bara på telefonen: ingen inloggning, ingen server.

## Huvudvyer

- **Överblick** visar dagens bärtid, kvarvarande paustid, nästa byte och inbokade besök. Tryck på ringen för att öppna tidslinjen.
- **Kalender** visar månadens byten och besök. Tryck på ett datum för att se dagens händelser.
- **Foton** visar frontbilder. Jämför två foton med reglaget eller spela upp hela serien. Centreringen lämnar originalen orörda.
- **Min resa** visar behandlingen, en vridbar skena och anteckningarna för varje skena. Här ändrar du behandlingsplanen.
- **Inställningar** visar inställningar, rutiner och export i en sammanhängande lista.

## Funktioner

- **Schema:** antal skenor, intervall och startdatum ger alla bytesdatum. Behåller man en skena längre,
  eller är bytet försenat, flyttas alla senare datum automatiskt.

- **Kalender** visar bärtidsmål, bytesdagar och besök. Håll och dra nästa bytesdag för att flytta den.
- **Påminnelser** (i telefonen): en notis vid pausslut, en vid bytestiden eller kvällen före och
  en gemensam notis om tandborstning och skenrengöring morgon och kväll. Tandläkarbesök påminns
  dagen före och retainern vid vald kvällstid. I Inställningar kan du välja en eller två
  uppföljningar efter pausslut, tuggkuddar de första dagarna efter ett byte och en extra
  besöksnotis två timmar före.

- **Bärtid:** knapp för att ta ut och sätta i skenan, dagens bärtid, tid ute mot målet, veckokurva och
  snitt. Glömd tid ute kan läggas till i efterhand.

- **Fotodagbok:** ett foto framifrån i stående eller liggande läge, med en helansiktsguide eller förra fotot som stöd. På iOS 17.2 och senare kan volymknapparna användas som avtryckare. Jämför före och efter med reglage, visa bildspel eller spara en film.

- **Min resa:** ömhet 1–5, passform och anteckning per skena, och snittbärtid för varje skena.

- **Widget** för hemskärmen och låsskärmen, med knapp för att ta ut och sätta i skenan (iOS 17).

- **Live Activity:** pausen räknas ned på låsskärmen, i Dynamic Island och på Apple Watch.

- **Siri, Genvägar och snabbval:** ta ut och sätta i skenan utan att öppna appen.

- **Kalender:** bytesdagar och besök i en egen kalender i iPhonen, som flyttas med schemat.

- **Paus:** pausa behandlingen vid sjukdom eller när du väntar på skenor; schemat flyttas när du fortsätter.

- **Ta ut skenan** öppnar ett hjul där ett varv motsvarar en timme. Tryck på siffran för att skriva in minuter. Appen minns det senaste valet. Förläng en pågående paus med fem minuter i appen eller på låsskärmen.

- **Beställ nya skenor:** valfri påminnelse när ett valt antal skenor är kvar.

- **Tappad eller trasig skena:** gå tillbaka till förra eller vidare till nästa, och schemat räknas om.

- **Besök:** tandläkarbesök i schemat, med påminnelse.

- **Extra omgångar** (refinement) och **retainerfas**.

- **Rapport:** PDF med schema, bärtid per skena, anteckningar och foton att visa tandläkaren.

- **Teman:** grön, blå, beige och röd, var och en i mörkt och ljust läge (eller som telefonen).

- **Språk:** svenska och engelska, efter telefonen eller valt under Inställningar. Widgeten och Siri-svaren följer med.

- **Säkerhetskopia:** en fil med allt, även foton, som kan sparas i Filer eller iCloud och läsas in igen.

## Så är den byggd

Samma upplägg som Bildagboken: en vanlig webbapp (HTML, CSS och JavaScript-moduler, inget byggsteg) i

`www/`, inuti ett Capacitor-skal i `ios/`. Till skillnad från Bildagboken ligger koden i själva appen,

så den fungerar utan internet.
| Fil | Vad den gör |
| --- | --- |
| `www/js/schedule.js` | Räknar ut alla skenors datum, med förskjutning |
| `www/js/wear.js` | Bärtid per dag utifrån när skenan varit ute |
| `www/js/calendar.js` | Kalendern i Schema: hur varje dag gick, dagar i rad, byten och besök per dag |
| `www/js/notify.js` | Vilka påminnelser som ska finnas, och schemaläggning i telefonen |
| `www/js/photos.js` | Foton i IndexedDB |
| `www/js/capture.js` | Kameran med spökbild |
| `www/js/report.js` | PDF-rapporten |
| `www/js/store.js` | Sparad data och standardinställningar |
| `www/js/i18n.js`, `www/js/lang/en.js` | Språk: svenskan står i koden med `t('…')`, engelskan slås upp i `en.js` |
| `www/js/appearance.js` | Tema, mörkt/ljust läge och språk; färgerna finns i `app.css` |
| `www/js/device.js` | Data till widgeten, händelser från widget/Siri/snabbval, kalendern |
| `www/js/screens/` | Skärmarna: Överblick, Kalender, Foton, Min resa, Inställningar och första starten |
| `ios/App/Shared/WearShared.swift` | Delas av appen och widgeten: App Group-lagringen, Live Activity och Siri-knapparna |
| `ios/App/App/NativeBridge.swift` | Appens egna plugins: WidgetData, CalendarSync och snabbvalen |
| `ios/App/App/Shortcuts.swift` | Fraserna för Siri |
| `ios/App/BraceWidget/` | Widgeten och rutan på låsskärmen |

Plugins: Local Notifications, Filesystem och Share (för PDF, film och säkerhetskopia), Haptics, Status Bar och App.

Ny text skrivs på svenska inom `t('…')` (eller ``t`… ${x} …` `` med värden) och får en rad i

`www/js/lang/en.js`. `npm test` larmar om en text saknar engelsk översättning.

### Widgeten och det som görs utanför appen

Webbappen skickar en liten sammanfattning (skena, nästa byte, om skenan är ute) till App Group

`group.se.braceyourself.app` varje gång något ändras. Widgeten, Siri och snabbvalen läser den. Tar man ut

eller sätter i skenan därifrån sparas en händelse, som webbappen hämtar och lägger in nästa gång den öppnas.

## Prova i webbläsaren

```bash

npm install

```

```bash

npm run serve

```

Öppna http://localhost:8080 i en smal webbläsare. Påminnelser och delning fungerar bara i iPhone-appen.

## Tester

```bash

npm test

```

## Bygga iPhone-appen

Byggs hos Codemagic precis som Bildagboken (`codemagic.yaml` kör `build-ios.sh`). Steg för att komma

igång finns i `app-store.md`.
