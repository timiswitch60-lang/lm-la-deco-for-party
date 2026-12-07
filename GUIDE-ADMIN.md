# Administration du site LM La Déco for Party

Adresse de l'administration : **votresite.netlify.app/admin/** (ou **votredomaine.fr/admin/**)

Code d'accès : donné séparément (il n'est volontairement écrit nulle part dans ces fichiers). Pour le changer, voir plus bas.

Depuis l'administration, on peut modifier :
- **Galeries** : ajouter, retirer, réordonner ou masquer des photos et des galeries, ou créer une nouvelle galerie (un nouveau thème).
- **Accueil** : la grande photo du haut, ainsi que la photo et le texte de « Qui suis-je ? ».
- **Prestations** : la liste des prestations et les 4 chiffres clés.
- **Vidéo** : remplacer la vidéo de démonstration ou masquer cette section.
- **Avis** : gérer les avis laissés par les visiteurs (publier, masquer, supprimer), relier la fiche Google, et recopier à la main des avis reçus ailleurs. La note moyenne (avis Google + avis du site) et le chiffre « Note clients » se recalculent tout seuls à chaque nouvel avis.
- **Remise à zéro** : revenir au contenu d'origine, une partie à la fois.
- **Sauvegarde** : télécharger un .zip avec tous les textes, toutes les photos et la vidéo.

Les changements s'enregistrent tout seuls et apparaissent sur le site en quelques secondes. Il n'y a rien à remettre en ligne.

---

## Mise en ligne (une seule fois, environ 15 minutes)

⚠️ Les fonctions de l'administration ne marchent **pas** avec le glisser-déposer de Netlify (Netlify Drop). Le site doit être mis en ligne **depuis GitHub**. C'est gratuit, et ensuite c'est automatique.

### 1. Mettre le dossier sur GitHub
1. Créez un compte gratuit sur github.com.
2. Installez **GitHub Desktop** (desktop.github.com), puis connectez-vous avec ce compte.
3. Dans GitHub Desktop : **File > Add local repository**, puis choisissez ce dossier (`site lmladecoforparty V5`).
   Si le logiciel propose « create a repository », acceptez.
4. Cliquez sur **Commit to main**, puis sur **Publish repository**.
   **Laissez cochée la case « Keep this code private »** : le dépôt doit rester privé.

(Autre possibilité : sur github.com, **New repository** en **Private**, puis **Add file > Upload files** et glissez tout le contenu du dossier. Ce site envoie 100 fichiers au maximum à la fois : envoyez le dossier `images` en deux fois.)

### 2. Relier GitHub à Netlify
1. Sur app.netlify.com : **Add new project > Import an existing project > GitHub**, puis autorisez l'accès et choisissez le dépôt.
2. Ne changez aucun réglage : le fichier `netlify.toml` s'en charge. Cliquez sur **Deploy**.
3. Si le site est **déjà** en ligne sur Netlify (par glisser-déposer) et que vous voulez garder la même adresse ou le même nom de domaine, faites plutôt : dans ce projet, **Project configuration > Build & deploy > Continuous deployment > Link repository** (relier un dépôt), puis choisissez le dépôt GitHub.

Le stockage des photos et des vidéos (Netlify Blobs) se crée tout seul au premier enregistrement. Il n'y a rien à activer.

### 3. Changer le code d’accès (facultatif)
Netlify > le projet > **Project configuration > Environment variables > Add a variable**
- Clé : `ADMIN_CODE`
- Valeur : le nouveau code (une phrase longue, facile à retenir)

Ensuite : **Deploys > Trigger deploy > Deploy project**.

---

## Avis Google (une seule fois, environ 15 minutes)

Pour afficher les avis et la note de la fiche Google sur le site, il faut une **clé Google**. Elle est gratuite pour un petit site comme celui-ci. Le site relit la fiche au plus toutes les 6 heures, soit environ 120 demandes par mois, alors que Google en offre 1 000 gratuites par mois pour ce service.

Il faut d'abord que l'entreprise ait une fiche Google (business.google.com). Ensuite :

1. Allez sur **console.cloud.google.com**, connecté avec **lmladecoforparty@gmail.com**, et créez un projet (par exemple « Site LM »).
2. Menu **APIs et services > Bibliothèque**, cherchez **Places API (New)** et cliquez sur **Activer**. Google demande d'ajouter un moyen de paiement : c'est obligatoire, même pour l'usage gratuit.
3. **Sécurité conseillée** : dans **APIs et services > Places API (New) > Quotas**, limitez les demandes « Place Details » à **30 par jour**. Ainsi, le forfait gratuit ne peut jamais être dépassé.
4. **APIs et services > Identifiants > Créer des identifiants > Clé API**. Dans les restrictions de la clé, choisissez **Restreindre la clé**, puis cochez **Places API (New)**.
5. Copiez la clé. Dans Netlify : le projet > **Project configuration > Environment variables > Add a variable**. Clé : `GOOGLE_PLACES_KEY`, valeur : la clé copiée. Puis **Deploys > Trigger deploy > Deploy project**.
6. Dans l'administration : onglet **Avis > Fiche Google > Chercher**, puis cliquez sur **C'est ma fiche** à côté de la bonne entreprise.

Tant que la clé n'est pas réglée, le site affiche simplement un bouton vers la fiche Google, et la note est calculée avec les avis du site.

---

## Modifier le site plus tard (le code, pas le contenu)
Modifiez les fichiers dans le dossier. Dans GitHub Desktop, faites **Commit**, puis **Push origin** : Netlify remet le site en ligne tout seul.

## À savoir sur l'offre gratuite de Netlify
- L'offre gratuite donne 300 crédits par mois. **Chaque mise en ligne coûte 15 crédits.** Les changements faits dans l'administration n'en coûtent pas, car ils ne déclenchent pas de mise en ligne.
- Les visites consomment aussi des crédits : environ 20 crédits par Go transféré. **Une vidéo légère (moins de 30 Mo) préserve le forfait.**
- Quand les crédits sont épuisés, le site est mis en pause jusqu'au mois suivant. La consommation se suit dans Netlify, sous **Usage**.
- Les conditions de Netlify peuvent changer : consultez netlify.com/pricing.

## En cas de souci
- **« Les fonctions Netlify ne répondent pas »** : le site a été mis en ligne par glisser-déposer. Reprenez l'étape 2.
- **Les changements n'apparaissent pas** : rechargez la page du site. Au plus tard, ils apparaissent au bout de 2 minutes.
- **Une erreur a été faite** : utilisez l'onglet **Remise à zéro**, ou demandez de l'aide en fournissant le .zip de sauvegarde.
