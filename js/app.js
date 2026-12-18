import {CONFIG, laadConfig} from './config.js';
import {vernieuwToken, loginMetGoogle, haalGegevensOp, bekijkMogelijk, clubleden, maakExport, exportStatus} from './api.js';
import {berekenStatistieken} from './stats.js';
import {bouwKaarten, zweefvliegtuig, samenvattingVakken} from './cards.js';
import {Muziek} from './music.js';
import {demoGegevens} from './demo.js';

const KAART_DUUR = 8000;       // ms per kaart
// een kaart kan langer blijven staan met duur (ms) in bouwKaarten, bijv. de top 25
const kaartDuur = (i) => kaarten?.[i]?.duur ?? KAART_DUUR;
const $ = (sel) => document.querySelector(sel);
const muziek = new Muziek();
let kaarten = [];
let stats = null;
let huidig = -1;
let timer = null;
let pauze = false;
let kaartStart = 0;
let resterend = KAART_DUUR;

// ---------------- schermen ----------------
function toon(id) {
   document.querySelectorAll('.scherm').forEach(s => s.classList.toggle('actief', s.id === id));
}

function zetVoortgang(p) {
   $('#laadbalk').style.width = `${p}%`;
}

async function init() {
   document.querySelectorAll('.vliegtuigje').forEach(el => el.innerHTML = zweefvliegtuig());
   document.querySelectorAll('.jaar').forEach(el => el.textContent = CONFIG.JAAR);

   const params = new URLSearchParams(window.location.search);
   if (params.has('demo')) return laadGegevens(async () => demoGegevens(params.get('demo') || undefined));

   toon('scherm-laden');
   await laadConfig();

   // terug van Google (zie loginMetGoogle): ?login=callback, eventueel met ?fout=
   const fout = params.get('fout');
   if (params.has('login') || fout) {
      params.delete('login');
      params.delete('fout');
      const schoon = window.location.pathname + (params.toString() ? `?${params}` : '');
      history.replaceState(null, '', schoon);
   }
   if (fout) {
      $('#login-fout').textContent = `Inloggen met Google is mislukt: ${fout}`;
      return toon('scherm-login');
   }

   // al ingelogd (ook vanuit Mijn Zweefvliegclub)? dan meteen door
   if (await vernieuwToken()) {
      const lidId = CONFIG.BEKIJK_ALS ? params.get('lid') || null : null;
      await laadGegevens((v) => haalGegevensOp(v, lidId));
      if (CONFIG.BEKIJK_ALS) toonBekijkKiezer(lidId);
      return;
   }
   toon('scherm-login');
}

// bekijkmodus: kies een lid, de pagina laadt opnieuw met ?lid=<GUID>. Helios.js bepaalt wie dit mag
let leden = [];
async function toonBekijkKiezer(lidId) {
   try {
      if (!await bekijkMogelijk()) return;
      leden = await clubleden();
   } catch (e) {
      return console.info('Wrapped: bekijkmodus niet beschikbaar', e.message);
   }
   $('#bekijk-leden').innerHTML = leden.map(l => `<option value="${l.NAAM.replace(/"/g, '&quot;')}"></option>`).join('');
   $('#bekijk').hidden = false;
   const status = await exportStatus();
   $('#export-status').textContent = !status ? 'Nog geen club-export: top 25 en drukste clubdag ontbreken.'
      : status === 'sessie' ? 'Club-export actief (alleen in dit tabblad).'
      : `Club-export actief, gemaakt ${new Date(status).toLocaleString('nl-NL', {dateStyle: 'medium', timeStyle: 'short'})}.`;
   $('#bekijk-zelf').hidden = !lidId;
   if (lidId) $('#knop-start').textContent = `▶ Start de Wrapped van ${stats.voornaam}`;
}

// testmodus: maak de club-export (ranglijst, drukste dag) met de rechten van de ingelogde beheerder
async function clubExport() {
   const knop = $('#knop-export');
   knop.disabled = true;
   try {
      const {resultaat, tekst, opgeslagen} = await maakExport(p => $('#export-status').textContent = `Bezig… ${p}%`);
      const link = $('#export-download');
      if (link.href) URL.revokeObjectURL(link.href);
      link.href = URL.createObjectURL(new Blob([tekst], {type: 'application/json'}));
      link.hidden = false;
      $('#export-status').textContent = `Klaar: ${resultaat.vliegdagen.length} vliegdagen, ${resultaat.ranglijst.vliegers} vliegers${opgeslagen ? ', opgeslagen als wrapped.club.json' : ' (alleen in dit tabblad)'}. Pagina laadt opnieuw…`;
      setTimeout(() => window.location.reload(), 1500);
   } catch (e) {
      $('#export-status').textContent = `Mislukt: ${e.message}`;
   } finally {
      knop.disabled = false;
   }
}

function bekijkLid(e) {
   e.preventDefault();
   const naam = $('#bekijk-lid').value.trim().toLowerCase();
   const lid = leden.find(l => l.NAAM.toLowerCase() === naam) ?? leden.find(l => l.NAAM.toLowerCase().includes(naam));
   if (!naam || !lid) return $('#bekijk-lid').setCustomValidity('Geen lid gevonden'), $('#bekijk-lid').reportValidity();
   window.location.search = `?lid=${encodeURIComponent(lid.GUID)}`;
}

