# PromoFind

Plateforme de découverte : vitrines de marques indépendantes, classiques des grandes enseignes, pépites et promotions vérifiées.

- Site : React + Vite + TypeScript + Tailwind, hébergé sur **Cloudflare Pages** (gratuit, usage commercial autorisé).
- Données : **Supabase** (PostgreSQL + RLS, Auth, Storage, Edge Functions, Cron).
- Code et sauvegarde : **GitHub**. Aucun abonnement Lovable n'est nécessaire pour faire fonctionner le site.

## Contenu du dépôt

| Dossier | Rôle |
| --- | --- |
| `src/pages` | Pages publiques : accueil, vitrines, classiques, pépites, promotions, recherche, partenaires, pages légales |
| `src/admin` | Administration complète (`/admin`) |
| `supabase/migrations/0001_promofind_schema.sql` | Toute la base : tables, sécurité RLS, stockage, journal, calcul des prix de référence |
| `supabase/migrations/0002_cron.sql` | Tâches programmées (vérification des prix, maintenance, import des ventes) |
| `supabase/functions` | Fonctions serveur : `go` (clics), `check-prices`, `import-feed`, `import-conversions`, `admin-users` |
| `supabase/tests` | Tests de sécurité et de logique (16 tests), exécutables sur un PostgreSQL local |
| `functions` | Fonctions Cloudflare : aperçus de partage et données structurées SEO, `sitemap.xml` |

## État de la mise en place (29 novembre 2026)

| Élément | État |
| --- | --- |
| Base de données (projet `xwwlocbviicdahuqqjqp`) | Installée, contrôle de sécurité Supabase traité, essai réel réussi |
| Fonctions serveur (go, check-prices, import-feed, import-conversions, admin-users) | Déployées |
| Tâches programmées | Installées. Il manque la clé `service_role_key` dans le coffre (étape 3) |
| Compte administrateur | À créer (étape 1, points 4 et 5) |
| Site sur Cloudflare Pages | À connecter (étape 4). Les valeurs publiques Supabase sont déjà dans `.env.production` |

## Mise en ligne, étape par étape (environ 45 minutes)

### 1. Supabase : la base de données

1. Créez un projet sur supabase.com (région Europe, par exemple Francfort ou Paris).
2. **SQL Editor** > collez tout le contenu de `supabase/migrations/0001_promofind_schema.sql` > **Run**. Le message doit être « Success ».
3. **Authentication > Sign In / Providers** : désactivez les inscriptions publiques (« Allow new users to sign up »).
4. **Authentication > Users > Add user** : créez votre compte avec « Auto Confirm User ».
5. **SQL Editor**, en remplaçant l'e-mail :
   ```sql
   insert into public.user_roles (user_id, role)
   select id, 'admin' from auth.users where email = 'votre-email@exemple.fr';
   ```
6. **Authentication > URL Configuration** : Site URL = l'adresse finale du site ; ajoutez aussi l'adresse Cloudflare (`https://promofind.pages.dev`) dans les Redirect URLs.

### 2. Supabase : les fonctions serveur

Sans installation, depuis le tableau de bord : **Edge Functions > Deploy a new function > Via Editor**, une fonction par dossier de `supabase/functions` (`go`, `check-prices`, `import-feed`, `import-conversions`, `admin-users`). Le fichier `_shared/common.ts` doit être ajouté dans chaque fonction (ou utilisez la CLI ci-dessous, plus simple).

Avec la CLI Supabase (recommandé) :
```bash
npx supabase login
npx supabase link --project-ref VOTRE_REF
npx supabase functions deploy
```
La fonction `go` doit être publique : `config.toml` la déclare sans vérification de connexion. Si vous déployez depuis le tableau de bord, décochez « Enforce JWT verification » pour `go` uniquement.

**Secrets** (Edge Functions > Secrets) :
- `SITE_URL` = adresse du site (ex. `https://promofind.fr`)
- `AWIN_API_TOKEN` et `AWIN_PUBLISHER_ID` : seulement quand vous êtes accepté sur Awin.

### 3. Supabase : les tâches programmées

Dans **SQL Editor** :
```sql
select vault.create_secret('https://VOTRE-PROJET.supabase.co', 'project_url');
select vault.create_secret('VOTRE_CLE_SERVICE_ROLE', 'service_role_key');
```
(La clé service_role se trouve dans Project Settings > API. Elle reste dans le coffre chiffré de Supabase.)
Puis exécutez `supabase/migrations/0002_cron.sql`.

### 4. Cloudflare Pages : le site

1. Cloudflare > **Workers & Pages > Create > Pages > Connect to Git** > choisissez ce dépôt GitHub.
2. Réglages de build : Framework **Vite**, commande `npm run build`, dossier `dist`.
3. Variables d'environnement (Production et Preview) :
   - `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` (Supabase > Project Settings > API, clé **anon**)
   - `SUPABASE_URL` et `SUPABASE_ANON_KEY` : les mêmes valeurs, utilisées par les aperçus de partage et le sitemap
4. **Deploy**. Chaque modification poussée sur GitHub redéploie le site automatiquement.
5. Domaine : **Custom domains** > ajoutez votre nom de domaine.

### 5. Avant d'ouvrir au public

- Complétez les crochets `[...]` dans `src/pages/Legal.tsx` (raison sociale, SIRET, e-mail, durée de conservation). Rien n'a été inventé.
- Déclarez le sitemap (`https://votre-domaine/sitemap.xml`) dans Google Search Console.
- Passez Supabase en offre Pro (25 $/mois) dès l'ouverture : le plan gratuit met le projet en pause après 7 jours d'inactivité et n'a pas de sauvegarde automatique.

## Fonctionnement des prix (rappel)

- Un prix ne change que par une **vérification** : automatique (flux d'affiliation, flux de la marque, boutique Shopify partenaire) ou manuelle **avec preuve**.
- Le **prix barré** est calculé par la base : prix le plus bas relevé dans les 30 jours précédant la baisse, uniquement si l'historique couvre ces 30 jours. Sinon, aucune réduction n'est affichée.
- 3 échecs consécutifs d'une source : statut « Erreur de source », réduction masquée, alerte dans l'admin.
- Aucune lecture automatique des sites des enseignes (interdite par leurs conditions).

## Revenus (rappel)

Clics (comptés par `go`) → conversions (importées des réseaux) → revenus (**uniquement** les paiements reçus, saisis dans « Revenus encaissés »). Un clic n'est jamais une vente, une commission en attente n'est jamais un revenu.

## Développer en local

```bash
npm install
cp .env.example .env.local   # puis renseignez l'URL et la clé anon
npm run dev
```
