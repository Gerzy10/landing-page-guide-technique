'use strict';
// Service des fichiers de app/, et de rien d'autre.
const fs = require('node:fs');
const path = require('node:path');
const { pipeline } = require('node:stream');

// Une extension absente de cette liste n'est pas servie.
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.woff2': 'font/woff2',
};

// Retourne le chemin réel du fichier demandé, ou null s'il n'est pas servable.
async function trouver(racine, chemin) {
  let demande;
  try { demande = decodeURIComponent(chemin); } catch { return null; }
  if (!demande.startsWith('/') || /[\0\\]/.test(demande)) return null;
  if (demande === '/') demande = '/index.html';
  const parties = demande.slice(1).split('/');
  if (parties.some(p => p === '' || p.startsWith('.'))) return null; // dont « .. » et les fichiers cachés
  if (!TYPES[path.extname(demande).toLowerCase()]) return null;
  try {
    // realpath suit les liens symboliques : un lien ne doit pas faire sortir de app/.
    const base = await fs.promises.realpath(racine);
    const reel = await fs.promises.realpath(path.join(base, ...parties));
    return reel.startsWith(base + path.sep) ? reel : null;
  } catch { return null; }
}

// Interprète « Range: bytes=… » (une seule plage).
// null : en-tête à ignorer ; false : plage impossible à satisfaire.
function lirePlage(entete, taille) {
  const m = /^bytes=(\d*)-(\d*)$/.exec((entete || '').trim());
  if (!m || (!m[1] && !m[2])) return null;
  let debut, fin = taille - 1;
  if (!m[1]) {
    if (Number(m[2]) === 0) return false;
    debut = Math.max(0, taille - Number(m[2]));
  } else {
    debut = Number(m[1]);
    if (m[2]) {
      if (Number(m[2]) < debut) return null;
      fin = Math.min(fin, Number(m[2]));
    }
  }
  return debut < taille ? { debut, fin } : false;
}

function finir(res, statut, texte) {
  res.writeHead(statut, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(texte);
}

async function servir(req, res, chemin, racine) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return finir(res, 405, 'Méthode non permise.');
  }
  const fichier = await trouver(racine, chemin);
  if (!fichier) return finir(res, 404, 'Page introuvable.');

  let f, info;
  try {
    f = await fs.promises.open(fichier, 'r');
    info = await f.stat();
  } catch {
    await f?.close();
    return finir(res, 404, 'Page introuvable.');
  }
  if (!info.isFile()) {
    await f.close();
    return finir(res, 404, 'Page introuvable.');
  }

  const etag = `"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}"`;
  res.setHeader('ETag', etag);
  res.setHeader('Accept-Ranges', 'bytes');
  // no-cache : le navigateur garde le fichier mais demande s'il a changé (réponse 304).
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Content-Type', TYPES[path.extname(fichier).toLowerCase()] || 'application/octet-stream');

  const connus = (req.headers['if-none-match'] || '').split(',').map(e => e.trim().replace(/^W\//, ''));
  if (connus.includes(etag) || connus.includes('*')) {
    await f.close();
    return res.writeHead(304).end();
  }

  const siPlage = req.headers['if-range'];
  const plage = req.method === 'GET' && (!siPlage || siPlage === etag) ? lirePlage(req.headers.range, info.size) : null;
  if (plage === false) {
    await f.close();
    return res.writeHead(416, { 'Content-Range': `bytes */${info.size}`, 'Content-Length': 0 }).end();
  }
  const debut = plage ? plage.debut : 0, fin = plage ? plage.fin : info.size - 1;
  if (plage) res.setHeader('Content-Range', `bytes ${debut}-${fin}/${info.size}`);
  res.writeHead(plage ? 206 : 200, { 'Content-Length': fin - debut + 1 });
  if (req.method === 'HEAD' || info.size === 0) {
    await f.close();
    return res.end();
  }
  // Le flux ferme le fichier à la fin ou si le client coupe la connexion.
  pipeline(f.createReadStream({ start: debut, end: fin }), res, () => {});
}

module.exports = { servir, lirePlage };
