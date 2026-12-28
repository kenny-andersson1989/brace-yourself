# Brace Yourself · inför första iOS-bygget

Appen är gratis. Ingen betalning, prenumeration eller registrering behövs.

## Förslag till App Store

**Namn** Brace Yourself

**Undertitel** Bärtid, byten och fotodagbok

**Beskrivning**

Se dagens bärtid, nästa skenbyte och dina framsteg. Tryck när du tar ut skenan och när du sätter i den igen. I tidslinjen ser du hur dagens pauser fördelar sig. Jämför hela dagar vecka för vecka, anteckna hur skenorna sitter och följ förändringar med foton från samma vinkel.

Välj tider och mål från din behandlingsplan. Brace Yourself hjälper dig att hålla ordning på planen. Kontakta din behandlare om du är osäker på när du ska byta skena.

Du kan använda appen utan konto. Dina anteckningar och foton lagras lokalt. Du väljer själv om du vill kopiera händelser till din kalender, dela en rapport eller spara en säkerhetskopia.

## Kontrollera på iPhone före distribution

- Kör testerna och bygg enligt app-store.md. Kontrollera båda signeringsprofilerna och att appen och widgeten använder samma App Group.
- Prova första start på svenska och engelska med både ljus och mörk bakgrund. Kontrollera VoiceOver, större text och minskad rörelse.
- Kontrollera båda starttiderna, att en paus över midnatt hamnar på rätt dagar och att pauser under en minut hanteras som feltryck.
- Testa ett byte och sedan en ändring via widget, Siri och Live Activity. Kontrollera att telefonen visar rätt påminnelser efter omstart.
- Testa nekad behörighet för kamera, kalender och notiser. Prova kalendern med ett separat testkonto. Kontrollera även att Radera allt städar appens kalender.
- Fotografera med testmotiv. Exportera PDF, film och säkerhetskopia. Återställ från kopian på en testtelefon och jämför bilder och logg. Prova avbruten delning och felaktig fil.
- Kontrollera appens integritetsuppgifter, systembehörigheter, supportadress och integritetspolicy före inskick. Kalenderhändelser kan synkas av användarens kalenderkonto. Vanlig JSON, film och PDF saknar lösenordsskydd. Krypterad kopia väljs separat.
- Ta skärmbilder med påhittad historik och utan personuppgifter. Visa Idag, tidslinjen, Kalender, fotoläget och Min resa.

## Ny kontroll före TestFlight

Använd det manuella arbetsflödet verify-ios i Codemagic för att kompilera utan distribution. Arbetsflödet iphone publicerar till App Store Connect. På Mac kör du npm ci, npm test, node scripts/icons.mjs och npx cap sync ios innan du öppnar Xcode. Kontrollera att watchOS SDK finns och att se.braceyourself.app.watchkitapp får en egen signeringsprofil vid distribution.

1. Prova lås vid kallstart, appbyte, avbruten autentisering och återgång från kameran. Enhetskod fungerar som alternativ. Widget, notiser och klocka är utanför applåset.
2. Välj alla fyra alternativa ikoner och återgå till originalet. Kontrollera låsskärmen med Live Activity och en parkopplad Apple Watch. Klockan kräver kontakt med iPhone för att ändra status.
3. Tryck på Ta ut skenan och välj 37 minuter. Vrid hjulet över en hel timme och tillbaka, skriv in en minut och starta pausen. Kontrollera räknaren, färgskiftningen och haptiken. Förläng med fem minuter från låsskärmen och Dynamic Island. Kontrollera att den gamla notisen uteblir. Sätt i skenan i förtid och verifiera att även den nya påminnelsen försvinner.
4. Kontrollera söndagsrapport, nekad behörighet, återgång till appen efter tidszonsbyte och en delvis registrerad första dag.
5. Exportera en krypterad kopia till Filer och välj iCloud Drive. Prova återställning på en annan testenhet. Ingen automatisk molnsynk. Kontrollera integritetsuppgifterna för klockan, kalendern och användarens egna exporter samt exportdeklarationen för kryptering före distribution.
6. Välj Fortsätt utan påminnelser under introduktionen. En paus ska gå att starta utan systemfråga. Aktivera påminnelser i Inställningar och kontrollera att frågan visas en gång. Öppna en bytesnotis, bekräfta skenbytet och ta en frontbild. Kontrollera att bilden kopplas till rätt skena.
7. Prova centrering, jämförelse och film med flera frontbilder, även två från samma skena. Kontrollera att originalen finns kvar. Testa milstolparna vid 25, 50, 75 och 100 procent samt dagens bärtidsmål med och utan Minskad rörelse.
8. Kontrollera små och stora iPhone-skärmar med säkra marginaler och tangentbord. Mät energianvändningen i Instruments vid öppen överblick, öppen pausväljare och låst skärm. Kontrollera att animationerna vilar när de döljs.

## Efter TestFlight

1. Kontrollera version och byggnummer i TestFlight och matcha dem med rätt bygge i Codemagic. Hämta commit-id från det bygget. Gissa aldrig utifrån senaste commit på `main`.
2. Skapa en annoterad Git-tagg på den byggda commiten med formatet `v<version>-build.<byggnummer>`. Exempelvis får 1.0.1 (30) taggen `v1.0.1-build.30`.
3. Pusha enbart den taggen till GitHub och verifiera att den pekar på rätt commit. Om taggen redan finns, kontrollera den och rapportera eventuella avvikelser utan att flytta den.
