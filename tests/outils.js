'use strict';
// Aides communes aux tests de bout en bout : serveur réel, navigateur, parties jouées.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const RACINE = path.join(__dirname, '..');
const APP = path.join(RACINE, 'app');
const FICHIERS = ['contenu', 'expert', 'afrique', 'ecoute', 'contenu-plus', 'recits-plus', 'exploits', 'ingenieurs', 'horizons', 'complements', 'dossiers'];
const TABLEAUX = ['VOCABULAIRE', 'CONVERSATION', 'ECRIT', 'RELEVES', 'CALCULS', 'HISTOIRES', 'SITUATIONS', 'ESTIMATIONS', 'REGLES', 'REFORMULATIONS', 'DIALOGUES', 'DOSSIERS'];
const JEUX = ['his', 'eco', 'sit', 'est', 'con', 'mem', 'mat', 'ecr', 'voc'];
const INDICES = { 1: 200, 2: 350, 3: 550, 4: 750, 5: 900 };

function verifier(condition, message) { if (!condition) throw new Error(message); }
function egal(obtenu, attendu, message) {
  const o = JSON.stringify(obtenu), a = JSON.stringify(attendu);
  if (o !== a) throw new Error(`${message} : attendu ${a}, obtenu ${o}`);
}
const pause = ms => new Promise(f => setTimeout(f, ms));
async function attendre(fn, message, delai = 6000) {
  const fin = Date.now() + delai;
  let v;
  while (Date.now() < fin) { v = await fn(); if (v) return v; await pause(50); }
  throw new Error(`Délai dépassé : ${message}`);
}

// Charge les six fichiers de contenu dans l'ordre de index.html, comme le fait le navigateur
function chargerContenu() {
  const c = vm.createContext({});
  for (const f of FICHIERS) vm.runInContext(fs.readFileSync(path.join(APP, f + '.js'), 'utf8'), c, { filename: f + '.js' });
  return vm.runInContext(`({${TABLEAUX.join(',')}})`, c);
}

// Démarre le vrai serveur sur un port libre, base temporaire effacée à l'arrêt
async function demarrerServeur(env = {}) {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'aplomb-e2e-'));
  const p = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(RACINE, 'serveur', 'index.js')],
    { env: { ...process.env, PORT: '0', APLOMB_BD: path.join(dossier, 'test.db'), APLOMB_PROXY: '1', ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  let journal = '';
  p.stdout.on('data', d => { journal += d; });
  p.stderr.on('data', d => { journal += d; });
  const m = await attendre(() => /http:\/\/localhost:(\d+)/.exec(journal) || (p.exitCode !== null && [, 0]), 'démarrage du serveur');
  verifier(m[1], `le serveur ne démarre pas : ${journal}`);
  return {
    url: `http://localhost:${m[1]}/`, port: Number(m[1]), dossier, bd: path.join(dossier, 'test.db'),
    journal: () => journal,
    async arreter() {
      if (p.exitCode === null) { p.kill('SIGTERM'); await new Promise(f => p.on('exit', f)); }
      fs.rmSync(dossier, { recursive: true, force: true });
    },
  };
}

let suite = 0;
// Chaque appareil reçoit sa propre adresse (X-Forwarded-For) : les limites par adresse ne se mélangent pas entre scénarios
const adresse = () => `10.9.${Math.floor(++suite / 250)}.${suite % 250 + 1}`;
const courriel = nom => `${nom}-${Date.now().toString(36)}-${++suite}@exemple.test`;

async function appareil(nav, { etat, serveur, ...options } = {}) {
  const ctx = await nav.newContext({ viewport: { width: 412, height: 860 }, locale: 'fr-FR', reducedMotion: 'reduce', ...options, ...(serveur ? { extraHTTPHeaders: { 'X-Forwarded-For': adresse() } } : {}) });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  const page = await ctx.newPage();
  page.setDefaultTimeout(6000);
  const incidents = [];
  page.on('pageerror', e => incidents.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.|Failed to load resource|ERR_/.test(m.text())) incidents.push(m.text()); });
  await page.goto(serveur ? serveur.url : 'file://' + path.join(APP, 'index.html'));
  // Écrit une seule fois, puis recharge. Un script d'initialisation rejoué à chaque chargement effaçait parfois les parties en file://
  if (etat) { await page.evaluate(e => localStorage.setItem('aplomb-v1', e), JSON.stringify(etat)); await page.reload(); }
  return { ctx, page, incidents };
}
const etatDe = page => page.evaluate(() => JSON.parse(localStorage.getItem('aplomb-v1')));
// « vu » non vide : sans cela, un indice de 200 partout est celui d'un nouvel utilisateur, qui voit l'accueil
const niveauUniforme = n => ({ idx: Object.fromEntries(JEUX.map(k => [k, INDICES[n]])), jours: {}, vu: { x0: 1 }, rate: {}, chrono: true });

