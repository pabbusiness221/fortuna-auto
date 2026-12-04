# Migrations SQL (FA-041)

Chaque modification du schéma est une migration versionnée, créée avec :

```powershell
npm run db:new -- <nom_en_snake_case>
```

Règles :

- Une migration n'est jamais modifiée après avoir été appliquée sur un environnement partagé :
  on ajoute une nouvelle migration.
- Chaque fichier commence par un en-tête de commentaire : tickets concernés (FA-xxx), objet,
  tables touchées, politiques RLS ajoutées.
- Toute nouvelle table active la RLS dans la même migration (`alter table ... enable row level security`).
- Les fonctions `security definer` fixent `search_path` (`set search_path = ''`) et qualifient
  tous les objets.
- `npm run db:reset` doit passer sans erreur avant chaque commit.

Le schéma métier est créé au Sprint 2 (EPIC 04).
