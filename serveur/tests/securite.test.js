'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');
const { demarrer, MDP } = require('./outils');
const { ouvrirBase } = require('../lib/bd');
const { Limiteur, normaliserAdresse, adresseClient, hacher, verifier } = require('../lib/securite');

test('CSRF : origine étrangère et type de contenu', async t => {
  const s = await demarrer(t), c = s.client();
  await c.inscrire('awa@exemple.ci');
  const ecritures = [
    ['POST', '/api/inscription'], ['POST', '/api/connexion'], ['POST', '/api/deconnexion'],
    ['PUT', '/api/progression'], ['POST', '/api/resultats'], ['DELETE', '/api/compte'],
  ];
  const etrangers = [
    { Origin: 'https://pirate.example' }, { Origin: 'null' }, { Origin: `http://127.0.0.1:${s.port + 1}` },
    { 'Sec-Fetch-Site': 'cross-site' }, { 'Sec-Fetch-Site': 'same-site' },
  ];
  for (const [methode, chemin] of ecritures) {
    for (const h of etrangers) {
      assert.equal((await c.appel(methode, chemin, {}, h)).statut, 403, `${methode} ${chemin} ${JSON.stringify(h)}`);
    }
    for (const type of ['text/plain', 'application/x-www-form-urlencoded', 'application/jsonp']) {
      assert.equal((await c.appel(methode, chemin, '{}', { 'Content-Type': type })).statut, 415, `${chemin} ${type}`);
    }
  }
  assert.equal((await c.appel('GET', '/api/moi')).statut, 200); // rien n'a été déconnecté ni supprimé
  const bon = await c.appel('PUT', '/api/progression', { etat: {}, version: 0 },
    { Origin: `http://127.0.0.1:${s.port}`, 'Sec-Fetch-Site': 'same-origin', 'Content-Type': 'application/json; charset=utf-8' });
  assert.equal(bon.statut, 200);
  // Aucune autorisation CORS n'est jamais accordée.
  assert.equal((await c.appel('GET', '/api/moi', undefined, { Origin: 'https://pirate.example' })).entetes.get('access-control-allow-origin'), null);
});

test('corps illisibles ou trop gros', async t => {
  const c = (await demarrer(t)).client();
  for (const corps of ['', '{', '[]', 'null', '"x"']) {
    assert.equal((await c.appel('POST', '/api/connexion', corps, { 'Content-Type': 'application/json' })).statut, 400, corps);
  }
  assert.equal((await c.appel('POST', '/api/connexion', { email: 'x'.repeat(9000) })).statut, 413);
});

test('corps trop gros sans taille annoncée', async t => {
  const s = await demarrer(t);
  const r = await s.brut(`POST /api/connexion HTTP/1.1\r\nHost: x\r\nContent-Type: application/json\r\nTransfer-Encoding: chunked\r\n\r\n4000\r\n${'a'.repeat(0x4000)}\r\n0\r\n\r\n`);
  assert.match(r, /^HTTP\/1\.1 413 /);
});

test('limitation des connexions, y compris simultanées', async t => {
  const s = await demarrer(t, { limites: { connexionCouple: { max: 3, duree: 60_000 } } }), c = s.client();
  await s.client().inscrire('awa@exemple.ci');
  const essai = (email, motdepasse) => c.appel('POST', '/api/connexion', { email, motdepasse });
  for (const email of ['awa@exemple.ci', 'inconnu@exemple.ci']) {
    const r = await Promise.all(Array.from({ length: 8 }, () => essai(email, 'mauvais-mot')));
    assert.equal(r.filter(x => x.statut === 401).length, 3);
    const refus = r.filter(x => x.statut === 429);
    assert.equal(refus.length, 5);
    assert.ok(Number(refus[0].entetes.get('retry-after')) > 0);
    assert.equal(typeof refus[0].json.erreur, 'string');
  }
  assert.equal((await essai('awa@exemple.ci', MDP)).statut, 429);
  s.temps.t += 61_000;
  for (let i = 0; i < 6; i++) assert.equal((await essai('awa@exemple.ci', MDP)).statut, 200); // un succès ne compte pas
});

test('limitation par adresse : connexion et inscription', async t => {
  const s = await demarrer(t, {
    proxys: 1,
    limites: { connexionAdresse: { max: 2, duree: 60_000 }, inscriptionAdresse: { max: 2, duree: 60_000 } },
  });
  const c = s.client();
  const depuis = (ip, i) => c.appel('POST', '/api/connexion', { email: `u${i}@exemple.ci`, motdepasse: 'mauvais-mot' }, { 'X-Forwarded-For': ip });
  assert.equal((await depuis('1.1.1.1', 1)).statut, 401);
  assert.equal((await depuis('1.1.1.1', 2)).statut, 401);
  assert.equal((await depuis('9.9.9.9, 1.1.1.1', 3)).statut, 429); // adresse inventée à gauche : sans effet
  assert.equal((await depuis('2.2.2.2', 4)).statut, 401);
  const inscrire = i => s.client().inscrire(`v${i}@exemple.ci`);
  assert.deepEqual([(await inscrire(1)).statut, (await inscrire(2)).statut, (await inscrire(3)).statut], [201, 201, 429]);
});