// Joue la question affichée, juste ou fausse, d'après le contenu chargé dans la page
async function repondre(page, juste) {
  const x = await page.evaluate(lireQuestion);
  if (x.num) {
    const r = juste ? x.r : x.r * 3 + 7;
    const t = String(+r.toFixed(5)).replace('.', ',').slice(0, 9);
    for (const c of t) await page.locator(`#pad [data-c="${c}"]`).click();
    await page.click('#val-ok');
  } else {
    const boutons = page.locator('#body .opt');
    const textes = await boutons.allTextContents();
    const i = textes.findIndex(z => juste ? x.bonnes.includes(z) : !x.bonnes.includes(z));
    verifier(i >= 0, `aucun bouton ${juste ? 'juste' : 'faux'} pour « ${x.q} » parmi ${JSON.stringify(textes)}`);
    await boutons.nth(i).click();
  }
  await page.waitForSelector('#next');
  return x;
}
// Exécuté dans la page. Le moteur est dans un bloc : on retrouve la bonne réponse à partir du contenu et du texte affiché.
function lireQuestion() {
  const n = t => t.replace(/\u00a0/g, ' '), $ = i => document.getElementById(i);
  const q = n($('q').textContent), k = $('play').dataset.k;
  if ($('val')) return { num: true, q, r: globalThis.__reponse(q, k) };
  const box = document.querySelector('#body .opt').parentNode;
  if (box.id === 'words') {
    const phrase = n(box.textContent).replace(/\s/g, '');
    const x = ECRIT.find(e => e.q.replace(/\s/g, '') === phrase);
    return { q: phrase, bonnes: x ? [x.mot] : [] };
  }
  if (k === 'mem') return { q, bonnes: globalThis.__carnet(q) };
  const opts = [...box.querySelectorAll('.opt')].map(b => b.textContent);
  const tout = [...VOCABULAIRE, ...CONVERSATION, ...REFORMULATIONS].map(e => [e.q, e.ok]);
  for (const h of [...HISTOIRES, ...DIALOGUES, ...DOSSIERS]) for (const e of h.qs) tout.push([e[0], e[1]]);
  for (const s of SITUATIONS) for (const e of s.etapes) tout.push([e[0], e[1][0][0]]);
  return { q, bonnes: tout.filter(e => n(e[0]) === q && opts.includes(e[1])).map(e => e[1]) };
}
// Les calculs sont tirés au hasard : on garde chaque énoncé produit avec sa réponse. Le carnet est lu à l'écran.
async function espionner(page) {
  await page.evaluate(() => {
    const n = t => t.replace(/\u00a0/g, ' '), vus = new Map();
    for (const x of [...CALCULS, ...ESTIMATIONS]) { const f = x.f; x.f = () => { const e = f(); vus.set(n(e.q), e.r); return e; }; }
    globalThis.__reponse = q => vus.get(q);
    let lignes = [];
    globalThis.__noter = () => { lignes = [...document.querySelectorAll('#body tr')].map(t => [...t.children].map(c => c.textContent)); };
    globalThis.__carnet = q => lignes.filter(l => l.some(c => q.includes(c))).flatMap(l => l.filter(c => !q.includes(c))); // une seule colonne est proposée en réponse
  });
}
// Joue une partie depuis l'onglet Jeux jusqu'au bilan. « strategie(i) » dit si la question i est jouée juste.
async function jouer(page, k, strategie) {
  await page.evaluate(() => { location.hash = '#jeux'; });
  await page.click(`#games [data-k="${k}"]`);
  await page.click('#jouer');
  if (k === 'mem') await page.evaluate(() => globalThis.__noter());
  if (['his', 'eco', 'mem'].includes(k)) await page.click('#lu');
  const total = Number(/sur (\d+)/.exec(await page.textContent('#where'))[1]);
  for (let i = 0; i < total; i++) { await repondre(page, strategie(i)); await page.click('#next'); }
  await page.waitForSelector('#end:not([hidden])');
  return total;
}
async function finir(page) { await page.click('#e1'); await page.waitForSelector('#home:not([hidden])'); }
async function passerAccueil(page) { await page.click('#passer'); await page.waitForSelector('#home:not([hidden])'); }

const MDP = 'un mot de passe long';
async function inscrire(page, { nom = 'Awa', email = courriel('awa'), mdp = MDP, metier = 'chantier' } = {}) {
  await ouvrirCompte(page, 'inscription');
  await page.fill('#f-nom', nom); await page.fill('#f-email', email); await page.fill('#f-motdepasse', mdp);
  await page.click(`.puces label:has([value="${metier}"])`);
  await page.click('#valider');
  await page.waitForSelector('#home:not([hidden])');
  return { nom, email, mdp };
}
async function connecter(page, { email, mdp = MDP }) {
  await ouvrirCompte(page, 'connexion');
  await page.fill('#f-email', email); await page.fill('#f-motdepasse', mdp);
  await page.click('#valider');
  await page.waitForSelector('#home:not([hidden])');
}
async function ouvrirCompte(page, action) {
  await page.evaluate(() => { location.hash = '#profil'; });
  await page.click(`#compte-corps [data-a="${action}"]`);
}
const statut = (page, texte, delai) => attendre(async () => (await page.textContent('#compte-etat')).includes(texte), `statut « ${texte} »`, delai)
  .catch(async e => { throw new Error(`${e.message} ; affiché : « ${await page.textContent('#compte-etat')} »`); });

module.exports = { RACINE, APP, JEUX, INDICES, MDP, verifier, egal, pause, attendre, chargerContenu, demarrerServeur, appareil, etatDe,
  niveauUniforme, repondre, espionner, jouer, finir, passerAccueil, inscrire, connecter, ouvrirCompte, statut, courriel };
