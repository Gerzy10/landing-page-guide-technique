'use strict';
// Routes de l'API. Le contrat est décrit dans docs/architecture.md.
const crypto = require('node:crypto');
const securite = require('./securite');
const valider = require('./validation');
const { ErreurApi, repondre, lireJson, lireCookie } = require('./http');

const COOKIE = 'aplomb_session';
const MINUTE = 60_000;
const JOUR = 24 * 60 * MINUTE;
const CORPS_MAX = 8 * 1024;
const CORPS_PROGRESSION_MAX = 128 * 1024; // etat de 64 Ko, plus l'enveloppe et les échappements

// Beaucoup d'abonnés mobiles partagent une même adresse publique : les seuils par adresse
// restent larges, et c'est le couple adresse + e-mail qui est limité de près.
const LIMITES = {
  connexionCouple: { max: 8, duree: 15 * MINUTE },
  connexionAdresse: { max: 60, duree: 15 * MINUTE },
  connexionEmail: { max: 100, duree: 15 * MINUTE },
  inscriptionAdresse: { max: 20, duree: 60 * MINUTE },
  ecrituresUtilisateur: { max: 120, duree: MINUTE },
};

function creerApi({ bd, prod = false, proxys = 0, limites = {}, horloge = Date.now, cout = securite.COUT, dureeSession = 30 * JOUR }) {
  const lim = Object.fromEntries(Object.entries({ ...LIMITES, ...limites })
    .map(([nom, regle]) => [nom, new securite.Limiteur(regle, horloge)]));

  const sql = {
    parEmail: bd.prepare('SELECT * FROM utilisateurs WHERE email = ?'),
    parId: bd.prepare('SELECT * FROM utilisateurs WHERE id = ?'),
    creerUtilisateur: bd.prepare('INSERT INTO utilisateurs (id, nom, email, motdepasse, metier, cree) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (email) DO NOTHING'),
    supprimerUtilisateur: bd.prepare('DELETE FROM utilisateurs WHERE id = ?'),
    creerSession: bd.prepare('INSERT INTO sessions (empreinte, utilisateur, cree, expire) VALUES (?, ?, ?, ?)'),
    parSession: bd.prepare('SELECT u.* FROM sessions s JOIN utilisateurs u ON u.id = s.utilisateur WHERE s.empreinte = ? AND s.expire > ?'),
    supprimerSession: bd.prepare('DELETE FROM sessions WHERE empreinte = ?'),
    purgerSessions: bd.prepare('DELETE FROM sessions WHERE expire <= ?'),
    sessions: bd.prepare('SELECT cree, expire FROM sessions WHERE utilisateur = ? ORDER BY cree'),
    progression: bd.prepare('SELECT etat, version, modifie FROM progressions WHERE utilisateur = ?'),
    creerProgression: bd.prepare('INSERT INTO progressions (utilisateur, etat, version, modifie) VALUES (?, ?, 1, ?) ON CONFLICT (utilisateur) DO NOTHING'),
    majProgression: bd.prepare('UPDATE progressions SET etat = ?, version = version + 1, modifie = ? WHERE utilisateur = ? AND version = ?'),
    creerResultat: bd.prepare('INSERT INTO resultats (utilisateur, competence, reussies, total, indice, date) VALUES (?, ?, ?, ?, ?, ?)'),
    resultats: bd.prepare('SELECT competence, reussies, total, indice, date FROM resultats WHERE utilisateur = ? ORDER BY id DESC LIMIT ?'),
  };

  // Empreinte d'un mot de passe que personne ne connaît : un e-mail inconnu coûte ainsi
  // le même calcul qu'un mauvais mot de passe.
  const leurre = securite.hacher(crypto.randomBytes(24).toString('hex'), cout);

  const iso = ms => new Date(ms).toISOString();
  const publier = u => ({ id: u.id, nom: u.nom, email: u.email, metier: u.metier, cree: iso(u.cree) });
  const lireProgression = id => {
    const p = sql.progression.get(id);
    return p ? { etat: JSON.parse(p.etat), version: p.version } : { etat: null, version: 0 };
  };
  const lireResultats = (id, limite) => sql.resultats.all(id, limite).map(r => ({ ...r, date: iso(r.date) }));

  const cookie = (valeur, secondes) =>
    `${COOKIE}=${valeur}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${secondes}${prod ? '; Secure' : ''}`;

  function empreinteCourante(req) {
    const jeton = lireCookie(req, COOKIE);
    return jeton ? securite.empreinteJeton(jeton) : null;
  }

  // Ferme la session présentée et en ouvre une neuve : un jeton n'est jamais réutilisé.
  function ouvrirSession(req, idUtilisateur) {
    const ancienne = empreinteCourante(req);
    if (ancienne) sql.supprimerSession.run(ancienne);
    const jeton = securite.nouveauJeton(), t = horloge();
    sql.creerSession.run(securite.empreinteJeton(jeton), idUtilisateur, t, t + dureeSession);
    return { 'Set-Cookie': cookie(jeton, Math.floor(dureeSession / 1000)) };
  }

  function exigerUtilisateur(req) {
    const empreinte = empreinteCourante(req);
    const u = empreinte && sql.parSession.get(empreinte, horloge());
    if (!u) throw new ErreurApi(401, 'Connecte-toi pour continuer.');
    return u;
  }

  function limiter(nom, cle) {
    const attente = lim[nom].prendre(cle);
    if (!attente) return;
    const minutes = Math.ceil(attente / 60);
    throw new ErreurApi(429, `Trop de tentatives. Réessaie dans ${minutes} minute${minutes > 1 ? 's' : ''}.`,
      { entetes: { 'Retry-After': String(attente) } });
  }

  // Vérifie un mot de passe en limitant les essais. Les tentatives sont comptées avant le calcul,
  // pour que des requêtes simultanées ne passent pas toutes, puis rendues en cas de succès.
  async function essayerMotDePasse(req, email, motdepasse, utilisateur) {
    const adresse = securite.adresseClient(req, proxys);
    const couple = `${adresse} ${email}`;
    limiter('connexionCouple', couple);
    limiter('connexionAdresse', adresse);
    limiter('connexionEmail', email);
    const bon = await securite.verifier(motdepasse, utilisateur ? utilisateur.motdepasse : await leurre);
    if (!bon || !utilisateur) return false;
    lim.connexionCouple.oublier(couple);
    lim.connexionAdresse.rendre(adresse);
    lim.connexionEmail.rendre(email);
    return true;
  }

  // Lit le corps AVANT de vérifier la session : ainsi rien ne s'intercale entre
  // cette vérification et l'écriture en base.
  async function ecritureConnectee(req, max) {
    const corps = await lireJson(req, max);
    const u = exigerUtilisateur(req);
    limiter('ecrituresUtilisateur', u.id);
    return { corps, u };
  }

  const routes = {
    '/api/sante': {
      GET: (req, res) => repondre(res, 200, { ok: true, service: 'aplomb' }),
    },

    '/api/inscription': {
      async POST(req, res) {
        const d = valider.inscription(await lireJson(req, CORPS_MAX));
        limiter('inscriptionAdresse', securite.adresseClient(req, proxys));
        const dejaPris = () => new ErreurApi(409, 'Un compte existe déjà avec cette adresse e-mail.', { champ: 'email' });
        if (sql.parEmail.get(d.email)) throw dejaPris();
        const empreinte = await securite.hacher(d.motdepasse, cout);
        const id = crypto.randomUUID();
        // Deux inscriptions simultanées : la contrainte UNIQUE tranche.
        if (!sql.creerUtilisateur.run(id, d.nom, d.email, empreinte, d.metier, horloge()).changes) throw dejaPris();
        repondre(res, 201, { utilisateur: publier(sql.parId.get(id)) }, ouvrirSession(req, id));
      },
    },

    '/api/connexion': {
      async POST(req, res) {
        const d = valider.connexion(await lireJson(req, CORPS_MAX));
        const u = sql.parEmail.get(d.email);
        const bon = await essayerMotDePasse(req, d.email, d.motdepasse, u);
        // Le compte a pu être supprimé pendant le calcul.
        if (!bon || !sql.parId.get(u.id)) throw new ErreurApi(401, 'E-mail ou mot de passe incorrect.');
        repondre(res, 200, { utilisateur: publier(u) }, ouvrirSession(req, u.id));
      },
    },

    '/api/deconnexion': {
      async POST(req, res) {
        await lireJson(req, CORPS_MAX, true);
        const empreinte = empreinteCourante(req);
        if (empreinte) sql.supprimerSession.run(empreinte);
        repondre(res, 204, undefined, { 'Set-Cookie': cookie('', 0) });
      },
    },

    '/api/moi': {
      GET: (req, res) => repondre(res, 200, { utilisateur: publier(exigerUtilisateur(req)) }),
    },

    '/api/progression': {
      GET: (req, res) => repondre(res, 200, lireProgression(exigerUtilisateur(req).id)),
      async PUT(req, res) {
        const { corps, u } = await ecritureConnectee(req, CORPS_PROGRESSION_MAX);
        const { etat, version } = valider.progression(corps);
        // La version est comparée dans l'instruction d'écriture elle-même : c'est ce qui rend
        // le contrôle atomique, même si plusieurs serveurs partagent la base.
        const ecrit = version === 0
          ? sql.creerProgression.run(u.id, etat, horloge())
          : sql.majProgression.run(etat, horloge(), u.id, version);
        if (ecrit.changes) repondre(res, 200, { version: version + 1 });
        else repondre(res, 409, lireProgression(u.id));
      },
    },

    '/api/resultats': {
      GET(req, res, parametres) {
        const u = exigerUtilisateur(req);
        repondre(res, 200, { resultats: lireResultats(u.id, valider.limite(parametres.get('limite'))) });
      },
      async POST(req, res) {
        const { corps, u } = await ecritureConnectee(req, CORPS_MAX);
        const r = valider.resultat(corps), date = horloge();
        sql.creerResultat.run(u.id, r.competence, r.reussies, r.total, r.indice, date);
        repondre(res, 201, { resultat: { ...r, date: iso(date) } });
      },
    },

    '/api/compte/export': {
      GET(req, res) {
        const u = exigerUtilisateur(req);
        const p = sql.progression.get(u.id);
        repondre(res, 200, {
          exporte: iso(horloge()),
          utilisateur: publier(u),
          progression: { ...lireProgression(u.id), modifie: p ? iso(p.modifie) : null },
          resultats: lireResultats(u.id, -1), // -1 : sans limite
          sessions: sql.sessions.all(u.id).map(s => ({ cree: iso(s.cree), expire: iso(s.expire) })),
        }, { 'Content-Disposition': 'attachment; filename="aplomb-mes-donnees.json"' });
      },
    },

    '/api/compte': {
      async DELETE(req, res) {
        const corps = await lireJson(req, CORPS_MAX);
        const u = exigerUtilisateur(req);
        const bon = await essayerMotDePasse(req, u.email, valider.motdepasse(corps.motdepasse), u);
        // 403 et non 401 : la session reste valable, seul le mot de passe est faux.
        if (!bon) throw new ErreurApi(403, 'Mot de passe incorrect.', { champ: 'motdepasse' });
        sql.supprimerUtilisateur.run(u.id); // le reste suit par ON DELETE CASCADE
        repondre(res, 204, undefined, { 'Set-Cookie': cookie('', 0) });
      },
    },
  };

  async function traiter(req, res, chemin, parametres) {
    const route = Object.hasOwn(routes, chemin) && routes[chemin];
    if (!route) throw new ErreurApi(404, 'Cette adresse n’existe pas.');
    const methode = req.method === 'HEAD' ? 'GET' : req.method;
    if (!Object.hasOwn(route, methode)) {
      throw new ErreurApi(405, 'Cette opération n’est pas permise ici.', { entetes: { Allow: Object.keys(route).join(', ') } });
    }
    if (methode !== 'GET' && !securite.memeOrigine(req)) {
      throw new ErreurApi(403, 'Requête refusée : elle ne vient pas de l’application.');
    }
    await route[methode](req, res, parametres);
  }

  function purger() {
    sql.purgerSessions.run(horloge());
    for (const l of Object.values(lim)) l.purger();
  }

  return { traiter, purger, connait: chemin => Object.hasOwn(routes, chemin) };
}

module.exports = { creerApi, LIMITES };
