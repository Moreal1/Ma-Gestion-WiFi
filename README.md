# Ma Gestion WiFi — Application de gestion des abonnements

Application Web responsive et installable en **PWA** dédiée à la gestion privée de l'activité WiFi Starlink **Ma Gestion WiFi** (devise **FCFA / XOF**, langue **français**, fuseau horaire **Africa/Dakar**, compte **administrateur unique**).

Elle remplace le classeur Excel `Suivi_Abonnements_WiFi_Officiel.xlsx` tout en offrant un écran de contrôle et de rapprochement préalable à l'importation.

---

## 1. Architecture technique

- **Frontend** : Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Recharts, Lucide React.
- **Backend** : API Routes Next.js sécurisées avec validation Zod, authentification administrateur unique (Supabase Auth en production, session signée HMAC-SHA256 en local).
- **Base de données** : PostgreSQL sur **Supabase** (`supabase/migrations/001_initial_schema.sql`) avec Row Level Security (RLS) stricte sur les 10 tables et triggers interdisant la suppression directe des enregistrements financiers. Un mode local persistant (`.data/ma-gestion-wifi.json`) permet l'exécution et les tests immédiats sans configuration externe.
- **PWA & Mode connexion instable** : `public/manifest.json`, `public/sw.js` (cache réseau-d'abord avec repli hors ligne) et file d'attente de paiements hors connexion avec clés d'idempotence (`idempotency_key`) empêchant tout doublon lors de la synchronisation.
- **Exports & Reçus** : Génération serveur de reçus PDF (`jsPDF`), rapports financiers PDF et classeurs Excel `.xlsx` (`xlsx`).

### Tables PostgreSQL (`supabase/migrations/001_initial_schema.sql`)
1. `admin_users` (garde singleton empêchant la création d'un 2e administrateur)
2. `subscription_plans` (tarifs paramétrables sans effet rétroactif)
3. `subscribers` (fiches clients, IP WAN, routeurs partagés)
4. `subscriptions` (historique des tarifs et périodes d'abonnement)
5. `monthly_invoices` (contrainte d'unicité `(subscriber_id, billing_month)`)
6. `payments` (reçus uniques `MGW-YYYYMM-XXXX`, `idempotency_key` unique)
7. `payment_allocations` (répartition explicite et vérifiable sur 1 ou N mensualités)
8. `suspension_history` (suspensions/réactivations administratives manuelles)
9. `audit_logs` (journal immuable des opérations financières et administratives)
10. `excel_import_batches` (copie brute des feuilles Excel + rapport de rapprochement)

---

## 2. Démarrage rapide (Local)

```bash
npm install
cp .env.example .env.local
npm run dev
```

Ouvrir [http://localhost:3000](http://localhost:3000) :
- **Email par défaut** : `admin@magestionwifi.sn`
- **Mot de passe par défaut** : `ChangeMe2026!` (à modifier dans `.env.local`)

---

## 3. Migration et rapprochement Excel

### Via l'interface Web (recommandé)
1. Connectez-vous et allez dans **Paramètres > 1. Importation & Rapprochement Excel**.
2. Vérifiez l'écran de contrôle :
   - **15 abonnés détectés** (11 Maison à 10 000 FCFA, 3 Routeur partagé à 2 000 FCFA, 1 Routeur partagé à 2 500 FCFA).
   - **Écart mis en évidence entre `Suivi Mensuel` (1 160 000 FCFA dû / 173 500 FCFA restant) et `Résumé` (1 200 000 FCFA dû / 193 500 FCFA restant)** dû aux formules absentes en `V15` et `X15` pour *Maison 11 - Sall_Family* (+40 000 FCFA attendus, +20 000 FCFA restants).
   - **4 écarts de dates de début** entre `Abonnés` et `Suivi Mensuel` (*Assane*, *Soeur Assane*, *L'autre chez Assane*, *Fary*).
   - **Aucune transaction fictive créée** : les mois historiques `Payé` conservent une date et un moyen de paiement inconnus, et une copie brute du classeur est archivée.
3. Cliquez sur **Valider et importer définitivement**.

### Via le script CLI
```bash
# Mode contrôle (lecture seule)
npm run migrate:excel

# Validation et importation directe
npm run migrate:excel -- --apply
```

---

## 4. Guide d'utilisation quotidienne

- **Enregistrer un paiement** : cliquez sur **+ Enregistrer un paiement** (barre supérieure), choisissez le client, cochez 1 ou plusieurs mensualités, ajustez éventuellement le montant pour un paiement partiel, choisissez le moyen (Wave, Orange Money, Espèces, Virement, Autre), puis confirmez. Téléchargez immédiatement le **reçu PDF**.
- **Connexion Starlink coupée** : continuez à consulter les données en cache et enregistrez vos paiements. Ils apparaissent clairement comme **Non synchronisés** dans **Paiements** et dans l'en-tête. Cliquez sur **Synchroniser** dès le retour d'Internet.
- **Suspensions manuelles** : ouvrez la fiche d'un abonné > **Suspendre / Réactiver**. L'application met à jour uniquement le statut administratif ; la coupure ou remise en service physique sur Starlink reste effectuée manuellement par l'administrateur.
- **Tarifs** : modifiez les prix dans **Paramètres > Tarifs des offres** ; les mensualités déjà générées ne sont jamais modifiées rétroactivement.

---

## 5. Sauvegarde et restauration

### Sauvegarde
- **Depuis l'interface** : **Paramètres > 3. Sauvegarde & Restauration > Télécharger une sauvegarde complète (.json)**.
- **Depuis le terminal** : `npm run backup:export` (crée un fichier horodaté dans `backups/`).
- **Sur Supabase** : activer les sauvegardes automatiques quotidiennes PostgreSQL (Point-in-Time Recovery / Daily Backups).

### Restauration
- **Depuis l'interface** : **Paramètres > 3. Sauvegarde & Restauration > Restaurer depuis un fichier .json**.
- **Sur Supabase** : restaurer via le tableau de bord Supabase ou `psql` à partir d'un dump SQL.

---

## 6. Déploiement en production (Supabase + Vercel)

1. **Créer un projet Supabase** et exécuter `supabase/migrations/001_initial_schema.sql` dans l'éditeur SQL.
2. **Créer l'utilisateur administrateur unique** dans **Supabase Auth > Users**, puis l'insérer dans `public.admin_users` :
   ```sql
   INSERT INTO public.admin_users (id, email, full_name)
   VALUES ('<UUID_AUTH_USER>', 'votre-email@domaine.sn', 'Administrateur Ma Gestion WiFi');
   ```
3. **Déployer sur Vercel** en configurant les variables d'environnement :
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `APP_SESSION_SECRET` (chaîne aléatoire ≥ 32 caractères)
   - `TZ=Africa/Dakar`
4. **Installer la PWA** sur smartphone (Chrome / Safari : *Ajouter à l'écran d'accueil*) et sur ordinateur (icône d'installation dans la barre d'adresse).

---

## 7. Tests automatisés

```bash
npm test
npm run build
```
