# GeZC Wrapped 2026 🪂

Een vrolijke, Spotify Wrapped-achtige terugblik op het vliegjaar voor ieder lid van de Gelderse Zweefvliegclub.
Het lid logt in met zijn GeZC Google-account en ziet daarna, kaart voor kaart en met muziek, zijn hoogtepunten van 2026.

## Wat zit erin

| Kaart | Bron in Helios |
|---|---|
| Vliegdagen en starts | `Startlijst/GetLogboek?JAAR=2026` |
| Uren in de lucht (vergeleken met de autorit naar Hodkovice) | idem, `DUUR` |
| Langste vlucht | idem |
| Hoogtepunt: beste maand (grafiek) en beste dag | idem |
| Kamp in Hodkovice | idem, `VELD` (zie `KAMP` in `js/config.js`) |
| Op avontuur / buitenland | idem, `VELD` (zie `THUISVELD` en `BUITENLAND`) |
| Favoriete kist | idem, `REG_CALL` |
| Beste vliegmaatje (alleen clubleden, nooit passagiers) | idem, `VLIEGER_ID` / `INZITTENDE_ID` |
| Voorin of achterin, solo | idem |
| Team Lier of Team Sleep, vroegste start en laatste landing | idem |
| Progressie: competenties, eerste solo (DBO → solist), brevet | `Progressie/GetObjects` + logboek |
| Clubheld: aanmeldingen, diensten, winterwerk, journaalmeldingen | `AanwezigLeden`, `Diensten`, `Winterwerk`, `Journaal` |
| 2025 vs 2026 (altijd positief: minder gevlogen = nieuwe kansen in 2027) | `Startlijst/GetLogboek?JAAR=2025` |
| Vliegerstype van het jaar, samenvatting en deelafbeelding (PNG) | berekend |

Een kaart verschijnt alleen als er iets leuks te melden is. Mag een lid een endpoint niet aanroepen
(`ref_permissie`), dan wordt die kaart overgeslagen. De rest werkt gewoon.

**Muziek:** "Airport" van The Motors (`airport-the-motors.mp3`, afgespeeld door `js/music.js`, herhaalt zich).
Een ander nummer: vervang het bestand en pas `BESTAND` in `js/music.js` en de `COPY`-regel in de Dockerfile aan. Het geluid start pas na de knop
"Start mijn Wrapped", zoals browsers dat vereisen.

## Hoe het werkt: inloggen zoals Pegasus

- De Wrapped is een statische pagina (HTML/CSS/JS, geen build-stap). Het adres van de Helios-api staat in
  `wrapped.config.json`, net als bij Pegasus in `assets/pegasus.config.json`: in productie `/helios/`, lokaal `http://localhost:3000/`.
- Bij het openen probeert de Wrapped `Login/refresh` met de Refresh-cookie. Wie al is ingelogd (ook vanuit Mijn Zweefvliegclub), is meteen binnen.
- Anders gaat de hele pagina naar `Login/Google?callback_url=<deze pagina>?login=callback`. Na het inloggen met het GeZC Google-account
  (alleen `gezc.org`) zet Helios de Refresh-cookie en stuurt de browser naar dat terug-adres. Daar haalt de Wrapped met `Login/refresh` het access token op.
- Helios.js accepteert als terug-adres alleen de origin van `PEGASUS_URL` en wat in **`EXTRA_ORIGINS`** staat, dus er is geen open redirect.
  Dezelfde lijst geldt voor CORS. Zonder `terug` werkt alles zoals voorheen (Pegasus).
- Elk lid haalt alleen **zijn eigen** gegevens op, met zijn eigen token. Helios handhaaft de rechten. Alle cijfers worden in de browser berekend; er wordt niets opgeslagen.

> Vereist de Helios.js-versie met `Login/Google?callback_url=` en `EXTRA_ORIGINS` (`src/modules/login/login-terug.ts`).

## Lokaal testen

Alleen kijken met verzonnen data kan altijd: `node serve.mjs` en dan http://localhost:8126/?demo.
Andere scenario's: `?demo=weinig` (minder gevlogen dan in 2025), `?demo=nieuw` (nieuw lid, eerste solo) en `?demo=leeg` (niet gevlogen).

### Met inloggen en echte data (lokale Helios.js)

Precies zoals Pegasus lokaal op `:4200` werkt:

1. In de `.env` van Helios.js staan de Google-instellingen (`GOOGLE_CALLBACK_URL=http://localhost:3000/Login/Google/callback`,
   `PEGASUS_URL=http://localhost:4200`, `COOKIE_SAMESITE=none`) en daarnaast:
   ```
   EXTRA_ORIGINS=http://localhost:8126
   ```
   Herstart Helios.js daarna.
2. Start de Wrapped met het api-adres van je lokale Helios:
   ```bash
   HELIOS_API=http://localhost:3000/ node serve.mjs
   ```
   of in Docker (daar is `http://localhost:3000/` al de standaard):
   ```bash
   docker compose up -d --build
   ```
3. Open http://localhost:8126/ en log in met je GeZC Google-account.

Een Google-wijziging is niet nodig: de callback blijft `http://localhost:3000/Login/Google/callback`. De Refresh-cookie van
`localhost:3000` geldt ook voor `localhost:8126`, want cookies kijken niet naar de poort. Ben je al ingelogd in je lokale Pegasus,
dan kom je in de Wrapped dus meteen binnen.

Bediening: tik rechts = verder, links = terug, vasthouden = pauze, vegen kan ook. Op een computer werken de pijltjes en de spatiebalk.
Stoppen met Docker: `docker compose down`.

