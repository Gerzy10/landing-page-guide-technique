'use strict';
// Parcours sans serveur : la page est ouverte par file://.
const { JEUX, INDICES, verifier, egal, pause, attendre, appareil, etatDe, niveauUniforme, repondre, espionner, jouer, finir, passerAccueil } = require('./outils');

const ANCIEN = { idx: { voc: 350 }, jours: {}, vu: {}, rate: {}, chrono: true };
const clore = async a => { const i = a.incidents; await a.ctx.close(); egal(i, [], 'erreurs JavaScript'); };
const sansMotDePasse = async page => {
  egal(await page.locator('input[type=password]').count(), 0, 'champ mot de passe sans serveur');
  verifier(await page.locator('#compte').isHidden(), 'le bloc compte est visible sans serveur');
};
const scenarios = {};

scenarios['local : première visite, prénom, puis passer'] = async ({ nav }) => {
  const a = await appareil(nav), { page } = a;
  await page.waitForSelector('#plein:not([hidden])');
  await sansMotDePasse(page);
  verifier(await page.locator('#deja').isHidden(), '« J’ai déjà un compte » visible sans serveur');
  await page.fill('#f-prenom', 'Koffi'); await page.click('.puces label:has([value="etudes"])'); await page.click('#valider');
  await page.click('#passer');
  await page.waitForSelector('#home:not([hidden])');
  verifier((await page.textContent('#date')).includes('Koffi'), 'prénom absent de l’accueil');
  for (const v of ['jour', 'jeux', 'apprendre', 'profil']) { await page.click(`#tabs a[href="#${v}"]`); await page.waitForSelector(`#v-${v}:not([hidden])`); await sansMotDePasse(page); }
  egal((await etatDe(page)).profil, { prenom: 'Koffi', metier: 'etudes' }, 'profil');
  await page.reload(); await page.waitForSelector('#home:not([hidden])');
  verifier(await page.locator('#plein').isHidden(), 'l’accueil revient à la deuxième visite');
  await clore(a);
};

for (const [nom, suite, attendu] of [['tout juste', () => true, 500], ['tout faux', () => false, 200], ['juste puis faux', i => i % 2 === 0, 350], ['faux puis juste', i => i % 2 === 1, 260]]) {
  scenarios[`local : test de positionnement, ${nom}`] = async ({ nav }) => {
    const a = await appareil(nav), { page } = a;
    await espionner(page);
    await page.click('#valider'); await page.click('#valider');
    for (let i = 0; i < 6; i++) { await repondre(page, suite(i)); await page.click('#next'); }
    await page.waitForSelector('#end:not([hidden])');
    const e = await etatDe(page);
    egal([e.idx.voc, e.idx.con, e.idx.mat], [attendu, attendu, attendu], 'indices après le test');
    egal(JEUX.filter(k => !['voc', 'con', 'mat'].includes(k)).map(k => e.idx[k]), [200, 200, 200, 200, 200, 200], 'autres indices');
    await finir(page);
    await clore(a);
  };
}

scenarios['local : quitter le test au milieu ne perd rien'] = async ({ nav }) => {
  const a = await appareil(nav), { page } = a;
  await espionner(page);
  await page.click('#valider'); await page.click('#valider');
  await repondre(page, true); await page.click('#next'); await page.click('#quit');
  await page.waitForSelector('#home:not([hidden])');
  egal((await etatDe(page)).idx.voc, 200, 'indice');
  await page.evaluate(() => { location.hash = '#profil'; });
  verifier(await page.locator('#r-test').isVisible(), 'le test n’est plus proposé');
  await clore(a);
};

scenarios['local : ancien utilisateur, données d’avant'] = async ({ nav }) => {
  const a = await appareil(nav, { etat: ANCIEN }), { page } = a;
  await page.waitForSelector('#home:not([hidden])');
  verifier(await page.locator('#plein').isHidden(), 'l’accueil de première visite s’affiche');
  await espionner(page);
  await jouer(page, 'voc', () => true);
  const e = await etatDe(page);
  verifier(e.idx.voc > 350 && e.idx.his === 200, `indices ${JSON.stringify(e.idx)}`);
  await finir(page); await sansMotDePasse(page);
  await clore(a);
};

