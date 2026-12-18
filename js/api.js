// Koppeling met Helios.js. Inloggen gaat via de Google login van Helios (alleen @gezc.org accounts), zoals Pegasus:
// Helios zet na het inloggen een httpOnly Refresh cookie, waarmee deze pagina via Login/refresh een access token
// krijgt. Elk lid haalt zo alleen zijn eigen gegevens op, met zijn eigen rechten.
import {CONFIG} from './config.js';
import {maakClubExport, lidSleutel} from './clubexport.js';

let bearer = null;

function url(endpoint, params) {
   const u = new URL(CONFIG.API_URL + endpoint, window.location.origin);
   Object.entries(params ?? {}).forEach(([k, v]) => {
      if (v !== undefined && v !== null) u.searchParams.set(k, v);
   });
   return u.toString();
}

// probeer met de Refresh cookie een access token te krijgen; true als het lid (nog) is ingelogd
export async function vernieuwToken() {
   try {
      const res = await fetch(url('Login/refresh'), {method: 'POST', credentials: 'include'});
      if (!res.ok) return false;
      const json = await res.json();
      bearer = json?.Authentication?.AccessToken ?? null;
      return !!bearer;
   } catch {
      return false;
   }
}

export async function uitloggen() {
   try {
      await fetch(url('Login/Logout'), {method: 'POST', credentials: 'include'});
   } catch { /* geen probleem */ }
   bearer = null;
}

// Inloggen met Google, net als Pegasus: de hele pagina gaat naar Helios (Login/Google). Na het inloggen zet Helios de
// Refresh cookie en stuurt de browser naar het terug-adres: deze pagina met ?login=callback. Daar haalt
// vernieuwToken() het access token op. Helios accepteert alleen een terug-adres op het domein van Mijn Zweefvliegclub
// of in EXTRA_ORIGINS (lokaal http://localhost:8126).
export function loginMetGoogle() {
   const terug = new URL(window.location.href);
   terug.search = '';
   terug.hash = '';
   terug.searchParams.set('login', 'callback');
   window.location.assign(url('Login/Google', {callback_url: terug.toString()}));
}

async function get(endpoint, params) {
   const doe = () => fetch(url(endpoint, params), {
      headers: {Authorization: `Bearer ${bearer}`},
      credentials: 'include',
   });
   let res = await doe();
   if (res.status === 401 && await vernieuwToken()) res = await doe();
   if (!res.ok) throw new Error(`${endpoint}: ${res.status}`);
   return res.json();
}

const dataset = (r) => Array.isArray(r) ? r : (r?.dataset ?? []);
// alleen vluchten die echt gestart zijn (het logboek bevat ook geplande starts zonder starttijd), net als de club-export
const gestart = (r) => dataset(r).filter(v => v.STARTTIJD);

// probeer een endpoint; bij een fout (geen rechten, niet beschikbaar) gaat de Wrapped gewoon door zonder
async function probeer(fn, fallback = null) {
   try {
      return await fn();
   } catch (e) {
      console.info('Wrapped: overgeslagen', e.message);
      return fallback;
   }
}

