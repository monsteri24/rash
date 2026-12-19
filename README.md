# Rash V2 🦅

[Lataa Windows x64 -asentaja](https://github.com/monsteri24/rash/releases/download/v2/Rash-V2-Setup.exe)

Käyttöohje ja rajaukset löytyvät tiedostosta LUE-MINUT.txt.

## Kehitys

Node.js 24, Rust ja Tauri 2:n alustakohtaiset kehityskirjastot. Asenna riippuvuudet komennolla npm ci. Käynnistä npm run dev tai rakenna npm run build. Avaa selaimessa src/index.html paikallista kokeilua varten. Selaimessa Save lataa kopion ja paikalliset komennot ja Git tarvitsevat työpöytäversion. Vendor.js sisältää Yjs- ja Acorn-kirjastot. Kuvakkeet ovat Lucidesta.

## Companion

Käynnistä node companion/server.cjs. Palvelin kuuntelee vain paikallisessa osoitteessa. Palvelu on kehityskäyttöön. Usean laitteen käyttö vaatii erikseen ylläpidetyn suojatun HTTPS-palvelimen. Älä julkaise kokeilupalvelua avoimeen internetiin. Tiedostot ovat palvelimen luettavissa. Huoneet ja istunnot ovat muistissa. Istunto kestää 12 tuntia. JSON-tuonnin esimerkki on snippets.json.

- PORT määrittää paikallisen portin, oletus 4782.
- RASH_DATA määrittää tilien ja kopioiden hakemiston.
- RASH_WEB_ORIGIN sallii täsmälleen yhden muun selainalkuperän kehitystä varten.
- RASH_MODEL_HOST valitsee Ollama-palvelun, oletus http://127.0.0.1:11434.
- RASH_VERSION ja RASH_RELEASE ovat päivitystarkistuksen versio ja HTTPS-osoite. Automaattista asentajaa ei ole.
- DISCORD_CLIENT_ID valitsee sovelluksen. Näkyvyys on tarkoitettu vain paikalliselle yhden käyttäjän palvelulle.

## Testit

npm test suorittaa JS-testit. Playwright-testit tarvitsevat Playwrightin ja CHROMIUM-muuttujaan selaimen polun. Aja node tests/browser.cjs, node tests/v1.cjs, node tests/subscriptions.cjs sekä node tests/studio.cjs. Viimeinen käyttää portteja 4782 ja 4912. tests/tools.cjs testaa paketista erikseen jaettua Rash-V2.html-tiedostoa lähdekansion vierestä. Rust-testit voi suorittaa komennolla cargo test src-tauri-hakemistossa.

Kokeilun tilauskortit ja maksutavan valinta eivät käynnistä maksua. Companion lukee tilaukset RASH_DATA-hakemistossa olevasta plans.json-tiedostosta (oletuskansio ~/.rash-service). Palvelimen ylläpitäjä voi määrittää esimerkiksi `{"alice":"pro","bob":"premier-family"}`. Käytä pieniä kirjaimia ja vain olemassa olevia tunnuksia. Mahdolliset arvot ovat free, pro, pro-family, premier, premier-family ja company. Puuttuva tai tuntematon arvo antaa Free-tason. Kirjaudu uudelleen muutosten jälkeen. Tämä on itse hallittu käyttöoikeuslista ilman maksupalvelua.

AI Assistant, Cloud Sync ja Ctrl+Space edellyttävät vähintään Prota. CrossWork edellyttää Premieriä. Lukittu toiminto avaa tilausvertailun. Companion tarkistaa lisäksi palvelinpyynnöt.

## Windows x64 – Rash V2 Setup

Sulje Rash ja Companion. Käynnistä Rash-Setup.exe. Asennus tehdään nykyiselle käyttäjälle kansioon %LOCALAPPDATA%\Programs\Rash. Käynnistä Rash Käynnistä-valikosta. Poista se kohdasta Settings → Apps → Installed apps → Rash → Uninstall. Vanha erikseen purettu ZIP-kansio jää ennalleen. WebView2 Runtime tarvitaan. Paketti on allekirjoittamaton.

### Asentajan rakentaminen

Tarvitset Python 3:n ja NSIS 3:n (makensis PATHissa). Voit purkaa Rash-V2-Setup.exe-tiedoston 7-Zipillä tyhjään kansioon ja jättää pois $PLUGINSDIR-kansion. Suorita projektin juuresta
`python installer/build.py "C:\build\Rash-V2-Windows"`.
Anna kansio, jonka juuressa Rash.exe sijaitsee. Käytä vain erillistä jakelukansiota, sillä kaikki sen tiedostot pakataan mukaan. Uutta käännöstä varten korvaa Rash.exe omalla x64-release-käännöksellä ja päivitä Companion/server.cjs, src/plans.js tiedostoksi Companion/plans.js sekä sen tuotantoriippuvuudet. Tulos on installer/Rash-Setup.exe.

Puhdas Windows-testitili ja 64-bittinen PowerShell soveltuvat testiin `./installer/test-clean-install.ps1`. Se asentaa ja poistaa testiversion hiljaisesti sekä tarkistaa rekisterimerkinnät ja pikakuvakkeen.
