'use strict';
// Point d'entrée : lit la configuration, ouvre la base, démarre le serveur.
const path = require('node:path');
const { ouvrirBase } = require('./lib/bd');
const { creerServeur } = require('./lib/application');

function entierEnv(nom, defaut, max) {
  const v = process.env[nom];
  if (v === undefined || v === '') return defaut;
  if (!/^\d+$/.test(v) || Number(v) > max) {
    console.error(`Configuration : ${nom} doit être un entier de 0 à ${max}.`);
    process.exit(1);
  }
  return Number(v);
}

const port = entierEnv('PORT', 8080, 65535);
const proxys = entierEnv('APLOMB_PROXY', 0, 10);
const prod = !['', '0', 'false', 'non'].includes((process.env.APLOMB_PROD || '').toLowerCase());
const fichierBd = process.env.APLOMB_BD || path.join(__dirname, 'donnees', 'aplomb.db');

const bd = ouvrirBase(fichierBd);
const serveur = creerServeur({
  bd, prod, proxys,
  dossierApp: path.join(__dirname, '..', 'app'),
  journal: ligne => console.log(new Date().toISOString(), ligne),
});

serveur.listen(port, () => {
  console.log(`Aplomb : http://localhost:${serveur.address().port}${prod ? ' (production)' : ''}`);
});

// Arrêt propre : on finit les réponses en cours, puis on ferme la base.
let arret = false;
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    if (arret) return;
    arret = true;
    serveur.close(() => { bd.close(); process.exit(0); });
    serveur.closeIdleConnections();
    setTimeout(() => serveur.closeAllConnections(), 5000).unref();
  });
}
