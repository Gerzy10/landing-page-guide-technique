'use strict';
// Contrôles du contenu, sans navigateur.
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { APP, INDICES, chargerContenu, verifier } = require('./outils');
const lancer = promisify(execFile);
const D = chargerContenu();
const texte = v => typeof v === 'string' && v.trim() !== '' && v === v.trim();
const signaler = (liste, quoi) => verifier(!liste.length, `${quoi} : ${liste.slice(0, 12).join(' ; ')}${liste.length > 12 ? ` (et ${liste.length - 12} autres)` : ''}`);
const recits = [...D.HISTOIRES.map(h => [h, h.recit.join(' ')]), ...D.DIALOGUES.map(d => [d, d.dial.map(l => l[1]).join(' ')])];
const sonores = [...recits, ...D.DOSSIERS.map(d => [d, d.recit.flatMap(s => s.p).join(' ')])];
const source = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
const decouper = new Function(`${/function decouper[\s\S]*?\n}\n/.exec(source)[0]}; return decouper;`)();

// Toutes les questions à choix, par type : [id, bonne réponse, leurres]
const CHOIX = {
  voc: D.VOCABULAIRE.map(x => [x.id, x.ok, x.non]),
  con: [...D.CONVERSATION, ...D.REFORMULATIONS].map(x => [x.id, x.ok, x.non]),
  his: D.HISTOIRES.flatMap(h => h.qs.map((q, i) => [`${h.id}q${i + 1}`, q[1], q[2]])),
  eco: D.DIALOGUES.flatMap(h => h.qs.map((q, i) => [`${h.id}q${i + 1}`, q[1], q[2]])),
  dos: D.DOSSIERS.flatMap(h => h.qs.map((q, i) => [`${h.id}q${i + 1}`, q[1], q[2]])),
  sit: D.SITUATIONS.flatMap(s => s.etapes.map((e, i) => [`${s.id}e${i + 1}`, e[1][0][0], e[1].slice(1).map(c => c[0])])),
};
const PLUS = { voc: 21, con: 13, his: 0, eco: 7, dos: 0, sit: 7 };

