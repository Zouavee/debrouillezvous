#!/usr/bin/env python3
"""Construit radio/programme.json à partir de radio/catalogue.txt.
Calcule la durée exacte de chaque son (afinfo, macOS) : la radio en a besoin
pour que tout le monde entende la même chose au même moment.
Usage : python3 outils/radio.py"""
import json, os, re, subprocess, sys, unicodedata
from datetime import datetime, timezone

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JOURS = {'lundi': 1, 'mardi': 2, 'mercredi': 3, 'jeudi': 4, 'vendredi': 5, 'samedi': 6, 'dimanche': 7, 'tous': 0}

def erreur(msg):
    sys.exit('Erreur : ' + msg)

def duree(fichier):
    chemin = os.path.join(RACINE, fichier)
    if not os.path.isfile(chemin): erreur('fichier introuvable : ' + fichier)
    sortie = subprocess.run(['afinfo', chemin], capture_output=True, text=True).stdout
    m = re.search(r'estimated duration: ([0-9.]+)', sortie)
    if not m: erreur('durée illisible : ' + fichier)
    return round(float(m.group(1)), 3)

def ident(texte):
    t = unicodedata.normalize('NFKD', texte).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', t).strip('-')

def minutes(h):
    m = re.fullmatch(r'(\d{1,2})[:h](\d{2})', h.strip())
    if not m: erreur('heure illisible : ' + h)
    return int(m.group(1)) * 60 + int(m.group(2))

def lire():
    sections, courant = {}, None
    with open(os.path.join(RACINE, 'radio', 'catalogue.txt'), encoding='utf-8') as f:
        for ligne in f:
            ligne = ligne.strip()
            if not ligne or ligne.startswith('#'): continue
            if ligne.startswith('[') and ligne.endswith(']'):
                courant = ligne[1:-1].strip(); sections[courant] = []; continue
            if courant is None: erreur('ligne hors section : ' + ligne)
            sections[courant].append([c.strip() for c in ligne.split('|')])
    return sections

def champs(c, n):
    return c + [''] * (n - len(c))

def main():
    s = lire()
    morceaux = []
    for c in s.get('morceaux', []):
        titre, artiste, beat, annee, fichier, pochette = champs(c, 6)[:6]
        morceaux.append({'id': ident(artiste + '-' + titre), 'titre': titre, 'artiste': artiste, 'beat': beat, 'annee': annee,
                         'fichier': fichier, 'pochette': pochette, 'duree': duree(fichier)})
    emissions = []
    for c in s.get('emissions', []):
        nom, anim, invites, date, desc, fichier, image, tags, tracklist = champs(c, 9)[:9]
        emissions.append({'id': ident(nom + '-' + date), 'nom': nom, 'animateur': anim, 'invites': invites, 'date': date,
                          'description': desc, 'fichier': fichier, 'image': image,
                          'etiquettes': [t.strip() for t in tags.split(',') if t.strip()],
                          'tracklist': [t.strip() for t in tracklist.split(';') if t.strip()], 'duree': duree(fichier)})
    jingles = [{'fichier': c[0], 'duree': duree(c[0])} for c in s.get('jingles', [])]
    par_nom = {}
    for e in emissions: par_nom.setdefault(e['nom'].lower(), e)
    grille = []
    for c in s.get('grille', []):
        jour, debut, fin, nom = champs(c, 4)[:4]
        if jour.lower() not in JOURS: erreur('jour inconnu : ' + jour)
        e = par_nom.get(nom.lower())
        if not e: erreur('émission inconnue dans la grille : ' + nom)
        grille.append({'jour': JOURS[jour.lower()], 'debut': minutes(debut), 'fin': minutes(fin), 'emission': e['id']})
    if not morceaux: erreur('il faut au moins un morceau pour le canal 2')
    sortie = {'genere': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), 'morceaux': morceaux,
              'emissions': emissions, 'jingles': jingles, 'grille': grille}
    with open(os.path.join(RACINE, 'radio', 'programme.json'), 'w', encoding='utf-8') as f:
        json.dump(sortie, f, ensure_ascii=False, indent=1)
    print('radio/programme.json : %d morceaux, %d émissions, %d jingles, %d créneaux' % (len(morceaux), len(emissions), len(jingles), len(grille)))

if __name__ == '__main__':
    main()
