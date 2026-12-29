'use strict';
// Parcours avec le vrai serveur : comptes, synchronisation, pannes.
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const { MDP, verifier, egal, pause, attendre, appareil, etatDe, niveauUniforme, espionner, jouer, finir, passerAccueil, inscrire, connecter, ouvrirCompte, statut, courriel } = require('./outils');

const clore = async (...l) => { for (const a of l) { const i = a.incidents; await a.ctx.close(); egal(i, [], 'erreurs JavaScript'); } };
const neuf = async (nav, serveur, options) => { const a = await appareil(nav, { serveur, ...options }); await a.page.waitForSelector('#plein:not([hidden]), #home:not([hidden])'); if (await a.page.locator('#passer').isVisible()) await passerAccueil(a.page); await a.page.evaluate(() => { location.hash = '#profil'; }); await a.page.waitForSelector('#compte:not([hidden])'); return a; };
const progression = page => page.evaluate(async () => (await fetch('api/progression')).json());
// Le message d'accueil du compte peut dire « à jour » un instant avant l'envoi : on regarde aussi l'indicateur interne
const ajour = async page => {
  await attendre(() => page.evaluate(() => { const c = JSON.parse(localStorage.getItem('aplomb-compte')); return c && !c.sale && !c.att.length; }), 'progression envoyée');
  await statut(page, 'est à jour');
};
const profil = page => page.evaluate(() => { location.hash = '#profil'; });
const seances = async (page, k, juste = true) => { await espionner(page); await jouer(page, k, () => juste); await finir(page); await profil(page); };
const erreur = (page, champ) => page.locator(`#x-${champ}:not([hidden])`).textContent({ timeout: 4000 });
const s = {};

s['comptes : inscription, erreurs, nom contenant du HTML'] = async ({ nav, serveur }) => {
  const a = await neuf(nav, serveur), { page } = a;
  await ouvrirCompte(page, 'inscription');
  await page.fill('#f-nom', ''); await page.click('#valider');
  verifier(await erreur(page, 'nom') && await erreur(page, 'email') && await erreur(page, 'motdepasse'), 'erreurs du formulaire vide');
  egal(await page.evaluate(() => document.activeElement.id), 'f-nom', 'champ actif après erreur');
  const nom = '<img src=x onerror="window.pirate=1">', email = courriel('html');
  await page.fill('#f-nom', nom); await page.fill('#f-email', 'awa@exemple'); await page.fill('#f-motdepasse', 'court'); await page.click('#valider');
  verifier(await erreur(page, 'email') && /10/.test(await erreur(page, 'motdepasse')), 'erreurs de format');
  await page.fill('#f-email', email); await page.fill('#f-motdepasse', MDP); await page.click('#valider');
  await page.waitForSelector('#home:not([hidden])'); await ajour(page);
  for (const v of ['jour', 'jeux', 'apprendre', 'profil']) { await page.evaluate(x => { location.hash = '#' + x; }, v); await pause(50); }
  egal(await page.evaluate(() => [window.pirate ?? null, document.querySelectorAll('img').length]), [null, 0], 'HTML interprété');
  await page.click('#r-profil'); egal(await page.inputValue('#f-prenom'), nom.slice(0, 40), 'nom dans le formulaire'); await page.click('#fermer');
  verifier(!JSON.stringify(await page.evaluate(() => ({ ...localStorage }))).includes(MDP), 'mot de passe gardé sur l’appareil');
  const b = await neuf(nav, serveur);
  await ouvrirCompte(b.page, 'inscription');
  await b.page.fill('#f-nom', 'B'); await b.page.fill('#f-email', email.toUpperCase()); await b.page.fill('#f-motdepasse', MDP); await b.page.click('#valider');
  verifier(/existe/.test(await erreur(b.page, 'email')), 'e-mail déjà pris');
  await clore(a, b);
};

s['comptes : connexion refusée, puis 429 après des essais répétés'] = async ({ nav, serveur }) => {
  const a = await neuf(nav, serveur); const { email } = await inscrire(a.page);
  const b = await neuf(nav, serveur), { page } = b;
  await ouvrirCompte(page, 'connexion'); await page.fill('#f-email', email);
  let t = '';
  for (let i = 0; i < 9; i++) {
    await page.fill('#f-motdepasse', 'mauvais mot ' + i);
    await Promise.all([page.waitForResponse(/api\/connexion/), page.click('#valider')]);
    await page.waitForSelector('#valider:not([disabled])'); t = await erreur(page, 'forme');
    if (i < 8) verifier(/incorrect/.test(t), `essai ${i + 1} : ${t}`);
  }
  verifier(/Trop de tentatives/.test(t), `neuvième essai : ${t}`);
  await clore(a, b);
};

