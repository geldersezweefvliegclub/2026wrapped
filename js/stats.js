// Rekent de ruwe Helios gegevens om naar de hoogtepunten van het jaar
import {CONFIG} from './config.js';

const MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september',
   'oktober', 'november', 'december'];

// "HH:MM", "HH:MM:SS" of een ISO datum (tijd-kolommen komen als 1970-01-01THH:MM:00.000Z) -> minuten sinds middernacht
export function tijdNaarMinuten(t) {
   if (!t) return null;
   const s = String(t);
   const hhmm = s.includes('T') ? s.substring(11, 16) : s.substring(0, 5);
   const [h, m] = hhmm.split(':').map(Number);
   return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null;
}

export function duurNaarMinuten(d) {
   if (!d) return 0;
   const [h, m] = String(d).split(':').map(Number);
   return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : 0;
}

export function minutenAlsTijd(min) {
   return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
}

export function datumTekst(d) {
   const dt = new Date(String(d).substring(0, 10) + 'T12:00:00');
   return `${dt.getDate()} ${MAANDEN[dt.getMonth()]}`;
}

const dag = (v) => String(v.DATUM).substring(0, 10);
const maand = (v) => Number(dag(v).substring(5, 7)) - 1;

function vluchtMinuten(v) {
   const duur = duurNaarMinuten(v.DUUR);
   if (duur) return duur;
   const s = tijdNaarMinuten(v.STARTTIJD), l = tijdNaarMinuten(v.LANDINGSTIJD);
   return s !== null && l !== null && l > s ? l - s : 0;
}

function telOp(items, sleutel) {
   const m = new Map();
   items.forEach(i => {
      const k = sleutel(i);
      if (k !== null && k !== undefined && k !== '') m.set(k, (m.get(k) ?? 0) + 1);
   });
   return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

function voornaam(naam) {
   return (naam ?? '').trim().split(/\s+/)[0] ?? '';
}

function jaarTotalen(vluchten) {
   const minuten = vluchten.reduce((t, v) => t + vluchtMinuten(v), 0);
   return {starts: vluchten.length, minuten, dagen: new Set(vluchten.map(dag)).size};
}

// Zusterclubs en andere accounts heten in Helios "-EZZC Zaanse", soms met de echte naam erachter:
// "-EZZC Zaanse(Julius de Haan)". Geef de naam van de persoon, of null als het geen persoon is.
export function persoonNaam(naam) {
   if (!naam) return null;
   naam = String(naam).trim();
   if (!naam.startsWith('-')) return naam;
   const binnen = naam.match(/\(([^)]+)\)\s*$/)?.[1]?.trim();
   return binnen || null;
}

