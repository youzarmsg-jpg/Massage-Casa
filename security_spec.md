# Security Specification — Maison Séréna Casablanca

## 1. Data Invariants
1. Seul l'administrateur vérifié (`youzarmsg@gmail.com` avec `email_verified == true` ou présent dans `/admins/{uid}`) peut créer, modifier, supprimer ou lire les brouillons (`published == false`) dans `/annonces/{annonceId}`.
2. Les visiteuses publiques non authentifiées peuvent uniquement lire (`get`/`list`) les documents `/annonces/{annonceId}` dont `published == true`.
3. Tous les champs requis de `Annonce` doivent être présents et conformes aux types et bornes (`title` 4..100, `description` 20..1200, `durationMinutes` 30..180, `priceMad` 150..3000, `benefits` <= 6 éléments).
4. `authorUid` doit correspondre exactement à `request.auth.uid` à la création et rester immuable lors des mises à jour.
5. `createdAt` et `updatedAt` doivent correspondre exactement à `request.time` à la création ; `createdAt` est immuable et `updatedAt == request.time` à la mise à jour.
6. Aucun champ fantôme (shadow key) n'est accepté ; les identifiants de document doivent respecter `^[a-zA-Z0-9_\-]+$` (<= 128 caractères).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Create**: Visiteur anonyme tentant de créer une annonce dans `/annonces/test1` -> `PERMISSION_DENIED`.
2. **Non-Admin Authenticated Create**: Utilisateur Google connecté avec un autre email (`autre@gmail.com`) tentant de créer une annonce -> `PERMISSION_DENIED`.
3. **Unverified Admin Email Spoof**: Jeton avec email admin mais `email_verified: false` -> `PERMISSION_DENIED`.
4. **Public Draft Leak (get)**: Visiteur non admin tentant `get` sur un document avec `published: false` -> `PERMISSION_DENIED`.
5. **Public Draft Leak (list)**: Visiteur non admin exécutant une requête `list` sans filtre `where('published', '==', true)` -> `PERMISSION_DENIED`.
6. **Shadow Key Injection**: Admin envoyant un champ non autorisé `isSuperAdmin: true` à la création -> `PERMISSION_DENIED`.
7. **Author UID Spoofing**: Admin créant une annonce avec `authorUid: "someone_else"` != `request.auth.uid` -> `PERMISSION_DENIED`.
8. **Timestamp Forgery**: Admin fournissant un `createdAt` antérieur ou ultérieur à `request.time` -> `PERMISSION_DENIED`.
9. **Immutable Field Tampering**: Admin tentant de modifier `createdAt` ou `authorUid` lors d'un `update` -> `PERMISSION_DENIED`.
10. **ID Poisoning**: Création avec un ID contenant `/` ou dépassant 128 caractères -> `PERMISSION_DENIED`.
11. **Value Poisoning / Oversized Payload**: `description` > 1200 caractères ou `priceMad` négatif / hors bornes (50000 MAD) ou `benefits` > 6 items -> `PERMISSION_DENIED`.
12. **Privilege Escalation**: Utilisateur tentant d'écrire son propre document dans `/admins/{uid}` -> `PERMISSION_DENIED`.
