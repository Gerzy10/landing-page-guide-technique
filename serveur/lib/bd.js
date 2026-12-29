'use strict';
// Ouverture de la base SQLite et application des migrations.
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');

const DOSSIER_MIGRATIONS = path.join(__dirname, '..', 'migrations');

// Exécute fn dans une transaction ; annule tout en cas d'erreur.
function transaction(bd, fn) {
  bd.exec('BEGIN IMMEDIATE');
  try {
    const resultat = fn();
    bd.exec('COMMIT');
    return resultat;
  } catch (e) {
    bd.exec('ROLLBACK');
    throw e;
  }
}

// PRAGMA user_version garde le numéro de la dernière migration appliquée.
function migrer(bd, dossier = DOSSIER_MIGRATIONS) {
  const fichiers = fs.readdirSync(dossier).filter(f => /^\d{3}-.+\.sql$/.test(f)).sort();
  transaction(bd, () => {
    const actuelle = bd.prepare('PRAGMA user_version').get().user_version;
    for (const f of fichiers) {
      const numero = Number(f.slice(0, 3));
      if (numero <= actuelle) continue;
      bd.exec(fs.readFileSync(path.join(dossier, f), 'utf8'));
      bd.exec(`PRAGMA user_version = ${numero}`);
    }
  });
}

function ouvrirBase(fichier) {
  if (fichier !== ':memory:') {
    fs.mkdirSync(path.dirname(fichier), { recursive: true, mode: 0o700 });
    // La base contient des données personnelles : lisible par le seul compte du serveur.
    // SQLite donne les mêmes droits à ses fichiers -wal et -shm.
    fs.closeSync(fs.openSync(fichier, 'a', 0o600));
    fs.chmodSync(fichier, 0o600);
  }
  const bd = new DatabaseSync(fichier);
  bd.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON;');
  migrer(bd);
  return bd;
}

module.exports = { ouvrirBase, migrer, transaction };
