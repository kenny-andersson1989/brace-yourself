# Brace Yourself

iPhone-app för den som har genomskinliga tandskenor. Den håller koll på schemat, påminner i tid,
räknar bärtiden och sparar foton av tänderna inför varje ny skena.

Allt sparas bara på telefonen: ingen inloggning, ingen server.

## Funktioner

- **Schema:** antal skenor, intervall och startdatum ger alla bytesdatum. Behåller man en skena längre,
  eller är bytet försenat, flyttas alla senare datum automatiskt.
- **Påminnelser** (i telefonen): dagen innan och samma dag som bytet, rengöring morgon och kväll,
  skenan ute för länge, tuggkuddar de första dagarna, tandläkarbesök och retainer på kvällen.
- **Bärtid:** knapp för att ta ut och sätta i skenan, dagens bärtid, tid ute mot målet, veckokurva och
  snitt. Glömd tid ute kan läggas till i efterhand.
- **Fotodagbok:** fem vinklar per skena, med en spökbild av förra fotot i kameran så att vinkeln blir lika.
  Jämförelse före/efter med reglage och bildspel genom hela behandlingen.
- **Logg:** ömhet 1–5, passform och anteckning per skena.
- **Tappad eller trasig skena:** gå tillbaka till förra eller vidare till nästa, och schemat räknas om.
- **Besök:** tandläkarbesök i schemat, med påminnelse.
- **Extra omgångar** (refinement) och **retainerfas**.
- **Rapport:** PDF med schema, bärtid per skena, anteckningar och foton att visa tandläkaren.
- **Säkerhetskopia:** en fil med allt, även foton, som kan sparas i Filer eller iCloud och läsas in igen.

## Så är den byggd

Samma upplägg som Bildagboken: en vanlig webbapp (HTML, CSS och JavaScript-moduler, inget byggsteg) i
`www/`, inuti ett Capacitor-skal i `ios/`. Till skillnad från Bildagboken ligger koden i själva appen,
så den fungerar utan internet.

| Fil | Vad den gör |
| --- | --- |
| `www/js/schedule.js` | Räknar ut alla skenors datum, med förskjutning |
| `www/js/wear.js` | Bärtid per dag utifrån när skenan varit ute |
| `www/js/notify.js` | Vilka påminnelser som ska finnas, och schemaläggning i telefonen |
| `www/js/photos.js` | Foton i IndexedDB |
| `www/js/capture.js` | Kameran med spökbild |
| `www/js/report.js` | PDF-rapporten |
| `www/js/store.js` | Sparad data och standardinställningar |
| `www/js/screens/` | Skärmarna: Idag, Schema, Foton, Logg, Mer och första starten |

Plugins: Local Notifications, Filesystem och Share (för PDF och säkerhetskopia), Haptics och App.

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
