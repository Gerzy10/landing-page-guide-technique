'use strict';
// Petites aides HTTP : erreurs, lecture du corps JSON, réponses, cookies.

// Erreur destinée au client. Son message est affiché tel quel par l'interface.
class ErreurApi extends Error {
  constructor(statut, message, { champ, entetes } = {}) {
    super(message);
    Object.assign(this, { statut, champ, entetes });
  }
}

function repondre(res, statut, donnees, entetes = {}) {
  res.setHeader('Cache-Control', 'no-store');
  for (const [nom, valeur] of Object.entries(entetes)) res.setHeader(nom, valeur);
  if (donnees === undefined) return res.writeHead(statut).end();
  const corps = Buffer.from(JSON.stringify(donnees));
  res.writeHead(statut, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': corps.length });
  res.end(corps);
}

const tropGros = () => new ErreurApi(413, 'Les données envoyées sont trop volumineuses.', { entetes: { Connection: 'close' } });

function lireOctets(req, max) {
  return new Promise((ok, echec) => {
    const refuser = () => { req.removeAllListeners('data'); req.resume(); echec(tropGros()); };
    if (Number(req.headers['content-length']) > max) return refuser();
    const morceaux = [];
    let taille = 0;
    req.on('data', m => {
      taille += m.length;
      if (taille > max) return refuser();
      morceaux.push(m);
    });
    req.on('end', () => ok(Buffer.concat(morceaux)));
    const coupe = () => echec(new ErreurApi(400, 'La requête a été interrompue.'));
    req.on('error', coupe);
    req.on('aborted', coupe);
  });
}

const estObjet = v => typeof v === 'object' && v !== null && !Array.isArray(v);

// Lit un objet JSON. `facultatif` admet une requête sans corps ni type (déconnexion).
async function lireJson(req, max, facultatif = false) {
  const type = req.headers['content-type'];
  const sansCorps = !req.headers['transfer-encoding'] && !Number(req.headers['content-length']);
  if (facultatif && sansCorps && type === undefined) return {};
  if (!/^application\/json\s*(;|$)/i.test(type || '')) {
    throw new ErreurApi(415, 'La requête doit être au format application/json.', { entetes: { Connection: 'close' } });
  }
  const octets = await lireOctets(req, max);
  if (facultatif && octets.length === 0) return {};
  let corps;
  try {
    corps = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(octets));
  } catch {
    throw new ErreurApi(400, 'Le contenu envoyé n’est pas du JSON valide.');
  }
  if (!estObjet(corps)) throw new ErreurApi(400, 'Le contenu envoyé doit être un objet JSON.');
  return corps;
}

function lireCookie(req, nom) {
  for (const partie of (req.headers.cookie || '').split(';')) {
    const i = partie.indexOf('=');
    if (i > 0 && partie.slice(0, i).trim() === nom) return partie.slice(i + 1).trim();
  }
  return null;
}

module.exports = { ErreurApi, repondre, lireJson, lireCookie, estObjet };
