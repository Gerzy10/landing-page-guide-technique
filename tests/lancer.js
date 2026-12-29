'use strict';
// Tests de bout en bout d'Aplomb. Usage : node tests/lancer.js [filtre]
// Démarre le vrai serveur sur un port libre avec une base temporaire, puis pilote Chromium (Playwright).
const { demarrerServeur } = require('./outils');
const donnees = require('./donnees');

const filtre = (process.argv[2] || '').toLowerCase();
const PARALLELE = Number(process.env.PARALLELE) || 6;

(async () => {
  const scenarios = [donnees, require('./api'), require('./local'), require('./comptes'), require('./affichage')]
    .flatMap(m => Object.entries(m)).filter(([nom]) => nom.toLowerCase().includes(filtre));
  const debut = Date.now();
  const serveur = await demarrerServeur();
  const nav = await require('playwright').chromium.launch({ args: ['--autoplay-policy=document-user-activation-required'] });
  const echecs = [];
  let reussis = 0, i = 0;
  const ouvrier = async () => {
    while (i < scenarios.length) {
      const [nom, fn] = scenarios[i++], t = Date.now();
      try {
        await fn({ nav, serveur });
        reussis++; console.log(`ok     ${nom} (${Date.now() - t} ms)`);
      } catch (e) {
        echecs.push(nom); console.log(`ÉCHEC  ${nom}\n       ${String(e.message).split('\n').slice(0, 6).join('\n       ')}`);
      }
    }
  };
  try { await Promise.all(Array.from({ length: PARALLELE }, ouvrier)); } finally { await nav.close(); await serveur.arreter(); }
  for (const m of donnees.mesures) console.log(`mesure ${m}`);
  console.log(`\n${reussis} réussis, ${echecs.length} en échec, ${Math.round((Date.now() - debut) / 1000)} s`);
  process.exit(echecs.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
