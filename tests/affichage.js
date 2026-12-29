'use strict';
// Débordements, contrastes, étiquettes et clavier, sur chaque écran. CAPTURES=dossier garde les images.
const path = require('node:path');
const { verifier, egal, appareil, niveauUniforme, espionner, repondre, passerAccueil, ouvrirCompte } = require('./outils');
const CAPTURES = process.env.CAPTURES;

// Exécuté dans la page : texte trop peu contrasté, contenu qui dépasse, champs sans nom, cibles trop petites
function examiner() {
  const p = [], large = document.documentElement.clientWidth;
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgba = v => { c.clearRect(0, 0, 1, 1); c.fillStyle = v; c.fillRect(0, 0, 1, 1); const d = c.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const poser = (a, b) => [0, 1, 2].map(i => a[i] * a[3] + b[i] * (1 - a[3]));
  const lum = v => { const [r, g, b] = v.map(x => (x /= 255) <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
  const visible = e => e.checkVisibility({ opacityProperty: false, visibilityProperty: true }) && e.getClientRects().length;
  const nom = e => `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${typeof e.className === 'string' && e.className ? '.' + e.className.split(' ')[0] : ''} « ${(e.textContent || '').trim().slice(0, 30)} »`;
  if (document.documentElement.scrollWidth > large) p.push(`la page défile de côté : ${document.documentElement.scrollWidth} > ${large}`);
  for (const e of document.body.querySelectorAll('*')) {
    if (!visible(e) || e.closest('svg, script')) continue;
    const r = e.getBoundingClientRect();
    const rangee = e.closest('#filtres'); // sur téléphone, cette rangée défile exprès
    if (!rangee && (r.right > large + 1 || r.left < -1)) p.push(`dépasse : ${nom(e)}`);
    if (!rangee && e.scrollWidth > e.clientWidth + 2 && e.clientWidth && getComputedStyle(e).display !== 'inline' && !['INPUT'].includes(e.tagName)) p.push(`contenu plus large que sa boîte : ${nom(e)}`);
    if (['BUTTON', 'A', 'INPUT'].includes(e.tagName) && !(e.labels?.length || e.getAttribute('aria-label') || e.textContent.trim())) p.push(`sans nom : ${nom(e)}`);
    if (e.tagName === 'BUTTON' && r.height < 44) p.push(`bouton haut de ${r.height.toFixed(0)} px : ${nom(e)}`);
    if (![...e.childNodes].some(t => t.nodeType === 3 && t.data.trim())) continue;
    const st = getComputedStyle(e), fonds = []; let o = 1;
    for (let x = e; x; x = x.parentElement) { const s = getComputedStyle(x); o *= Number(s.opacity); const f = rgba(s.backgroundColor); if (f[3]) { fonds.push(f); if (f[3] === 1) break; } }
    let fond = [255, 255, 255]; for (const f of fonds.reverse()) fond = poser(f, fond);
    const t = rgba(st.color); t[3] *= o; const a = lum(poser(t, fond)), b = lum(fond), k = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
    const gros = parseFloat(st.fontSize) >= 24 || (parseFloat(st.fontSize) >= 18.66 && Number(st.fontWeight) >= 700);
    if (k < (gros ? 3 : 4.5) - .01 && !e.closest('[disabled]')) p.push(`contraste ${k.toFixed(2)} : ${nom(e)}`);
  }
  if (document.querySelectorAll('main:not([hidden]) h1, main:not([hidden]) h2').length === 0) p.push('aucun titre');
  return [...new Set(p)];
}

const s = {};
for (const largeur of [360, 720, 1200]) for (const mode of ['light', 'dark']) {
  const options = { viewport: { width: largeur, height: 800 }, colorScheme: mode };
  const controler = async (page, ou, defauts) => {
    if (CAPTURES) await page.screenshot({ path: path.join(CAPTURES, `${largeur}-${mode}-${ou}.png`), fullPage: true });
    defauts.push(...(await page.evaluate(examiner)).map(x => `${ou} : ${x}`));
  };
  s[`affichage : rubriques et comptes, ${largeur} px, ${mode}`] = async ({ nav, serveur }) => {
    const d = [], a = await appareil(nav, { serveur, ...options }), { page } = a;
    await page.waitForSelector('#deja:not([hidden])'); await controler(page, 'bienvenue', d);
    await page.click('#valider'); await controler(page, 'test', d); await passerAccueil(page);
    await page.evaluate(e => localStorage.setItem('aplomb-v1', JSON.stringify(e)), { ...niveauUniforme(3), rate: { v1: { t: 'Foisonnement', w: 'Une explication.' } }, profil: { prenom: 'Unprénomextrêmementlongsansaucuneespace', metier: 'etudes' } });
    await page.reload(); await page.waitForSelector('#compte:not([hidden])', { state: 'attached' });
    for (const r of ['histoires', 'expression']) { await page.evaluate(() => { location.hash = '#apprendre'; }); await page.click(`#rayons [data-r="${r}"]`); await controler(page, r, d); }
    for (const v of ['jour', 'jeux', 'apprendre', 'profil']) { await page.evaluate(x => { location.hash = '#' + x; }, v); await page.waitForSelector(`#v-${v}:not([hidden])`); await controler(page, v, d); }
    for (const v of ['inscription', 'connexion']) { await page.waitForSelector(`[data-a="${v}"]`); await ouvrirCompte(page, v); await page.click('#valider'); await controler(page, v, d); await page.click('#fermer'); }
    await a.ctx.close(); egal(d, [], 'défauts');
  };
  s[`affichage : neuf jeux, ${largeur} px, ${mode}`] = async ({ nav }) => {
    const d = [], a = await appareil(nav, { etat: niveauUniforme(5), ...options }), { page } = a; await espionner(page);
    for (const k of ['his', 'eco', 'sit', 'est', 'con', 'mem', 'mat', 'ecr', 'voc']) {
      await page.evaluate(() => { location.hash = '#jeux'; }); await page.click(`#games [data-k="${k}"]`); await controler(page, k + '-intro', d); await page.click('#jouer');
      if (['his', 'eco', 'mem'].includes(k)) { if (k === 'mem') await page.evaluate(() => globalThis.__noter()); if (k === 'eco') await page.click('#voir'); await controler(page, k + '-ecran', d); await page.click('#lu'); }
      await controler(page, k + '-question', d); await repondre(page, k !== 'sit' && k !== 'con'); await controler(page, k + '-reponse', d); await page.click('#quit');
    }
    for (const k of ['d3', 'd8', 'd16']) {
      await page.evaluate(() => { location.hash = '#apprendre'; }); await page.click(`#r-dossiers [data-h="${k}"]`); await page.click('.calcul summary'); await controler(page, k, d); await page.click('#quit');
    }
    await a.ctx.close(); egal(d, [], 'défauts');
  };
}

s['clavier : une partie entière sans souris, focus toujours visible'] = async ({ nav }) => {
  const a = await appareil(nav, { etat: niveauUniforme(1), viewport: { width: 1200, height: 800 } }), { page } = a;
  const actif = () => page.evaluate(() => { const e = document.activeElement; return { id: e.id, k: e.dataset.k, balise: e.tagName, contour: getComputedStyle(e).outlineStyle, opt: e.classList.contains('opt') }; });
  const aller = async (test, quoi) => { for (let i = 0; i < 40; i++) { await page.keyboard.press('Tab'); const x = await actif(); if (['BUTTON', 'A', 'INPUT'].includes(x.balise)) verifier(x.contour !== 'none', `focus invisible sur ${JSON.stringify(x)}`); if (test(x)) return; } throw new Error('inaccessible au clavier : ' + quoi); };
  await page.evaluate(() => { location.hash = '#jeux'; });
  await aller(x => x.k === 'voc', 'carte Vocabulaire'); await page.keyboard.press('Enter');
  await aller(x => x.id === 'jouer', 'Jouer'); await page.keyboard.press('Enter');
  for (let i = 0; i < 5; i++) { await aller(x => x.opt, 'réponse'); await page.keyboard.press('Space'); await page.waitForSelector('#next'); egal((await actif()).id, 'next', 'focus après la réponse'); await page.keyboard.press('Enter'); }
  await page.waitForSelector('#end:not([hidden])'); await aller(x => x.id === 'e1', 'Terminer'); await page.keyboard.press('Enter');
  await page.waitForSelector('#home:not([hidden])'); await a.ctx.close();
};
s['clavier : formulaire d’inscription'] = async ({ nav, serveur }) => {
  const a = await appareil(nav, { serveur }), { page } = a; await page.waitForSelector('#deja:not([hidden])'); await passerAccueil(page); await ouvrirCompte(page, 'inscription');
  const t = async x => { await page.keyboard.press('Tab'); egal(await page.evaluate(() => document.activeElement.name || document.activeElement.id), x, 'ordre des champs'); };
  await page.focus('#fermer'); await t('nom'); await page.keyboard.type('Clavier'); await t('email'); await page.keyboard.type(`clavier-${Date.now()}@exemple.test`);
  await t('motdepasse'); await page.keyboard.type('un mot de passe long'); await t('oeil'); await page.keyboard.press('Space'); egal(await page.getAttribute('#f-motdepasse', 'type'), 'text', 'afficher');
  await t('metier'); await page.keyboard.press('ArrowRight'); await page.focus('#f-motdepasse'); await page.keyboard.press('Enter');
  await page.waitForSelector('#home:not([hidden])'); await a.ctx.close();
};
module.exports = s;
