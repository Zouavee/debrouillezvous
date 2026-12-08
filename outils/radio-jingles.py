#!/usr/bin/env python3
"""Fabrique les jingles d'essai de DBV Radio : voix de synthèse de macOS (say),
passée au filtre radio, avec grésillements, bips et la signature « DBV » en morse.
Usage : python3 outils/radio-jingles.py   (macOS seulement : say et afconvert)"""
import math, os, random, struct, subprocess, sys, tempfile, wave

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SORTIE = os.path.join(RACINE, 'radio', 'jingles')
TAUX = 22050
TEXTES = [
    ('dbv-radio-1', 'Vous écoutez D B V Radio. Article quinze. Débrouillez-vous pour survivre.'),
    ('dbv-radio-2', 'D B V Radio. Transmission interceptée. Ne changez pas de fréquence.'),
    ('dbv-radio-3', "Ici D B V Radio, en direct de l'orbite de Mercure."),
]
MORSE = ['-..', '-...', '...-']

def lire_voix(texte):
    chemin = tempfile.mktemp(suffix='.wav')
    subprocess.run(['say', '-v', 'Jacques', '-r', '158', '-o', chemin, '--data-format=LEI16@%d' % TAUX, texte], check=True)
    with wave.open(chemin) as w:
        brut = w.readframes(w.getnframes())
    os.remove(chemin)
    return [s / 32768 for s in struct.unpack('<%dh' % (len(brut) // 2), brut)]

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
    n = int(duree * TAUX)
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

def ecrire(nom, x):
    crete = max(1e-6, max(abs(v) for v in x))
    x = [v / crete * 0.92 for v in x]
    wav = os.path.join(tempfile.gettempdir(), nom + '.wav')
    with wave.open(wav, 'w') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(TAUX)
        w.writeframes(b''.join(struct.pack('<h', int(v * 32767)) for v in x))
    m4a = os.path.join(SORTIE, nom + '.m4a')
    subprocess.run(['afconvert', '-f', 'm4af', '-d', 'aac', '-b', '64000', wav, m4a], check=True)
    os.remove(wav)
    return m4a

def main():
    random.seed(15)
    os.makedirs(SORTIE, exist_ok=True)
    for nom, texte in TEXTES:
        voix = radio(lire_voix(texte))
        piste = bruit(0.45, 0.55) + bip(880, 0.08) + silence(0.05) + bip(1320, 0.1) + silence(0.18)
        debut_voix = len(piste) / TAUX
        piste += [0.0] * len(voix)
        piste = melanger(piste, voix, debut_voix)
        piste = melanger(piste, bruit(len(voix) / TAUX, 0.05, 4000), debut_voix)
        piste += silence(0.25) + morse() + silence(0.12) + bruit(0.35, 0.4)
        print(ecrire(nom, piste))

if __name__ == '__main__':
    if sys.platform != 'darwin': sys.exit('macOS requis (say et afconvert).')
    main()