export function berekenStatistieken(data) {
   const {lid} = data;
   const mijnId = lid.ID;
   const vluchten = (data.vluchten ?? []).filter(v => String(v.DATUM).startsWith(String(CONFIG.JAAR)));
   const vorig = (data.vluchtenVorigJaar ?? []);
   const s = {
      voornaam: lid.VOORNAAM || voornaam(lid.NAAM) || 'vlieger',
      naam: lid.NAAM,
      avatar: lid.AVATAR,
      jaar: CONFIG.JAAR,
      vorigJaar: CONFIG.VORIG_JAAR,
   };

   // --- totalen ---
   Object.assign(s, jaarTotalen(vluchten));
   s.vorig = jaarTotalen(vorig);
   s.uren = Math.floor(s.minuten / 60);
   s.restMinuten = s.minuten % 60;

   // --- langste vlucht ---
   const metDuur = vluchten.map(v => ({v, min: vluchtMinuten(v)})).filter(x => x.min > 0);
   if (metDuur.length) {
      const l = metDuur.reduce((a, b) => b.min > a.min ? b : a);
      s.langste = {
         minuten: l.min, datum: datumTekst(l.v.DATUM), kist: l.v.REG_CALL, type: l.v.VLIEGTUIGTYPE,
         veld: CONFIG.ELDERS.test(l.v.VELD ?? '') ? null : l.v.VELD, ver: CONFIG.ELDERS.test(l.v.VELD ?? ''),
         maatje: persoonNaam(l.v.VLIEGER_ID === mijnId ? l.v.INZITTENDENAAM : l.v.VLIEGERNAAM),
      };
   }

   // --- per maand en beste dag ---
   s.perMaand = Array.from({length: 12}, () => ({starts: 0, minuten: 0}));
   vluchten.forEach(v => {
      const m = s.perMaand[maand(v)];
      m.starts++;
      m.minuten += vluchtMinuten(v);
   });
   if (s.starts) {
      const best = s.perMaand.reduce((bi, m, i, arr) =>
         (m.minuten > arr[bi].minuten || (m.minuten === arr[bi].minuten && m.starts > arr[bi].starts)) ? i : bi, 0);
      s.besteMaand = {naam: MAANDEN[best], ...s.perMaand[best]};

      const perDag = new Map();
      vluchten.forEach(v => {
         const d = perDag.get(dag(v)) ?? {datum: v.DATUM, starts: 0, minuten: 0};
         d.starts++;
         d.minuten += vluchtMinuten(v);
         perDag.set(dag(v), d);
      });
      const bd = [...perDag.values()].reduce((a, b) => (b.minuten > a.minuten || (b.minuten === a.minuten && b.starts > a.starts)) ? b : a);
      s.besteDag = {...bd, datumTekst: datumTekst(bd.datum)};
      const md = [...perDag.values()].reduce((a, b) => (b.starts > a.starts || (b.starts === a.starts && b.minuten > a.minuten)) ? b : a);
      s.meesteStartsDag = {...md, datumTekst: datumTekst(md.datum)};
   }

   // --- op reis: elders, buitenland en het kamp ---
   // avondvliegen (op Terlet) en wedstrijden hebben een eigen kaart, die tellen hier niet als reis
   const isAvondVeld = (v) => CONFIG.AVOND_VELD.test(v.VELD ?? '');
   const isWedstrijd = (v) => CONFIG.WEDSTRIJD.test(v.VELD ?? '');
   const elders = vluchten.filter(v => v.VELD && !CONFIG.THUISVELD.test(v.VELD) && !isAvondVeld(v) && !isWedstrijd(v));
   s.elders = elders.length;
   s.eldersZonderKamp = elders.filter(v => !CONFIG.KAMP.test(v.VELD)).length;
   s.buitenland = elders.filter(v => CONFIG.BUITENLAND.test(v.VELD));
   s.buitenlandVelden = telOp(s.buitenland, v => v.VELD).map(([veld, n]) => ({veld, n}));
   const kamp = vluchten.filter(v => v.VELD && CONFIG.KAMP.test(v.VELD));
   s.kamp = kamp.length ? {...jaarTotalen(kamp)} : null;
   if (s.kamp) {
      const l = kamp.map(vluchtMinuten).reduce((a, b) => Math.max(a, b), 0);
      s.kamp.langste = l;
   }
   s.velden = telOp(vluchten.filter(v => v.VELD && !isAvondVeld(v) && !isWedstrijd(v)), v => v.VELD).map(([veld, n]) => ({veld, n}));

   // --- avondvliegen: het veld "Avondvliegen", of doordeweeks op Terlet gestart na AVOND_VANAF ---
   const avondVanaf = tijdNaarMinuten(CONFIG.AVOND_VANAF);
   const avond = vluchten.filter(v => {
      if (isAvondVeld(v)) return true;
      const weekdag = new Date(dag(v) + 'T12:00:00').getDay();          // 0 = zondag, 6 = zaterdag
      const start = tijdNaarMinuten(v.STARTTIJD);
      return weekdag >= 1 && weekdag <= 5 && start !== null && start >= avondVanaf
         && (!v.VELD || CONFIG.THUISVELD.test(v.VELD));
   });
   if (avond.length) {
      s.avond = jaarTotalen(avond);
      const landingen = avond.map(v => tijdNaarMinuten(v.LANDINGSTIJD)).filter(t => t !== null);
      if (landingen.length) s.avond.laatsteLanding = minutenAlsTijd(Math.max(...landingen));
      s.avond.langste = avond.map(vluchtMinuten).reduce((a, b) => Math.max(a, b), 0);
   }

   // --- wedstrijden ---
   const wedstrijd = vluchten.filter(isWedstrijd);
   if (wedstrijd.length) {
      s.wedstrijd = {
         ...jaarTotalen(wedstrijd),
         namen: telOp(wedstrijd, v => v.VELD).map(([naam, n]) => ({naam, n})),
         langste: wedstrijd.map(vluchtMinuten).reduce((a, b) => Math.max(a, b), 0),
      };
   }

   // --- drukste clubdag (export met clubtotalen per dag) en of je erbij was ---
   const clubDagen = (data.club?.vliegdagen ?? []).filter(d => String(d.DATUM).startsWith(String(CONFIG.JAAR)) && d.STARTS > 0);
   if (clubDagen.length) {
      const mijnStarts = new Map();
      vluchten.forEach(v => mijnStarts.set(dag(v), (mijnStarts.get(dag(v)) ?? 0) + 1));
      const drukst = clubDagen.reduce((a, b) => b.STARTS > a.STARTS ? b : a);
      const d = String(drukst.DATUM).substring(0, 10);
      s.druksteClubdag = {datumTekst: datumTekst(d), starts: drukst.STARTS, mijnStarts: mijnStarts.get(d) ?? 0};
      // de drukste clubdag waarop jij zelf vloog (als dat een andere dag is)
      const metMij = clubDagen.filter(c => mijnStarts.has(String(c.DATUM).substring(0, 10)));
      if (metMij.length) {
         const m = metMij.reduce((a, b) => b.STARTS > a.STARTS ? b : a);
         const md = String(m.DATUM).substring(0, 10);
         if (md !== d) s.druksteDagMetMij = {datumTekst: datumTekst(md), starts: m.STARTS, mijnStarts: mijnStarts.get(md)};
      }
      s.clubStarts = clubDagen.reduce((t, c) => t + c.STARTS, 0);
   }

   // --- top 25 van de club (ranglijst uit de club-export) ---
   const rl = data.club?.ranglijst;
   if (rl && data.lidSleutel) {
      const zoek = (lijst) => lijst?.top?.find(x => x.lid === data.lidSleutel) ?? null;
      const starts = zoek(rl.starts), vliegtijd = zoek(rl.vliegtijd);
      if (starts || vliegtijd) {
         s.top = {
            grens: rl.top, vliegers: rl.vliegers,
            starts: starts && {...starts, nummer1: rl.starts.nummer1},
            vliegtijd: vliegtijd && {...vliegtijd, nummer1: rl.vliegtijd.nummer1},
         };
      }
   }

   // --- favoriete kist ---
   const perKist = new Map();
   vluchten.forEach(v => {
      if (!v.REG_CALL) return;
      const k = perKist.get(v.REG_CALL) ?? {kist: v.REG_CALL, type: v.VLIEGTUIGTYPE, starts: 0, minuten: 0};
      k.starts++;
      k.minuten += vluchtMinuten(v);
      perKist.set(v.REG_CALL, k);
   });
   s.kisten = [...perKist.values()].sort((a, b) => b.minuten - a.minuten || b.starts - a.starts);
   s.typen = new Set(vluchten.map(v => v.VLIEGTUIGTYPE).filter(Boolean)).size;

   // --- vliegmaatjes (alleen clubleden, geen passagiers) ---
   const maatjes = new Map();
   vluchten.forEach(v => {
      const ikVoorin = v.VLIEGER_ID === mijnId;
      const anderId = ikVoorin ? v.INZITTENDE_ID : v.VLIEGER_ID;
      const ruweNaam = ikVoorin ? v.INZITTENDENAAM : v.VLIEGERNAAM;
      const anderNaam = persoonNaam(ruweNaam);
      if (!anderId || !anderNaam || anderId === mijnId || v.PAX) return;
      // gasten van een zusterclub delen één account: tel ze per naam
      const sleutel = String(ruweNaam).trim().startsWith('-') ? `naam:${anderNaam}` : anderId;
      const m = maatjes.get(sleutel) ?? {naam: anderNaam, starts: 0, minuten: 0};
      m.starts++;
      m.minuten += vluchtMinuten(v);
      maatjes.set(sleutel, m);
   });
   s.maatjes = [...maatjes.values()].sort((a, b) => b.starts - a.starts || b.minuten - a.minuten);
   s.passagiers = vluchten.filter(v => v.PAX).length;

   // --- voorin of achterin ---
   s.voorin = vluchten.filter(v => v.VLIEGER_ID === mijnId).length;
   s.achterin = vluchten.filter(v => v.INZITTENDE_ID === mijnId).length;
   s.solo = vluchten.filter(v => v.VLIEGER_ID === mijnId && !v.INZITTENDE_ID && !v.INZITTENDENAAM && !v.INSTRUCTIEVLUCHT).length;
   s.instructie = vluchten.filter(v => v.INSTRUCTIEVLUCHT).length;

   // --- lier of sleep ---
   s.lier = vluchten.filter(v => /lier/i.test(v.STARTMETHODE ?? '')).length;
   s.sleep = vluchten.filter(v => /sleep|slepen/i.test(v.STARTMETHODE ?? '')).length;
   s.zelfstart = vluchten.filter(v => /zelf|tmg/i.test(v.STARTMETHODE ?? '')).length;

   // --- vroege vogel en nachtuil ---
   const starts = vluchten.map(v => ({v, t: tijdNaarMinuten(v.STARTTIJD)})).filter(x => x.t !== null);
   const landingen = vluchten.map(v => ({v, t: tijdNaarMinuten(v.LANDINGSTIJD)})).filter(x => x.t !== null);
   if (starts.length) {
      const vroeg = starts.reduce((a, b) => b.t < a.t ? b : a);
      s.vroegsteStart = {tijd: minutenAlsTijd(vroeg.t), datum: datumTekst(vroeg.v.DATUM)};
   }
   if (landingen.length) {
      const laat = landingen.reduce((a, b) => b.t > a.t ? b : a);
      s.laatsteLanding = {tijd: minutenAlsTijd(laat.t), datum: datumTekst(laat.v.DATUM)};
   }

   // --- progressie en mijlpalen ---
   const prog = (data.progressie ?? []).filter(p => String(p.INGEVOERD ?? '').startsWith(String(CONFIG.JAAR)));
   s.competenties = prog.length;
   s.competentieLijst = prog
      .sort((a, b) => String(b.INGEVOERD).localeCompare(String(a.INGEVOERD)))
      .map(p => p.COMPETENTIE).filter(Boolean);
   s.leerfasen = telOp(prog, p => p.LEERFASE).map(([fase, n]) => ({fase, n}));
   s.status = lid.STATUSTYPE_ID;

   const soloComp = prog.find(p => CONFIG.COMPETENTIE_SOLO.test(p.COMPETENTIE ?? ''));
   const brevetComp = prog.find(p => CONFIG.COMPETENTIE_BREVET.test(p.COMPETENTIE ?? ''));
   const eerdereSolo = [...(data.vluchtenEerder ?? []), ...vorig]
      .some(v => v.VLIEGER_ID === mijnId && !v.INZITTENDE_ID && !v.INZITTENDENAAM && !v.INSTRUCTIEVLUCHT);
   const eersteSoloVlucht = [...vluchten].reverse()
      .find(v => v.VLIEGER_ID === mijnId && !v.INZITTENDE_ID && !v.INZITTENDENAAM && !v.INSTRUCTIEVLUCHT);
   // eerste solo: de competentie is dit jaar afgetekend, of dit jaar voor het eerst alleen gevlogen na instructie
   if (soloComp) s.eersteSolo = datumTekst(soloComp.INGEVOERD);
   else if (eersteSoloVlucht && !eerdereSolo) {
      // een terugkerende vlieger na een pauze is geen leerling: vóór de eerste solo moet er flink les zijn geweest
      const lesVooraf = [...vluchten, ...vorig, ...(data.vluchtenEerder ?? [])]
         .filter(v => v.INSTRUCTIEVLUCHT && dag(v) <= dag(eersteSoloVlucht)).length;
      if (lesVooraf >= 5) s.eersteSolo = datumTekst(eersteSoloVlucht.DATUM);
   }
   if (brevetComp) s.brevet = datumTekst(brevetComp.INGEVOERD);

   // --- clubheld ---
   s.aanmeldingen = data.aanmeldingen ? new Set(data.aanmeldingen.map(dag)).size : null;
   if (data.winterwerk) {
      s.winterwerkKeren = data.winterwerk.length;
      s.winterwerkDagen = new Set(data.winterwerk.map(w => String(w.DATUM ?? '').substring(0, 10))).size;
      s.winterwerkMinuten = data.winterwerk.reduce((t, w) => {
         const a = tijdNaarMinuten(w.AANVANG), e = tijdNaarMinuten(w.EINDE);
         return t + (a !== null && e !== null && e > a ? e - a : 0);
      }, 0);
   }
   // diensten: alleen die al geweest zijn (het rooster loopt door tot het eind van het jaar) en waar het lid niet afwezig was
   const vandaag = new Date().toISOString().substring(0, 10);
   const gedaan = (data.diensten ?? []).filter(d => !d.AFWEZIG && String(d.DATUM).substring(0, 10) <= vandaag);
   s.diensten = data.diensten ? gedaan.length : null;
   s.dienstSoorten = telOp(gedaan, d => d.TYPE_DIENST).map(([soort, n]) => ({soort, n}));
   s.dienstRollen = CONFIG.DIENST_ROLLEN
      .map(r => ({...r, n: gedaan.filter(d => r.patroon.test(d.TYPE_DIENST ?? '')).length}))
      .filter(r => r.n > 0);
   const overig = gedaan.length - s.dienstRollen.reduce((t, r) => t + r.n, 0);
   if (overig > 0) s.dienstRollen.push({rol: 'Overige', emoji: '🦺', n: overig});
   s.dienstDagen = new Set(gedaan.map(d => String(d.DATUM).substring(0, 10))).size;
   // hoeveel starts de club maakte op de dagen dat jij dienst had (uit de club-export, als die er is)
   const clubPerDag = new Map((data.club?.vliegdagen ?? []).map(d => [String(d.DATUM).substring(0, 10), d.STARTS]));
   if (clubPerDag.size && gedaan.length) {
      s.dienstClubStarts = [...new Set(gedaan.map(d => String(d.DATUM).substring(0, 10)))]
         .reduce((t, d) => t + (clubPerDag.get(d) ?? 0), 0);
   }
   s.journaal = data.journaal ? data.journaal.length : null;

   // --- vergelijking met vorig jaar ---
   if (s.vorig.starts > 0) {
      s.groeiStarts = Math.round(100 * (s.starts - s.vorig.starts) / s.vorig.starts);
      s.groeiMinuten = s.vorig.minuten ? Math.round(100 * (s.minuten - s.vorig.minuten) / s.vorig.minuten) : null;
   }

   s.persona = kiesPersona(s);
   return s;
}