## Online zetten

Eerst de nieuwe Helios.js deployen (met `Login/Google?callback_url=`). Staat de Wrapped op hetzelfde domein als
Mijn Zweefvliegclub (`/wrapped/`), dan is `EXTRA_ORIGINS` niet nodig; op een eigen subdomein wel.

### Eigen subdomein met de Docker image (zoals https://wrapped.gezc.org)

De image staat op Docker Hub (`gezc/wrapped`, zie `.github/workflows/docker-publish.yml`). `HELIOS_API` is het adres
van Helios **zoals de browser het ziet**, dus nooit een interne containernaam zoals `http://dev-helios:3000`:

```yaml
  wrapped:
    image: gezc/wrapped:latest
    restart: unless-stopped
    environment:
      HELIOS_API: "https://mijn-dev.gezc.org/helios/"
```

Omdat de Wrapped op een ander (sub)domein staat dan Helios, moet die Helios.js in zijn `.env` hebben:

```
EXTRA_ORIGINS=https://wrapped.gezc.org
```

Zonder die regel weigert Helios het terug-adres na Google en blokkeert de browser de api-aanroepen (CORS). De inlog-cookie
werkt wel, want beide adressen vallen onder `gezc.org`.

### Meeliften op de Pegasus-container

Kopieer deze map naar de server, bijvoorbeeld naar `${BASE_DIR}/wrapped`, en voeg bij `dev-pegasus` (en later
bij de productie-Pegasus) één volume toe:

```yaml
  dev-pegasus:
    volumes:
      - ${BASE_DIR}/pegasus/pegasus.config.json:/usr/share/nginx/html/assets/pegasus.config.json:ro
      - ${BASE_DIR}/wrapped:/usr/share/nginx/html/wrapped:ro        # GeZC Wrapped
```

De nginx van Pegasus serveert `/wrapped/` dan al via `try_files $uri $uri/`. Er is geen proxy-wijziging nodig.

### ⚠️ Let op: de service worker van Pegasus

Pegasus heeft een Angular service worker die alle navigatie onderschept, behalve `/helios/**` en URL's met een punt
(`ngsw-config.json`). Wie Mijn Zweefvliegclub eerder heeft geopend, krijgt op `https://mijn.gezc.org/wrapped/` daardoor
de Pegasus-app te zien. Twee oplossingen:

1. **Direct bruikbaar:** deel de link **`https://mijn.gezc.org/wrapped/index.html`**. Door de punt laat de service worker hem met rust.
2. **Netjes:** voeg in Pegasus `ngsw-config.json` bij `navigationUrls` de regel `"!/wrapped/**"` toe en bouw Pegasus opnieuw.

### Een link in het menu van Mijn Zweefvliegclub

In `pegasus.config.json` onder `menuItems`:

```json
{
  "Titel": "Wrapped 2026",
  "Url": "/wrapped/index.html",
  "Icon": "far Star",
  "css": "background: linear-gradient(90deg,#ffd23f,#ff6b9d); font-weight: bold;"
}
```

### De club-export: drukste clubdag en top 25

Een gewoon lid mag de clubtotalen niet opvragen: Helios.js geeft hem alleen zijn eigen vluchten. Daarom staan ze in
`wrapped.club.json` (gemaakt door `js/clubexport.js`):

- per vliegdag het aantal starts en de vliegtijd van de club (drukste clubdag, starts op je dienstdagen);
- de top 25 op starts en op vliegtijd, met de getallen van nummer 1. Er staan **geen namen** in: een lid staat erin
  als hash van zijn GUID, zodat alleen het lid zelf zichzelf herkent. Starts tellen als vlieger en als inzittende,
  alleen vluchten met een starttijd, alleen clubleden.

Maken kan op twee manieren:

1. In de testmodus (lokaal, `BEKIJK_ALS=1`): log in als beheerder en klik **📊 Club-export maken**. De export geldt
   meteen voor deze browsersessie; met **⬇ wrapped.club.json** download je hem.
2. Met een systeem account en zijn privésleutel (`docker exec <helios container> sleutel maak <inlognaam> > helios-sleutel.pem`):

```bash
HELIOS_API=https://mijn.gezc.org/helios/ HELIOS_USER=<inlognaam> HELIOS_SLEUTEL_PATH=helios-sleutel.pem node export-club.mjs
```

Zet het bestand online naast `index.html`. Zonder dit bestand vervallen alleen de top-25-kaart en de zinnen over de club.
Maak hem opnieuw vlak voor de publicatie, dan klopt de ranglijst met het hele jaar.

## Aanpassen

Alles wat clubspecifiek is staat in `js/config.js`: het jaar, het thuisveld, de buitenlandse velden, het kamp,
de status-ID's (DBO 1901, Solist 1902, Brevethouder 1903) en hoe de competenties "eerste solo" en "brevet" heten.
Teksten staan in `js/cards.js`. Volgend jaar is `JAAR: 2027` genoeg.

## Bestanden

```
index.html        schermen: laden, inloggen, start, wrapped
css/style.css     opmaak en animaties
js/config.js      instellingen
js/api.js         login en Helios-aanroepen
js/stats.js       de statistieken
js/cards.js       de kaarten en teksten
js/music.js       de muziek
js/demo.js        verzonnen testdata (?demo)
js/app.js         de story-speler, confetti, deelafbeelding
wrapped.config.json  adres van de Helios-api ("/helios/")
serve.mjs         lokale webserver (HELIOS_API overschrijft wrapped.config.json)
Dockerfile, docker-compose.yml   de Wrapped in Docker op je Mac
```