for (const abime of ['pas du json', '[]', 'null', '{"idx":null,"jours":[],"vu":3,"rate":"x"}', '{"idx":{"voc":"9","his":1e9,"zzz":4},"vu":{"v1":-4},"rate":{"v1":null}}']) {
  scenarios[`local : données abîmées ${abime.slice(0, 24)}`] = async ({ nav }) => {
    const a = await appareil(nav), { page } = a;
    await page.evaluate(t => localStorage.setItem('aplomb-v1', t), abime);
    await page.reload();
    await page.waitForSelector('#home:not([hidden]), #plein:not([hidden])');
    if (await page.locator('#passer').isVisible()) await passerAccueil(page);
    await page.evaluate(() => { location.hash = '#jeux'; });
    verifier(await page.locator('#games .card').count() === 9, 'jeux absents');
    await clore(a);
  };
}

for (const n of [1, 3, 5]) for (const juste of [true, false]) {
  scenarios[`local : neuf jeux, niveau ${n}, ${juste ? 'tout juste' : 'tout faux'}`] = async ({ nav }) => {
    const a = await appareil(nav, { etat: niveauUniforme(n) }), { page } = a;
    await espionner(page);
    for (const k of JEUX) {
      const total = await jouer(page, k, () => juste), e = await etatDe(page);
      verifier((await page.textContent('#end')).includes(`${juste ? total : 0}/${total}`), `${k} : bilan « ${await page.textContent('#end')} »`);
      const d = e.idx[k] - INDICES[n];
      // Une situation « défendable » rapporte 4 points sans être juste
      verifier(juste ? d >= 14 * total && d <= 22 * total : k === 'sit' ? d <= 12 : d === -10 * total, `${k} : indice ${INDICES[n]} → ${e.idx[k]}`);
      if (!juste && k !== 'mem') verifier(Object.keys(e.rate).length > 0, `${k} : aucune erreur gardée`);
      await finir(page);
    }
    const jour = Object.values((await etatDe(page)).jours)[0];
    egal([...jour].sort(), [...JEUX].sort(), 'jeux du jour');
    await clore(a);
  };
}

scenarios['local : le son démarre au clic et mène aux questions'] = async ({ nav }) => {
  const a = await appareil(nav, { etat: ANCIEN }), { page } = a;
  // L'élément audio n'est pas dans la page : on le saisit à sa première lecture
  await page.evaluate(() => { const p = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { globalThis.__son = this; return p.call(this); }; });
  await page.evaluate(() => { location.hash = '#jeux'; });
  await page.click('#games [data-k="eco"]'); await page.click('#jouer');
  await attendre(() => page.evaluate(() => globalThis.__son?.currentTime > .2 && !globalThis.__son.paused), 'lecture après « Jouer »');
  egal(await page.getAttribute('#pp', 'aria-label'), 'Pause', 'bouton');
  await page.click('#pp');
  verifier(await page.evaluate(() => globalThis.__son.paused), 'pause sans effet');
  await page.click('#vit');
  await page.click('#pp');
  egal(await page.evaluate(() => globalThis.__son.playbackRate), 1.25, 'vitesse');
  await page.evaluate(() => { globalThis.__son.currentTime = globalThis.__son.duration - .3; });
  await page.waitForSelector('#re');
  verifier(await page.evaluate(() => globalThis.__son.paused), 'le son continue pendant les questions');
  await page.click('#re');
  await attendre(() => page.evaluate(() => !globalThis.__son.paused), 'réécoute');
  await page.click('#quit');
  verifier(await page.evaluate(() => globalThis.__son.paused), 'le son continue après avoir quitté');
  await clore(a);
};

scenarios['local : lire le texte pendant l’écoute'] = async ({ nav }) => {
  const a = await appareil(nav, { etat: ANCIEN }), { page } = a;
  await page.evaluate(() => { const p = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { globalThis.__son = this; return p.call(this); }; });
  await page.evaluate(() => { location.hash = '#jeux'; });
  await page.click('#games [data-k="eco"]'); await page.click('#jouer');
  await attendre(() => page.evaluate(() => globalThis.__son?.duration > 0), 'chargement du son');
  await page.click('#voir');
  verifier(await page.locator('#txt').isVisible(), 'texte invisible');
  verifier((await page.textContent('#txt')).length > 200, 'texte vide');
  // Qui lit ne doit pas être envoyé aux questions quand le son se termine
  await page.evaluate(() => { globalThis.__son.currentTime = globalThis.__son.duration - .2; }); await pause(900);
  verifier(await page.locator('#txt').count(), 'la fin du son ferme le texte en cours de lecture');
  await clore(a);
};