// Het vliegerstype van het jaar: altijd positief
function kiesPersona(s) {
   const kandidaten = [];
   if (s.brevet) kandidaten.push([100, 'De Brevethouder', '🎓', 'Je haalde je brevet. Vanaf nu ben je officieel een vrije vogel!']);
   if (s.eersteSolo) kandidaten.push([90, 'De Soloist', '🦅', 'Je ging voor het eerst helemaal alleen de lucht in. Dat vergeet je nooit meer.']);
   if (s.kamp) kandidaten.push([60 + s.kamp.starts, 'De Wereldreiziger', '🌍', 'Terlet was je niet groot genoeg. Je zocht de thermiek tot in Tsjechië!']);
   const besteplek = Math.min(s.top?.starts?.plek ?? 99, s.top?.vliegtijd?.plek ?? 99);
   if (besteplek <= 3) kandidaten.push([95, 'De Topvlieger', '🏅', 'Bij de beste drie van de hele club. Daar mag je best trots op zijn!']);
   if (s.wedstrijd) kandidaten.push([75 + s.wedstrijd.dagen, 'De Wedstrijdvlieger', '🏁', 'Snelheid, taken en tactiek: jij zocht de strijd in de lucht op. Respect!']);
   if (s.avond && s.avond.starts >= 10) kandidaten.push([52, 'De Avondvlieger', '🌅', 'Na het werk nog even de lucht in? Jij weet hoe je een doordeweekse dag mooi maakt.']);
   if (s.minuten >= 50 * 60) kandidaten.push([70, 'De Thermiekjager', '☀️', 'Waar een bel stijgt, ben jij in de buurt. Uren en uren in de lucht.']);
   if (s.competenties >= 10) kandidaten.push([65, 'De Leergierige', '📚', 'Vinkje na vinkje: wat een progressie maakte jij dit jaar!']);
   if (s.achterin > s.voorin && s.achterin >= 10) kandidaten.push([55, 'De Achterbank-legende', '🛋️', 'Vanaf de achterbank zie je alles: het uitzicht, de landing én de leerling.']);
   if ((s.diensten ?? 0) + (s.winterwerkKeren ?? 0) >= 8) kandidaten.push([50, 'De Clubheld', '🦸', 'Zonder jou geen startlijst, geen lier en geen glimmende kisten. Dank je wel!']);
   if (s.lier >= 30 && s.lier > s.sleep * 3) kandidaten.push([45, 'De Lierkampioen', '⚡', 'Van 0 naar 100 in twee seconden. Jij houdt van de kabel!']);
   if (s.starts >= 1) kandidaten.push([10, 'De Luchtgenieter', '🪂', 'Elke vlucht een feestje. Jij weet wat genieten is!']);
   kandidaten.push([0, 'De Grondtroef', '🌱', 'Je was erbij voor de club. 2027 wordt jouw jaar in de lucht!']);
   const [, titel, emoji, tekst] = kandidaten.sort((a, b) => b[0] - a[0])[0];
   return {titel, emoji, tekst};
}