s['comptes : deux appareils, conflit et fusion'] = async ({ nav, serveur }) => {
  const a = await neuf(nav, serveur), compte = await inscrire(a.page); await ajour(a.page);
  await seances(a.page, 'voc'); await ajour(a.page);
  const voc = (await etatDe(a.page)).idx.voc;
  const b = await neuf(nav, serveur); await connecter(b.page, compte); await ajour(b.page);
  egal((await etatDe(b.page)).idx.voc, voc, 'progression retrouvée');
  await b.ctx.setOffline(true); await seances(b.page, 'ecr');
  await seances(a.page, 'mat'); await ajour(a.page);
  await b.ctx.setOffline(false); await ajour(b.page);
  const e = await etatDe(b.page), srv = await progression(b.page);
  verifier(e.idx.voc === voc && e.idx.ecr > 200 && e.idx.mat > 200, `fusion ${JSON.stringify(e.idx)}`);
  egal(srv.etat.idx, e.idx, 'serveur');
  egal(Object.values(e.jours)[0].slice().sort(), ['ecr', 'mat', 'voc'], 'jours réunis');
  const r = await b.page.evaluate(async () => (await (await fetch('api/resultats')).json()).resultats.map(x => x.competence).sort());
  egal(r, ['ecr', 'mat', 'voc'], 'résultats');
  await clore(a, b);
};

s['comptes : hors ligne, partie jouée, rechargement, retour'] = async ({ nav, serveur }) => {
  const a = await neuf(nav, serveur), { page } = a; await inscrire(page); await ajour(page);
  await a.ctx.route('**/api/**', r => r.abort());
  await seances(page, 'voc'); await statut(page, 'Envoi impossible');
  await page.reload(); await statut(page, 'Envoi impossible');
  verifier((await etatDe(page)).idx.voc > 200, 'partie perdue au rechargement');
  await a.ctx.unroute('**/api/**');
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await ajour(page);
  egal((await progression(page)).etat.idx, (await etatDe(page)).idx, 'serveur');
  await clore(a);
};

s['comptes : serveur absent au chargement, puis revenu'] = async ({ nav, serveur }) => {
  const a = await neuf(nav, serveur), { page } = a; await inscrire(page); await ajour(page);
  await a.ctx.route('**/api/**', r => r.abort()); await page.clock.install(); await page.reload(); await statut(page, 'Envoi impossible');
  await a.ctx.unroute('**/api/**'); 
  // Aucun événement « online » : le réseau, lui, marchait. Petits pas, sinon l'horloge simulée ferait aussi expirer les requêtes.
  for (let i = 0; i < 90; i++) { await page.clock.runFor(1000); await new Promise(f => setTimeout(f, 30)); }
  await statut(page, 'est à jour', 2000);
  await clore(a);
};

s['comptes : session supprimée puis reconnexion'] = async ({ nav, serveur }) => {
  const a = await neuf(nav, serveur), { page } = a, compte = await inscrire(page); await ajour(page);
  await a.ctx.clearCookies();
  await seances(page, 'voc'); await statut(page, 'session a expiré');
  const idx = (await etatDe(page)).idx;
  await connecter(page, compte); await ajour(page);
  egal((await progression(page)).etat.idx, idx, 'progression après reconnexion');
  await clore(a);
};

s['comptes : changement d’utilisateur sans mélange'] = async ({ nav, serveur }) => {
  const a = await neuf(nav, serveur), { page } = a;
  const un = await inscrire(page, { nom: 'Un', email: courriel('un') }); await ajour(page); await seances(page, 'voc'); await ajour(page);
  const idxUn = (await etatDe(page)).idx;
  await page.click('[data-a="sortie"]'); await statut(page, 'déconnecté');
  egal(Object.values((await etatDe(page)).idx), Array(9).fill(200), 'état après déconnexion');
  await inscrire(page, { nom: 'Deux', email: courriel('deux') }); await ajour(page);
  egal(Object.values((await progression(page)).etat.idx), Array(9).fill(200), 'le deuxième compte a reçu la progression du premier');
  egal((await etatDe(page)).profil.prenom, 'Deux', 'prénom');
  await seances(page, 'ecr'); await ajour(page);
  await page.click('[data-a="sortie"]'); await statut(page, 'déconnecté');
  await connecter(page, un); await ajour(page);
  egal((await etatDe(page)).idx, idxUn, 'premier compte retrouvé');
  await clore(a);
};

