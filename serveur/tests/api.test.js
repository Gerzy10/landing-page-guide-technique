'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { demarrer, MDP } = require('./outils');

const ETAT = { idx: { his: 214 }, jours: { '2026-12-29': 1 }, vu: {}, rate: {}, chrono: true, vit: 1, profil: { metier: 'chantier' } };

test('santé, routes et méthodes inconnues', async t => {
  const c = (await demarrer(t)).client();
  const r = await c.appel('GET', '/api/sante');
  assert.equal(r.statut, 200);
  assert.deepEqual(r.json, { ok: true, service: 'aplomb' });
  for (const chemin of ['/api', '/api/', '/api/rien', '/api/constructor', '/api/moi/']) {
    const x = await c.appel('GET', chemin);
    assert.equal(x.statut, 404, chemin);
    assert.equal(typeof x.json.erreur, 'string');
  }
  const m = await c.appel('GET', '/api/connexion');
  assert.equal(m.statut, 405);
  assert.equal(m.entetes.get('allow'), 'POST');
});

test('inscription, moi, déconnexion, connexion', async t => {
  const s = await demarrer(t), c = s.client();
  assert.equal((await c.appel('GET', '/api/moi')).statut, 401);

  const r = await c.inscrire('  Awa@Exemple.CI ');
  assert.equal(r.statut, 201);
  assert.deepEqual(Object.keys(r.json), ['utilisateur']);
  assert.deepEqual(Object.keys(r.json.utilisateur).sort(), ['cree', 'email', 'id', 'metier', 'nom']);
  assert.equal(r.json.utilisateur.email, 'awa@exemple.ci');
  assert.ok(!Number.isNaN(Date.parse(r.json.utilisateur.cree)));
  const pose = r.entetes.get('set-cookie');
  assert.match(pose, /HttpOnly/);
  assert.match(pose, /SameSite=Lax/);
  assert.doesNotMatch(pose, /Secure/);

  assert.deepEqual((await c.appel('GET', '/api/moi')).json, r.json);
  const jeton = c.cookie;
  const d = await c.appel('POST', '/api/deconnexion');
  assert.equal(d.statut, 204);
  assert.equal(c.cookie, null);
  c.cookie = jeton; // le jeton volé ne sert plus
  assert.equal((await c.appel('GET', '/api/moi')).statut, 401);
  c.cookie = null;
  assert.equal((await c.appel('POST', '/api/deconnexion', {})).statut, 204);

  const k = await c.appel('POST', '/api/connexion', { email: 'AWA@exemple.ci', motdepasse: MDP });
  assert.equal(k.statut, 200);
  assert.deepEqual(k.json, r.json);
  assert.equal((await c.appel('GET', '/api/moi')).statut, 200);
});

test('inscription : entrées refusées et e-mail déjà pris', async t => {
  const s = await demarrer(t), c = s.client();
  const cas = [
    ['nom', { nom: '  ' }], ['nom', { nom: 'a'.repeat(81) }], ['nom', { nom: 'a\nb' }], ['nom', { nom: 3 }],
    ['email', { email: 'awa' }], ['email', { email: 'a@b' }], ['email', { email: 'a b@c.ci' }], ['email', { email: null }],
    ['email', { email: `a@${'b.'.repeat(130)}ci` }],
    ['motdepasse', { motdepasse: 'neuf-cara' }], ['motdepasse', { motdepasse: 'x'.repeat(201) }], ['motdepasse', { motdepasse: undefined }],
    ['metier', { metier: 'pirate' }], ['metier', { metier: undefined }],
  ];
  for (const [champ, plus] of cas) {
    const r = await c.inscrire('awa@exemple.ci', plus);
    assert.equal(r.statut, 400, JSON.stringify(plus));
    assert.equal(r.json.champ, champ);
    assert.equal(typeof r.json.erreur, 'string');
  }
  assert.equal((await c.inscrire('awa@exemple.ci', { motdepasse: 'dix-caract' })).statut, 201);
  const double = await s.client().inscrire('AWA@exemple.ci');
  assert.equal(double.statut, 409);
  assert.equal(double.json.champ, 'email');

  const simultanees = await Promise.all([1, 2, 3].map(() => s.client().inscrire('kofi@exemple.gh')));
  assert.deepEqual(simultanees.map(r => r.statut).sort(), [201, 409, 409]);
});

