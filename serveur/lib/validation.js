'use strict';
// Validation des entrées. Chaque fonction retourne des valeurs propres ou lève une ErreurApi 400.
// Les champs inconnus sont ignorés.
const { ErreurApi, estObjet } = require('./http');

const METIERS = ['etudiant', 'chantier', 'etudes', 'controle', 'autre'];
const COMPETENCES = ['his', 'eco', 'sit', 'est', 'con', 'mem', 'mat', 'ecr', 'voc'];
const ETAT_MAX = 64 * 1024;

const refuser = (champ, message) => { throw new ErreurApi(400, message, { champ }); };
const entier = (v, min, max) => Number.isSafeInteger(v) && v >= min && v <= max;

function email(v) {
  const e = typeof v === 'string' ? v.trim().toLowerCase() : '';
  if (e.length > 254 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$/.test(e)) {
    refuser('email', 'Indique une adresse e-mail valide.');
  }
  return e;
}

// À la connexion et à la suppression, on vérifie seulement que c'est un texte de taille raisonnable.
function motdepasse(v) {
  if (typeof v !== 'string' || v.length === 0) refuser('motdepasse', 'Indique ton mot de passe.');
  if (v.length > 200) refuser('motdepasse', 'Le mot de passe ne peut pas dépasser 200 caractères.');
  return v;
}

function inscription(corps) {
  const nom = typeof corps.nom === 'string' ? corps.nom.normalize('NFC').trim() : '';
  if (!nom) refuser('nom', 'Indique ton nom.');
  if (!/[\p{L}\p{N}]/u.test(nom)) refuser('nom', 'Le nom doit contenir au moins une lettre.');
  if ([...nom].length > 80) refuser('nom', 'Le nom ne peut pas dépasser 80 caractères.');
  if (/[\p{Cc}\p{Cs}\p{Zl}\p{Zp}]/u.test(nom)) refuser('nom', 'Le nom contient des caractères non admis.');
  const e = email(corps.email);
  const mdp = motdepasse(corps.motdepasse);
  if ([...mdp.normalize('NFC')].length < 10) refuser('motdepasse', 'Le mot de passe doit compter au moins 10 caractères.');
  if (!METIERS.includes(corps.metier)) refuser('metier', 'Choisis ton métier dans la liste.');
  return { nom, email: e, motdepasse: mdp, metier: corps.metier };
}

const connexion = corps => ({ email: email(corps.email), motdepasse: motdepasse(corps.motdepasse) });

// Vrai si l'objet s'imbrique au-delà de `max` niveaux (SQLite refuse les JSON trop profonds).
const tropProfond = (v, max) => v !== null && typeof v === 'object' && (max === 0 || Object.values(v).some(x => tropProfond(x, max - 1)));

// Le contenu de `etat` appartient à l'interface : il est gardé tel quel, sans filtrer les clés.
function progression(corps) {
  if (!estObjet(corps.etat) || tropProfond(corps.etat, 20)) refuser('etat', 'La progression envoyée n’est pas valide.');
  if (!entier(corps.version, 0, Number.MAX_SAFE_INTEGER - 1)) refuser('version', 'Le numéro de version n’est pas valide.');
  let etat;
  try {
    etat = JSON.stringify(corps.etat);
  } catch { // imbrication démesurée
    refuser('etat', 'La progression envoyée n’est pas valide.');
  }
  if (Buffer.byteLength(etat) > ETAT_MAX) {
    throw new ErreurApi(413, 'La progression dépasse la taille permise (64 Ko).', { champ: 'etat' });
  }
  return { etat, version: corps.version };
}

function resultat({ competence, reussies, total, indice }) {
  if (!COMPETENCES.includes(competence)) refuser('competence', 'Compétence inconnue.');
  if (!entier(total, 1, 1000)) refuser('total', 'Le nombre de questions doit être un entier de 1 à 1000.');
  if (!entier(reussies, 0, total)) refuser('reussies', 'Le nombre de réussites doit être un entier compris entre 0 et le total.');
  if (!entier(indice, 0, 1000)) refuser('indice', 'L’indice doit être un entier de 0 à 1000.');
  return { competence, reussies, total, indice };
}

function limite(texte) {
  if (texte === null) return 50;
  if (!/^[1-9]\d{0,2}$/.test(texte) || Number(texte) > 200) refuser('limite', 'La limite doit être un entier de 1 à 200.');
  return Number(texte);
}

module.exports = { inscription, connexion, motdepasse, progression, resultat, limite };
