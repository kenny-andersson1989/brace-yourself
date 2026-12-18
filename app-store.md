# Brace Yourself i App Store

## Första gången

1. **Id:n hos Apple** (developer.apple.com → Certificates, Identifiers & Profiles → Identifiers). Widgeten delar
   data med appen genom en App Group, och den måste finnas innan bygget:
   1. **+** → **App Groups** → Continue. Description `Brace Yourself`, Identifier `group.se.braceyourself.app` → Register.
   2. **+** → **App IDs** → **App** → Continue. Description `Brace Yourself`, Bundle ID **Explicit** `se.braceyourself.app`.
      Bocka i **App Groups** → **Configure** → välj `group.se.braceyourself.app` → Continue → **Register**.
   3. **+** → **App IDs** → **App** → Continue. Description `Brace Yourself Widget`, Bundle ID **Explicit**
      `se.braceyourself.app.widget`. Bocka i **App Groups** → **Configure** → välj samma grupp → Continue → **Register**.
   Finns `se.braceyourself.app` redan: öppna den, bocka i App Groups, välj gruppen och tryck **Save**.
2. **App Store Connect:** Appar → + → Ny app. Plattform iOS, namn *Brace Yourself*, språk svenska,
   bundle ID `se.braceyourself.app`.
3. **Codemagic:** lägg till repot som en ny app. Gruppen `appstore` med nycklarna från Bildagboken
   kan användas igen (ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY, APPLE_TEAM_ID, CERTIFICATE_PRIVATE_KEY).
4. Starta ett bygge (workflow *iPhone-appen till TestFlight*). Efter 5–15 minuter syns det i TestFlight.

## Texter att klistra in

- **Namn:** Brace Yourself
- **Undertitel (max 30 tecken):** Schema och bärtid för skenor
- **Kategori:** Primär: Hälsa och fitness. Sekundär: Verktyg
- **Åldersgräns:** svara Nej/Inga på alla frågor → 4+

**Kampanjtext (max 170 tecken):**
Se när nästa skena ska i, få påminnelser i tid och följ bärtiden. Fota tänderna inför varje byte och se hur de flyttar sig.

**Beskrivning:**
Brace Yourself håller ordning på din behandling med genomskinliga tandskenor.

SCHEMAT RÄKNAS UT ÅT DIG
• Skriv in antal skenor och hur ofta du byter, så får du alla datum
• Behåller du en skena längre flyttas resten av schemat automatiskt
• Tappad eller trasig skena? Gå tillbaka eller vidare, så räknas schemat om

PÅMINNELSER I TID
• Dagen innan och samma dag som du ska byta
• Rengöring morgon och kväll
• När skenan har varit ute för länge
• Tuggkuddar, tandläkarbesök och retainer

BÄRTID
• Ett tryck när du tar ut skenan och ett när du sätter i den
• Se dagens bärtid, veckans kurva och ditt snitt per skena
• Tiden syns på låsskärmen, i Dynamic Island och på Apple Watch medan skenan är ute

SNABBT OCH ENKELT
• Widget för hemskärmen och låsskärmen, med knapp för att ta ut och sätta i skenan
• Säg ”Ta ut skenan i Brace Yourself” till Siri, eller lägg det på Åtgärdsknappen
• Bytesdagar och besök direkt i iPhonens kalender

SE DINA FRAMSTEG
• Fota tänderna från fem vinklar inför varje ny skena
• Spökbilden från förra fotot hjälper dig att hålla samma vinkel
• Jämför före och efter, eller spela upp hela behandlingen
• Spara en film av hur tänderna har flyttat sig

TILL TANDLÄKAREN
• PDF med schema, bärtid, anteckningar och foton

Allt sparas bara på din telefon. Ingen inloggning, ingen reklam.
Appen ersätter inte råd från din tandläkare och har ingen koppling till någon tillverkare av tandskenor.

**Nyckelord (max 100 tecken):**
tandskena,skenor,tandreglering,bärtid,påminnelse,tänder,retainer,aligner,ortodonti,framsteg

**Integritet (App Privacy):** Data Not Collected.

## Att tänka på

- Skriv inte varumärken som Invisalign i namn, undertitel eller nyckelord. Apple och varumärkesägaren
  kan stoppa appen.
- Apple vill se en integritetspolicy-länk även när ingen data samlas in. En enkel sida räcker,
  till exempel på GitHub Pages.
