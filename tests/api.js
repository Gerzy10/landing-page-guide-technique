'use strict';
// Attaques contre l'API et le service des fichiers, sur le vrai serveur.
const net = require('node:net');
const { MDP, verifier, egal, courriel, demarrerServeur } = require('./outils');

let n = 0;
function client({ url }, base = {}) {
  const ip = `10.8.${n >> 8}.${n++ & 255}`; let cookie = '';
  const f = async (methode, chemin, corps, entetes = {}) => {
    const r = await fetch(url + 'api/' + chemin, { method: methode, body: corps === undefined ? undefined : typeof corps === 'string' || corps instanceof Uint8Array ? corps : JSON.stringify(corps),
      headers: { 'X-Forwarded-For': ip, ...(corps === undefined ? {} : { 'Content-Type': 'application/json' }), ...(cookie ? { Cookie: cookie } : {}), ...base, ...entetes } });
    const pose = r.headers.get('set-cookie'); if (pose) cookie = pose.split(';')[0];
    const texte = await r.text(); let j = null; try { j = JSON.parse(texte); } catch {}
    return { statut: r.status, j, texte, pose, r };
  };
  f.cookie = v => { if (v !== undefined) cookie = v; return cookie; };
  return f;
}
async function compte(serveur, email = courriel('api'), nom = 'Test') {
  const c = client(serveur), r = await c('POST', 'inscription', { nom, email, motdepasse: MDP, metier: 'autre' });
  egal(r.statut, 201, 'inscription'); c.email = email; c.id = r.j.utilisateur.id; return c;
}
// Requête brute : fetch normaliserait les « .. »
const brut = (port, lignes) => new Promise((ok, echec) => {
  const s = net.connect(port, 'localhost', () => s.write(lignes)); let t = '';
  s.on('data', d => { t += d.toString('latin1'); }); s.on('close', () => ok(t)); s.on('error', echec); s.setTimeout(4000, () => { s.destroy(); });
});

