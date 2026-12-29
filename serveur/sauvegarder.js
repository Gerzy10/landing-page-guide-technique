'use strict';
// Copie cohérente de la base, possible pendant que le serveur tourne.
// Usage : node sauvegarder.js chemin/de/la/copie.db
const path = require('node:path');
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');

const source = process.env.APLOMB_BD || path.join(__dirname, 'donnees', 'aplomb.db');
const copie = process.argv[2];
if (!copie || !fs.existsSync(source) || fs.existsSync(copie)) {
  console.error(!copie ? 'Usage : node sauvegarder.js chemin/de/la/copie.db'
    : !fs.existsSync(source) ? `Base introuvable : ${source}`
      : `Le fichier existe déjà : ${copie}`);
  process.exit(1);
}
process.umask(0o077); // la copie contient des données personnelles
const bd = new DatabaseSync(source);
bd.exec('PRAGMA busy_timeout = 5000');
bd.prepare('VACUUM INTO ?').run(copie);
bd.close();
console.log(`Base copiée dans ${copie}`);