// Haal alle gegevens van het ingelogde lid op die nodig zijn voor de Wrapped
// Met bekijkLidId, de GUID van een lid (bekijkmodus, alleen als CONFIG.BEKIJK_ALS aan staat) de Wrapped van een ander lid. Helios.js
// bepaalt zelf of de ingelogde gebruiker die gegevens mag zien, de Wrapped geeft geen extra rechten.
export async function haalGegevensOp(voortgang = () => {}, bekijkLidId = null) {
   const {JAAR, VORIG_JAAR} = CONFIG;
   const jaarFilter = (j) => ({BEGIN_DATUM: `${j}-01-01`, EIND_DATUM: `${j}-12-31`});

   const userInfo = await get('Login/GetUserInfo');
   const lid = bekijkLidId ? await get('Leden/GetObject', {GUID: bekijkLidId}) : userInfo.LidData;
   const ander = bekijkLidId ? {LID_GUID: lid.GUID} : {};    // GetLogboek gebruikt anders de ingelogde gebruiker
   voortgang(15);

   const stappen = [
      ['vluchten', () => probeer(() => get('Startlijst/GetLogboek', {JAAR, ...ander}).then(gestart), [])],
      ['vluchtenVorigJaar', () => probeer(() => get('Startlijst/GetLogboek', {JAAR: VORIG_JAAR, ...ander}).then(gestart), [])],
      // alles vóór dit jaar, alleen om te zien of iemand al eerder solo vloog (beperkt tot de laatste 300 starts)
      ['vluchtenEerder', () => probeer(() => get('Startlijst/GetLogboek', {EIND_DATUM: `${VORIG_JAAR}-12-31`, MAX: 300, ...ander}).then(gestart), [])],
      ['progressie', () => probeer(() => get('Progressie/GetObjects', {LID_GUID: lid.GUID}).then(dataset), [])],
      ['aanmeldingen', () => probeer(() => get('AanwezigLeden/GetObjects', {LID_GUID: lid.GUID, ...jaarFilter(JAAR)}).then(dataset), null)],
      ['winterwerk', () => probeer(() => get('Winterwerk/GetObjects', jaarFilter(JAAR)).then(dataset)
         .then(r => r.filter(w => w.LID_ID === lid.ID)), null)],
      ['diensten', () => probeer(() => get('Diensten/GetObjects', {LID_GUID: lid.GUID, ...jaarFilter(JAAR)}).then(dataset)
         .then(r => r.filter(d => d.LID_ID === lid.ID)), null)],
      ['journaal', () => probeer(() => get('Journaal/GetObjects', {MELDER_GUID: lid.GUID, ...jaarFilter(JAAR)}).then(dataset)
         .then(r => r.filter(j => j.MELDER_ID === undefined || j.MELDER_ID === lid.ID)), null)],
   ];

   // clubtotalen per vliegdag (export zonder namen, zie export-club.mjs), optioneel
   // in de testmodus gaat een net gemaakte export (zie maakExport) voor het bestand
   stappen.push(['club', () => probeer(async () => {
      const test = CONFIG.BEKIJK_ALS && sessionStorage.getItem(TEST_EXPORT);
      if (test) return JSON.parse(test);
      const r = await fetch(CONFIG.CLUB_EXPORT, {cache: 'no-store'});
      return r.ok ? r.json() : null;
   }, null)]);
   // sleutel waarmee het lid in de ranglijst van de export staat
   stappen.push(['lidSleutel', () => probeer(() => lidSleutel(lid.GUID), null)]);

   const result = {lid, rollen: bekijkLidId ? {} : (userInfo.Userinfo ?? {})};
   let klaar = 0;
   await Promise.all(stappen.map(async ([naam, fn]) => {
      result[naam] = await fn();
      voortgang(15 + Math.round(85 * ++klaar / stappen.length));
   }));
   return result;
}

// Bekijkmodus: mag de ingelogde gebruiker de Wrapped van anderen zien, en welke clubleden zijn er
export async function bekijkMogelijk() {
   const info = await get('Login/GetUserInfo');
   const u = info.Userinfo ?? {};
   return u.isBeheerder || u.isCIMT || u.isInstructeur ? {naam: info.LidData?.NAAM} : null;
}

export async function clubleden() {
   const leden = dataset(await get('Leden/GetObjects', {CLUBLEDEN: true}));
   return leden.map(l => ({GUID: l.GUID, NAAM: l.NAAM})).filter(l => l.NAAM).sort((a, b) => a.NAAM.localeCompare(b.NAAM));
}

// Testmodus: maak de club-export met de rechten van de ingelogde beheerder en bewaar hem voor deze sessie
const TEST_EXPORT = 'gezc-wrapped-club-export';
export async function maakExport(voortgang) {
   const resultaat = await maakClubExport({get, jaar: CONFIG.JAAR, voortgang});
   const tekst = JSON.stringify(resultaat);
   // de lokale server (serve.mjs) bewaart hem als wrapped.club.json, voor alle tabbladen en leden.
   // Lukt dat niet, dan geldt hij alleen voor deze browsersessie
   let opgeslagen = false;
   try {
      const r = await fetch(CONFIG.CLUB_EXPORT, {method: 'PUT', headers: {'Content-Type': 'application/json'}, body: tekst});
      opgeslagen = r.ok;
   } catch { /* alleen in deze sessie */ }
   if (opgeslagen) sessionStorage.removeItem(TEST_EXPORT);
   else sessionStorage.setItem(TEST_EXPORT, tekst);
   return {resultaat, tekst, opgeslagen};
}
export async function exportStatus() {
   if (sessionStorage.getItem(TEST_EXPORT)) return 'sessie';
   try {
      const r = await fetch(CONFIG.CLUB_EXPORT, {cache: 'no-store'});
      if (!r.ok) return null;
      return (await r.json()).gemaakt ?? 'onbekend';
   } catch {
      return null;
   }
}