const s = {};
s['api : rien n’est lisible ni modifiable sans session'] = async ({ serveur }) => {
  for (const jeton of ['', 'aplomb_session=', 'aplomb_session=abc', "aplomb_session=' OR 1=1 --"]) for (const [m, c, b] of [['GET', 'moi'], ['GET', 'progression'], ['PUT', 'progression', { etat: {}, version: 0 }], ['GET', 'resultats'], ['POST', 'resultats', { competence: 'voc', reussies: 1, total: 1, indice: 1 }], ['GET', 'compte/export'], ['DELETE', 'compte', { motdepasse: MDP }]]) {
    const x = client(serveur); x.cookie(jeton); egal((await x(m, c, b)).statut, 401, `${m} ${c} avec « ${jeton} »`);
  }
};
s['api : aucun accès aux données d’un autre'] = async ({ serveur }) => {
  const a = await compte(serveur), b = await compte(serveur);
  await a('PUT', 'progression', { etat: { secret: 'de-a' }, version: 0 }); await a('POST', 'resultats', { competence: 'voc', reussies: 1, total: 5, indice: 210 });
  for (const c of ['progression', 'resultats', 'compte/export', 'moi']) for (const q of ['', `?id=${a.id}`, `?utilisateur=${a.id}`]) {
    const t = (await b('GET', c + q)).texte; verifier(!t.includes('de-a') && !t.includes(a.id) && !t.includes(a.email), `${c}${q} montre les données de A`);
  }
  await b('PUT', 'progression', { etat: { x: 1 }, version: 0, utilisateur: a.id, id: a.id });
  egal((await a('GET', 'progression')).j, { etat: { secret: 'de-a' }, version: 1 }, 'progression de A');
  egal((await b('DELETE', 'compte', { motdepasse: MDP, id: a.id, email: a.email })).statut, 204, 'suppression de B');
  egal((await a('GET', 'moi')).statut, 200, 'A existe toujours'); egal((await b('GET', 'moi')).statut, 401, 'B n’existe plus');
};
s['api : session neuve à la connexion, fermée à la déconnexion'] = async ({ serveur }) => {
  const a = await compte(serveur), avant = a.cookie();
  verifier(/HttpOnly/.test((await a('POST', 'connexion', { email: a.email, motdepasse: MDP })).pose), 'HttpOnly');
  verifier(a.cookie() !== avant, 'jeton réutilisé');
  const vieux = client(serveur); vieux.cookie(avant); egal((await vieux('GET', 'moi')).statut, 401, 'ancien jeton');
  const jeton = a.cookie(); egal((await a('POST', 'deconnexion')).statut, 204, 'déconnexion');
  const x = client(serveur); x.cookie(jeton); egal((await x('GET', 'moi')).statut, 401, 'jeton après déconnexion');
};
s['api : CSRF refusé'] = async ({ serveur }) => {
  const a = await compte(serveur), port = serveur.port;
  for (const h of [{ Origin: 'https://pirate.test' }, { Origin: 'null' }, { Origin: `http://localhost.pirate.test:${port}` }, { Origin: `http://localhost:${port + 1}` }, { 'Sec-Fetch-Site': 'cross-site' }, { 'Sec-Fetch-Site': 'same-site' }]) {
    egal((await a('PUT', 'progression', { etat: { p: 1 }, version: 0 }, h)).statut, 403, `PUT avec ${JSON.stringify(h)}`);
    egal((await a('POST', 'deconnexion', undefined, h)).statut, 403, `déconnexion avec ${JSON.stringify(h)}`);
    egal((await client(serveur)('POST', 'connexion', { email: a.email, motdepasse: MDP }, h)).statut, 403, `connexion avec ${JSON.stringify(h)}`);
  }
  for (const t of ['text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data', 'text/plain; application/json']) egal((await a('PUT', 'progression', '{"etat":{},"version":0}', { 'Content-Type': t })).statut, 415, t);
  egal((await a('GET', 'progression')).j.version, 0, 'rien écrit');
  const cors = await a('OPTIONS', 'progression', undefined, { Origin: 'https://pirate.test' }); egal(cors.r.headers.get('access-control-allow-origin'), null, 'CORS');
};
s['api : CSRF depuis une vraie page étrangère'] = async ({ nav, serveur }) => {
  const a = await compte(serveur), ctx = await nav.newContext(), [nom, valeur] = a.cookie().split('=');
  await ctx.addCookies([{ name: nom, value: valeur, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
  const page = await ctx.newPage(); await page.route('http://pirate.test/**', r => r.fulfill({ contentType: 'text/html', body: '<p>pirate</p>' })); await page.goto('http://pirate.test/');
  await page.evaluate(async u => {
    for (const o of [{ method: 'POST' }, { method: 'POST', body: '{}' }]) await fetch(u + 'api/deconnexion', { ...o, mode: 'no-cors', credentials: 'include' }).catch(() => {});
    const f = document.createElement('form'); f.method = 'POST'; f.action = u + 'api/deconnexion'; document.body.append(f); f.submit();
  }, serveur.url);
  await page.waitForLoadState(); await ctx.close();
  egal((await a('GET', 'moi')).statut, 200, 'session toujours ouverte');
};
s['api : corps géants ou mal formés'] = async ({ serveur }) => {
  const a = await compte(serveur), p = (c, h) => a('PUT', 'progression', c, h).then(r => r.statut);
  for (const c of ['', '{', '[]', 'null', '"x"', '1', '{}', '{"etat":[],"version":0}', '{"etat":{},"version":-1}', '{"etat":{},"version":1.5}', '{"etat":{},"version":"0"}', new Uint8Array([0x7b, 0xff, 0x7d])]) egal(await p(c), 400, `corps ${c}`);
  egal(await p({ etat: { x: 'a'.repeat(70000) }, version: 0 }), 413, '70 Ko');
  egal(await p('x'.repeat(5e6)).catch(() => 413), 413, '5 Mo');
  egal((await a('POST', 'connexion', { email: 'a@b.fr', motdepasse: 'x'.repeat(9000) })).statut, 413, 'connexion de 9 Ko');
  for (const c of [{ competence: 'toString', reussies: 1, total: 1, indice: 1 }, { competence: 'voc', reussies: 6, total: 5, indice: 1 }, { competence: 'voc', reussies: 1, total: 5, indice: 1001 }, { competence: ['voc'], reussies: 1, total: 5, indice: 1 }]) egal((await a('POST', 'resultats', c)).statut, 400, JSON.stringify(c));
  for (const l of ['0', '-1', '201', '1e2', 'abc', '%00']) egal((await a('GET', 'resultats?limite=' + l)).statut, 400, `limite ${l}`);
  egal((await a('GET', 'moi')).statut, 200, 'serveur toujours debout');
};
s['api : progression très imbriquée refusée proprement'] = async ({ serveur }) => {
  const a = await compte(serveur), p = [];
  for (const d of [1005, 1500, 5000, 50000]) { const r = await a('PUT', 'progression', `{"version":0,"etat":{"a":${'['.repeat(d)}${']'.repeat(d)}}}`); if (r.statut !== 400) p.push(`${d} niveaux : ${r.statut}`); }
  egal(p, [], 'réponses autres que 400');
};
s['api : adresses et méthodes inconnues'] = async ({ serveur }) => {
  const a = client(serveur);
  for (const c of ['', 'constructor', '__proto__', 'moi/', 'MOI', 'utilisateurs', '%6doi']) egal((await a('GET', c)).statut, 404, `api/${c}`);
  for (const [m, c] of [['DELETE', 'moi'], ['PATCH', 'progression'], ['GET', 'inscription'], ['POST', 'compte']]) egal((await a(m, c)).statut, 405, `${m} ${c}`);
};
s['api : un e-mail inconnu ne se distingue pas à la connexion'] = async ({ serveur }) => {
  const a = await compte(serveur), mediane = l => l.sort((x, y) => x - y)[l.length >> 1], t = { connu: [], inconnu: [] }; let rep = {};
  for (let i = 0; i < 7; i++) for (const [k, email] of [['connu', a.email], ['inconnu', courriel('rien')]]) {
    const d = performance.now(), r = await client(serveur)('POST', 'connexion', { email, motdepasse: 'mauvais mot' }); t[k].push(performance.now() - d); rep[k] = [r.statut, r.texte];
  }
  egal(rep.connu, rep.inconnu, 'réponses');
  const x = mediane(t.connu), y = mediane(t.inconnu); verifier(Math.abs(x - y) < .5 * Math.max(x, y), `durées ${x.toFixed(0)} ms et ${y.toFixed(0)} ms`);
};
s['api : essais de mot de passe limités, même en parallèle'] = async ({ serveur }) => {
  const a = await compte(serveur), c = client(serveur);
  const r = await Promise.all(Array.from({ length: 25 }, (_, i) => c('POST', 'connexion', { email: i % 2 ? a.email : a.email.toUpperCase(), motdepasse: 'essai ' + i }))), st = r.map(x => x.statut);
  verifier(st.filter(x => x === 401).length <= 8 && st.filter(x => x === 429).length >= 17, `statuts ${st}`);
  verifier(Number(r.find(x => x.statut === 429).r.headers.get('retry-after')) > 0, 'Retry-After');
  egal((await client(serveur)('POST', 'connexion', { email: a.email, motdepasse: MDP })).statut, 200, 'le titulaire, depuis une autre adresse');
};
s['api : écritures simultanées, une seule gagne'] = async ({ serveur }) => {
  const a = await compte(serveur);
  for (const version of [0, 1]) egal((await Promise.all(Array.from({ length: 12 }, (_, i) => a('PUT', 'progression', { etat: { i }, version })))).map(r => r.statut).sort(), [200, ...Array(11).fill(409)], `version ${version}`);
  const email = courriel('double'), l = await Promise.all(Array.from({ length: 5 }, () => client(serveur)('POST', 'inscription', { nom: 'D', email, motdepasse: MDP, metier: 'autre' })));
  egal(l.map(r => r.statut).sort(), [201, 409, 409, 409, 409], 'inscriptions simultanées');
};
s['fichiers : rien hors de app/'] = async ({ serveur }) => {
  for (const c of ['/../serveur/index.js', '/../README.md', '/%2e%2e/serveur/index.js', '/..%2fserveur%2findex.js', '/%2e%2e%2fdocs%2farchitecture.md', '/audio/../../serveur/package.json', '/....//serveur/index.js', '/..\\serveur\\index.js', '/%5c..%5cserveur%5cindex.js', '/%252e%252e/serveur/index.js', '/.git/config', '/%2egit/config', '/%00index.html', '/index.html%00.js', '//etc/passwd', '/audio', '/audio/', '/%', 'http://localhost/../serveur/index.js']) {
    const t = await brut(serveur.port, `GET ${c} HTTP/1.1\r\nHost: localhost:${serveur.port}\r\nConnection: close\r\n\r\n`);
    verifier(/^HTTP\/1\.1 40[04]/.test(t), `${c} : ${t.slice(0, 60)}`);
  }
};
s['fichiers : en-têtes de sécurité et plages'] = async ({ serveur }) => {
  const r = await fetch(serveur.url); egal(r.status, 200, 'page'); await r.text();
  for (const h of ['content-security-policy', 'x-content-type-options', 'x-frame-options', 'referrer-policy']) verifier(r.headers.get(h), h);
  const p = await fetch(serveur.url + 'audio/h1.mp3', { headers: { Range: 'bytes=0-99' } }); egal([p.status, (await p.arrayBuffer()).byteLength], [206, 100], 'plage');
};
s['journaux : aucune donnée personnelle, même en cas d’erreur'] = async () => {
  const serveur = await demarrerServeur();
  try {
    const email = 'secret.personnel@exemple.test', a = await compte(serveur, email, 'NomSecret');
    await a('POST', 'connexion', { email, motdepasse: 'MotSecret123' }); await a('GET', 'resultats?limite=5&email=' + email); await a('GET', 'inconnu/' + email);
    await a('PUT', 'progression', `{"version":0,"etat":{"n":"EtatSecret","a":${'['.repeat(1500)}${']'.repeat(1500)}}}`);
    await fetch(serveur.url + email); await a('DELETE', 'compte', { motdepasse: MDP });
    const j = serveur.journal();
    for (const x of ['secret.personnel', 'NomSecret', 'MotSecret', 'EtatSecret', MDP, a.cookie().split('=')[1], a.id, '10.8.']) verifier(!x || !j.includes(x), `« ${x} » dans le journal`);
    verifier(j.includes('POST /api/connexion 401'), 'journal vide');
  } finally { await serveur.arreter(); }
};
module.exports = s;
