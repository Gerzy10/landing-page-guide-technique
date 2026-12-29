"""Produit les fichiers app/audio/*.mp3 à partir des textes de l'application.

Usage : python outils/generer_audio.py DOSSIER_VOIX [id ...]
Prérequis : pip install "sherpa-onnx<2" numpy ; ffmpeg et node installés ; dans DOSSIER_VOIX,
les archives vits-piper-fr_FR-siwis-medium et vits-piper-fr_FR-upmc-medium décompressées
(https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models).
Sans id, tout est régénéré.
"""
import json, re, subprocess, sys
from multiprocessing import Pool
from pathlib import Path
import numpy as np
import sherpa_onnx

APP = Path(__file__).resolve().parent.parent / "app"
VOIX = Path(sys.argv[1])

def textes():
    js = """const fs=require('fs');const c=['contenu','expert','afrique','ecoute','recits-plus','exploits','ingenieurs','horizons','complements','dossiers'].map(f=>fs.readFileSync(process.argv[1]+'/'+f+'.js','utf8')).join('\\n');
    console.log(JSON.stringify(new Function(c+';return {h:HISTOIRES,d:DIALOGUES,g:DOSSIERS}')()))"""
    d = json.loads(subprocess.run(["node", "-e", js, str(APP)], check=True, capture_output=True, text=True).stdout)
    pistes = {h["id"]: [["F", h["titre"]]] + [["F", p] for p in h["recit"]] + [["F", "À retenir. " + h["lecon"]]] for h in d["h"]}
    pistes.update({x["id"]: x["dial"] for x in d["d"]})
    pistes.update({x["id"]: [["F", x["titre"]]] + [["F", t] for s in x["recit"] for t in [s["h"] + "."] + s["p"]] + [["F", "À retenir. " + x["lecon"]]] for x in d["g"]})
    return pistes

# Mots que la voix prononce mal : écriture d'origine -> écriture « à la française », pour le son seulement
LEXIQUE = {"Theodore Cooper": "Théodore Couper", "Cooper": "Couper", "Seattle": "Siateul", "Gertie": "Gueurti",
    "Hyatt Regency": "Aïatt Ridjènsi", "Citicorp": "Sitikorp", "LeMessurier": "Le Messurié", "Freyssinet": "Fréssiné",
    "John Burland": "Djonn Beurlande", "Teton": "Titonn", "bulldozers": "buldozeurs", "Mick Pearce": "Mik Pirce",
    "Arup": "Aroupe", "Vajont": "Vaillonte", "Polcevera": "Poltchévéra", "Riccardo": "Ricardo", "Djenné": "Djéné",
    "banco": "bancô", "Nyos": "Niosse", "Daniel": "Danièl", "S4": "S quatre", "S3": "S trois",
    "Akosombo": "Akossombo", "Katse": "Katsé", "Mapeleng": "Mapéleng", "Maputo": "Mapouto", "John Stevens": "Djonn Stivenss",
    "Culebra": "Coulébra", "Brunelleschi": "Brounéleski", "Riviera": "Riviéra",
    "Imhotep": "Imotèpe", "Djéser": "Djézère", "Saqqarah": "Sakkara", "Sinan": "Sinane", "Mağlova": "Maalova",
    "Soliman ": "Solimane ", "Emily Warren Roebling": "Émilie Ouorène Rôbligne", "Emily": "Émilie", "Roebling": "Rôbligne", "Brooklyn": "Broukline",
    "Maillart": "Maillar", "Zuoz": "Tsouots", "Tavanasa": "Tavanaza", "Salginatobel": "Salguinatobeul", "Mokshagundam Visvesvaraya": "Mokchagoundame Vichvéchvaraya",
    "Visvesvaraya": "Vichvéchvaraya", "la Musi": "la Moussi", "rivière Musi": "rivière Moussi", "Hyderabad": "Aïdérabade", "Fathy": "Fati",
    "New Gourna": "Niou Gourna", "Fazlur Khan": "Fazlour Kane", "Khan": "Kane", "John Hancock": "Djonn Annkoque", "américain Time": "américain Taïme",
    "Allyson Lawless": "Alissone Lôlesse", "Chenab": "Tchénabe", "Madhavi Latha": "Madavi Lata", "Feynman": "Faïnnmane", "Challenger": "Tchalènndjeur",
    "Ralph Peck": "Ralf Pèk", "Peck": "Pèk", "Terzaghi": "Tertsagui", "Winchester": "Ouinntchesteur", "Imperial College": "Immpirieul Kolidj",
    "Kansas City": "Kannzasse Siti", "Tema": "Téma", "clinker": "klinnkeur", "Wuhan": "Ouhane", "Merer": "Mérère",
    "Tallet": "Talè", "Eupalinos": "Eupalinosse", "Samos": "Samosse", "Li Bing": "Li Bingue", "Machu Picchu": "Matchou Pitchou",
    "Kenneth Wright": "Kénèt Raïte", "Wright": "Raïte", "Ellis Chesbrough": "Élisse Tchèzbro", "Chesbrough": "Tchèzbro", "Lake Street": "Lèïk Strite",
    "Elisha Otis": "Ilaïcha Otisse", "Otis": "Otisse", "Ralph Proctor": "Ralf Proctor", "Bouquet Canyon": "Bouquet Canionne", "Yerseke": "Yèrseuke",
    "Beatrix": "Béatrixe", "Osaka": "Ossaka", "Privernum": "Privèrnome", "Admir Masic": "Admir Machitch", "Donald Bailey": "Donald Bèïli",
    "Firth of Forth": "Feurss of Forss", "Forth": "Forss", "la Tay": "la Té", "Thomas Bouch": "Tomasse Baoutch", "John Fowler": "Djonn Faouleur", "Fowler": "Faouleur", "Benjamin Baker": "Benjamine Béïkeur", "Baker": "Béïkeur",
    "Akashi": "Akachi", "Kobe": "Kobé", "Awaji": "Awadji", "Tacoma": "Takoma", "John McAdam": "Djonn Mac Adame", "McAdam": "Mac Adame", "Thomas Telford": "Tomasse Telfordd",
    "Karakoram": "Karakorame", "Khunjerab": "Kounnjérabe", "Kashgar": "Kachgar", "Abbottabad": "Abbotabade", "Attabad": "Attabade", "Hunza": "Hounza", "CBR": "C B R",
    "Katembe": "Katemmbé", "Zimbabwe": "Zimbaboué", "Borel et Lavalley": "Borel et Lavalé", "Sedrun": "Sédroune", "Piora": "Pioora", "Illinois": "Ilinoï",
    "Matthias Koenen": "Matiasse Keunène", "Koenen": "Keunène"}

