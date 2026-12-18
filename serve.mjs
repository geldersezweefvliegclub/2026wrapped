// Lokale webserver voor GeZC Wrapped.
//
//   node serve.mjs                                       -> http://localhost:8126/?demo (verzonnen data)
//   HELIOS_API=http://localhost:3000/ node serve.mjs     -> http://localhost:8126/ met inloggen via Google
//
// Met HELIOS_API geeft de server een wrapped.config.json met dat adres, zoals Pegasus lokaal
// assets/pegasus.config.json met "url": "http://localhost:3000/" gebruikt. Helios.js moet dan
// EXTRA_ORIGINS=http://localhost:8126 in zijn .env hebben (CORS en terug-adres na inloggen met Google).
import {createServer} from 'node:http';
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {extname, join, normalize} from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const PORT = Number(process.env.PORT ?? 8126);
const HOST = process.env.HOST ?? '127.0.0.1';                  // in de container: 0.0.0.0
const HELIOS_API = process.env.HELIOS_API?.trim() || null;
// BEKIJK_ALS=1: beheerders kunnen de Wrapped van andere leden bekijken (alleen voor lokaal testen)
const BEKIJK_ALS = process.env.BEKIJK_ALS === '1';
// map waar de club-export (wrapped.club.json) staat. In de testmodus kan de Wrapped hem hier opslaan (PUT)
const EXPORT_DIR = process.env.EXPORT_DIR ?? ROOT;
const EXPORT_PAD = '/wrapped.club.json';
const MAX_EXPORT = 5 * 1024 * 1024;
const TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
   '.png': 'image/png', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg'};

// Testmodus: de Wrapped stuurt de net gemaakte club-export hierheen. Alleen met BEKIJK_ALS=1, alleen vanaf deze
// pagina zelf (Origin), alleen geldige JSON met vliegdagen en een ranglijst
async function bewaarExport(req, res) {
   const eigen = `http://${req.headers.host}`;
   if (!BEKIJK_ALS || req.headers.origin !== eigen) return res.writeHead(403).end('Niet toegestaan');
   let lengte = 0;
   const delen = [];
   for await (const deel of req) {
      lengte += deel.length;
      if (lengte > MAX_EXPORT) return res.writeHead(413).end('Te groot');
      delen.push(deel);
   }
   try {
      const json = JSON.parse(Buffer.concat(delen).toString('utf8'));
      if (!Array.isArray(json.vliegdagen) || !json.ranglijst) throw new Error('geen club-export');
      await mkdir(EXPORT_DIR, {recursive: true});
      await writeFile(join(EXPORT_DIR, 'wrapped.club.json'), JSON.stringify(json) + '\n');
      console.log(`Club-export opgeslagen in ${join(EXPORT_DIR, 'wrapped.club.json')}`);
      res.writeHead(204).end();
   } catch (e) {
      res.writeHead(400).end(e.message);
   }
}

createServer(async (req, res) => {
   const pad = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');

   if (HELIOS_API && pad === '/wrapped.config.json') {
      res.writeHead(200, {'Content-Type': 'application/json', 'Cache-Control': 'no-store'});
      return res.end(JSON.stringify({url: HELIOS_API, bekijkAls: BEKIJK_ALS}));
   }

   if (pad === EXPORT_PAD && req.method === 'PUT') return bewaarExport(req, res);
   if (pad === EXPORT_PAD) {
      try {
         const data = await readFile(join(EXPORT_DIR, 'wrapped.club.json'));
         res.writeHead(200, {'Content-Type': 'application/json', 'Cache-Control': 'no-store'});
         return res.end(data);
      } catch {
         return res.writeHead(404).end('Nog geen club-export');
      }
   }

   try {
      const bestand = join(ROOT, pad.endsWith('/') ? pad + 'index.html' : pad);
      const data = await readFile(bestand);
      const type = TYPES[extname(bestand)] ?? 'application/octet-stream';
      // audio: Safari speelt alleen af als de server stukjes (Range) kan leveren
      const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
      if (range && (range[1] || range[2])) {
         const start = range[1] ? Number(range[1]) : Math.max(0, data.length - Number(range[2]));
         const eind = range[1] && range[2] ? Math.min(Number(range[2]), data.length - 1) : data.length - 1;
         if (start >= data.length || start > eind) return res.writeHead(416, {'Content-Range': `bytes */${data.length}`}).end();
         res.writeHead(206, {'Content-Type': type, 'Content-Range': `bytes ${start}-${eind}/${data.length}`,
            'Content-Length': eind - start + 1, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store'});
         return res.end(data.subarray(start, eind + 1));
      }
      res.writeHead(200, {'Content-Type': type, 'Content-Length': data.length, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store'});
      res.end(data);
   } catch {
      res.writeHead(404).end('Niet gevonden');
   }
}).listen(PORT, HOST, () => {
   console.log(`Wrapped op http://localhost:${PORT}/?demo (verzonnen data)`);
   console.log(HELIOS_API
      ? `Inloggen met Google via Helios op ${HELIOS_API}: http://localhost:${PORT}/`
      : 'Helios api uit wrapped.config.json (/helios/). Lokaal: start met HELIOS_API=http://localhost:3000/');
});
