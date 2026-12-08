#!/usr/bin/env python3
"""Fabrique les jingles de DBV Radio : voix de synthèse de macOS (say), passées au filtre
radio, avec grésillements, bips, signature « DBV » en morse, et pour les plus récents des
effets hachés (bégaiement, coupures, trame découpée, son écrasé, bande qui s'arrête).
Usage : python3 outils/radio-jingles.py          ne fabrique que les jingles absents
        python3 outils/radio-jingles.py --tout   refait tout
Puis : ajouter les fichiers dans radio/catalogue.txt et lancer python3 outils/radio.py.
macOS seulement (say et afconvert)."""
import math, os, random, struct, subprocess, sys, tempfile, wave

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SORTIE = os.path.join(RACINE, 'radio', 'jingles')
TAUX = 22050
FR = lambda nom: nom + ' (Français (France))'

# nom, texte, voix, débit, effets
JINGLES = [
    ('dbv-radio-1', 'Vous écoutez D B V Radio. Article quinze. Débrouillez-vous pour survivre.', 'Jacques', 158, []),
    ('dbv-radio-2', 'D B V Radio. Transmission interceptée. Ne changez pas de fréquence.', 'Jacques', 158, []),
    ('dbv-radio-3', "Ici D B V Radio, en direct de l'orbite de Mercure.", 'Jacques', 158, []),
    ('dbv-radio-4', 'D B V. D B V Radio.', 'Thomas', 150, ['begaiement']),
    ('dbv-radio-5', "Fréquence zéro quinze. Signal capté. Restez à l'écoute.", FR('Eddy'), 160, ['hachure']),
    ('dbv-radio-6', 'Ici Mercure. Le signal passe encore.', FR('Rocko'), 150, ['ecrase', 'arret']),
    ('dbv-radio-7', 'Article quinze. Débrouillez-vous.', 'Jacques', 145, ['begaiement', 'coupures']),
    ('dbv-radio-8', "Cette transmission n'existe pas.", FR('Grandpa'), 140, ['coupures', 'arret']),
    ('dbv-radio-9', "Vous n'êtes pas censés entendre ça. D B V Radio.", 'Thomas', 165, ['hachure', 'arret']),
    ('dbv-radio-10', 'Liaison établie avec la station B cent un.', FR('Eddy'), 155, ['ecrase']),
    ('dbv-radio-11', "On émet depuis l'autre côté du soleil. D B V Radio.", 'Jacques', 160, ['coupures']),
    ('dbv-radio-12', "Ne cherchez pas l'émetteur.", FR('Rocko'), 140, ['begaiement', 'arret']),
    ('dbv-radio-13', 'D B V Radio. Vingt-quatre heures sur vingt-quatre, sans autorisation.', 'Thomas', 165, ['hachure']),
    ('dbv-radio-14', 'D B V.', 'Jacques', 140, ['begaiement', 'ecrase']),
]
MORSE = ['-..', '-...', '...-']