def lisible(t):
    for a, b in LEXIQUE.items():
        t = t.replace(a, b)
    t = re.sub(r"(\d)[ \u00a0](?=\d{3}\b)", r"\1", t)  # 1 600 se lit « mille six cents »
    return re.sub(r"[«»]", "", t).replace("km/h", "kilomètres à l'heure").replace("’", "'")

def moteur(nom):
    r = next(VOIX.glob(f"**/fr_FR-{nom}-medium.onnx"))
    v = sherpa_onnx.OfflineTtsVitsModelConfig(model=str(r), tokens=str(r.parent / "tokens.txt"), data_dir=str(r.parent / "espeak-ng-data"), noise_scale=0.5, noise_scale_w=0.6)
    return sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(vits=v, num_threads=1)))

M = {}
def piste(a):
    nom, reps = a
    if not M:
        M.update(F=(moteur("siwis"), 0), H=(moteur("upmc"), 1))  # upmc : 0 = Jessica, 1 = Pierre
    bouts = []
    for qui, t in reps:
        m, sid = M[qui]
        s = m.generate(lisible(t), sid=sid, speed=0.85)
        x = np.array(s.samples, dtype=np.float32)
        if not len(x):
            raise RuntimeError(f"{nom} : aucun son pour « {t} »")
        x *= 0.09 / max(1e-6, float(np.sqrt(np.mean(x ** 2))))  # même volume pour les deux voix
        bouts += [np.clip(x, -1, 1), np.zeros(int(s.sample_rate * 0.55), np.float32)]
    x = np.concatenate(bouts)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "f32le", "-ar", str(s.sample_rate), "-ac", "1", "-i", "-",
                    "-map_metadata", "-1", "-b:a", "48k", str(APP / "audio" / f"{nom}.mp3")], input=x.tobytes(), check=True)
    return nom, round(len(x) / s.sample_rate)

if __name__ == "__main__":
    p = {k: v for k, v in textes().items() if len(sys.argv) < 3 or k in sys.argv[2:]}
    (APP / "audio").mkdir(exist_ok=True)
    with Pool(4) as pool:
        for nom, s in pool.imap_unordered(piste, p.items()):
            print(nom, f"{s} s", flush=True)