module.exports = {
  'données : id uniques et niveaux de 1 à 5': () => {
    const tous = [D.VOCABULAIRE, D.CONVERSATION, D.REFORMULATIONS, D.ECRIT, D.CALCULS, D.ESTIMATIONS, D.HISTOIRES, D.SITUATIONS, D.DIALOGUES, D.DOSSIERS].flat();
    const vus = new Set();
    signaler(tous.filter(x => vus.has(x.id) || !vus.add(x.id)).map(x => x.id), 'id en double');
    signaler(tous.filter(x => !/^[a-z]+\d+$/.test(x.id)).map(x => String(x.id)), 'id mal formés');
    signaler(tous.filter(x => !D.HISTOIRES.includes(x) && !D.DOSSIERS.includes(x) && !(Number.isInteger(x.n) && x.n >= 1 && x.n <= 5)).map(x => x.id), 'niveau absent ou hors de 1 à 5');
  },
  'données : schéma': () => {
    const p = [];
    for (const x of [...D.VOCABULAIRE, ...D.CONVERSATION, ...D.REFORMULATIONS]) if (![x.q, x.ok, x.why, ...x.non].every(texte)) p.push(x.id);
    for (const x of D.VOCABULAIRE) if (x.non.length !== 3) p.push(`${x.id} : ${x.non.length} leurres`);
    for (const x of [...D.CONVERSATION, ...D.REFORMULATIONS]) if (x.non.length !== 2) p.push(`${x.id} : ${x.non.length} leurres`);
    for (const x of D.ECRIT) if (![x.q, x.mot, x.ok, x.why].every(texte) || x.mot === x.ok) p.push(x.id);
    for (const [h] of recits) {
      if (![h.titre, h.lieu].every(texte) || h.qs.length !== 3) p.push(h.id);
      for (const q of h.qs) if (q.length !== 4 || ![q[0], q[1], q[3], ...q[2]].every(texte) || q[2].length !== 3) p.push(`${h.id} : ${q[0]}`);
    }
    for (const h of D.HISTOIRES) if (h.recit.length !== 3 || !texte(h.lecon) || !/^https:\/\//.test(h.src)) p.push(h.id);
    for (const d of D.DIALOGUES) if (!d.dial.every(l => ['F', 'H'].includes(l[0]) && texte(l[1]))) p.push(d.id);
    signaler(p, 'éléments mal formés');
  },
  'données : dossiers': () => {
    const p = [], h = D.HISTOIRES.map(x => x.id);
    for (const d of D.DOSSIERS) {
      const mots = d.recit.flatMap(s => s.p).join(' ').split(/\s+/).length;
      if (![d.titre, d.lieu, d.lecon, d.calc.q, d.calc.r, ...d.calc.l, ...d.src].every(texte) || !['pont', 'route', 'barrage', 'travaux'].includes(d.cat)) p.push(`${d.id} : champs`);
      if (mots < 420 || d.recit.length !== 5) p.push(`${d.id} : ${mots} mots, ${d.recit.length} sections`);
      if (d.recit.filter(s => s.fig && texte(s.leg)).length !== 1 || d.recit.some(s => /undefined|NaN/.test(s.fig || ''))) p.push(`${d.id} : schéma`);
      if (d.qs.length !== 5 || d.qs.some(q => q.length !== 4 || q[2].length !== 3 || ![q[0], q[1], q[3], ...q[2]].every(texte))) p.push(`${d.id} : questions`);
      if (d.lie.some(i => !h.includes(i))) p.push(`${d.id} : histoire liée inconnue`);
    }
    signaler(p, 'dossiers mal formés');
  },
  'données : choix distincts': () => signaler(Object.values(CHOIX).flat().filter(([, ok, non]) => new Set([ok, ...non].map(t => t.toLowerCase())).size !== non.length + 1).map(x => x[0]), 'choix répétés'),
  'données : points des situations': () => signaler(D.SITUATIONS.flatMap(s => s.etapes.flatMap((e, i) =>
    e[1].length === 3 && e[1].every(c => c.length === 3 && texte(c[0]) && texte(c[2])) && e[1][0][1] === 2 && e[1].slice(1).every(c => c[1] === 0 || c[1] === 1) ? [] : [`${s.id}e${i + 1}`])), 'étapes hors règle'),
  'données : assez d’exercices par niveau': () => {
    const p = [];
    const banques = { voc: [D.VOCABULAIRE, 5], con: [[...D.CONVERSATION, ...D.REFORMULATIONS], 5], ecr: [D.ECRIT, 5], mat: [D.CALCULS, 3], est: [D.ESTIMATIONS, 3], sit: [D.SITUATIONS, 2], eco: [D.DIALOGUES, 2] };
    for (const [k, [t, min]] of Object.entries(banques)) for (const n of Object.keys(INDICES)) {
      const c = t.filter(x => x.n === Number(n)).length;
      if (c < min) p.push(`${k} niveau ${n} : ${c} (minimum ${min})`);
    }
    signaler(p, 'niveaux trop maigres');
  },
  'données : 300 tirages par générateur': () => {
    const p = new Set();
    for (const x of [...D.CALCULS, ...D.ESTIMATIONS]) for (let i = 0; i < 300; i++) {
      const e = x.f(), m = c => p.add(`${x.id} ${c} : ${e.q} → ${e.r}`), tol = e.tol ?? .01;
      if (!Number.isFinite(e.r) || e.r <= 0) { m('réponse invalide'); break; }
      if (/undefined|NaN|\d\.\d{4,}/.test(e.q + e.why)) { m('texte'); break; }
      if (typeof e.u !== 'string') { m('unité'); break; }
      // La réponse doit être acceptée une fois tapée au pavé : chiffres et virgule, 9 caractères au plus
      const tape = Number(String(+e.r.toFixed(3)).slice(0, 9));
      if (Math.abs(tape - e.r) > Math.abs(e.r) * tol + 1e-6) { m('réponse impossible à saisir'); break; }
    }
    signaler([...p], 'tirages fautifs');
  },
  'données : mots fautifs repérables': () => {
    const p = [];
    for (const x of D.ECRIT) {
      const m = decouper(x);
      if (m.filter(z => z === x.mot).length !== 1) p.push(`${x.id} : « ${x.mot} » dans ${JSON.stringify(m)}`);
      if (m.join('').replace(/\s/g, '') !== x.q.replace(/\s/g, '')) p.push(`${x.id} : texte perdu au découpage`);
    }
    signaler(p, 'mots introuvables');
  },
  'données : un son lisible par récit, aucun orphelin': async () => {
    const p = [], ids = sonores.map(r => r[0].id);
    const sons = fs.readdirSync(path.join(APP, 'audio')).filter(f => f.endsWith('.mp3')).map(f => f.slice(0, -4));
    signaler(sons.filter(s => !ids.includes(s)), 'mp3 orphelins');
    await Promise.all(sonores.map(async ([h, t]) => {
      try {
        const { stdout } = await lancer('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_name', '-of', 'json', path.join(APP, 'audio', h.id + '.mp3')]);
        const j = JSON.parse(stdout), s = Number(j.format.duration), debit = t.split(/\s+/).length / s * 60;
        if (j.streams[0].codec_name !== 'mp3' || !(debit > 90 && debit < 230)) p.push(`${h.id} : ${s.toFixed(0)} s, ${debit.toFixed(0)} mots/min`);
      } catch (e) { p.push(`${h.id} : illisible (${e.code || e.message})`); }
    }));
    signaler(p, 'sons douteux');
  },
  'données : la bonne réponse ne se devine pas à sa longueur': () => {
    // Au hasard, la bonne réponse serait la plus longue 1 fois sur 4 (voc, his, eco) ou 1 fois sur 3 (con, sit).
    const p = [];
    for (const [k, t] of Object.entries(CHOIX)) {
      const longue = x => x[1].length > Math.max(...x[2].map(z => z.length)), part = l => l.filter(longue).length / l.length;
      const neuf = t.filter(([id]) => k === 'his' ? /^(a9|a1[0-3]|h1[1-3])q/.test(id) : k === 'con' && id[0] === 'x' ? Number(id.slice(1)) > 10 : Number(/\d+/.exec(id)[0]) >= PLUS[k]);
      const seuil = (['con', 'sit'].includes(k) ? 1 / 3 : 1 / 4) + .25;
      module.exports.mesures.push(`${k} : bonne réponse strictement la plus longue ${Math.round(part(t) * 100)} % (${t.filter(longue).length}/${t.length}), dont nouveau contenu ${Math.round(part(neuf) * 100)} % (${neuf.filter(longue).length}/${neuf.length})`);
      if (part(t) > seuil) p.push(`${k} ${Math.round(part(t) * 100)} %`);
    }
    signaler(p, 'réponse devinable');
  },
};
Object.defineProperty(module.exports, 'mesures', { value: [], enumerable: false });
