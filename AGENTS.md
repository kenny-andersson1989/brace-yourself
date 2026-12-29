# Brace Yourself – instruktioner för kodagenter

## Arbetssätt
- Svara Kenny på svenska, kort och direkt. Visa inte kod om den inte efterfrågas.
- Läs uppgiften och sök efter berörda symboler/filer först. Läs endast nödvändiga delar; undvik hela repo-genomgångar, genererade filer, binärer, leverantörskod och stora terminalutskrifter.
- Läs [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) när du behöver hitta rätt kod eller förstå dataflödet, och [docs/DESIGN.md](docs/DESIGN.md) vid UI-, tema- eller animationsarbete. Läs inte båda rutinmässigt.
- Gör minsta sammanhängande ändring som löser uppgiften. Återanvänd befintlig kod, struktur och komponenter. Ingen orelaterad refaktorering, nya beroenden eller ändring av fungerande delar.
- Använd inte underagenter för små uppgifter. Undvik upprepade sökningar, byggen och analyser när tidigare resultat räcker. Begränsa loggar till relevanta fel och sammanfattningar.
- Använd webbläsarstyrning för att själv utföra efterfrågade ändringar på externa tjänster som App Store Connect när det är möjligt.
- Håll butikstexter och bilder i App Store tydliga och professionella. Följ appens visuella identitet.
- Arbeta självständigt. Fråga vid avgörande oklarheter, betydande designbeslut eller risk för dataförlust. Utöka inte omfattningen utan godkännande.
- Koden är facit. Uppdatera dokumentationen om ändringen gör den felaktig, men kopiera inte information mellan dokument.

## Effektiv resursanvändning
- Håll tokenförbrukningen låg utan att kompromissa med kvalitet eller säkerhet. Använd bara den kontext som behövs och håll statusuppdateringar och slutsvar korta.
- Bestäm vad som bekräftar resultatet. När en tillförlitlig kontroll har gett svar, återanvänd det. Upprepa bara kontrollen om något kan ha ändrats, resultatet är oklart eller en separat verifiering krävs.
- Läs bara relevanta delar av webbsidor. Ta skärmbilder när en visuell kontroll behövs. Undvik externa sökningar när befintliga uppgifter räcker.
- När Kenny enbart ber om att starta ett externt bygge eller en långvarig process, bekräfta starten och avsluta. Övervaka bara på uttrycklig begäran.
- Föreslå en kraftfullare modell om uppgiften kräver det.
- Dokumentera bestående projektbeslut i rätt fil så att nya chattar kan fortsätta utan tidigare konversationshistorik.

## Kvalitet och säkerhet
- Bevara lokal, kontofri drift och befintliga användardata, inklusive historik, foton och säkerhetskopior. Ändra inte lagringsformat, signering, behörigheter eller delad native-data utan motiverat behov och kontroll av följdeffekter.
- Ny synlig text ska följa befintlig svensk/engelsk översättning. Bevara ljus/mörk design, tillgänglighet och stöd för minskad rörelse.
- Kör riktade tester för berörd logik, sedan `npm test` för kodändringar där det går. Kontrollera UI i mobil vy vid visuella ändringar; native-funktioner kräver vid behov enhetstest eller iOS/watchOS-kompilering. Dokumentändringar behöver normalt bara dokumentkontroll.
- Publicera inte till TestFlight, ändra inte hemligheter och kör inte distributionsbygget utan uttrycklig begäran.
- När Kenny uttryckligen ber om ett TestFlight-bygge, starta arbetsflödet `iPhone-appen till TestFlight` från `main` i Codemagic via webbläsaren.
- Kontrollera slutlig diff: bara relevanta ändringar, inga överflödiga filer. Redovisa kort vad som ändrats, vad som faktiskt verifierats och vad som återstår. Påstå inte att tester körts om de inte har det.

## GitHub
- GitHub `main` är huvudkällan. Utveckla i första hand i Codex Cloud så att arbetet kan fortsätta utan lokala filer på Kennys dator.
- Utgå från senaste `main` på GitHub inför varje uppgift. Synka arbetskopian utan att skriva över lokalt arbete. Skapa inga nya grenar om inte Kenny ber om det.
- Läs [STATUS.md](STATUS.md) efter synk. Vid överlapp, pausa berörda ändringar och meddela Kenny.
- Före större ändringar, pusha en egen rad i STATUS.md till `main`. Om pushen nekas, synka och kontrollera överlapp igen. Ta bort bara din rad när arbetet är klart eller avbryts.
- När uppgiften är klar och relevanta kontroller har gått igenom, gör automatiskt en commit med en kort beskrivning och pusha direkt till `main` på GitHub, om Kenny inte har bett om något annat.
- Ta med färdiga ändringar som hör till uppgiften, oavsett om Kenny eller Codex gjort dem. Kontrollera även vilka tidigare commits som följer med. Använd aldrig force-push.
- Verifiera att rätt commit finns på `main` och redovisa kort commit-id. Om uppladdningen uteblir, ange orsaken och vad som finns kvar lokalt.
- När ett TestFlight-bygge har bekräftats, tagga den byggda commiten enligt [releaseguiden](RELEASE-SV.md#efter-testflight). Om commit-id saknas, be Kenny om det från Codemagic.