scenarios['local : un son absent laisse lire le texte'] = async ({ nav }) => {
  const a = await appareil(nav, { etat: ANCIEN }), { page } = a;
  await page.route('**/audio/*', r => r.abort());
  await page.evaluate(() => { location.hash = '#jeux'; });
  await page.click('#games [data-k="eco"]'); await page.click('#jouer');
  await page.waitForSelector('#err:not([hidden])');
  await page.click('#voir'); await page.click('#lu');
  await page.waitForSelector('#opts');
  await clore(a);
};

scenarios['local : passage de niveau'] = async ({ nav }) => {
  for (const [idx, n, nom] of [[295, 2, 'Junior'], [495, 3, 'Confirmé'], [695, 4, 'Principal'], [845, 5, 'Expert']]) {
    const e = niveauUniforme(1); e.idx.voc = idx;
    const a = await appareil(nav, { etat: e }), { page } = a;
    await espionner(page); await jouer(page, 'voc', () => true);
    const t = await page.textContent('#end');
    verifier(t.includes(`te voilà ${nom}`) && t.includes(`Niveau ${n} atteint`), `bilan : ${t}`);
    await clore(a);
  }
};

scenarios['local : deux parties de suite ne reposent pas les mêmes questions'] = async ({ nav }) => {
  const a = await appareil(nav, { etat: { ...ANCIEN, idx: Object.fromEntries(JEUX.map(k => [k, 600])) } }), { page } = a;
  await espionner(page);
  // Tout faux : même une erreur doit attendre quelques parties avant de revenir
  for (const k of ['voc', 'ecr', 'sit']) {
    const vus = [];
    for (let n = 0; n < 3; n++) {
      const avant = (await etatDe(page)).vu; await jouer(page, k, () => false); await finir(page); const apres = (await etatDe(page)).vu;
      vus.push(...Object.keys(apres).filter(i => apres[i] !== avant[i]));
    }
    egal(vus.length, new Set(vus).size, `${k} : questions revenues trop tôt`);
  }
  const e = await etatDe(page); verifier(e.no > 9 && Object.keys(e.der).length > 30, 'dernière apparition non enregistrée');
  await page.reload(); await page.waitForSelector('#home:not([hidden])');
  egal((await etatDe(page)).der, e.der, 'dernières apparitions perdues au rechargement');
  await clore(a);
};
scenarios['local : bornes de l’indice et niveau perdu'] = async ({ nav }) => {
  const e = niveauUniforme(1); e.idx.voc = 995; e.idx.ecr = 5; e.idx.con = 305;
  const a = await appareil(nav, { etat: e }), { page } = a;
  await espionner(page);
  await jouer(page, 'voc', () => true); await finir(page);
  await jouer(page, 'ecr', () => false); await finir(page);
  await jouer(page, 'con', () => false);
  const t = await page.textContent('#end');
  verifier(!t.includes('Bravo'), 'félicitations après une baisse');
  const s = await etatDe(page);
  egal([s.idx.voc, s.idx.ecr, s.idx.con], [1000, 0, 255], 'indices');
  await clore(a);
};

scenarios['local : séance du jour, quitter et reprendre'] = async ({ nav }) => {
  const a = await appareil(nav, { etat: ANCIEN }), { page } = a;
  await espionner(page);
  const seance = await page.locator('#today .card').evaluateAll(l => l.map(b => b.dataset.k));
  egal(seance.length, 4, 'jeux de la séance');
  const une = async (k) => {
    await page.click('#jouer');
    if (k === 'mem') await page.evaluate(() => globalThis.__noter());
    if (['his', 'eco', 'mem'].includes(k)) await page.click('#lu');
    const total = Number(/sur (\d+)/.exec(await page.textContent('#where'))[1]);
    for (let i = 0; i < total; i++) { await repondre(page, true); await page.click('#next'); }
  };
  await page.click('#go'); await une(seance[0]); await page.click('#e1');
  await page.click('#jouer'); await page.click('#quit'); // abandon du deuxième jeu
  egal(await page.textContent('#go'), 'Continuer', 'bouton');
  await page.reload(); await espionner(page);
  egal(await page.textContent('#plan'), '1 sur 4 terminé', 'séance après rechargement');
  await page.click('#go');
  for (const k of seance.slice(1)) { await une(k); await page.click('#e1'); }
  await page.waitForSelector('#home:not([hidden])');
  egal(await page.textContent('#go'), 'Refaire la séance', 'bouton en fin de séance');
  verifier(/^1 jour /.test(await page.textContent('#streak')), 'série');
  await clore(a);
};