def lire_voix(texte, voix, debit):
    chemin = tempfile.mktemp(suffix='.wav')
    subprocess.run(['say', '-v', voix, '-r', str(debit), '-o', chemin, '--data-format=LEI16@%d' % TAUX, texte], check=True)
    with wave.open(chemin) as w:
        brut = w.readframes(w.getnframes())
    os.remove(chemin)
    x = [s / 32768 for s in struct.unpack('<%dh' % (len(brut) // 2), brut)]
    # on retire le silence de tête et de queue que say ajoute
    seuil = 0.01
    debut = next((i for i, v in enumerate(x) if abs(v) > seuil), 0)
    fin = len(x) - next((i for i, v in enumerate(reversed(x)) if abs(v) > seuil), 0)
    return x[max(0, debut - 200):min(len(x), fin + 600)]

def passe_bas(x, fc):
    a = math.exp(-2 * math.pi * fc / TAUX); y = 0; out = []
    for v in x:
        y = (1 - a) * v + a * y; out.append(y)
    return out

def passe_haut(x, fc):
    bas = passe_bas(x, fc)
    return [v - b for v, b in zip(x, bas)]

def radio(x):
    for _ in range(2):
        x = passe_haut(x, 320)
        x = passe_bas(x, 3200)
    crete = max(1e-6, max(abs(v) for v in x))
    return [math.tanh(v / crete * 2.2) / math.tanh(2.2) * 0.8 for v in x]

def bruit(duree, niveau, coupure=2600):
    n = max(1, int(duree * TAUX))
    b = passe_bas([random.uniform(-1, 1) for _ in range(n)], coupure)
    crete = max(1e-6, max(abs(v) for v in b))
    env = [math.sin(math.pi * i / n) ** 0.5 for i in range(n)]
    return [v / crete * niveau * e for v, e in zip(b, env)]

def bip(f, duree, niveau=0.35):
    n = int(duree * TAUX)
    return [math.sin(2 * math.pi * f * i / TAUX) * niveau * min(1, i / 200, (n - i) / 200) for i in range(n)]

def silence(duree):
    return [0.0] * int(duree * TAUX)

def morse():
    u = 0.06; out = []
    for k, lettre in enumerate(MORSE):
        for j, s in enumerate(lettre):
            out += bip(1050, u * (3 if s == '-' else 1), 0.22)
            if j < len(lettre) - 1: out += silence(u)
        if k < len(MORSE) - 1: out += silence(u * 3)
    return out

def melanger(base, ajout, debut):
    i0 = int(debut * TAUX)
    if len(base) < i0 + len(ajout): base += [0.0] * (i0 + len(ajout) - len(base))
    for i, v in enumerate(ajout): base[i0 + i] += v
    return base

# ---------- effets hachés ----------
def begaiement(voix, fois=3, duree=0.13):
    # « D-D-D-DBV » : le début de la phrase repart trois fois avant de passer
    morceau = voix[:int(duree * TAUX)]
    n = len(morceau)
    morceau = [v * min(1, (n - i) / 120) for i, v in enumerate(morceau)]
    out = []
    for _ in range(fois):
        out += morceau + silence(random.uniform(0.02, 0.05))
    return out + voix

def hachure(x, de=0.3, a=0.7, freq=None):
    # la trame se découpe comme une liaison qui saute
    freq = freq or random.uniform(11, 17)
    i0, i1 = int(len(x) * de), int(len(x) * a)
    periode = TAUX / freq
    return [v * (1.0 if not (i0 <= i < i1) or (i % periode) < periode * 0.62 else 0.06) for i, v in enumerate(x)]

def coupures(x, combien=3):
    # trous dans le signal, remplis de friture
    x = list(x)
    for _ in range(combien):
        d = int(random.uniform(0.04, 0.09) * TAUX)
        i0 = random.randint(int(len(x) * 0.15), max(int(len(x) * 0.15) + 1, len(x) - d - 1))
        friture = bruit(d / TAUX, 0.35, 3800)
        for k in range(min(d, len(x) - i0)):
            x[i0 + k] = friture[k]
    return x

def ecrase(x, pas=3, niveaux=24):
    # son écrasé : échantillons tenus et quantifiés, comme un vieux numérique
    out, tenu = [], 0.0
    for i, v in enumerate(x):
        if i % pas == 0: tenu = round(v * niveaux) / niveaux
        out.append(tenu)
    return passe_bas(out, 4200)

def arret(x, duree=0.55):
    # la bande ralentit jusqu'à s'arrêter
    n = int(duree * TAUX)
    if len(x) <= n: return x
    tete, queue = x[:-n], x[-n:]
    sortie, pos, total = [], 0.0, 2 * n
    for j in range(total):
        vitesse = max(0.0, 1 - j / total)
        i = int(pos)
        if i + 1 >= len(queue) or vitesse <= 0: break
        f = pos - i
        sortie.append((queue[i] * (1 - f) + queue[i + 1] * f) * (0.4 + 0.6 * vitesse))
        pos += vitesse
    return tete + sortie

EFFETS = {'hachure': hachure, 'coupures': coupures, 'ecrase': ecrase}

def ecrire(nom, x):
    crete = max(1e-6, max(abs(v) for v in x))
    x = [v / crete * 0.92 for v in x]
    wav = os.path.join(tempfile.gettempdir(), nom + '.wav')
    with wave.open(wav, 'w') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(TAUX)
        w.writeframes(b''.join(struct.pack('<h', int(max(-1, min(1, v)) * 32767)) for v in x))
    m4a = os.path.join(SORTIE, nom + '.m4a')
    subprocess.run(['afconvert', '-f', 'm4af', '-d', 'aac', '-b', '64000', wav, m4a], check=True)
    os.remove(wav)
    return m4a

def fabriquer(nom, texte, voix_nom, debit, effets):
    random.seed(nom)
    voix = radio(lire_voix(texte, voix_nom, debit))
    if 'begaiement' in effets: voix = begaiement(voix)
    for e in effets:
        if e in EFFETS: voix = EFFETS[e](voix)
    tete = bruit(random.uniform(0.3, 0.5), 0.55)
    if random.random() < 0.5: tete += bip(880, 0.08) + silence(0.05) + bip(1320, 0.1)
    else: tete += bip(1320, 0.06) + silence(0.04) + bip(1320, 0.06) + silence(0.04) + bip(660, 0.12)
    piste = tete + silence(0.16)
    debut_voix = len(piste) / TAUX
    piste += [0.0] * len(voix)
    piste = melanger(piste, voix, debut_voix)
    piste = melanger(piste, bruit(len(voix) / TAUX, 0.05, 4000), debut_voix)
    if 'arret' in effets:
        piste = arret(piste + silence(0.1)) + silence(0.08) + bruit(0.25, 0.3)
    else:
        piste += silence(0.22) + morse() + silence(0.12) + bruit(0.35, 0.4)
    return ecrire(nom, piste)

def main():
    tout = '--tout' in sys.argv
    os.makedirs(SORTIE, exist_ok=True)
    for nom, texte, voix, debit, effets in JINGLES:
        if not tout and os.path.exists(os.path.join(SORTIE, nom + '.m4a')):
            continue
        print(fabriquer(nom, texte, voix, debit, effets))

if __name__ == '__main__':
    if sys.platform != 'darwin': sys.exit('macOS requis (say et afconvert).')
    main()
