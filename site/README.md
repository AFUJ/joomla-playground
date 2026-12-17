# Démo Joomla.fr

Cette démo utilise le pack complet de Joomla.fr et le moteur WebAssembly de JoomEngine (VDM). PHP, MariaDB et les données de chaque démo restent dans le navigateur. L’hébergement ne sert que les fichiers statiques.

Le workflow **Construire la démo Joomla.fr** utilise l’archive publique vérifiée de JoomEngine. Il sélectionne le ZIP épinglé dans `joomla-release.json`, prépare une installation et vérifie le site en français, l’administration et la réinitialisation dans Chromium. Il produit une archive à extraire dans la racine web de `demo.joomla.fr`, avec le fichier `.htaccess`.

Pour mettre Joomla à jour, renseigner l’URL, la version et le SHA-256 publiés dans [les versions AFUJ](https://github.com/AFUJ/joomla-cms-fr/releases), puis relancer le workflow. [Guide d’origine](https://joomengine.leading.name/guide).