scenarios['local : chronomètre, temps écoulé et réglage'] = async ({ nav }) => {
  const a = await appareil(nav, { etat: ANCIEN }), { page } = a;
  await page.clock.install();
  await page.evaluate(() => { location.hash = '#jeux'; });
  await page.click('#games [data-k="voc"]'); await page.click('#jouer');
  await page.clock.runFor(21000);
  await page.waitForSelector('#next');
  verifier((await page.textContent('#say')).includes('Temps écoulé'), 'message');
  await page.click('#quit'); await page.evaluate(() => { location.hash = '#profil'; });
  await page.uncheck('#chrono'); await page.evaluate(() => { location.hash = '#jeux'; });
  await page.click('#games [data-k="voc"]'); await page.click('#jouer');
  await page.clock.runFor(60000);
  egal(await page.locator('#next').count(), 0, 'question fermée sans chronomètre');
  await clore(a);
};

scenarios['local : une erreur revient en priorité et s’efface une fois corrigée'] = async ({ nav }) => {
  const e = niveauUniforme(1); e.rate = { v21: { t: 'x', w: 'y' }, v22: { t: '<img src=x onerror=alert(1)>', w: 'z' } }; e.vu = { v21: 3, v22: 3 };
  const a = await appareil(nav, { etat: e }), { page } = a;
  await espionner(page);
  await page.evaluate(() => { location.hash = '#profil'; });
  egal(await page.locator('#miss img').count(), 0, 'HTML interprété dans les erreurs');
  await jouer(page, 'voc', () => true);
  egal((await etatDe(page)).rate, {}, 'erreurs restantes');
  await clore(a);
};

scenarios['local : saisie au clavier et valeurs limites'] = async ({ nav }) => {
  const a = await appareil(nav, { etat: ANCIEN }), { page } = a;
  await page.evaluate(() => { location.hash = '#jeux'; });
  await page.click('#games [data-k="mat"]'); await page.keyboard.press('Tab');
  await page.click('#jouer');
  await page.keyboard.press('Enter');
  egal(await page.locator('#next').count(), 0, 'réponse vide envoyée');
  await page.keyboard.type('1,,.5'); await page.keyboard.press('Backspace'); await page.keyboard.type('72345678999');
  egal(await page.textContent('#val'), '1,7234567', 'affichage');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#next');
  await page.keyboard.press('Enter');
  await attendre(async () => (await page.textContent('#where')).includes('2 sur'), 'question suivante à la touche Entrée');
  await clore(a);
};

scenarios['local : lire un dossier, refaire le calcul, répondre'] = async ({ nav }) => {
  const a = await appareil(nav, { etat: ANCIEN }), { page } = a;
  await page.waitForSelector('#semaine button');
  await page.evaluate(() => { location.hash = '#apprendre'; });
  egal(await page.locator('#r-dossiers button').count(), await page.evaluate(() => DOSSIERS.length), 'dossiers affichés');
  await page.click('#r-dossiers [data-h="d8"]');
  egal(await page.locator('.tale h3').count(), 7, 'cinq sections, le calcul et les histoires liées');
  verifier(await page.locator('.fig svg').isVisible() && await page.locator('.calcul ol').isHidden(), 'schéma visible, solution cachée');
  await page.click('.calcul summary'); verifier(await page.locator('.calcul ol').isVisible(), 'solution dépliée');
  await page.click('#lu');
  for (let i = 0; i < 5; i++) { await repondre(page, true); await page.click('#next'); }
  verifier((await page.textContent('#end')).includes('5/5'), 'bilan du dossier');
  egal(await page.textContent('#e3'), 'Lire un autre dossier', 'suite proposée');
  await page.click('#e3'); egal(await page.textContent('#where'), 'Dossier', 'autre dossier ouvert');
  await page.click('.aussi button'); egal(await page.textContent('#where'), 'Histoires', 'histoire liée ouverte');
  verifier((await page.textContent('.aussi')).includes('Pour aller plus loin'), 'retour vers le dossier');
  await page.click('#quit'); await page.waitForSelector('#home:not([hidden])');
  verifier((await page.textContent('#r-dossiers [data-h="d8"]')).includes('lu'), 'dossier marqué lu');
  await clore(a);
};