test('connexion : même réponse pour e-mail inconnu et mauvais mot de passe', async t => {
  const s = await demarrer(t);
  await s.client().inscrire('awa@exemple.ci');
  const c = s.client();
  const a = await c.appel('POST', '/api/connexion', { email: 'awa@exemple.ci', motdepasse: 'mauvais-mot' });
  const b = await c.appel('POST', '/api/connexion', { email: 'inconnu@exemple.ci', motdepasse: 'mauvais-mot' });
  assert.equal(a.statut, 401);
  assert.equal(b.statut, 401);
  assert.equal(a.texte, b.texte);
  assert.equal(a.entetes.get('set-cookie'), null);
});

test('connexion : durée comparable pour e-mail inconnu et mauvais mot de passe', async t => {
  const s = await demarrer(t, { cout: { N: 2 ** 14, r: 8, p: 1 } });
  await s.client().inscrire('awa@exemple.ci');
  const c = s.client();
  const mesurer = async email => {
    const durees = [];
    for (let i = 0; i < 7; i++) {
      const debut = performance.now();
      await c.appel('POST', '/api/connexion', { email, motdepasse: 'mauvais-mot' });
      durees.push(performance.now() - debut);
    }
    return durees.sort((x, y) => x - y)[3]; // médiane
  };
  const connu = await mesurer('awa@exemple.ci'), inconnu = await mesurer('inconnu@exemple.ci');
  // Marge large : sans le calcul leurre, le rapport dépasserait 10.
  assert.ok(inconnu > connu / 3 && inconnu < connu * 3, `${connu} ms contre ${inconnu} ms`);
});

test('mots de passe et jetons ne sont stockés que sous forme d’empreinte', async t => {
  const s = await demarrer(t), c = s.client(), d = s.client();
  await c.inscrire('awa@exemple.ci');
  await d.inscrire('kofi@exemple.gh');
  const [u, v] = s.bd.prepare('SELECT * FROM utilisateurs').all();
  assert.match(u.motdepasse, /^scrypt\$/);
  assert.notEqual(u.motdepasse, v.motdepasse); // même mot de passe, sels différents
  assert.ok(!JSON.stringify([u, v]).includes(MDP));
  assert.ok(!JSON.stringify(s.bd.prepare('SELECT * FROM sessions').all()).includes(c.cookie));
});

test('session : rotation à la connexion et expiration', async t => {
  const s = await demarrer(t), c = s.client();
  await c.inscrire('awa@exemple.ci');
  const ancien = c.cookie;
  await c.appel('POST', '/api/connexion', { email: 'awa@exemple.ci', motdepasse: MDP });
  assert.notEqual(c.cookie, ancien);
  const vole = s.client();
  vole.cookie = ancien;
  assert.equal((await vole.appel('GET', '/api/moi')).statut, 401);
  assert.equal((await c.appel('GET', '/api/moi')).statut, 200);
  s.temps.t += 31 * 24 * 3600 * 1000;
  assert.equal((await c.appel('GET', '/api/moi')).statut, 401);
  assert.equal((await c.appel('PUT', '/api/progression', { etat: ETAT, version: 0 })).statut, 401);
});

test('cookie Secure et HSTS en production', async t => {
  const s = await demarrer(t, { prod: true });
  const r = await s.client().inscrire('awa@exemple.ci');
  assert.match(r.entetes.get('set-cookie'), /; Secure/);
  assert.ok(r.entetes.get('strict-transport-security'));
});

