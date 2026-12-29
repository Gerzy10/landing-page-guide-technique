-- Schéma initial d'Aplomb. Toutes les dates sont en millisecondes depuis 1970 (UTC).
-- Une migration déjà livrée ne se modifie plus : ajouter 002-….sql, 003-….sql, etc.

CREATE TABLE utilisateurs (
  id         TEXT PRIMARY KEY,
  nom        TEXT NOT NULL CHECK (length(nom) BETWEEN 1 AND 80),
  email      TEXT NOT NULL UNIQUE CHECK (length(email) BETWEEN 3 AND 254 AND email = lower(email)),
  motdepasse TEXT NOT NULL,              -- scrypt$N$r$p$sel$empreinte, jamais le mot de passe
  metier     TEXT NOT NULL CHECK (metier IN ('etudiant', 'chantier', 'etudes', 'controle', 'autre')),
  cree       INTEGER NOT NULL
) STRICT;

CREATE TABLE sessions (
  empreinte   TEXT PRIMARY KEY,          -- SHA-256 du jeton : le jeton lui-même n'est pas stocké
  utilisateur TEXT NOT NULL REFERENCES utilisateurs (id) ON DELETE CASCADE,
  cree        INTEGER NOT NULL,
  expire      INTEGER NOT NULL,
  CHECK (expire > cree)
) STRICT;
CREATE INDEX sessions_utilisateur ON sessions (utilisateur);
CREATE INDEX sessions_expire ON sessions (expire);

CREATE TABLE progressions (
  utilisateur TEXT PRIMARY KEY REFERENCES utilisateurs (id) ON DELETE CASCADE,
  etat        TEXT NOT NULL CHECK (json_valid(etat) AND length(CAST(etat AS BLOB)) <= 65536),
  version     INTEGER NOT NULL CHECK (version >= 1),
  modifie     INTEGER NOT NULL
) STRICT;

CREATE TABLE resultats (
  id          INTEGER PRIMARY KEY,
  utilisateur TEXT NOT NULL REFERENCES utilisateurs (id) ON DELETE CASCADE,
  competence  TEXT NOT NULL CHECK (competence IN ('his', 'eco', 'sit', 'est', 'con', 'mem', 'mat', 'ecr', 'voc')),
  reussies    INTEGER NOT NULL CHECK (reussies >= 0),
  total       INTEGER NOT NULL CHECK (total BETWEEN 1 AND 1000),
  indice      INTEGER NOT NULL CHECK (indice BETWEEN 0 AND 1000),
  date        INTEGER NOT NULL,
  CHECK (reussies <= total)
) STRICT;
CREATE INDEX resultats_utilisateur ON resultats (utilisateur, id);