test('X-Forwarded-For est ignoré sans proxy de confiance', () => {
  const req = xff => ({ socket: { remoteAddress: '::ffff:10.0.0.1' }, headers: { 'x-forwarded-for': xff } });
  assert.equal(adresseClient(req('1.1.1.1'), 0), '10.0.0.1');
  assert.equal(adresseClient(req('1.1.1.1, 2.2.2.2'), 1), '2.2.2.2');
  assert.equal(adresseClient(req('1.1.1.1, 2.2.2.2'), 2), '1.1.1.1');
  assert.equal(adresseClient(req('n’importe quoi'), 1), '10.0.0.1');
  assert.equal(normaliserAdresse('2001:db8:0:1::5'), normaliserAdresse('2001:0db8:0:1:ffff::'));
  assert.notEqual(normaliserAdresse('2001:db8:0:1::5'), normaliserAdresse('2001:db8:0:2::5'));
});

test('limiteur : mémoire bornée', () => {
  let t = 0;
  const l = new Limiteur({ max: 1, duree: 10 }, () => t, 100);
  for (let i = 0; i < 1000; i++) l.prendre(String(i));
  assert.equal(l.cles.size, 100);
  t = 11;
  l.purger();
  assert.equal(l.cles.size, 0);
});

test('scrypt aux paramètres de production', async () => {
  const h = await hacher(MDP);
  assert.match(h, /^scrypt\$32768\$8\$3\$/);
  assert.equal(await verifier(MDP, h), true);
  assert.equal(await verifier(`${MDP}x`, h), false);
  assert.equal(await verifier('cafe\u0301-noir-serre', await hacher('caf\u00e9-noir-serre')), true);
});

test('les journaux ne contiennent aucune donnée personnelle', async t => {
  const s = await demarrer(t), c = s.client();
  await c.inscrire('awa@exemple.ci');
  await c.appel('POST', '/api/connexion', { email: 'awa@exemple.ci', motdepasse: 'mauvais-mot' });
  await c.appel('GET', '/api/resultats?limite=5&email=awa@exemple.ci');
  await c.appel('GET', '/awa@exemple.ci');
  await c.appel('GET', '/api/awa@exemple.ci');
  await new Promise(ok => setTimeout(ok, 50));
  const tout = s.journal.join('\n');
  assert.match(tout, /POST \/api\/connexion 401/);
  assert.doesNotMatch(tout, /awa|Koné|127\.0\.0\.1|mauvais-mot|poutre/i);
});

test('panne interne : réponse 500 sans détail', async t => {
  const s = await demarrer(t), c = s.client();
  await c.inscrire('awa@exemple.ci');
  s.bd.exec('DROP TABLE resultats');
  const r = await c.appel('GET', '/api/resultats');
  assert.equal(r.statut, 500);
  assert.doesNotMatch(r.texte, /table|sqlite/i);
});

test('base : contraintes, clés étrangères, migrations rejouables', t => {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'aplomb-test-'));
  t.after(() => fs.rmSync(dossier, { recursive: true, force: true }));
  const fichier = path.join(dossier, 'sous', 'x.db');
  ouvrirBase(fichier).close();
  const bd = ouvrirBase(fichier); // second démarrage : rien à refaire
  assert.equal(fs.statSync(fichier).mode & 0o777, 0o600);
  assert.equal(bd.prepare('PRAGMA user_version').get().user_version, 1);
  const u = bd.prepare('INSERT INTO utilisateurs VALUES (?, ?, ?, ?, ?, ?)');
  assert.throws(() => u.run('1', 'A', 'a@b.ci', 'x', 'pirate', 1), /CHECK/);
  u.run('1', 'A', 'a@b.ci', 'x', 'autre', 1);
  assert.throws(() => u.run('2', 'B', 'a@b.ci', 'x', 'autre', 1), /UNIQUE/);
  const r = bd.prepare('INSERT INTO resultats (utilisateur, competence, reussies, total, indice, date) VALUES (?, ?, ?, ?, ?, 1)');
  assert.throws(() => r.run('1', 'his', 6, 5, 0), /CHECK/);
  assert.throws(() => r.run('absent', 'his', 1, 5, 0), /FOREIGN KEY/);
  bd.close();
});

test('point d’entrée, vraie application, sauvegarde et arrêt propre', async t => {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'aplomb-test-'));
  t.after(() => fs.rmSync(dossier, { recursive: true, force: true }));
  const racine = path.join(__dirname, '..');
  const env = { ...process.env, PORT: '0', APLOMB_BD: path.join(dossier, 'a.db'), APLOMB_PROD: '', APLOMB_PROXY: '' };
  const p = spawn(process.execPath, [path.join(racine, 'index.js')], { env });
  t.after(() => p.kill('SIGKILL'));
  const base = await new Promise((ok, echec) => {
    let sortie = '';
    p.stdout.on('data', d => { const m = /http:\/\/localhost:\d+/.exec(sortie += d); if (m) ok(m[0]); });
    p.on('exit', code => echec(new Error(`arrêt prématuré (${code})`)));
  });
  assert.equal((await fetch(`${base}/api/sante`)).status, 200);
  const page = await fetch(`${base}/`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Aplomb/);
  for (const interdit of ['/serveur/index.js', '/README.md', '/../serveur/index.js']) {
    assert.equal((await fetch(base + interdit)).status, 404, interdit);
  }
  const copie = path.join(dossier, 'copie.db');
  execFileSync(process.execPath, [path.join(racine, 'sauvegarder.js'), copie], { env, stdio: 'pipe' });
  const bd = ouvrirBase(copie);
  assert.equal(bd.prepare('SELECT count(*) n FROM utilisateurs').get().n, 0);
  bd.close();
  p.removeAllListeners('exit');
  const fin = new Promise(ok => p.on('exit', ok));
  p.kill('SIGTERM');
  assert.equal(await fin, 0);
});
