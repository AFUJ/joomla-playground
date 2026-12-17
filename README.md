# Démo Joomla.fr

[**Essayer Joomla en français sur demo.joomla.fr**](https://demo.joomla.fr/)

L’Association francophone des utilisateurs de Joomla (AFUJ) propose un site d’essai qui se lance directement dans le navigateur. La démo utilise le pack complet de Joomla.fr, avec le français préconfiguré pour le site et l’administration.

## Prendre en main Joomla

1. Sur [demo.joomla.fr](https://demo.joomla.fr/), cliquez sur **Lancer Joomla**.
2. Utilisez **Administration** pour gérer le contenu et **Site** pour voir le résultat côté visiteur.
3. Pour conserver une copie du site, ouvrez les commandes de la démo et choisissez **Télécharger**.

PHP et MariaDB s’exécutent dans le navigateur grâce à WebAssembly. Le site d’essai et sa base de données restent dans le profil du navigateur où vous les avez créés. Vous pouvez les retrouver tant que les données locales de ce profil sont conservées.

- [Tutoriel pour créer un premier article et conserver son travail](https://kb.joomla.fr/guides-et-documentation/joomla/essayer-joomla-en-francais-dans-son-navigateur.html)
- [Guide pour les agents, en français](https://demo.joomla.fr/guide-agents.html)
- [Entraide sur le forum Joomla.fr](https://forum.joomla.fr/)

## Construire et publier la démo

Le [workflow « Construire la démo Joomla.fr »](https://github.com/AFUJ/joomla-playground/actions/workflows/afuj-planethoster.yml) assemble le moteur de JoomEngine avec le [pack francophone de l’AFUJ](https://github.com/AFUJ/joomla-cms-fr/releases). Il vérifie le lancement, l’administration et la réinitialisation dans Chromium puis produit une archive à extraire dans la racine web de `demo.joomla.fr` sur PlanetHoster. Conservez les fichiers `.htaccess` et l’arborescence de l’archive lors du transfert.

La configuration de la démo, les instructions de construction et les éléments propres à Joomla.fr sont dans le [dossier `site`](site/README.md). La version et l’empreinte du paquet Joomla sont définies dans [`site/joomla-release.json`](site/joomla-release.json).

## Origine et crédits

L’AFUJ maintient cette adaptation de **JoomEngine Playground**, développé par **JoomEngine (VDM)**. La documentation technique du moteur est disponible dans le [dépôt d’origine JoomEngine Playground](https://github.com/joomengine/playground). La [page À propos](https://demo.joomla.fr/a-propos.html) explique son origine et présente aussi le Playground maintenu séparément par le projet Joomla. L’hébergement de la démo est fourni par [PlanetHoster](https://www.planethoster.com/fr/).

Le code est distribué sous [licence Apache 2.0](LICENSE). Consultez le fichier [NOTICE](NOTICE) pour les crédits et les licences des composants distribués.
