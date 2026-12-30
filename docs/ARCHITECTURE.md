# Arkitektur – Brace Yourself

## Överblick
Offline-first iPhone-app utan konto eller backend för användarens behandlingsplan, bärtid, pauser, påminnelser och fotodagbok. Webbappen är vanlig HTML/CSS och JavaScript ES-moduler utan byggsteg; Capacitor 8 paketerar `www/` i iOS-projektet. Swift hanterar systemintegrationer och SwiftUI hanterar widget och Watch. Se [README](../README.md) för funktioner; nedan finns en karta för riktade ändringar.

## Hitta rätt kod

| Område | Börja här (under `www/js/`) |
| --- | --- |
| Start, navigation, händelser | `app.js`, `core.js` |
| Sparad data och standardvärden | `store.js` |
| Överblick, bärtid och paus | `screens/today.js`, `wear.js`, `routine.js`, `pauseDial.js`, `studio.js`, `wearRing.js` |
| Behandlingsplan, datum och kalender | `schedule.js`, `dates.js`, `calendar.js`, `screens/plan.js` |
| Min resa, skenanteckningar, tillgång och 3D | `screens/log.js`, `trayMarks.js`, `trayView.js`, `trayRenderer.js`, `trayMesh.js`, `supply.js`, `insights.js` |
| Foton, jämförelse, film och rapport | `screens/photosView.js`, `photos.js`, `capture.js`, `comparison.js`, `report.js` |
| Inställningar, första start, import/export | `screens/more.js`, `screens/setup.js`, `vault.js`, `native.js` |
| Lokala notiser | `notify.js`, `routine.js` |
| Native-brygga, widgetdata, iPhone-kalender | `device.js`, `native.js` |
| UI, tema, språk och rörelse | Se [DESIGN.md](DESIGN.md) |

## Tillstånd och integrationer
- Skärmar läser `ctx.state` och `ctx.sched` från `core.js`. Ändra via `set()`. Den sparar lokalt före uppdatering av vy och integrationer. Ångringsbara ändringar via `changes.js` får inte skriva över senare händelser.
- `store.js`: JSON i localStorage (nyckel `braceyourself.v1`); `fromSaved()` sammanfogar sparade värden med defaults. Bilder ligger separat i IndexedDB via `photos.js`. En återställning skriver en markör i samma IndexedDB-transaktion som bilderna. Vid nästa start läser appen markören innan den slutför eller avbryter återställningen av profilen. `vault.js` hanterar valfri krypterad säkerhetskopia; ingen automatisk molnsynk.
- `schedule.js` räknar behandlingsdatum, `wear.js` bärtid, `routine.js` pauser. Ett registrerat byte har ett faktiskt datum och kan ha ett sparat planerat datum. Planerade datum kan sättas per kommande skena, och det valda datumet styr om de efterföljande datumen bevaras eller räknas om. Bevara skillnaden mellan datumsträngar i lokal kalendertid, millisekunder och interna nollbaserade skenindex (visas från 1). Testa gränser vid midnatt/tidszonsbyte och justerade skenbyten.
- `device.js` skickar sammanfattningen till native `WidgetData` och hämtar köade händelser (ut/i/förläng/flik). `app.js` hämtar dem vid start, återgång till appen och native-notis; `applyEvents()` känner igen redan sparade händelse-ID:n. Appen kvitterar händelser efter lyckad lokal sparning. Ändringar i payload eller händelser måste stämma i både JavaScript och Swift.
- Synkad iPhone-kalender uppdaterar ägda poster via stabila ID:n. En kalenderkopia från besöksformuläret hanteras i iPhone-kalendern. Tidsatta besök sparar klockslag, tidszon och tidpunkt.
- Native-plugins kan saknas i webbläsaren; bevara befintliga fallbackbeteenden.

## iOS och Watch (under `ios/App/`)
| Fil | Ansvar |
| --- | --- |
| `App/NativeBridge.swift` | Capacitor-plugins, Kalender via EventKit, snabbval och WatchConnectivity |
| `Shared/WearShared.swift` | BracePayload, BraceStore, App Group `group.se.braceyourself.app`, App Intents, Live Activity |
| `BraceWidget/BraceWidget.swift` | WidgetKit för hemskärm/låsskärm och Dynamic Island |
| `BraceWatch/BraceWatch.swift` | Watch-gränssnitt och status/kommandon med iPhone via WatchConnectivity |
| `App/Shortcuts.swift`, `App/SceneDelegate.swift` | Siri-fraser samt livscykel/applås (LocalAuthentication) |
| `App.xcodeproj/project.pbxproj` | Xcode-mål App, BraceWidget och BraceWatch |

Watch behöver kontakt med iPhone för att ändra status. Widgetar och Live Activity kan visa status utanför applåset: se [integritetspolicyn](../support/privacy.md). Ändra inte genererade Capacitor/SPM-filer manuellt om synk kan göra jobbet.

## Utveckling och verifiering
- Node 22 i CI. `npm ci`, `npm run serve` (localhost:8080).
- Riktade Node-tester: t.ex. `node --test test/device.test.js` för native-händelser, eller motsvarande `test/*.test.js` för schema, wear, notify, routine, supply, tray, i18n m.m. Full svit: `npm test`. Testerna körs utan iOS.
- Vid UI-ändringar: granska i smal webbläsare. `test/journey.browser.cjs`, `test/pauseDial.browser.cjs` och `test/supply.browser.cjs` är separata Playwright-skript (inte del av npm test). De kräver Playwright/Chromium och en server; `APP_URL=http://localhost:8080` och ev. `CHROMIUM_PATH` kan anges.
- Native verifieras på Mac eller med Codemagics `verify-ios` (utan publicering): ikoner, `npx cap sync ios` och osignerat Xcode-bygge. Läs [RELEASE-SV.md](../RELEASE-SV.md) för manuella enhetstester.
- `iphone` i [codemagic.yaml](../codemagic.yaml) kör `build-ios.sh` och distribuerar till TestFlight. Läs [app-store.md](../app-store.md) enbart när distribution/signering berörs. Kör inte det för vanliga tester.
