#!/bin/bash
# Bygger iPhone-appen och skickar den till App Store Connect (TestFlight). Körs av Codemagic (codemagic.yaml).
# Miljövariabler (lägg dem i Codemagic under Environment variables, gruppen "appstore"):
#   ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY  App Store Connect-nyckeln (Admin): id, issuer och innehållet i .p8-filen
#   APPLE_TEAM_ID                        Team ID
#   CERTIFICATE_PRIVATE_KEY              RSA-nyckel (PEM) för distributionscertifikatet, samma varje gång
#   BUILD_NUMBER                         ett nummer som ökar för varje bygge
set -euo pipefail
cd "$(dirname "$0")"
APP=ios/App
BUNDLE=se.braceyourself.app
miss=""
for v in ASC_KEY_ID ASC_ISSUER_ID ASC_KEY APPLE_TEAM_ID CERTIFICATE_PRIVATE_KEY BUILD_NUMBER; do [ -n "${!v:-}" ] || miss="$miss $v"; done
[ -z "$miss" ] || { echo "❌ Saknas:$miss"; exit 1; }

# En nyckel som klistrats in på en rad får tillbaka sina radbrytningar.
pem() {
  local k; k=$(printf '%s' "$1" | tr -d '\r')
  if [ "$(printf '%s\n' "$k" | wc -l)" -le 1 ]; then
    local head foot body
    head=$(printf '%s' "$k" | grep -o -- '-----BEGIN [A-Z ]*-----')
    foot=$(printf '%s' "$k" | grep -o -- '-----END [A-Z ]*-----')
    body=$(printf '%s' "$k" | sed "s/$head//; s/$foot//" | tr -d ' ')
    k=$(printf '%s\n%s\n%s' "$head" "$(printf '%s' "$body" | fold -w 64)" "$foot")
  fi
  printf '%s\n' "$k"
}
export APP_STORE_CONNECT_KEY_IDENTIFIER="$(printf '%s' "$ASC_KEY_ID" | tr -d ' \r\n')"
export APP_STORE_CONNECT_ISSUER_ID="$(printf '%s' "$ASC_ISSUER_ID" | tr -d ' \r\n')"
export APP_STORE_CONNECT_PRIVATE_KEY="$(pem "$ASC_KEY")"
export CERTIFICATE_PRIVATE_KEY="$(pem "$CERTIFICATE_PRIVATE_KEY")"

X=$(ls -d /Applications/Xcode*.app | sort -V | tail -1)
[ "$(xcode-select -p)" = "$X/Contents/Developer" ] || sudo xcode-select -s "$X" || true
xcodebuild -version
command -v app-store-connect >/dev/null || pip3 install --quiet codemagic-cli-tools

echo "▶ Kontrollerar nyckeln hos Apple"
if ! app-store-connect apps list >/dev/null; then
  echo "❌ Apple godkänner inte nyckeln. Kontrollera att ASC_KEY_ID, ASC_ISSUER_ID och ASC_KEY hör till samma nyckel"
  echo "   under App Store Connect → Användare och åtkomst → Integrationer → Team Keys, och att den har åtkomsten Admin."
  exit 1
fi

# Byggnumret måste vara högre än alla som redan finns i TestFlight.
echo "▶ Byggnummer"
APPLE_APP_ID=$(app-store-connect apps list --bundle-id-identifier "$BUNDLE" --strict-match-identifier --json 2>/dev/null \
  | python3 -c 'import json,sys; d=json.load(sys.stdin); print(d[0]["id"] if d else "")' 2>/dev/null || true)
if [ -z "$APPLE_APP_ID" ]; then
  echo "❌ Appen $BUNDLE finns inte i App Store Connect än. Skapa den först (se app-store.md)."
  exit 1
fi
LATEST=$(app-store-connect get-latest-testflight-build-number "$APPLE_APP_ID" 2>/dev/null | tail -1 | tr -dc '0-9' || true)
if [ -n "$LATEST" ] && [ "$LATEST" -ge "$BUILD_NUMBER" ]; then
  echo "  Senaste i TestFlight är $LATEST, så det här bygget får nummer $((LATEST + 1))"
  BUILD_NUMBER=$((LATEST + 1))
else
  echo "  Bygget får nummer $BUILD_NUMBER (senaste i TestFlight: ${LATEST:-inget})"
fi

echo "▶ Förbereder projektet"
npm ci
npm test
node scripts/icons.mjs
npx cap sync ios

echo "▶ Signering"
keychain initialize
# Appen och widgeten har var sin profil. Båda id:na och App Group skapas först hos Apple (se app-store.md).
for ID in "$BUNDLE" "$BUNDLE.widget" "$BUNDLE.watchkitapp"; do
  app-store-connect fetch-signing-files "$ID" --type IOS_APP_STORE --create --certificate-key "$CERTIFICATE_PRIVATE_KEY"
done
keychain add-certificates
xcode-project use-profiles --project "$APP/App.xcodeproj"

echo "▶ Bygger"
xcode-project build-ipa --project "$APP/App.xcodeproj" --scheme App --config Release \
  --archive-xcargs "DEVELOPMENT_TEAM=$APPLE_TEAM_ID CURRENT_PROJECT_VERSION=$BUILD_NUMBER"

echo "▶ Kontrollerar integritetsmanifest och språk i IPA"
python3 - build/ios/ipa/*.ipa <<'PY'
import plistlib, re, sys, zipfile
with zipfile.ZipFile(sys.argv[1]) as ipa:
    def one(pattern):
        files = [p for p in ipa.namelist() if re.fullmatch(pattern, p)]
        if len(files) != 1:
            raise SystemExit(f"Förväntade en fil för {pattern}, fick {files}")
        return ipa.read(files[0])
    root = r"Payload/[^/]+[.]app/"
    for sub in ("", r"PlugIns/[^/]+[.]appex/"):
        manifest = plistlib.loads(one(root + sub + r"PrivacyInfo[.]xcprivacy"))
        defaults = next(x for x in manifest["NSPrivacyAccessedAPITypes"] if x["NSPrivacyAccessedAPIType"] == "NSPrivacyAccessedAPICategoryUserDefaults")
        if "1C8F.1" not in defaults["NSPrivacyAccessedAPITypeReasons"]:
            raise SystemExit("App Group saknar deklaration")
    one(root + r"public/fonts/OFL[.]txt")
    for lang in ("sv", "en"):
        one(root + lang + r"[.]lproj/InfoPlist[.]strings")
PY

echo "▶ Skickar till App Store Connect"
app-store-connect publish --path build/ios/ipa/*.ipa
echo "✅ Bygge $BUILD_NUMBER är skickat. Det syns i TestFlight om 5–15 minuter."