function login() {
   $('#login-fout').textContent = '';
   $('#knop-login').disabled = true;
   loginMetGoogle();
}

async function laadGegevens(ophalen) {
   toon('scherm-laden');
   try {
      const data = await ophalen(zetVoortgang);
      stats = berekenStatistieken(data);
      kaarten = bouwKaarten(stats);
      $('#welkom-naam').textContent = stats.voornaam;
      toon('scherm-start');
   } catch (e) {
      console.error(e);
      $('#login-fout').textContent = 'Je gegevens konden niet worden opgehaald. Log opnieuw in.';
      toon('scherm-login');
   }
}

// ---------------- story speler ----------------
function startWrapped() {
   muziek.start();
   const stage = $('#kaarten');
   stage.innerHTML = '';
   $('#balkjes').innerHTML = kaarten.map(() => '<div class="balkje"><i></i></div>').join('');
   kaarten.forEach((k) => {
      const el = document.createElement('section');
      el.className = `kaart thema-${k.thema}`;
      el.innerHTML = `<div class="decor"><span class="wolk w1"></span><span class="wolk w2"></span><span class="wolk w3"></span></div><div class="inhoud">${k.html}</div>`;
      stage.appendChild(el);
   });
   toon('scherm-wrapped');
   huidig = -1;
   gaNaar(0);
}

function gaNaar(i) {
   if (i < 0) i = 0;
   if (i >= kaarten.length) return;
   const els = document.querySelectorAll('.kaart');
   els.forEach((el, j) => {
      el.classList.toggle('actief', j === i);
      el.classList.toggle('weg', j < i);
   });
   document.querySelectorAll('.balkje').forEach((b, j) => {
      b.classList.toggle('vol', j < i);
      b.classList.remove('loopt');
      b.querySelector('i').style.animationDuration = `${kaartDuur(j)}ms`;
   });
   huidig = i;
   const balk = document.querySelectorAll('.balkje')[i];
   void balk.offsetWidth;                   // animatie opnieuw starten
   balk.classList.add('loopt');
   balk.classList.toggle('gepauzeerd', pauze);

   telOp(els[i]);
   if (kaarten[i].confetti) confetti();
   resterend = kaartDuur(huidig);
   planVolgende();
}

function planVolgende() {
   clearTimeout(timer);
   if (pauze || kaarten[huidig]?.eind) return;
   kaartStart = Date.now();
   timer = setTimeout(() => gaNaar(huidig + 1), resterend);
}

function zetPauze(aan) {
   if (pauze === aan) return;
   pauze = aan;
   if (aan) {
      clearTimeout(timer);
      resterend = Math.max(500, resterend - (Date.now() - kaartStart));
   } else planVolgende();
   document.querySelectorAll('.balkje').forEach(b => b.classList.toggle('gepauzeerd', aan));
   $('#knop-pauze').textContent = aan ? '▶' : '❚❚';
}

function telOp(kaart) {
   kaart.querySelectorAll('.tel').forEach(el => {
      const doel = Number(el.dataset.tel);
      const dec = Number(el.dataset.dec || 0);
      const start = performance.now();
      const duur = 1400;
      const stap = (nu) => {
         const p = Math.min(1, (nu - start) / duur);
         const e = 1 - Math.pow(1 - p, 3);
         el.textContent = (doel * e).toLocaleString('nl-NL', {minimumFractionDigits: dec, maximumFractionDigits: dec});
         if (p < 1) requestAnimationFrame(stap);
      };
      requestAnimationFrame(stap);
   });
}

// ---------------- confetti ----------------
function confetti() {
   const c = $('#confetti');
   const ctx = c.getContext('2d');
   c.width = c.clientWidth * devicePixelRatio;
   c.height = c.clientHeight * devicePixelRatio;
   const kleuren = ['#ffd23f', '#ff6b9d', '#4ecdc4', '#ffffff', '#ff9f1c', '#a78bfa'];
   const deeltjes = Array.from({length: 140}, () => ({
      x: c.width / 2 + (Math.random() - 0.5) * c.width * 0.3, y: c.height * 0.35,
      vx: (Math.random() - 0.5) * 18 * devicePixelRatio, vy: (-Math.random() * 16 - 4) * devicePixelRatio,
      r: (4 + Math.random() * 6) * devicePixelRatio, k: kleuren[Math.floor(Math.random() * kleuren.length)],
      a: Math.random() * Math.PI, va: (Math.random() - 0.5) * 0.3,
   }));
   const start = performance.now();
   const frame = (nu) => {
      ctx.clearRect(0, 0, c.width, c.height);
      deeltjes.forEach(d => {
         d.vy += 0.45 * devicePixelRatio;
         d.vx *= 0.99;
         d.x += d.vx;
         d.y += d.vy;
         d.a += d.va;
         ctx.save();
         ctx.translate(d.x, d.y);
         ctx.rotate(d.a);
         ctx.fillStyle = d.k;
         ctx.fillRect(-d.r / 2, -d.r / 4, d.r, d.r / 2);
         ctx.restore();
      });
      if (nu - start < 3500) requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, c.width, c.height);
   };
   requestAnimationFrame(frame);
}

