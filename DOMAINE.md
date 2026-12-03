# Adresse prévue : jerlog.jeremylevrai.pro

Hébergement : GitHub Pages, dépôt `jeremylevrai/jerelogiciel`, branche `main`.

L’adresse actuelle reste `jerelogiciel.jeremylevrai.pro` tant que le nouveau DNS n’a pas été configuré et vérifié. Le fichier CNAME conserve donc cette adresse pour éviter une interruption prématurée.

Pour activer la nouvelle adresse :

1. Dans la zone DNS `jeremylevrai.pro`, créer un enregistrement **CNAME**, nom **jerlog**, cible **jeremylevrai.github.io**, en mode **DNS uniquement** si la zone est gérée par Cloudflare.
2. Vérifier la résolution DNS de `jerlog.jeremylevrai.pro`.
3. Dans les réglages GitHub du dépôt, rubrique Pages, changer Custom domain en `jerlog.jeremylevrai.pro`. Le fichier CNAME doit alors contenir cette adresse.
4. Attendre la validation du domaine et du certificat, puis activer Enforce HTTPS.
5. Vérifier la page d’accueil, `admin.html`, `jlink.html`, `contact.html` et les téléchargements.

Les liens internes sont relatifs. Les installateurs restent hébergés dans les Releases GitHub.
