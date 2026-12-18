// Bouwt de kaarten van de Wrapped. Elke kaart verschijnt alleen als er iets leuks over te vertellen is.
import {CONFIG} from './config.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const tel = (n, dec = 0) => `<span class="tel" data-tel="${n}" data-dec="${dec}">0</span>`;
const uurMin = (min) => min >= 60 ? `${Math.floor(min / 60)} uur${min % 60 ? ` en ${min % 60} min` : ''}` : `${min} minuten`;
const meervoud = (n, enk, mv) => `${n === 1 ? enk : mv}`;
const kies = (lijst) => lijst[Math.floor(Math.random() * lijst.length)];

export function bouwKaarten(s) {
   const k = [];
   const J = s.jaar;

   // 1. welkom
   k.push({thema: 'lucht', html: `
      <p class="kicker">GeZC Wrapped ${J}</p>
      <h1 class="groot">Hoi ${esc(s.voornaam)}! 👋</h1>
      <p class="sub">${J} zit er bijna op.<br>Tijd om terug te kijken op jouw jaar in de lucht.</p>
      <div class="zwever zweef-a">${zweefvliegtuig()}</div>`});

   if (s.starts > 0) {
      // 2. vliegdagen en starts
      k.push({thema: 'zon', html: `
         <p class="kicker">Jouw vliegjaar</p>
         <h2>Je stond op</h2>
         <div class="mega">${tel(s.dagen)}</div>
         <h2>${meervoud(s.dagen, 'vliegdag', 'vliegdagen')} klaar voor vertrek</h2>
         <p class="sub">en ging maar liefst <b>${tel(s.starts)}</b> keer de lucht in. ${s.starts >= 100 ? 'Wat een belevenis! 🚀' : s.starts >= 30 ? 'Lekker bezig! 💪' : 'Elke start telt! ✨'}</p>`});

      // 3. uren
      const keerHodkovice = s.minuten / CONFIG.REISTIJD_HODKOVICE_MIN;
      k.push({thema: 'paars', html: `
         <p class="kicker">Zwevend door ${J}</p>
         <h2>Je bracht</h2>
         <div class="mega tijd">${tel(s.uren)}<small>u</small> ${tel(s.restMinuten)}<small>m</small></div>
         <h2>in de lucht door</h2>
         <p class="sub">${keerHodkovice >= 1
            ? `Daarmee had je <b>${tel(keerHodkovice, 1)}</b> keer met de auto van Terlet naar Hodkovice kunnen rijden. Maar zweven is veel leuker. 😎`
            : `Elke minuut daarboven is er één om nooit te vergeten. ☁️`}</p>`});

      // 4. langste vlucht
      if (s.langste) k.push({thema: 'oceaan', html: `
         <p class="kicker">Jouw langste vlucht</p>
         <div class="mega klein-mega">${esc(uurMin(s.langste.minuten))}</div>
         <p class="sub">Op <b>${esc(s.langste.datum)}</b> bleef je hangen in de <b>${esc(s.langste.kist)}</b>${s.langste.veld ? ` boven <b>${esc(s.langste.veld)}</b>` : s.langste.ver ? ' ergens ver van Terlet' : ''}.${s.langste.maatje ? ` Samen met <b>${esc(s.langste.maatje)}</b>.` : ''}</p>
         <p class="sub klein">${s.langste.minuten >= 180 ? 'Een echte overland-dag. Respect! 🏆' : s.langste.minuten >= 60 ? 'Die thermiek had jij helemaal door! ☀️' : 'Elke bel is er één. Op naar meer! 🌤️'}</p>`});

      // 5. hoogtepunt: beste maand + grafiek
      if (s.besteMaand) {
         const max = Math.max(...s.perMaand.map(m => m.minuten || m.starts), 1);
         const balken = s.perMaand.map((m, i) => {
            const h = Math.max(4, Math.round(100 * (m.minuten || m.starts) / max));
            const best = m === s.perMaand.find(x => x.minuten === s.besteMaand.minuten && x.starts === s.besteMaand.starts);
            return `<div class="balk${best ? ' best' : ''}" style="--h:${h}%;--i:${i}"><span>${'JFMAMJJASOND'[i]}</span></div>`;
         }).join('');
         k.push({thema: 'roze', html: `
            <p class="kicker">Jouw hoogtepunt</p>
            <h2><b>${esc(s.besteMaand.naam)}</b> was jouw maand!</h2>
            <div class="grafiek">${balken}</div>
            <p class="sub">${s.besteMaand.starts} starts en ${esc(uurMin(s.besteMaand.minuten))} vliegen.${s.besteDag ? `<br>Je allerbeste dag: <b>${esc(s.besteDag.datumTekst)}</b> met ${esc(uurMin(s.besteDag.minuten))} in ${s.besteDag.starts} ${meervoud(s.besteDag.starts, 'start', 'starts')}.` : ''}</p>`});
      }

      // 5a. top 25 van de club op starts en/of vliegtijd
      if (s.top) {
         const t = s.top;
         const plekTekst = (p) => `${['', '🥇', '🥈', '🥉'][p] ?? ''}#${p}`;
         const beste = Math.min(t.starts?.plek ?? 99, t.vliegtijd?.plek ?? 99);
         const rij = (titel, r, waarde, nummer1) => r ? `
            <div class="rang">
               <p class="rang-titel">${titel}</p>
               <p class="rang-plek">${plekTekst(r.plek)}</p>
               <p class="rang-waarde"><b>${waarde(r.waarde)}</b>${r.plek > 1 ? `<span>nummer 1: ${waarde(nummer1)}</span>` : '<span>niemand deed meer!</span>'}</p>
            </div>` : '';
         k.push({thema: 'medaille', confetti: true, duur: 13000, html: `
            <div class="medaille" aria-hidden="true"><div class="lint"></div><div class="munt"><span>${beste <= 3 ? beste : 'TOP'}</span><small>${beste <= 3 ? '' : t.grens}</small></div></div>
            <p class="kicker">Top ${t.grens} van de club</p>
            <h2>${beste === 1 ? 'Jij bent de nummer 1 van de GeZC!' : beste <= 3 ? 'Op het podium van de GeZC!' : `Je hoort bij de top ${t.grens} van ${t.vliegers} vliegers!`}</h2>
            <div class="rangen">
               ${rij('Starts', t.starts, n => esc(String(n)), t.starts?.nummer1)}
               ${rij('Vliegtijd', t.vliegtijd, n => `${Math.round(n / 60)} uur`, t.vliegtijd?.nummer1)}
            </div>
            <p class="sub klein">${beste <= 3 ? 'Wat een jaar. Respect! 🏆' : 'Tussen de vaste gezichten van de startlijst. Knap gedaan! 💪'}</p>`});
      }

      // 5b. drukste dag: voor jezelf en voor de hele club
      if (s.meesteStartsDag && (s.meesteStartsDag.starts >= 2 || s.druksteClubdag)) {
         const c = s.druksteClubdag;
         const clubTekst = !c ? '' : c.mijnStarts > 0
            ? `<p class="sub">De drukste dag van de hele club was <b>${esc(c.datumTekst)}</b> met <b>${c.starts}</b> starts. En jij was erbij met ${c.mijnStarts} ${meervoud(c.mijnStarts, 'start', 'starts')}! 🙌</p>`
            : `<p class="sub">De drukste dag van de hele club was <b>${esc(c.datumTekst)}</b> met <b>${c.starts}</b> starts.${s.druksteDagMetMij
               ? ` Jouw drukste clubdag: <b>${esc(s.druksteDagMetMij.datumTekst)}</b>, toen gingen er ${s.druksteDagMetMij.starts} kisten de lucht in.` : ''}</p>`;
         k.push({thema: 'nacht', html: `
            <p class="kicker">Wat een drukte!</p>
            <h2>Op <b>${esc(s.meesteStartsDag.datumTekst)}</b> ging je</h2>
            <div class="mega">${tel(s.meesteStartsDag.starts)}</div>
            <h2>keer de lucht in</h2>
            <p class="sub">Jouw drukste dag van het jaar${s.meesteStartsDag.minuten ? `, goed voor ${esc(uurMin(s.meesteStartsDag.minuten))} vliegen` : ''}. ${s.meesteStartsDag.starts >= 5 ? 'Starten, landen, terugduwen, en nog een keer! 🔁' : 'Lekker bezig! ✈️'}</p>
            ${clubTekst}`});
      }

      // 6. Hodkovice
      if (s.kamp) k.push({thema: 'kamp', html: `
         <p class="kicker">Na zdraví! 🍻</p>
         <h2>Je ging mee op kamp naar</h2>
         <div class="mega klein-mega">Hodkovice</div>
         <p class="sub">Daar maakte je <b>${tel(s.kamp.starts)}</b> ${meervoud(s.kamp.starts, 'start', 'starts')} en <b>${esc(uurMin(s.kamp.minuten))}</b> boven het Tsjechische landschap.${s.kamp.langste >= 60 ? ` Langste vlucht daar: ${esc(uurMin(s.kamp.langste))}.` : ''}</p>
         <p class="sub klein">Bergen, thermiek en gezelligheid. Wat wil je nog meer? 🏔️</p>`});

      // 7. buitenland / elders (alleen als dat iets anders is dan alleen het kamp)
      const buitenlandAnders = s.buitenlandVelden.filter(v => !CONFIG.KAMP.test(v.veld));
      if (buitenlandAnders.length || s.eldersZonderKamp > 0) {
         const velden = s.velden.filter(v => !CONFIG.THUISVELD.test(v.veld)).slice(0, 4);
         k.push({thema: 'oceaan', html: `
            <p class="kicker">Op avontuur</p>
            <h2>Je vloog <b>${tel(s.elders)}</b> keer buiten Terlet</h2>
            <ul class="lijst">${velden.map(v => `<li><span>📍 ${esc(CONFIG.ELDERS.test(v.veld) ? 'Elders' : v.veld)}</span><b>${v.n}×</b></li>`).join('')}</ul>
            <p class="sub klein">De wereld is groot en de lucht is overal. 🌍</p>`});
      }

      // 7b. wedstrijden
      if (s.wedstrijd) k.push({thema: 'goud', confetti: true, html: `
         <p class="kicker">Wedstrijdvlieger 🏁</p>
         <h2>Je deed mee aan ${s.wedstrijd.namen.length === 1 ? `het <b>${esc(s.wedstrijd.namen[0].naam)}</b>` : `<b>${s.wedstrijd.namen.length}</b> wedstrijden`}!</h2>
         <div class="mega">${tel(s.wedstrijd.dagen)}</div>
         <h2>${meervoud(s.wedstrijd.dagen, 'wedstrijddag', 'wedstrijddagen')}</h2>
         <p class="sub">${s.wedstrijd.starts} ${meervoud(s.wedstrijd.starts, 'start', 'starts')} en <b>${esc(uurMin(s.wedstrijd.minuten))}</b> racen tegen de klok.${s.wedstrijd.langste >= 60 ? ` Je langste wedstrijdvlucht: ${esc(uurMin(s.wedstrijd.langste))}.` : ''}</p>
         ${s.wedstrijd.namen.length > 1 ? `<ul class="lijst">${s.wedstrijd.namen.map(w => `<li><span>🏆 ${esc(w.naam)}</span><b>${w.n}×</b></li>`).join('')}</ul>` : ''}
         <p class="sub klein">Meedoen is al winnen. En jij deed mee! 💪</p>`});

      // 7c. avondvliegen
      if (s.avond) k.push({thema: 'zonsondergang', html: `
         <p class="kicker">Avondvliegen 🌅</p>
         <h2>Als de rest op de bank zat, zat jij in de kist</h2>
         <div class="mega">${tel(s.avond.starts)}</div>
         <h2>${meervoud(s.avond.starts, 'avondvlucht', 'avondvluchten')} op ${s.avond.dagen} ${meervoud(s.avond.dagen, 'avond', 'avonden')}</h2>
         <p class="sub">${s.avond.minuten ? `Samen ${esc(uurMin(s.avond.minuten))} genieten van de avondzon. ` : ''}${s.avond.laatsteLanding ? `Je laatste landing was om <b>${esc(s.avond.laatsteLanding)}</b>. ` : ''}Gouden licht, rustige lucht. ☀️</p>`});

      // 8. favoriete kist
      if (s.kisten.length) {
         const fav = s.kisten[0];
         k.push({thema: 'groen', html: `
            <p class="kicker">Jouw favoriete kist</p>
            <div class="zwever zweef-b">${zweefvliegtuig()}</div>
            <div class="mega klein-mega">${esc(fav.kist)}</div>
            <p class="sub">${fav.type ? `De ${esc(fav.type)}. ` : ''}<b>${fav.starts}</b> ${meervoud(fav.starts, 'start', 'starts')} en <b>${esc(uurMin(fav.minuten))}</b> samen. Dat is pas een relatie! 💚</p>
            ${s.kisten.length > 1 ? `<ul class="lijst">${s.kisten.slice(1, 4).map(x => `<li><span>${esc(x.kist)}</span><b>${x.starts}×</b></li>`).join('')}</ul>` : ''}
            ${s.typen > 2 ? `<p class="sub klein">In totaal vloog je ${s.typen} verschillende types. Echte allrounder!</p>` : ''}`});
      }

      // 9. vliegmaatje
      if (s.maatjes.length) {
         const m = s.maatjes[0];
         k.push({thema: 'zon', html: `
            <p class="kicker">Jouw beste vliegmaatje</p>
            <div class="avatar-bol">${esc(initialen(m.naam))}</div>
            <div class="mega klein-mega">${esc(m.naam)}</div>
            <p class="sub">Samen <b>${m.starts}</b> keer de lucht in${m.minuten ? `, goed voor <b>${esc(uurMin(m.minuten))}</b>` : ''}. ${kies(['Een gouden duo! 🥇', 'Samen thermiek zoeken smaakt het best! 🤝', 'Dit duo is niet te stoppen! ✈️'])}</p>
            ${s.maatjes.length > 1 ? `<ul class="lijst">${s.maatjes.slice(1, 4).map(x => `<li><span>${esc(x.naam)}</span><b>${x.starts}×</b></li>`).join('')}</ul>` : ''}`});
      }

      // 10. voorin of achterin
      if (s.voorin + s.achterin > 0) {
         const pVoor = Math.round(100 * s.voorin / (s.voorin + s.achterin));
         const voorkeur = pVoor >= 50;
         k.push({thema: 'paars', html: `
            <p class="kicker">Voorin of achterin?</p>
            <h2>${voorkeur ? 'Jij zit het liefst <b>voorin</b>! 🧑‍✈️' : 'Jij bent de <b>koning(in) van de achterbank</b>! 🛋️'}</h2>
            <div class="splits">
               <div class="deel voor" style="--p:${pVoor}%"><b>${pVoor}%</b><span>voorin</span></div>
               <div class="deel achter" style="--p:${100 - pVoor}%"><b>${100 - pVoor}%</b><span>achterin</span></div>
            </div>
            <p class="sub">${voorkeur
               ? (s.solo > 0 ? `Waarvan <b>${s.solo}</b> keer helemaal solo. Vrij als een vogel! 🕊️` : 'Met het beste uitzicht op de neus van de kist. 👀')
               : 'Vanaf achterin zie je alles: het landschap, de instrumenten én hoe het moet. 😉'}</p>`});
      }

      // 11. lier of sleep, vroege vogel
      if (s.lier + s.sleep + s.zelfstart > 0) {
         const team = s.lier >= s.sleep ? 'Team Lier ⚡' : 'Team Sleep 🛩️';
         k.push({thema: 'nacht', html: `
            <p class="kicker">Hoe kom je omhoog?</p>
            <h2>Jij bent <b>${team}</b></h2>
            <div class="duo">
               <div><div class="mega klein-mega">${tel(s.lier)}</div><span>lierstarts</span></div>
               <div><div class="mega klein-mega">${tel(s.sleep)}</div><span>sleepstarts</span></div>
               ${s.zelfstart ? `<div><div class="mega klein-mega">${tel(s.zelfstart)}</div><span>zelfstarts</span></div>` : ''}
            </div>
            ${s.vroegsteStart ? `<p class="sub">🌅 Vroegste start: <b>${esc(s.vroegsteStart.tijd)}</b> (${esc(s.vroegsteStart.datum)})` : ''}
            ${s.laatsteLanding ? `<br>🌇 Laatste landing: <b>${esc(s.laatsteLanding.tijd)}</b> (${esc(s.laatsteLanding.datum)})</p>` : ''}`});
      }
   }

   // 12. progressie en mijlpalen
   if (s.brevet || s.eersteSolo || s.competenties > 0) {
      const mijlpaal = s.brevet
         ? `<h2>🎓 Je haalde je <b>brevet</b>!</h2><p class="sub">Sinds ${esc(s.brevet)} ben je officieel brevethouder. Wat een prestatie!</p>`
         : s.eersteSolo
            ? `<h2>🦅 Je ging <b>solo</b>!</h2><p class="sub">Op ${esc(s.eersteSolo)} zat je voor het eerst helemaal alleen in de kist. Van DBO naar solist: dat vergeet je nooit meer!</p>`
            : '';
      k.push({thema: 'goud', confetti: !!(s.brevet || s.eersteSolo), html: `
         <p class="kicker">Groeien in de lucht</p>
         ${mijlpaal}
         ${s.competenties > 0 ? `<div class="mega${mijlpaal ? ' klein-mega' : ''}">${tel(s.competenties)}</div>
         <h2>${meervoud(s.competenties, 'competentie', 'competenties')} afgetekend</h2>
         <ul class="lijst">${s.competentieLijst.slice(0, 3).map(c => `<li><span>✅ ${esc(c)}</span></li>`).join('')}</ul>` : ''}`});
   }

   // 12b. diensten: een bedankje namens alle leden
   if (s.diensten) {
      const veel = s.diensten >= 10;
      k.push({thema: 'dank', confetti: veel, html: `
         <p class="kicker">Achter de schermen 🦺</p>
         <h2>Jij draaide dit jaar</h2>
         <div class="mega">${tel(s.diensten)}</div>
         <h2>${meervoud(s.diensten, 'dienst', 'diensten')}${s.dienstDagen > 1 ? ` op ${s.dienstDagen} dagen` : ''}</h2>
         <ul class="held">${s.dienstRollen.map(r => `<li><span class="emoji">${r.emoji}</span><b>${tel(r.n)}</b><span>× ${esc(r.rol.toLowerCase())}</span></li>`).join('')}</ul>
         ${s.dienstClubStarts ? `<p class="sub">Op jouw dienstdagen gingen er <b>${s.dienstClubStarts}</b> kisten de lucht in. Dat kon dankzij jou!</p>` : ''}
         <p class="dank">Namens alle leden van de GeZC: <b>dank je wel!</b> 💛</p>
         <p class="sub klein">${veel ? 'Zonder mensen zoals jij geen lier, geen startlijst en geen vliegdag.' : 'Elke dienst maakt een vliegdag mogelijk.'}</p>`});
   }

   // 12c. winterwerk: ook een bedankje namens alle leden
   if (s.winterwerkKeren) {
      const uren = s.winterwerkMinuten > 0;
      k.push({thema: 'winter', confetti: s.winterwerkMinuten >= 20 * 60, html: `
         <p class="kicker">Winterwerk 🔧</p>
         <h2>Terwijl de kisten in de hangaar stonden, stond jij klaar</h2>
         <div class="mega">${tel(s.winterwerkKeren)}</div>
         <h2>keer winterwerk</h2>
         <p class="sub">${uren ? `Samen <b>${esc(uurMin(s.winterwerkMinuten))}</b> aan de slag. ` : ''}Schuren, poetsen, sleutelen en keuren. Dankzij jou staat de vloot in het voorjaar weer te glimmen. ✨</p>
         <p class="dank">Namens alle leden van de GeZC: <b>dank je wel!</b> 💛</p>`});
   }

   // 13. clubheld: aanmeldingen en journaal (diensten en winterwerk hebben hun eigen kaart)
   const held = [];
   if (s.aanmeldingen) held.push(['🙋', s.aanmeldingen, meervoud(s.aanmeldingen, 'keer aangemeld op het veld', 'keer aangemeld op het veld')]);
   if (s.journaal) held.push(['📝', s.journaal, meervoud(s.journaal, 'journaalmelding gedaan', 'journaalmeldingen gedaan')]);
   if (held.length) k.push({thema: 'groen', html: `
      <p class="kicker">Clubheld</p>
      <h2>Zweefvliegen doe je samen. En jij deed mee!</h2>
      <ul class="held">${held.map(([e, n, t]) => `<li><span class="emoji">${e}</span><b>${tel(n)}</b><span>${esc(t)}</span></li>`).join('')}</ul>
      <p class="sub klein">${s.journaal ? 'Dankzij jouw scherpe oog blijven de kisten veilig. 👀 ' : ''}Zonder mensen zoals jij geen vliegdag.${s.diensten || s.winterwerkKeren ? '' : ' Dank je wel! 💛'}</p>`});

   // 14. vergelijking met vorig jaar: altijd positief
   if (s.starts > 0) {
      let tekst;
      if (s.vorig.starts === 0) tekst = `<h2>${s.vorigJaar} stond je nog niet in het logboek.</h2><p class="sub">Dit jaar wel! Welkom in de lucht. 🎉 Dit is nog maar het begin.</p>`;
      else if (s.groeiStarts > 5) tekst = `<h2>Je vloog <b>${s.groeiStarts}% meer</b> starts dan in ${s.vorigJaar}!</h2><p class="sub">Van ${s.vorig.starts} naar ${s.starts}. Jij zit in een flinke stijgbel. 📈</p>`;
      else if (s.groeiStarts >= -5) tekst = `<h2>Net zo trouw als in ${s.vorigJaar}!</h2><p class="sub">${s.vorig.starts} starts toen, ${s.starts} nu. Lekker constant, als een strakke rechtlijnige vlucht. 🎯</p>`;
      else tekst = `<h2>${s.jaar} was een jaar vol andere avonturen.</h2><p class="sub">In ${s.vorigJaar} maakte je ${s.vorig.starts} starts, dit jaar ${s.starts}. Dat betekent: <b>${s.jaar + 1} ligt open als een blauwe lucht vol cumuli</b>. Nieuwe kansen, nieuwe thermiek! ☁️☀️</p>`;
      k.push({thema: 'lucht', html: `
         <p class="kicker">${s.vorigJaar} vs ${s.jaar}</p>
         <div class="vergelijk">
            <div><span>${s.vorigJaar}</span><b>${s.vorig.starts}</b><small>starts</small><b>${Math.round(s.vorig.minuten / 60)}</b><small>uur</small></div>
            <div class="nu"><span>${s.jaar}</span><b>${s.starts}</b><small>starts</small><b>${Math.round(s.minuten / 60)}</b><small>uur</small></div>
         </div>
         ${tekst}`});
   }

   if (s.starts === 0) k.push({thema: 'zon', html: `
      <p class="kicker">${s.jaar + 1} wordt jouw jaar!</p>
      <h2>Dit jaar stond je nog niet in de startlijst.</h2>
      <p class="sub">Maar de kisten staan klaar, de lier draait en de thermiek wacht op je. We zien je graag op Terlet! ☀️🪂</p>`});

   // 15. persona
   k.push({thema: 'roze', confetti: true, html: `
      <p class="kicker">Jouw vliegerstype van ${J}</p>
      <div class="persona-emoji">${s.persona.emoji}</div>
      <h1 class="groot">${esc(s.persona.titel)}</h1>
      <p class="sub">${esc(s.persona.tekst)}</p>`});

   // 16. samenvatting
   k.push({thema: 'samenvatting', eind: true, html: `
      <div class="kaartje" id="deelkaart">
         <p class="kicker">GeZC Wrapped ${J}</p>
         <h2>${esc(s.voornaam)}</h2>
         <p class="persona-klein">${s.persona.emoji} ${esc(s.persona.titel)}</p>
         <div class="raster">${samenvattingVakken(s).map(([w, l]) => `<div><b>${esc(w)}</b><span>${esc(l)}</span></div>`).join('')}
         </div>
         <p class="sub klein">Tot in ${J + 1} op Terlet! ☀️</p>
      </div>
      <div class="knoppen">
         <button class="knop" data-actie="opnieuw">↻ Nog een keer</button>
         <button class="knop licht" data-actie="opslaan">📸 Bewaar als afbeelding</button>
      </div>`});

   return k;
}

