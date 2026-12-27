# Site de casting du court métrage

Présentation du projet, candidatures aux rôles et à l'équipe technique, messagerie, planning de tournage et lecture protégée du scénario.

Tant que `config.js` est vide, le site tourne en **version d'essai** : rien n'est envoyé.

## Règle importante

**Ne jamais mettre dans ce dépôt** le scénario, le diaporama, un nom d'élève ou un fichier de sauvegarde. Pour que GitHub Pages marche avec un compte gratuit, le dépôt doit être public : tout le monde peut lire ce qu'il contient. Tout le contenu se saisit dans l'espace administrateur et va dans la base privée.

## Mise en ligne (environ 15 minutes, une seule fois)

1. **Créer la base.** Sur [supabase.com](https://supabase.com), crée un compte gratuit puis un projet. Choisis la région **Paris (eu-west-3)** et garde le mot de passe de la base en lieu sûr.
2. **Installer les tables.** Dans *SQL Editor*, colle tout le fichier [`supabase/installation.sql`](supabase/installation.sql) et clique sur *Run*.
3. **Créer ton compte administrateur.** Dans *Authentication > Users*, clique sur *Add user > Create new user*, avec ton e-mail, un mot de passe long, et *Auto Confirm User* coché.
4. **Fermer les inscriptions.** Dans les réglages de *Authentication*, désactive *Allow new users to sign up*. Tu restes le seul compte.
5. **Relancer le même script SQL.** Il doit répondre « Tout est prêt : tu es administrateur. »
6. **Relier le site.** Dans *Project Settings > API Keys*, copie l'adresse du projet et la clé **publishable** dans `config.js`. Jamais la clé *secret* ni *service_role*.
7. **Publier.** Sur GitHub : *Settings > Pages > Deploy from a branch > main*.
8. **Régler.** Ouvre le site, ajoute `#admin` à la fin de l'adresse et connecte-toi. Dans *Réglages*, écris le nom de l'auteur du scénario, choisis le code de la classe et ouvre les candidatures. Dans *Site > Réglages > Import et sauvegarde*, colle le fichier de présentation.
9. **Partager** le lien ou le QR code affiché dans *Réglages*.

## Qui voit quoi

| | Présentation, rôles | Sa candidature, ses messages | Scénario | Calendrier, costumes et matériel | Tout le reste |
|---|---|---|---|---|---|
| Sans le lien | non | non | non | non | non |
| Avec le lien | oui | non | non | non | non |
| Candidat | oui | oui | non | non | non |
| Acteur accepté et engagé | oui | oui | oui | les siens | non |
| Technique acceptée et engagée | oui | oui | oui | tout | non |
| Réalisateur | oui | tout | oui | tout | oui |

Ces règles sont appliquées par la base, pas seulement par l'affichage. Le code personnel n'est gardé que sous forme d'empreinte : s'il est perdu, le réalisateur en crée un nouveau.

## Du scénario au site

Dans *Tournage > Scénario*, colle le texte puis clique sur *Préparer les scènes et les rôles*. Le site relève les titres (`Scène 4b : EXT.RUE – JOUR`), les noms en capitales au-dessus des répliques et les personnages présents dans les actions. Tu corriges, tu enregistres : les scènes sont créées, les rôles aussi, masqués jusqu'à leur publication. Quand le scénario change, recommence : ce qui était déjà rempli est conservé.

Ensuite, *Tournage > Calendrier > Proposer* regroupe les scènes par lieu et cherche les dates où le plus de monde est disponible.

## Remplir d'un coup

*Site > Réglages > Import et sauvegarde* accepte un fichier JSON. Un élément qui a le même `id` est mis à jour, rien n'est effacé.

```json
{
  "contenus": [
    { "id": "page-1", "type": "diapo", "nom": "grand titre", "titre": "sous-titre", "texte": "", "image": "data:image/jpeg;base64,… (facultatif)", "credit": "", "masquee": false },
    { "id": "role-x", "type": "role", "nom": "", "genre": "acteur | technique", "poids": "principal | secondaire | figurant",
      "dispo": "cache | disponible | reserve | attribue", "places": 1, "resume": "public", "profil": "public", "criteres": { "q1": ["Un peu"] }, "fiche": "réservée à la personne choisie" },
    { "id": "scene-1", "type": "scene", "num": "1", "titre": "", "lieu": "", "moment": "", "roles": ["role-x"], "etat": "faire | faite | refaire", "note": "réalisateur seul" },
    { "id": "jour-1", "type": "jour", "date": "2027-01-16", "debut": "14:00", "fin": "18:00", "lieu": "", "adresse": "", "statut": "propose | confirme",
      "scenes": ["scene-1"], "roles": ["role en plus"], "info": "pour tous", "note": "réalisateur seul" },
    { "id": "mat-1", "type": "materiel", "nom": "", "cat": "costume | accessoire | decor | maquillage | materiel", "par": "equipe | role",
      "roles": ["role-x"], "scenes": ["scene-1"], "jours": [], "ou": "où le trouver", "cout": 0, "etat": "trouver | reserve | pret" }
  ],
  "questions": [ { "id": "q1", "texte": "Question posée aux candidats", "choix": ["Aucun", "Un peu", "Beaucoup"] } ],
  "scenario": { "texte": "" }
}
```

## Crédits

Polices [Newsreader](https://github.com/productiontype/Newsreader) et [Hanken Grotesk](https://github.com/marcologous/hanken-grotesk) (licence SIL OFL). QR codes : [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) de Kazuhiko Arase (licence MIT).
