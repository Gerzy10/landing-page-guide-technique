'use strict';
// Mots de passe, jetons, limitation des tentatives, adresse du client, en-têtes.
const crypto = require('node:crypto');
const net = require('node:net');
const { promisify } = require('node:util');

const scrypt = promisify(crypto.scrypt);
const COUT = { N: 2 ** 15, r: 8, p: 3 }; // environ 32 Mo de mémoire par calcul

// Deux écritures Unicode d'un même mot de passe (é composé ou non) doivent se valoir.
const preparer = mdp => mdp.normalize('NFC');
const deriver = (mdp, sel, { N, r, p }) => scrypt(preparer(mdp), sel, 32, { N, r, p, maxmem: 256 * N * r });

async function hacher(mdp, cout = COUT) {
  const sel = crypto.randomBytes(16);
  const empreinte = await deriver(mdp, sel, cout);
  return ['scrypt', cout.N, cout.r, cout.p, sel.toString('base64'), empreinte.toString('base64')].join('$');
}

async function verifier(mdp, stocke) {
  const [, N, r, p, sel, empreinte] = stocke.split('$');
  const attendu = Buffer.from(empreinte, 'base64');
  const obtenu = await deriver(mdp, Buffer.from(sel, 'base64'), { N: Number(N), r: Number(r), p: Number(p) });
  return crypto.timingSafeEqual(obtenu, attendu);
}

const nouveauJeton = () => crypto.randomBytes(32).toString('base64url');
const empreinteJeton = jeton => crypto.createHash('sha256').update(jeton).digest('hex');

// Compteur en mémoire à fenêtre fixe : au plus `max` prises par clé pendant `duree` ms.
class Limiteur {
  constructor({ max, duree }, horloge = Date.now, clesMax = 50_000) {
    Object.assign(this, { max, duree, horloge, clesMax, cles: new Map() });
  }

  // Compte une prise. Retourne 0 si elle est permise, sinon les secondes à attendre.
  prendre(cle) {
    const t = this.horloge();
    let c = this.cles.get(cle);
    if (!c || c.fin <= t) {
      this.cles.delete(cle);
      // Mémoire bornée : les plus anciennes clés partent d'abord.
      if (this.cles.size >= this.clesMax) this.cles.delete(this.cles.keys().next().value);
      this.cles.set(cle, c = { n: 0, fin: t + this.duree });
    }
    if (c.n >= this.max) return Math.max(1, Math.ceil((c.fin - t) / 1000));
    c.n++;
    return 0;
  }

  // Annule une prise (tentative finalement réussie, par exemple).
  rendre(cle) {
    const c = this.cles.get(cle);
    if (c && c.n > 0) c.n--;
  }

  oublier(cle) { this.cles.delete(cle); }

  purger() {
    const t = this.horloge();
    for (const [cle, c] of this.cles) if (c.fin <= t) this.cles.delete(cle);
  }
}

// Une adresse IPv6 est ramenée à son préfixe /64 : un abonné dispose de tout ce préfixe.
function normaliserAdresse(adresse) {
  const a = adresse.replace(/^::ffff:(?=\d+\.)/i, '').replace(/%.*$/, '');
  if (!net.isIPv6(a)) return a;
  const [debut, fin] = a.toLowerCase().split('::');
  const g = debut ? debut.split(':') : [];
  if (fin !== undefined) {
    const suite = fin ? fin.split(':') : [];
    while (g.length + suite.length < 8) g.push('0');
    g.push(...suite);
  }
  return g.slice(0, 4).map(x => x.replace(/^0+(?=.)/, '')).join(':') + '::/64';
}

// Avec n proxys de confiance, l'adresse du client est la n-ième en partant de la droite
// de X-Forwarded-For. Ce qui est plus à gauche peut avoir été inventé par le client.
function adresseClient(req, proxys) {
  const directe = req.socket.remoteAddress || 'inconnue';
  if (proxys > 0) {
    const liste = String(req.headers['x-forwarded-for'] || '').split(',').map(x => x.trim());
    const candidate = liste[liste.length - proxys];
    if (candidate && net.isIP(candidate)) return normaliserAdresse(candidate);
  }
  return normaliserAdresse(directe);
}

// Vrai si l'écriture vient de l'application elle-même (ou d'un client qui n'est pas un navigateur).
function memeOrigine(req) {
  const site = req.headers['sec-fetch-site'];
  if (site !== undefined && site !== 'same-origin') return false;
  const origine = req.headers.origin;
  if (origine === undefined) return true;
  try {
    const u = new URL(origine);
    // Le schéma n'est pas comparé : derrière un proxy HTTPS, le serveur ne voit que du HTTP.
    return /^https?:$/.test(u.protocol) && u.host === new URL(`${u.protocol}//${req.headers.host}`).host;
  } catch {
    return false; // dont Origin: null
  }
}

const CSP = [
  "default-src 'none'",
  "script-src 'self' 'unsafe-inline'", // l'application est écrite en ligne dans index.html
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  'font-src https://fonts.gstatic.com',
  "img-src 'self' data:",
  "media-src 'self'",
  "connect-src 'self'",
  "manifest-src 'self'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

function poserEntetes(res, prod) {
  res.setHeader('Content-Security-Policy', CSP);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  if (prod) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
}

module.exports = {
  COUT, hacher, verifier, nouveauJeton, empreinteJeton, Limiteur,
  normaliserAdresse, adresseClient, memeOrigine, poserEntetes,
};