s['comptes : changement d’utilisateur avec du travail non envoyé'] = async ({ nav, serveur }) => {
  const a = await neuf(nav, serveur), { page } = a;
  const un = await inscrire(page, { nom: 'Un', email: courriel('un') }); await ajour(page);
  await a.ctx.route('**/api/**', r => r.abort());
  await seances(page, 'voc'); const idxUn = (await etatDe(page)).idx;
  await page.click('[data-a="sortie"]'); await statut(page, 'mise de côté', 9000);
  await a.ctx.unroute('**/api/**'); await page.reload(); await page.locator('[data-a="connexion"]:visible, #deja:visible').first().waitFor();
  egal(await page.evaluate(async () => (await fetch('api/moi')).status), 401, 'session fermée au retour du serveur');
  if (await page.locator('#passer').isVisible()) await passerAccueil(page);
  await inscrire(page, { nom: 'Deux', email: courriel('deux') }); await ajour(page);
  egal((await etatDe(page)).idx.voc, 200, 'mélange');
  await page.click('[data-a="sortie"]'); await statut(page, 'déconnecté');
  await connecter(page, un); await ajour(page);
  egal((await progression(page)).etat.idx, idxUn, 'travail mis de côté');
  await clore(a);
};

s['comptes : progression d’invité ajoutée ou laissée de côté'] = async ({ nav, serveur }) => {
  const etat = niveauUniforme(1); etat.idx.voc = 420;
  const a = await neuf(nav, serveur, { etat }); await inscrire(a.page); await ajour(a.page);
  egal((await progression(a.page)).etat.idx.voc, 420, 'progression ajoutée');
  const b = await neuf(nav, serveur, { etat }); await ouvrirCompte(b.page, 'inscription');
  await b.page.fill('#f-nom', 'B'); await b.page.fill('#f-email', courriel('b')); await b.page.fill('#f-motdepasse', MDP); await b.page.uncheck('[name=ajouter]'); await b.page.click('#valider');
  await b.page.waitForSelector('#home:not([hidden])'); await ajour(b.page);
  egal((await etatDe(b.page)).idx.voc, 200, 'progression refusée');
  await b.page.click('[data-a="ajouter"]'); await ajour(b.page);
  egal((await progression(b.page)).etat.idx.voc, 420, 'progression ajoutée ensuite');
  await clore(a, b);
};

s['comptes : export'] = async ({ nav, serveur }) => {
  const a = await neuf(nav, serveur), { page } = a, compte = await inscrire(page); await ajour(page); await seances(page, 'voc'); await ajour(page);
  const [f] = await Promise.all([page.waitForEvent('download'), page.click('[data-a="export"]')]);
  const t = fs.readFileSync(await f.path(), 'utf8'), j = JSON.parse(t);
  egal([j.utilisateur.email, j.resultats.length, j.progression.etat.idx], [compte.email, 1, (await etatDe(page)).idx], 'contenu');
  verifier(!/scrypt|motdepasse|empreinte/.test(t), 'secret dans l’export');
  await clore(a);
};

s['comptes : suppression'] = async ({ nav, serveur }) => {
  const a = await neuf(nav, serveur), { page } = a, compte = await inscrire(page); await ajour(page); await seances(page, 'voc'); await ajour(page);
  const b = await neuf(nav, serveur); await connecter(b.page, compte); await ajour(b.page);
  await page.click('[data-a="suppression"]'); await page.fill('#f-motdepasse', 'pas le bon mot'); await page.click('#valider');
  verifier(/incorrect/.test(await erreur(page, 'motdepasse')), 'mauvais mot de passe');
  await page.fill('#f-motdepasse', MDP); await page.click('#valider');
  await page.waitForSelector('#home:not([hidden])'); await statut(page, 'supprimé');
  const bd = new DatabaseSync(serveur.bd, { readOnly: true });
  egal(bd.prepare('SELECT count(*) n FROM utilisateurs WHERE email = ?').get(compte.email).n, 0, 'compte en base');
  egal(['sessions', 'progressions', 'resultats'].map(t => bd.prepare(`SELECT count(*) n FROM ${t} WHERE utilisateur NOT IN (SELECT id FROM utilisateurs)`).get().n), [0, 0, 0], 'restes en base');
  bd.close();
  verifier(!JSON.stringify(await page.evaluate(() => ({ ...localStorage }))).includes(compte.email), 'e-mail encore sur l’appareil');
  await seances(b.page, 'ecr'); await statut(b.page, 'session a expiré');
  await clore(a, b);
};

