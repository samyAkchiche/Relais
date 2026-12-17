# Relais — Paris 8

Expérience interactive présentant l'histoire de l'université Paris 8. Un écran affiche les chapitres et un téléphone peut prendre le contrôle grâce à un QR code.

## Fonctionnalités

- 5 chapitres navigables
- Télécommande téléphone
- QR code pour rejoindre l'expérience
- Synchronisation de l'écran et du téléphone
- Sessions temporaires de 15 minutes
- Rejet des anciennes sessions et des anciennes commandes
- Mode local et déploiement Vercel

## Installation

```bash
npm install
```

## Lancement local

```bash
npm run dev
```

Puis ouvrir :

- Écran : [http://localhost:4173](http://localhost:4173)
- Télécommande : [http://localhost:4173/?mode=phone](http://localhost:4173/?mode=phone)

Depuis un téléphone connecté au même réseau, remplacer `localhost` par l'adresse IP locale de l'ordinateur affichée au démarrage du serveur.

## Utilisation

1. Ouvrir l'expérience sur l'écran.
2. Scanner le QR code affiché.
3. Utiliser les boutons précédent/suivant ou le swipe sur le téléphone.
4. Chaque connexion est limitée à une session unique de 15 minutes.
5. Le QR code doit être rescanné lorsqu'une session expire.

## Vérifications

```bash
npm run check
```

Cette commande vérifie la syntaxe du serveur et du script principal.