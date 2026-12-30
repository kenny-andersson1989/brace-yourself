# Design – Brace Yourself

## Källor och tema
- `www/css/app.css` är facit för webbens visuella regler, inklusive senare temaöverlagringar. `www/js/appearance.js` styr tema, läge och språk. Poppins är lokal font via `www/css/fonts.css`; återanvänd den och befintliga textklasser.
- Teman som finns i koden: Mint (`green`), Midnight (`blue`), Pearl (`beige`), Lavender (`lavender`), Rose (`red`) och Aurora (`aurora`). Varje tema har ljust/mörkt läge, med systemval. Inga nya hårdkodade färger i delade komponenter.
- Återanvänd CSS-variabler: `--bg`, `--card`, `--edge`, `--text`, `--muted`, `--soft`, `--green` (primär fyllning), `--green-ink` (text på fyllning), `--accent`, `--warn`, `--danger`. Namnet green betyder temats primärfärg, inte alltid grönt. Matcha befintliga rundningar, glasytor, skuggor och avstånd.
- Widget/Live Activity och Watch har egna SwiftUI-stilar i `ios/App/BraceWidget/BraceWidget.swift` och `ios/App/BraceWatch/BraceWatch.swift`; deras färger styrs inte automatiskt av webbens CSS.

## Bygg vidare på befintligt gränssnitt
- Navigation: Överblick, Kalender, Foton, Min resa, Inställningar. Bevara befintliga interna flik-ID:n, navigation och fokus.
- Återanvänd `www/js/ui.js` för ikon, sheet, toast och bekräftelse; CSS-klasser som `.card`, `.btn`, `.btn.ghost`, `.chip`, `.row` och `.seg`. Lägg inte till ny komponent eller global styling om en lokal ändring räcker.
- Visa viktig information tydligt och utan onödig upprepning. I Min resa är vald skena inte nödvändigtvis den aktuella. Placera rubriken för aktuell skena på samma plats som i Överblick. När någon väljer en skena, markera valet i listan och öppna detaljer med rätt datumfält.
- Primära handlingar ska vara tydliga och tillgängliga. Bevara paushjulet, haptik, återkoppling och möjligheten att sätta i/ta ut skenan utanför appen.

## Rörelse, layout och tillgänglighet
- Använd befintliga animationer och `www/js/motion.js` (`allowsMotion()`). Animera bara den del som ändras (t.ex. den tryckta skenan, inte hela listan). Undvik att montera om hela interaktiva komponenter i onödan.
- På Överblick är den klassiska glasringen med två animerade kometer (`classic`) den föredragna bärtidsringen. Kristallringen (`crystal`) finns kvar som alternativ i `www/js/wearRing.js`.
- Respektera `prefers-reduced-motion`; undvik onödig animation när vyn inte syns. Behåll fungerande timer-/renderingslivscykel, inklusive 3D-skenan och bärtidsringen.
- Respektera safe areas, liten iPhone, större text, tangentbord och innehåll som behöver skrolla. Behåll semantiska knappar, tillgängliga namn, fokus och status som inte enbart uttrycks med färg.
- Ny svensk UI-text via `t()`/taggad mall eller `tn()` med motsvarande nyckel i `www/js/lang/en.js`. Befintlig `tr(sv, en)` används där inlineöversättning passar. Native-texter ska fungera på båda språken.
- Granska berörda vyer i ljus/mörk, svenska/engelska, liten mobil vy och relevanta tomma/aktiva tillstånd; kontrollera minskad rörelse för animationer. Använd [RELEASE-SV.md](../RELEASE-SV.md) när det krävs enhetsverifiering.
