'use strict';
// Assemble l'API et les fichiers statiques dans un serveur HTTP.
const http = require('node:http');
const { creerApi } = require('./api');
const { servir } = require('./statique');
const { ErreurApi, repondre } = require('./http');
const { poserEntetes } = require('./securite');

// options : bd, dossierApp, prod, proxys, journal, plus les réglages utiles aux tests (voir creerApi).
function creerServeur({ dossierApp, journal = () => {}, ...options }) {
  const api = creerApi(options);

  async function traiter(req, res) {
    const debut = performance.now();
    const i = req.url.indexOf('?');
    const chemin = i < 0 ? req.url : req.url.slice(0, i);
    const estApi = chemin === '/api' || chemin.startsWith('/api/');
    // Journal sans donnée personnelle : ni adresse, ni corps, ni paramètres, ni chemin libre.
    const libelle = !estApi ? '(fichier)' : api.connait(chemin) ? chemin : '(api inconnue)';
    res.on('close', () => journal(`${req.method} ${libelle} ${res.statusCode} ${Math.round(performance.now() - debut)} ms`));

    poserEntetes(res, options.prod);
    try {
      if (estApi) await api.traiter(req, res, chemin, new URLSearchParams(i < 0 ? '' : req.url.slice(i + 1)));
      else await servir(req, res, chemin, dossierApp);
    } catch (e) {
      const connue = e instanceof ErreurApi;
      if (!connue) journal(`ERREUR ${req.method} ${libelle} ${e?.stack || e}`);
      if (res.headersSent) return res.destroy();
      const erreur = connue ? e : new ErreurApi(500, 'Le serveur a rencontré un problème. Réessaie dans un instant.');
      repondre(res, erreur.statut, { erreur: erreur.message, champ: erreur.champ }, erreur.entetes);
    }
  }

  const serveur = http.createServer({ requestTimeout: 60_000, headersTimeout: 20_000 }, traiter);
  const menage = setInterval(api.purger, 10 * 60_000);
  menage.unref();
  api.purger();
  serveur.on('close', () => clearInterval(menage));
  return serveur;
}

module.exports = { creerServeur };
