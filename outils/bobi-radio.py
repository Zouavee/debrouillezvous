#!/usr/bin/env python3
"""Fabrique Radio Dividende, la station satirique de l'autoradio de BOBI : pubs, infos, météo du Marché.
Voix de synthèse de macOS, passées au filtre radio des jingles de DBV Radio.
Usage : python3 outils/bobi-radio.py           ne fabrique que les absents
        python3 outils/bobi-radio.py --tout    refait tout
macOS seulement (say et afconvert)."""
import importlib.util, os, sys

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location('jingles', os.path.join(RACINE, 'outils', 'radio-jingles.py'))
J = importlib.util.module_from_spec(spec)
spec.loader.exec_module(J)
SORTIE = os.path.join(RACINE, 'bobi', 'audio')
FR = J.FR

# numéro, texte, voix, débit
EMISSIONS = [
    (1, "Radio Dividende, la radio qui vous rapporte. Il est quatre heures quinze. Le CAC 40 progresse de quatre virgule quinze pour cent. Les salaires, eux, restent concentrés.", 'Thomas', 172),
    (2, "Banque du Sablier. Votre argent ne dort jamais. Vous non plus. Crédit à la consommation à taux variable, selon votre humeur, et surtout la nôtre.", 'Amélie', 178),
    (3, "Hors-Bilan Assurances. Ce qui n'apparaît pas ne peut pas vous arriver. Assurance vie, assurance mort, et assurance entre les deux.", 'Thomas', 168),
    (4, "La météo du Marché. Ce soir, pluie sur l'ensemble de la Touraine. Demain, pluie. Après-demain, le Marché recommande la pluie. Elle est excellente pour la consommation.", 'Jacques', 165),
    (5, "Flash info. Un individu surnommé Mercure aurait encore volé un véhicule cette nuit. La Cote rappelle que le vol reste un privilège réservé aux personnes morales.", 'Thomas', 175),
    (6, "Groupe Dividendo. Nous créons de la valeur. Vous créez le reste. Groupe Dividendo, partenaire officiel de votre fatigue.", 'Amélie', 170),
    (7, "Vous aussi, disruptez votre vie. Téléchargez l'appli. Livraison en vingt minutes, et notez votre livreur. Nous, on vous note déjà.", FR('Flo'), 182),
    (8, "Bonne nouvelle pour le logement à Tours. Les loyers augmentent moins vite que la semaine dernière. Ils augmentent quand même. Mais avec élégance.", 'Thomas', 170),
    (9, "Laverie Offshore. Lavage, séchage, défiscalisation. Ouvert vingt-quatre heures sur vingt-quatre. Sans témoins.", FR('Sandy'), 165),
    (10, "L'horoscope du Marché. Bélier : vendez. Taureau : achetez. Gémeaux : vous êtes deux à payer. Tous les autres signes : patientez.", 'Jacques', 168),
    (11, "Le Président du CAC 40 local s'est exprimé ce soir. Il a déclaré que la pauvreté était un état d'esprit. Il a ensuite commandé un état d'esprit à neuf cents euros la bouteille.", 'Thomas', 172),
    (12, "Radio Dividende. Écoutez. C'est déjà payé.", 'Amélie', 160),
]

def fabriquer(n, texte, voix, debit):
    x = J.lire_voix(texte, voix, debit)
    x = J.radio(x)
    # un générique de trois notes, comme une cloche de bourse
    tete = J.bip(880, 0.12, 0.25) + J.silence(0.05) + J.bip(1175, 0.12, 0.25) + J.silence(0.05) + J.bip(1568, 0.22, 0.25) + J.silence(0.25)
    fond = J.bruit(len(x) / J.TAUX + 0.6, 0.015)
    son = tete + x + J.silence(0.5)
    son = J.melanger(son, fond[:len(son)], 0)
    ecrire(n, son)

def ecrire(n, son):
    # on réutilise l'écriture des jingles, en changeant de dossier
    ancien = J.SORTIE
    J.SORTIE = SORTIE
    try:
        J.ecrire('dividende-%d' % n, son)
    finally:
        J.SORTIE = ancien

def main():
    if sys.platform != 'darwin': sys.exit('macOS requis (say et afconvert).')
    os.makedirs(SORTIE, exist_ok=True)
    tout = '--tout' in sys.argv
    for n, texte, voix, debit in EMISSIONS:
        cible = os.path.join(SORTIE, 'dividende-%d.m4a' % n)
        if os.path.exists(cible) and not tout: continue
        print('fabrique', os.path.basename(cible))
        fabriquer(n, texte, voix, debit)

if __name__ == '__main__':
    main()
