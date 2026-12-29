'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { demarrer } = require('./outils');
const { lirePlage } = require('../lib/statique');

test('fichiers : types, en-têtes de sécurité, cache', async t => {
  const c = (await demarrer(t)).client();
  for (const [chemin, type] of [['/', 'text/html; charset=utf-8'], ['/index.html?x=1', 'text/html; charset=utf-8'],
    ['/contenu.js', 'text/javascript; charset=utf-8'], ['/audio/h1.mp3', 'audio/mpeg']]) {
    const r = await c.appel('GET', chemin);
    assert.equal(r.statut, 200, chemin);
    assert.equal(r.entetes.get('content-type'), type);
    assert.equal(r.entetes.get('x-content-type-options'), 'nosniff');
    const csp = r.entetes.get('content-security-policy');
    assert.match(csp, /script-src 'self' 'unsafe-inline'/);
    assert.match(csp, /style-src [^;]*https:\/\/fonts\.googleapis\.com/);
    assert.match(csp, /font-src https:\/\/fonts\.gstatic\.com/);
    assert.match(csp, /media-src 'self'/);
  }
  const etag = (await c.appel('GET', '/contenu.js')).entetes.get('etag');
  assert.equal((await c.appel('GET', '/contenu.js', undefined, { 'If-None-Match': etag })).statut, 304);
  const tete = await c.appel('HEAD', '/audio/h1.mp3');
  assert.equal(tete.entetes.get('content-length'), '10');
  assert.equal(tete.texte, '');
  assert.equal((await c.appel('POST', '/index.html', {})).statut, 405);
});

test('audio : requêtes Range', async t => {
  const c = (await demarrer(t)).client();
  const lire = (range, plus) => c.appel('GET', '/audio/h1.mp3', undefined, { Range: range, ...plus });
  for (const [range, texte, plage] of [['bytes=2-4', '234', '2-4'], ['bytes=7-', '789', '7-9'], ['bytes=-2', '89', '8-9'], ['bytes=0-999', '0123456789', '0-9']]) {
    const r = await lire(range);
    assert.equal(r.statut, 206, range);
    assert.equal(r.texte, texte);
    assert.equal(r.entetes.get('content-range'), `bytes ${plage}/10`);
    assert.equal(r.entetes.get('content-length'), String(texte.length));
  }
  for (const range of ['bytes=10-', 'bytes=-0']) {
    const r = await lire(range);
    assert.equal(r.statut, 416, range);
    assert.equal(r.entetes.get('content-range'), 'bytes */10');
  }
  assert.equal((await lire('bytes=1-2', { 'If-Range': '"autre"' })).statut, 200);
  assert.equal((await lire('octets=1-2')).statut, 200);
  assert.equal(lirePlage('bytes=4-2', 10), null);
});

test('traversée de dossier et fichiers interdits', async t => {
  const s = await demarrer(t);
  const chemins = ['/../secret.txt', '/audio/../../secret.txt', '/%2e%2e/secret.txt', '/..%2fsecret.txt', '/%2e%2e%2fsecret.txt',
    '/..%5csecret.txt', '/..\\secret.txt', '//secret.txt', '/lien.txt', '/.cache.json', '/notes.sql', '/audio', '/audio/', '/%00index.html', '/%', '/%252e%252e/secret.txt',
    'http://x/secret.txt', '/absent.html'];
  for (const chemin of chemins) {
    const r = await s.brut(`GET ${chemin} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`);
    assert.match(r, /^HTTP\/1\.1 404 /, chemin);
    assert.doesNotMatch(r, /secret/, chemin);
  }
});