test('progression : lecture, écriture, conflit de version', async t => {
  const s = await demarrer(t), c = s.client();
  assert.equal((await c.appel('GET', '/api/progression')).statut, 401);
  await c.inscrire('awa@exemple.ci');
  assert.deepEqual((await c.appel('GET', '/api/progression')).json, { etat: null, version: 0 });

  const tot = await c.appel('PUT', '/api/progression', { etat: ETAT, version: 3 });
  assert.equal(tot.statut, 409);
  assert.deepEqual(tot.json, { etat: null, version: 0 });

  const r1 = await c.appel('PUT', '/api/progression', { etat: ETAT, version: 0 });
  assert.equal(r1.statut, 200);
  assert.deepEqual(r1.json, { version: 1 });
  assert.deepEqual((await c.appel('GET', '/api/progression')).json, { etat: ETAT, version: 1 });

  const etat2 = { ...ETAT, vit: 2 };
  assert.deepEqual((await c.appel('PUT', '/api/progression', { etat: etat2, version: 1 })).json, { version: 2 });
  for (const version of [0, 1]) {
    const conflit = await c.appel('PUT', '/api/progression', { etat: ETAT, version });
    assert.equal(conflit.statut, 409);
    assert.deepEqual(conflit.json, { etat: etat2, version: 2 });
  }
});

test('progression : une seule écriture simultanée l’emporte', async t => {
  const s = await demarrer(t), c = s.client();
  await c.inscrire('awa@exemple.ci');
  for (const version of [0, 1]) {
    const r = await Promise.all(Array.from({ length: 10 }, (_, i) =>
      c.appel('PUT', '/api/progression', { etat: { ...ETAT, vit: i }, version })));
    assert.equal(r.filter(x => x.statut === 200).length, 1);
    assert.equal(r.filter(x => x.statut === 409).length, 9);
    const gagnant = r.findIndex(x => x.statut === 200);
    assert.deepEqual((await c.appel('GET', '/api/progression')).json, { etat: { ...ETAT, vit: gagnant }, version: version + 1 });
  }
});

test('progression : entrées refusées et taille limite', async t => {
  const s = await demarrer(t), c = s.client();
  await c.inscrire('awa@exemple.ci');
  for (const corps of [{ version: 0 }, { etat: null, version: 0 }, { etat: [], version: 0 }, { etat: 'x', version: 0 },
    { etat: {} }, { etat: {}, version: '0' }, { etat: {}, version: -1 }, { etat: {}, version: 1.5 }]) {
    assert.equal((await c.appel('PUT', '/api/progression', corps)).statut, 400, JSON.stringify(corps));
  }
  const profond = `{"etat":{"a":${'['.repeat(50000)}${']'.repeat(50000)}},"version":0}`;
  assert.ok([400, 413].includes((await c.appel('PUT', '/api/progression', profond)).statut));
  const remplir = n => ({ x: 'a'.repeat(n - '{"x":""}'.length) });
  assert.equal((await c.appel('PUT', '/api/progression', { etat: remplir(65537), version: 0 })).statut, 413);
  assert.equal((await c.appel('PUT', '/api/progression', { etat: { x: 'é'.repeat(40000) }, version: 0 })).statut, 413);
  assert.equal((await c.appel('PUT', '/api/progression', { etat: remplir(200000), version: 0 })).statut, 413);
  assert.equal((await c.appel('PUT', '/api/progression', { etat: remplir(65536), version: 0 })).statut, 200);
});

test('résultats : ajout, lecture du plus récent au plus ancien, limite', async t => {
  const s = await demarrer(t), c = s.client();
  const bon = { competence: 'est', reussies: 4, total: 5, indice: 222 };
  assert.equal((await c.appel('POST', '/api/resultats', bon)).statut, 401);
  assert.equal((await c.appel('GET', '/api/resultats')).statut, 401);
  await c.inscrire('awa@exemple.ci');
  assert.deepEqual((await c.appel('GET', '/api/resultats')).json, { resultats: [] });
  for (let i = 0; i < 55; i++) {
    s.temps.t += 1000;
    assert.equal((await c.appel('POST', '/api/resultats', { ...bon, indice: i })).statut, 201);
  }
  const { resultats } = (await c.appel('GET', '/api/resultats')).json;
  assert.equal(resultats.length, 50);
  assert.deepEqual(resultats[0], { ...bon, indice: 54, date: new Date(s.temps.t).toISOString() });
  assert.equal((await c.appel('GET', '/api/resultats?limite=2')).json.resultats.length, 2);
  assert.equal((await c.appel('GET', '/api/resultats?limite=200')).json.resultats.length, 55);
  for (const l of ['0', '-1', 'abc', '', '201', '1.5']) {
    assert.equal((await c.appel('GET', `/api/resultats?limite=${l}`)).statut, 400, l);
  }
  for (const mauvais of [{ competence: 'xyz' }, { competence: 'toString' }, { reussies: 6 }, { reussies: -1 }, { total: 0 },
    { total: '5' }, { indice: 1001 }, { indice: 1.5 }, { indice: undefined }]) {
    const r = await c.appel('POST', '/api/resultats', { ...bon, ...mauvais });
    assert.equal(r.statut, 400, JSON.stringify(mauvais));
    assert.equal(r.json.champ, Object.keys(mauvais)[0]);
  }
});

