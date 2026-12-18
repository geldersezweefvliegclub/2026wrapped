// De club-export (wrapped.club.json): clubtotalen die een gewoon lid niet zelf mag opvragen.
//  - vliegdagen: per dag het aantal starts en de vliegtijd van de hele club (drukste clubdag, starts op dienstdagen)
//  - ranglijst: de top 25 van de clubleden op starts en op vliegtijd, plus de getallen van nummer 1
// Er staan geen namen in. Een lid in de top 25 staat erin als hash van zijn GUID, zodat alleen het lid zelf
// (dat zijn eigen GUID kent) zichzelf herkent.
//
// Wordt gebruikt door de testmodus in de browser (app.js) en door export-club.mjs. Beide geven een get-functie
// mee die met de rechten van een beheerder of systeem account de Helios.js api aanroept, en een sha256-functie.

export const TOP = 25;

// sha256 als hex. In de browser via crypto.subtle (alleen op https of localhost), in Node via node:crypto
export async function sha256(tekst) {
   const data = new TextEncoder().encode(tekst);
   const hash = await globalThis.crypto.subtle.digest('SHA-256', data);
   return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('');
}

// de sleutel waarmee een lid in de ranglijst staat (kort is genoeg: het gaat om ~300 leden)
export async function lidSleutel(guid) {
   return (await sha256(`gezc-wrapped:${String(guid).toLowerCase()}`)).substring(0, 16);
}

const dataset = (r) => Array.isArray(r) ? r : (r?.dataset ?? []);

function duurMinuten(v) {
   const m = String(v.DUUR ?? '').match(/^(\d+):(\d{2})/);
   return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
}

// plek met gedeelde plaatsen: 100, 90, 90, 80 -> 1, 2, 2, 4
function rangschik(lijst, waarde) {
   const gesorteerd = [...lijst].filter(x => waarde(x) > 0).sort((a, b) => waarde(b) - waarde(a));
   let plek = 0;
   return gesorteerd.map((x, i) => {
      if (i === 0 || waarde(x) !== waarde(gesorteerd[i - 1])) plek = i + 1;
      return {...x, plek};
   });
}

export async function maakClubExport({get, jaar, voortgang = () => {}}) {
   const leden = dataset(await get('Leden/GetObjects', {CLUBLEDEN: true}));
   voortgang(20);
   const vluchten = dataset(await get('Startlijst/GetObjects', {BEGIN_DATUM: `${jaar}-01-01`, EIND_DATUM: `${jaar}-12-31`, MAX: 100000}))
      .filter(v => v.STARTTIJD && !v.VERWIJDERD);
   voortgang(70);

   // per vliegdag
   const perDag = new Map();
   for (const v of vluchten) {
      const d = String(v.DATUM).substring(0, 10);
      const dag = perDag.get(d) ?? {DATUM: d, STARTS: 0, MINUTEN: 0};
      dag.STARTS++;
      dag.MINUTEN += duurMinuten(v);
      perDag.set(d, dag);
   }

   // per clublid: net als het logboek telt een vlucht mee als vlieger en als inzittende
   const clubleden = new Map(leden.map(l => [l.ID, {guid: l.GUID, starts: 0, minuten: 0}]));
   for (const v of vluchten) {
      for (const id of new Set([v.VLIEGER_ID, v.INZITTENDE_ID])) {
         const lid = clubleden.get(id);
         if (!lid) continue;
         lid.starts++;
         lid.minuten += duurMinuten(v);
      }
   }
   const actief = [...clubleden.values()].filter(l => l.starts > 0);

   const top = async (waarde) => {
      const lijst = rangschik(actief, waarde).filter(x => x.plek <= TOP);
      return {
         nummer1: lijst.length ? waarde(lijst[0]) : 0,
         top: await Promise.all(lijst.map(async x => ({lid: await lidSleutel(x.guid), plek: x.plek, waarde: waarde(x)}))),
      };
   };
   const ranglijst = {
      top: TOP,
      vliegers: actief.length,              // aantal clubleden dat dit jaar vloog
      starts: await top(x => x.starts),
      vliegtijd: await top(x => x.minuten), // in minuten
   };
   voortgang(100);

   return {
      jaar,
      gemaakt: new Date().toISOString(),
      vliegdagen: [...perDag.values()].sort((a, b) => a.DATUM.localeCompare(b.DATUM)),
      ranglijst,
   };
}
