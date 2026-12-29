'use strict';
// Démarre un serveur jetable : port éphémère, base temporaire, scrypt allégé pour aller vite.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { ouvrirBase } = require('../lib/bd');
const { creerServeur } = require('../lib/application');

const MDP = 'poutre-en-T-1957';

async function demarrer(t, options = {}) {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'aplomb-test-'));
  const dossierApp = path.join(dossier, 'app');
  fs.mkdirSync(path.join(dossierApp, 'audio'), { recursive: true });
  fs.writeFileSync(path.join(dossierApp, 'index.html'), '<!doctype html><title>Aplomb</title>');
  fs.writeFileSync(path.join(dossierApp, 'contenu.js'), 'const A = 1;');
  fs.writeFileSync(path.join(dossierApp, 'audio', 'h1.mp3'), '0123456789');
  fs.writeFileSync(path.join(dossierApp, '.cache.json'), 'secret');
  fs.writeFileSync(path.join(dossierApp, 'notes.sql'), 'secret');
  fs.writeFileSync(path.join(dossier, 'secret.txt'), 'secret');
  fs.symlinkSync(path.join(dossier, 'secret.txt'), path.join(dossierApp, 'lien.txt'));

  const bd = ouvrirBase(path.join(dossier, 'test.db'));
  const temps = { t: Date.now() };
  const journal = [];
  const serveur = creerServeur({
    bd, dossierApp, journal: l => journal.push(l), horloge: () => temps.t,
    cout: { N: 1024, r: 8, p: 1 }, ...options,
  });
  await new Promise(ok => serveur.listen(0, '127.0.0.1', ok));
  const { port } = serveur.address();
  t.after(async () => {
    serveur.closeAllConnections();
    await new Promise(ok => serveur.close(ok));
    bd.close();
    fs.rmSync(dossier, { recursive: true, force: true });
  });

  // Client avec son propre cookie, comme un navigateur.
  function client() {
    const c = { cookie: null };
    c.appel = async (methode, chemin, corps, entetes = {}) => {
      const h = { ...entetes };
      if (c.cookie) h.Cookie = `aplomb_session=${c.cookie}`;
      if (corps !== undefined && !h['Content-Type']) h['Content-Type'] = 'application/json';
      const r = await fetch(`http://127.0.0.1:${port}${chemin}`, {
        method: methode, headers: h, body: corps === undefined || typeof corps === 'string' ? corps : JSON.stringify(corps),
      });
      const pose = r.headers.get('set-cookie');
      if (pose) c.cookie = /^aplomb_session=([^;]*)/.exec(pose)[1] || null;
      const texte = await r.text();
      return { statut: r.status, entetes: r.headers, texte, json: texte && /json/.test(r.headers.get('content-type')) ? JSON.parse(texte) : null };
    };
    c.inscrire = async (email, plus = {}) => {
      const r = await c.appel('POST', '/api/inscription', { nom: 'Awa Koné', email, motdepasse: MDP, metier: 'chantier', ...plus });
      return r;
    };
    return c;
  }

  // Requête écrite à la main, pour les chemins que fetch corrigerait de lui-même.
  const brut = texte => new Promise((ok, echec) => {
    const s = net.connect(port, '127.0.0.1', () => s.write(texte));
    let recu = '';
    s.on('data', d => { recu += d; });
    s.on('close', () => ok(recu));
    s.on('error', echec);
  });

  return { bd, temps, journal, port, client, brut };
}

module.exports = { demarrer, MDP };