test('deux utilisateurs ne voient pas les données l’un de l’autre', async t => {
  const s = await demarrer(t), a = s.client(), b = s.client();
  await a.inscrire('awa@exemple.ci');
  await b.inscrire('kofi@exemple.gh');
  await a.appel('PUT', '/api/progression', { etat: ETAT, version: 0 });
  await a.appel('POST', '/api/resultats', { competence: 'his', reussies: 1, total: 5, indice: 10 });
  assert.deepEqual((await b.appel('GET', '/api/progression')).json, { etat: null, version: 0 });
  assert.deepEqual((await b.appel('GET', '/api/resultats')).json, { resultats: [] });
  assert.equal((await b.appel('PUT', '/api/progression', { etat: { idx: {} }, version: 1 })).statut, 409);
  assert.doesNotMatch((await b.appel('GET', '/api/compte/export')).texte, /awa@|"his"/);
  assert.equal((await b.appel('DELETE', '/api/compte', { motdepasse: MDP })).statut, 204);
  assert.deepEqual((await a.appel('GET', '/api/progression')).json, { etat: ETAT, version: 1 });
});

test('export de toutes les données', async t => {
  const s = await demarrer(t), c = s.client();
  assert.equal((await c.appel('GET', '/api/compte/export')).statut, 401);
  await c.inscrire('awa@exemple.ci');
  await c.appel('PUT', '/api/progression', { etat: ETAT, version: 0 });
  for (let i = 0; i < 3; i++) await c.appel('POST', '/api/resultats', { competence: 'voc', reussies: i, total: 5, indice: 200 });
  const r = await c.appel('GET', '/api/compte/export');
  assert.equal(r.statut, 200);
  assert.equal(r.json.utilisateur.email, 'awa@exemple.ci');
  assert.deepEqual(r.json.progression.etat, ETAT);
  assert.equal(r.json.resultats.length, 3);
  assert.equal(r.json.sessions.length, 1);
  assert.ok(!r.texte.includes('scrypt') && !r.texte.includes(c.cookie));
});

test('suppression du compte : mot de passe exigé, cascade complète', async t => {
  const s = await demarrer(t), c = s.client();
  assert.equal((await c.appel('DELETE', '/api/compte', { motdepasse: MDP })).statut, 401);
  await c.inscrire('awa@exemple.ci');
  await c.appel('PUT', '/api/progression', { etat: ETAT, version: 0 });
  await c.appel('POST', '/api/resultats', { competence: 'voc', reussies: 1, total: 5, indice: 200 });
  const autre = s.client();
  await autre.appel('POST', '/api/connexion', { email: 'awa@exemple.ci', motdepasse: MDP });

  const faux = await c.appel('DELETE', '/api/compte', { motdepasse: 'mauvais-mot' });
  assert.equal(faux.statut, 403);
  assert.equal(faux.json.champ, 'motdepasse');
  assert.equal((await c.appel('DELETE', '/api/compte', {})).statut, 400);
  assert.equal((await c.appel('GET', '/api/moi')).statut, 200);

  assert.equal((await c.appel('DELETE', '/api/compte', { motdepasse: MDP })).statut, 204);
  assert.equal(c.cookie, null);
  for (const table of ['utilisateurs', 'sessions', 'progressions', 'resultats']) {
    assert.equal(s.bd.prepare(`SELECT count(*) n FROM ${table}`).get().n, 0, table);
  }
  assert.equal((await autre.appel('GET', '/api/moi')).statut, 401);
  assert.equal((await autre.appel('POST', '/api/connexion', { email: 'awa@exemple.ci', motdepasse: MDP })).statut, 401);
});