// ---------------- afbeelding om te delen ----------------
function bewaarAfbeelding() {
   const s = stats;
   const W = 1080, H = 1350;
   const c = document.createElement('canvas');
   c.width = W;
   c.height = H;
   const ctx = c.getContext('2d');
   const g = ctx.createLinearGradient(0, 0, W, H);
   g.addColorStop(0, '#1e3a8a');
   g.addColorStop(0.55, '#7c3aed');
   g.addColorStop(1, '#ec4899');
   ctx.fillStyle = g;
   ctx.fillRect(0, 0, W, H);
   ctx.fillStyle = 'rgba(255,255,255,0.08)';
   [[200, 180, 160], [880, 300, 220], [700, 1150, 260]].forEach(([x, y, r]) => {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
   });
   ctx.fillStyle = '#fff';
   ctx.textAlign = 'left';
   ctx.font = '700 44px system-ui, sans-serif';
   ctx.fillText(`GeZC WRAPPED ${s.jaar}`, 90, 150);
   ctx.font = '800 110px system-ui, sans-serif';
   ctx.fillText(s.voornaam, 90, 290);
   ctx.font = '600 52px system-ui, sans-serif';
   ctx.fillText(`${s.persona.emoji} ${s.persona.titel}`, 90, 380);
   const vakken = samenvattingVakken(s);
   vakken.forEach(([waarde, label], i) => {
      const x = 90 + (i % 2) * 460, y = 500 + Math.floor(i / 2) * 230;
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath();
      ctx.roundRect(x, y, 420, 200, 32);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '800 76px system-ui, sans-serif';
      ctx.fillText(String(waarde).substring(0, 11), x + 36, y + 110);
      ctx.font = '500 34px system-ui, sans-serif';
      ctx.fillText(label, x + 36, y + 165);
   });
   ctx.font = '600 40px system-ui, sans-serif';
   ctx.fillText(`Tot in ${s.jaar + 1} op Terlet! ☀️`, 90, 1250);
   const a = document.createElement('a');
   a.download = `gezc-wrapped-${s.jaar}.png`;
   a.href = c.toDataURL('image/png');
   a.click();
}

// ---------------- bediening ----------------
function koppelBediening() {
   $('#knop-login').addEventListener('click', login);
   $('#knop-start').addEventListener('click', startWrapped);
   $('#bekijk').addEventListener('submit', bekijkLid);
   $('#knop-export').addEventListener('click', clubExport);
   $('#bekijk-lid').addEventListener('input', () => $('#bekijk-lid').setCustomValidity(''));
   $('#knop-geluid').addEventListener('click', (e) => {
      e.stopPropagation();
      muziek.dempen(!muziek.gedempt);
      e.currentTarget.textContent = muziek.gedempt ? '🔇' : '🔊';
   });
   $('#knop-pauze').addEventListener('click', (e) => {
      e.stopPropagation();
      zetPauze(!pauze);
   });
   $('#knop-sluit').addEventListener('click', (e) => {
      e.stopPropagation();
      clearTimeout(timer);
      muziek.stop();
      toon('scherm-start');
   });

   const stage = $('#kaarten');
   let neer = 0, neerX = 0;
   stage.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      neer = Date.now();
      neerX = e.clientX;
      zetPauze(true);
   });
   stage.addEventListener('pointerup', (e) => {
      if (e.target.closest('button')) return;
      const lang = Date.now() - neer > 350;
      const veeg = e.clientX - neerX;
      zetPauze(false);
      if (Math.abs(veeg) > 50) return gaNaar(huidig + (veeg < 0 ? 1 : -1));
      if (lang) return;                       // lang vasthouden = alleen pauzeren
      const links = e.clientX < window.innerWidth * 0.3;
      gaNaar(huidig + (links ? -1 : 1));
   });
   stage.addEventListener('click', (e) => {
      const knop = e.target.closest('[data-actie]');
      if (!knop) return;
      if (knop.dataset.actie === 'opnieuw') gaNaar(0);
      if (knop.dataset.actie === 'opslaan') bewaarAfbeelding();
   });
   document.addEventListener('keydown', (e) => {
      if (!$('#scherm-wrapped').classList.contains('actief')) return;
      if (e.key === 'ArrowRight') gaNaar(huidig + 1);
      if (e.key === 'ArrowLeft') gaNaar(huidig - 1);
      if (e.key === ' ') {
         e.preventDefault();          // ook geen 'klik' op een knop met focus
         document.activeElement?.blur?.();
         zetPauze(!pauze);
      }
   });
   document.addEventListener('visibilitychange', () => {
      if (!$('#scherm-wrapped').classList.contains('actief')) return;
      if (document.hidden) {
         zetPauze(true);
         muziek.dempen(true);
      } else {
         muziek.dempen($('#knop-geluid').textContent === '🔇');
      }
   });
}

koppelBediening();
init();