// de zes vakjes van de samenvatting (ook gebruikt voor de afbeelding om te delen)
export function samenvattingVakken(s) {
   const tijd = (min) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;
   const vakken = s.starts > 0 ? [
      [s.dagen, 'vliegdagen'], [s.starts, 'starts'], [tijd(s.minuten), 'uur vliegen'],
      s.langste && [tijd(s.langste.minuten), 'langste vlucht'],
      s.kisten[0] && [korteKist(s.kisten[0].kist), 'favoriete kist'],
      s.maatjes[0] && [voornaamVan(s.maatjes[0].naam), 'vliegmaatje'],
      s.competenties && [s.competenties, 'competenties'],
      s.aanmeldingen && [s.aanmeldingen, 'aanmeldingen'],
   ] : [
      s.aanmeldingen && [s.aanmeldingen, 'aanmeldingen'], s.diensten && [s.diensten, 'diensten'],
      s.winterwerkKeren && [s.winterwerkKeren, 'keer winterwerk'], s.journaal && [s.journaal, 'journaalmeldingen'],
      s.competenties && [s.competenties, 'competenties'], [s.jaar + 1, 'wordt jouw jaar!'],
   ];
   return vakken.filter(Boolean).slice(0, 6);
}

function initialen(naam) {
   return String(naam ?? '').split(/\s+/).filter(w => w && w[0] === w[0].toUpperCase()).map(w => w[0]).slice(0, 2).join('') || '★';
}

// 'PH-1592 (E7)' -> 'E7', anders de registratie
export function korteKist(regCall) {
   return String(regCall ?? '').match(/\(([^)]+)\)/)?.[1] ?? String(regCall ?? '').split(' ')[0];
}

function voornaamVan(naam) {
   return String(naam ?? '').trim().split(/\s+/)[0];
}

export function zweefvliegtuig() {
   // zweefvliegtuig van bovenaf: lange slanke vleugels, smalle romp en T-staart
   return `<svg viewBox="0 0 200 60" aria-hidden="true"><path fill="currentColor" d="M100 2 C104 2 105 8 105 14 L105 16 L198 19.5 L198 22.5 L105 24 L102.5 50 L121 52 L121 55 L102 55.5 L100 58 L98 55.5 L79 55 L79 52 L97.5 50 L95 24 L2 22.5 L2 19.5 L95 16 L95 14 C95 8 96 2 100 2Z"/></svg>`;
}