scenarios['local : histoires de la bibliothèque'] = async ({ nav }) => {
  const a = await appareil(nav, { etat: ANCIEN }), { page } = a;
  await page.evaluate(() => { location.hash = '#apprendre'; });
  const ids = await page.locator('#frise button').evaluateAll(l => l.map(b => b.dataset.h));
  egal(ids.length, await page.evaluate(() => HISTOIRES.length), 'histoires listées');
  verifier(await page.evaluate(() => HISTOIRES.every(h => ['acc', 'inv', 'ing', 'txt', 'fut', 'lec'].includes(h.th) && Number.isInteger(h.an))), 'histoire sans collection ou sans année');
  await page.click('#rayons [data-r="histoires"]');
  for (const f of await page.locator('#filtres button').evaluateAll(l => l.map(b => b.dataset.f))) {
    await page.click(`[data-f="${f}"]`);
    egal(await page.locator('#frise button').count(), await page.evaluate(f => HISTOIRES.filter(h => f === 'tout' || (f === 'af' ? h.af : h.th === f)).length, f), `filtre ${f}`);
  }
  await page.click('[data-f="tout"]');
  await page.click('#frise [data-h="a9"]');
  await page.waitForSelector('.tale');
  verifier(await page.getAttribute('.tale a', 'rel') === 'noopener', 'lien');
  await pause(100); await page.click('#quit');
  await clore(a);
};

scenarios['local : fin de partie, refaire ou changer'] = async ({ nav }) => {
  const a = await appareil(nav, { etat: ANCIEN }), { page } = a;
  const jouer = async () => { // répond au hasard et rend les questions vues
    const vues = [];
    for (;;) {
      await page.waitForSelector('#opts button:visible, #lu:visible, #end:visible');
      if (await page.isVisible('#end')) return vues;
      if (await page.isVisible('#lu')) { await page.click('#lu'); continue; }
      vues.push(await page.textContent('#q')); await page.click('#opts button >> nth=0'); await page.click('#next');
    }
  };
  const etat = () => page.evaluate(() => { const { idx, vu, rate } = JSON.parse(localStorage['aplomb-v1']); return JSON.stringify({ idx, vu, rate }); });
  await page.evaluate(() => { location.hash = '#jeux'; });
  await page.click('#games [data-k="voc"]'); await page.click('#jouer');
  const un = await jouer(), avant = await etat();
  await page.click('#e2'); verifier((await page.textContent('#where')).includes('entraînement'), 'mention entraînement');
  egal(await jouer(), un, 'mêmes questions, même ordre'); egal(await etat(), avant, 'refaire ne change rien à la progression');
  verifier((await page.textContent('#end')).includes('Premier essai'), 'comparaison');
  await page.click('#e3'); await page.click('#jouer');
  verifier(JSON.stringify(await jouer()) !== JSON.stringify(un), 'nouvelles questions'); verifier(await etat() !== avant, 'la nouvelle partie compte');
  await page.click('#e1');
  await page.evaluate(() => { location.hash = '#apprendre'; }); await page.click('#rayons [data-r="histoires"]'); await page.click('#frise [data-h="g1"]');
  await jouer(); const lu = 'Le cahier de chantier de la pyramide';
  await page.click('#e2'); await page.waitForSelector('.tale'); egal(await page.textContent('#q'), lu, 'même histoire'); await jouer();
  await page.click('#e3'); await page.waitForSelector('.tale'); verifier(await page.textContent('#q') !== lu, 'autre histoire'); await jouer();
  await page.click('#e1'); await page.waitForSelector('#frise');
  await page.evaluate(() => { location.hash = '#jour'; }); await page.click('#go');
  verifier(/jeu \d sur 4/.test(await page.textContent('#where')), 'place dans la séance');
  await clore(a);
};

module.exports = scenarios;