// Réponses du serveur simulées sur l'envoi de la progression
const simuler = (page, reponses) => page.route('**/api/progression', async r => {
  if (r.request().method() !== 'PUT' || !reponses.length) return r.continue();
  const x = reponses.shift(); await r.fulfill({ status: x.statut, contentType: 'application/json', body: JSON.stringify(x.corps) });
});
const autre = (v, k) => { const e = niveauUniforme(1); e.idx[k] = 600; e.vu = {}; return { statut: 409, corps: { etat: e, version: v } }; };

s['comptes : deux réponses 409 de suite'] = async ({ nav, serveur }) => {
  const a = await neuf(nav, serveur), { page } = a; await inscrire(page); await ajour(page);
  const v = (await progression(page)).version, reste = [autre(v, 'his'), autre(v, 'sit')];
  await simuler(page, reste); await seances(page, 'voc');
  await attendre(() => !reste.length, 'deux envois');
  const e = await attendre(async () => { const x = await etatDe(page); return x.idx.sit === 600 && x; }, 'fusion du second conflit');
  verifier(e.idx.his === 600 && e.idx.voc > 200, `fusion ${JSON.stringify(e.idx)}`);
  await page.evaluate(() => window.dispatchEvent(new Event('online'))); await ajour(page);
  egal((await progression(page)).etat.idx, e.idx, 'serveur');
  await clore(a);
};

for (const [code, texte] of [[429, 'Trop de tentatives.'], [500, 'Problème.'], [413, 'La progression dépasse la taille permise.']]) {
  s[`comptes : réponse ${code} à l’envoi, rien n’est perdu`] = async ({ nav, serveur }) => {
    const a = await neuf(nav, serveur), { page } = a; await inscrire(page); await ajour(page);
    const reste = [{ statut: code, corps: { erreur: texte } }];
    await simuler(page, reste); await seances(page, 'voc'); await statut(page, 'Envoi impossible');
    const idx = (await etatDe(page)).idx;
    await page.evaluate(() => window.dispatchEvent(new Event('online'))); await ajour(page);
    egal((await progression(page)).etat.idx, idx, 'serveur');
    await clore(a);
  };
}

s['comptes : très grosse progression allégée avant l’envoi'] = async ({ nav, serveur }) => {
  const etat = niveauUniforme(1); etat.idx.voc = 420;
  for (let i = 0; i < 600; i++) { etat.rate['v' + i] = { t: 'é'.repeat(80), w: 'à'.repeat(80) }; }
  const a = await neuf(nav, serveur, { etat }); await inscrire(a.page); await ajour(a.page);
  egal((await progression(a.page)).etat.idx.voc, 420, 'serveur');
  await clore(a);
};

s['comptes : deux onglets'] = async ({ nav, serveur }) => {
  const a = await neuf(nav, serveur), { page } = a; await inscrire(page); await ajour(page);
  const p2 = await a.ctx.newPage(); p2.setDefaultTimeout(6000); await p2.goto(serveur.url + '#profil'); await ajour(p2);
  await seances(page, 'voc'); await ajour(page);
  const voc = (await etatDe(page)).idx.voc;
  await seances(p2, 'ecr'); await ajour(p2);
  const e = await progression(p2);
  verifier(e.etat.idx.voc === voc && e.etat.idx.ecr > 200, `progression ${JSON.stringify(e.etat.idx)}`);
  await p2.click('[data-a="sortie"]'); await statut(p2, 'déconnecté');
  await page.waitForSelector('[data-a="connexion"]');
  await clore(a);
};

s['comptes : deux onglets jouent en même temps'] = async ({ nav, serveur }) => {
  const a = await neuf(nav, serveur), { page } = a; await inscrire(page); await ajour(page);
  const p2 = await a.ctx.newPage(); p2.setDefaultTimeout(6000); await p2.goto(serveur.url + '#jeux'); await p2.waitForSelector('#games .card');
  await espionner(p2); await p2.click('#games [data-k="ecr"]'); await p2.click('#jouer'); // partie ouverte dans l'onglet 2
  await seances(page, 'voc'); await ajour(page);
  const voc = (await etatDe(page)).idx.voc;
  await p2.click('#quit'); await profil(p2);
  await seances(p2, 'ecr'); await ajour(p2);
  const e = (await progression(p2)).etat.idx;
  verifier(e.voc === voc && e.ecr > 200, `le gain du premier onglet est perdu : voc ${voc} → ${e.voc}`);
  await clore(a);
};

module.exports = s;
