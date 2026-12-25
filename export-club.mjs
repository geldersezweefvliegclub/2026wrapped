// Maakt wrapped.club.json: clubtotalen per vliegdag en de top 25 op starts en vliegtijd, zonder namen
// (zie js/clubexport.js). Een gewoon lid mag die totalen niet zelf opvragen, daarom maak je de export één keer:
//
//  - het makkelijkst in de testmodus van de Wrapped zelf (BEKIJK_ALS=1): log in als beheerder met Google en klik
//    op "Club-export maken";
//  - of hier, met een systeem account (clubleden loggen in met Google, dat kan niet vanuit een script):
//
//   HELIOS_API=https://mijn.gezc.org/helios/ HELIOS_USER=<inlognaam> HELIOS_SLEUTEL_PATH=helios-sleutel.pem node export-club.mjs
//
// Een systeem account logt in met een privésleutel, geen wachtwoord. Maken: docker exec <helios container> sleutel maak
// <inlognaam> > helios-sleutel.pem
// Het account heeft volledige toegang tot Startlijst.GetObjects en Leden.GetObjects nodig.
import {createHash, createPrivateKey, createPublicKey, randomUUID, sign} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {maakClubExport} from './js/clubexport.js';

const JAAR = Number(process.env.JAAR ?? 2026);
const API = (process.env.HELIOS_API ?? 'http://localhost:3000/').replace(/\/?$/, '/');
const {HELIOS_USER, HELIOS_SLEUTEL_PATH} = process.env;
const UIT = process.env.UIT ?? fileURLToPath(new URL('wrapped.club.json', import.meta.url));

if (!HELIOS_USER || !HELIOS_SLEUTEL_PATH) {
   console.error('Zet HELIOS_USER en HELIOS_SLEUTEL_PATH (systeem account), zie de uitleg bovenin dit bestand.');
   process.exit(1);
}

const fout = async (res) => `Helios gaf ${res.status} ${res.headers.get('x-error-message') ?? ''}`.trim();

// Verklaring (JWT, EdDSA) van één minuut, ondertekend met de privésleutel; zie systeem-sleutel.ts in Helios.js
function maakVerklaring(sleutel) {
   const kid = createHash('sha256').update(createPublicKey(sleutel).export({type: 'spki', format: 'der'})).digest('hex');
   const nu = Math.floor(Date.now() / 1000);
   const deel = (inhoud) => Buffer.from(JSON.stringify(inhoud)).toString('base64url');
   const data = `${deel({alg: 'EdDSA', typ: 'JWT', kid})}.` +
      deel({iss: HELIOS_USER, sub: HELIOS_USER, aud: 'helios', iat: nu, exp: nu + 60, jti: randomUUID()});
   return `${data}.${sign(null, Buffer.from(data), sleutel).toString('base64url')}`;
}

// inloggen als systeem account: Login/Systeem ruilt de verklaring in voor een access token
const login = await fetch(new URL('Login/Systeem', API), {
   method: 'POST',
   headers: {'Content-Type': 'application/json'},
   body: JSON.stringify({Verklaring: maakVerklaring(createPrivateKey(await readFile(HELIOS_SLEUTEL_PATH)))}),
});
if (!login.ok) {
   console.error(await fout(login));
   process.exit(1);
}
const json = await login.json();
const token = json.Authentication?.AccessToken ?? json.AccessToken;

async function get(endpoint, params = {}) {
   const url = new URL(endpoint, API);
   Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
   const res = await fetch(url, {headers: {Authorization: `Bearer ${token}`}});
   if (!res.ok) throw new Error(`${endpoint}: ${await fout(res)}`);
   return res.json();
}

const resultaat = await maakClubExport({get, jaar: JAAR});
await writeFile(UIT, JSON.stringify(resultaat) + '\n');
const {vliegdagen, ranglijst} = resultaat;
console.log(`${vliegdagen.length} vliegdagen, ${vliegdagen.reduce((t, d) => t + d.STARTS, 0)} starts, ` +
   `${ranglijst.vliegers} vliegers. Nummer 1: ${ranglijst.starts.nummer1} starts, ` +
   `${Math.round(ranglijst.vliegtijd.nummer1 / 60)} uur -> ${UIT}`);
