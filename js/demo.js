// Verzonnen gegevens om de Wrapped te testen zonder in te loggen: open de pagina met ?demo (of ?demo=weinig,
// ?demo=nieuw, ?demo=leeg voor andere scenario's). Alle namen zijn fictief.
import {CONFIG} from './config.js';

function rng(seed) {
   return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

const MAATJES = [[101, 'Sanne de Vries'], [102, 'Jeroen Bakker'], [103, 'Fatima El Amrani'], [104, 'Pieter Smit'],
   [105, 'Lotte Jansen'], [106, 'Bram Visser']];
const KISTEN = [['PH-1592 (E7)', 'ASK-21'], ['PH-1471 (E5)', 'ASK-21'], ['PH-1588 (E3)', 'Discus CS'],
   ['PH-1200 (E9)', 'LS-4'], ['PH-1650 (E1)', 'Duo Discus']];

function maakVluchten(jaar, aantal, r, opties = {}) {
   const vluchten = [];
   const mij = 1;
   for (let i = 0; i < aantal; i++) {
      // meer vliegen in het voorjaar en de zomer
      const maand = Math.min(11, Math.floor(Math.pow(r(), 0.8) * 9) + 2);
      const dagInMaand = 1 + Math.floor(r() * 27);
      let veld = 'Terlet';
      if (opties.kamp && maand === 6 && dagInMaand > 10 && dagInMaand < 25) veld = 'Hodkovice';
      if (r() < 0.04) veld = 'Elders ...';
      const [kist, type] = KISTEN[Math.floor(Math.pow(r(), 1.6) * KISTEN.length)];
      const tweezitter = type === 'ASK-21' || type === 'Duo Discus';
      const lier = veld === 'Terlet' && r() < 0.8;
      const duur = lier ? Math.floor(4 + Math.pow(r(), 3) * 120) : Math.floor(20 + Math.pow(r(), 2) * (veld === 'Hodkovice' ? 330 : 200));
      const start = 9 * 60 + 30 + Math.floor(r() * 7 * 60);
      const [maatjeId, maatjeNaam] = MAATJES[Math.floor(Math.pow(r(), 2) * MAATJES.length)];
      const achterin = tweezitter && r() < (opties.achterin ?? 0.25);
      const solo = !tweezitter || r() < 0.35;
      const pad = (n) => String(n).padStart(2, '0');
      vluchten.push({
         ID: i, DATUM: `${jaar}-${pad(maand + 1)}-${pad(dagInMaand)}`, REG_CALL: kist, VLIEGTUIGTYPE: type,
         STARTTIJD: `${pad(Math.floor(start / 60))}:${pad(start % 60)}`,
         LANDINGSTIJD: `${pad(Math.floor((start + duur) / 60))}:${pad((start + duur) % 60)}`,
         DUUR: `${pad(Math.floor(duur / 60))}:${pad(duur % 60)}`,
         VLIEGER_ID: achterin ? maatjeId : mij, VLIEGERNAAM: achterin ? maatjeNaam : 'Demo Vlieger',
         INZITTENDE_ID: achterin ? mij : (solo ? null : maatjeId),
         INZITTENDENAAM: achterin ? 'Demo Vlieger' : (solo ? null : maatjeNaam),
         STARTMETHODE: lier ? 'Lierstart' : 'Slepen', VELD: veld, PAX: false,
         INSTRUCTIEVLUCHT: !solo && !achterin && r() < 0.5, CHECKSTART: false,
      });
   }
   return vluchten.sort((a, b) => b.DATUM.localeCompare(a.DATUM));
}

export function demoGegevens(scenario) {
   const r = rng(42);
   const J = CONFIG.JAAR;
   const lid = {ID: 1, NAAM: 'Demo Vlieger', VOORNAAM: 'Demo', STATUSTYPE_ID: CONFIG.STATUS.SOLIST};
   const aantallen = {weinig: [24, 61], nieuw: [38, 0], leeg: [0, 12]}[scenario] ?? [143, 97];

   const vluchten = maakVluchten(J, aantallen[0], r, {kamp: !scenario || scenario === 'nieuw'});
   if (!scenario) {
      // avondvliegen (woensdag- en vrijdagavond) en het NK in mei
      const extra = (DATUM, STARTTIJD, duur, VELD, STARTMETHODE, REG_CALL = 'PH-1588 (E3)', VLIEGTUIGTYPE = 'Discus CS') => {
         const [h, m] = STARTTIJD.split(':').map(Number);
         const eind = h * 60 + m + duur;
         const pad = (n) => String(n).padStart(2, '0');
         vluchten.push({DATUM, STARTTIJD, LANDINGSTIJD: `${pad(Math.floor(eind / 60))}:${pad(eind % 60)}`,
            DUUR: `${pad(Math.floor(duur / 60))}:${pad(duur % 60)}`, REG_CALL, VLIEGTUIGTYPE, VLIEGER_ID: 1,
            VLIEGERNAAM: 'Demo Vlieger', INZITTENDE_ID: null, INZITTENDENAAM: null, STARTMETHODE, VELD, PAX: false,
            INSTRUCTIEVLUCHT: false, CHECKSTART: false});
      };
      [['06-10', '18:05', 34], ['06-10', '19:20', 41], ['06-19', '19:02', 55], ['07-01', '18:40', 28], ['07-01', '19:35', 47]]
         .forEach(([d, t, duur]) => extra(`${J}-${d}`, t, duur, 'Terlet', 'Lierstart'));
      [['06-26', '18:12', 62], ['06-26', '20:01', 49]].forEach(([d, t, duur]) => extra(`${J}-${d}`, t, duur, 'Avondvliegen 2026', 'Lierstart'));
      [['05-11', 187], ['05-13', 214], ['05-16', 166], ['05-20', 241]]
         .forEach(([d, duur]) => extra(`${J}-${d}`, '12:10', duur, 'NK', 'Slepen'));
      vluchten.sort((a, b) => b.DATUM.localeCompare(a.DATUM));
   }

   // clubtotalen per vliegdag (normaal uit wrapped.club.json): alle eigen vliegdagen plus andere dagen
   const clubDagen = new Map();
   vluchten.forEach(v => clubDagen.has(v.DATUM) || clubDagen.set(v.DATUM, 25 + Math.floor(r() * 50)));
   for (let i = 0; i < 60; i++) {
      const d = `${J}-${String(3 + Math.floor(r() * 8)).padStart(2, '0')}-${String(1 + Math.floor(r() * 28)).padStart(2, '0')}`;
      if (!clubDagen.has(d)) clubDagen.set(d, 10 + Math.floor(r() * 70));
   }
   clubDagen.set(`${J}-07-25`, 128);                          // de drukste clubdag
   const vluchtenVorigJaar = maakVluchten(CONFIG.VORIG_JAAR, aantallen[1], r);
   const progressie = [
      ['EVO oefening 24: De eerste solovlucht', 'Elementaire vliegopleiding', '04-12'],
      ['Overlandcircuit', 'Voortgezette vliegopleiding 1', '06-02'],
      ['Overland veldkeuze', 'Overlandvliegen', '07-21'],
      ['Sleepstart met zijwind', 'Elementaire vliegopleiding', '03-30'],
      ['Lierstart met zijwind', 'Elementaire vliegopleiding', '03-15'],
   ].map(([COMPETENTIE, LEERFASE, d], i) => ({ID: i, COMPETENTIE, LEERFASE, INGEVOERD: `${J}-${d}T10:00:00`}));

   return {
      lid,
      rollen: {},
      vluchten,
      vluchtenVorigJaar,
      club: {
         vliegdagen: [...clubDagen].map(([DATUM, STARTS]) => ({DATUM, STARTS})),
         // de demo-vlieger staat 7e op starts en 3e op vliegtijd
         ranglijst: !scenario ? {top: 25, vliegers: 214,
            starts: {nummer1: 268, top: [{lid: 'demo', plek: 7, waarde: vluchten.length}]},
            vliegtijd: {nummer1: 21480, top: [{lid: 'demo', plek: 3, waarde: vluchten.reduce((t, v) => t + Number(v.DUUR.substring(0, 2)) * 60 + Number(v.DUUR.substring(3, 5)), 0)}]},
         } : undefined,
      },
      lidSleutel: 'demo',
      vluchtenEerder: [],
      progressie: scenario === 'leeg' ? [] : progressie,
      aanmeldingen: Array.from({length: scenario === 'leeg' ? 3 : 52}, (_, i) => ({DATUM: `${J}-${String(1 + i % 12).padStart(2, '0')}-${String(1 + i % 28).padStart(2, '0')}`})),
      winterwerk: [{DATUM: `${J}-01-10`, AANVANG: '09:00', EINDE: '13:00'}, {DATUM: `${J}-01-24`, AANVANG: '09:30', EINDE: '12:30'},
         {DATUM: `${J}-02-07`, AANVANG: '10:00', EINDE: '16:00'}, {DATUM: `${J}-11-14`, AANVANG: '09:00', EINDE: '15:30'}],
      diensten: [['03-14', 'Ochtend Lierist'], ['04-11', 'Middag Lierist'], ['05-02', 'Ochtend Startleider'],
         ['06-07', 'Ochtend Hulplierist'], ['07-04', 'Middag Startleider'], ['08-15', 'Ochtend Lierist'],
         ['09-12', 'Middag Hulplierist'], ['10-03', 'Ochtend Startleider'], ['10-17', 'Ochtend Lierist'],
         ['11-07', 'Middag Lierist'], ['12-30', 'Ochtend Lierist']]
         .map(([d, TYPE_DIENST]) => ({DATUM: `${J}-${d}`, TYPE_DIENST, AFWEZIG: false})),
      journaal: [{}, {}],
   };
}
