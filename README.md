# Brace Yourself

iPhone-app för den som har genomskinliga tandskenor. Den håller koll på schemat, påminner i tid,
räknar bärtiden och sparar foton av tänderna inför varje ny skena.

Allt sparas bara på telefonen: ingen inloggning, ingen server.

## Huvudvyer

Idag, Schema, Foton och Insikter är utformade för att rymmas på en stående mobilskärm med normal textstorlek. Detaljpaneler, historik och Mer kan rullas.

- **Idag** visar bärtid eller en aktiv paustimer. Tryck på ringen för tidslinjen och på Redan i? för att rätta en pågående paus. Välj två snabbval under Mer → Rutiner och snabbval. Uttag, återinsättning och bekräftat byte kan ångras i sex sekunder om ingen senare ändring har sparats.
- **Schema** visar månaden. Tryck på rubriken för årsöversikten och på kortet nedanför för agendan. Ändra schema innehåller även besök och hela skenlistan. Frågor till tandläkaren sparas gemensamt för alla besök.
- **Foton** visar en vinkel åt gången. Svep mellan foton, tryck för helskärm eller öppna galleriet. Räknaren visar unika vinklar för aktuell skena.
- **Insikter** visar upp till 7 eller 30 hela dagar eller hela behandlingen. Tryck på en stapel för datum och snitt. Rekord visar bästa sammanhängande sjudagarsperiod och total bärtid inklusive deldagar. Under Historik finns pauser, bärtid, anteckningar och länkar till bilder.
- **Mer** har utfällbara inställningar.

## Funktioner

- **Schema:** antal skenor, intervall och startdatum ger alla bytesdatum. Behåller man en skena längre,
  eller är bytet försenat, flyttas alla senare datum automatiskt.
- **Kalender** överst i Schema: grön dag när bärtidsmålet nåddes, annars en ring som visar hur stor del
  av målet som nåddes (gul nära, röd långt under). Ett band under dagarna visar varje skena. Bytesdagar,
  tandläkarbesök och antal dagar i rad. Tryck på en dag för detaljer, håll och dra nästa bytesdag för att
  flytta bytet, svep för att byta månad.
- **Påminnelser** (i telefonen): dagen innan och samma dag som bytet, borsta tänderna och rengör skenan
  morgon och kväll (tiderna ändras direkt från Idag), var 30:e minut medan skenan är ute (valbart
  intervall), tuggkuddar de första dagarna, dagen innan och två timmar innan tandläkarbesök, och
  retainer på kvällen.
- **Bärtid:** knapp för att ta ut och sätta i skenan, dagens bärtid, tid ute mot målet, veckokurva och
  snitt. Glömd tid ute kan läggas till i efterhand.
- **Fotodagbok:** fem vinklar per skena, med en spökbild av förra fotot i kameran så att vinkeln blir lika.
  Fototips första gången, jämförelse före/efter med reglage, bildspel och en film att spara eller dela.
- **Insikter:** ömhet 1–5, passform och anteckning per skena, och snittbärtid för varje skena.
- **Widget** för hemskärmen och låsskärmen, med knapp för att ta ut och sätta i skenan (iOS 17).
- **Live Activity:** tiden skenan är ute syns på låsskärmen, i Dynamic Island och på Apple Watch.
- **Siri, Genvägar och snabbval:** ta ut och sätta i skenan utan att öppna appen.
- **Kalender:** bytesdagar och besök i en egen kalender i iPhonen, som flyttas med schemat.
- **Paus:** pausa behandlingen vid sjukdom eller när du väntar på skenor; schemat flyttas när du fortsätter.
- **Äter:** en knapp när skenan är ute som skjuter upp påminnelserna under måltiden.
- **Beställ nya skenor:** påminnelse när ett valt antal skenor är kvar.
- **Tappad eller trasig skena:** gå tillbaka till förra eller vidare till nästa, och schemat räknas om.
- **Besök:** tandläkarbesök i schemat, med påminnelse.
- **Extra omgångar** (refinement) och **retainerfas**.
- **Rapport:** PDF med schema, bärtid per skena, anteckningar och foton att visa tandläkaren.
- **Teman:** grön, blå, beige och röd, var och en i mörkt och ljust läge (eller som telefonen).
- **Språk:** svenska och engelska, efter telefonen eller valt under Mer. Widgeten och Siri-svaren följer med.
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
| `www/js/screens/` | Skärmarna: Idag, Schema, Foton, Logg, Mer och första starten |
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
