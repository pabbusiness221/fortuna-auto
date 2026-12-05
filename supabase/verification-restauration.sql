-- Vérification après restauration d'une sauvegarde (FA-193, docs/sauvegardes.md).
-- À exécuter sur la base d'origine PUIS sur la base restaurée : les deux résultats doivent être
-- identiques ligne à ligne. Lecture seule. Une ligne par contrôle : (controle, valeur).
-- Les contrôles « securite.* » doivent valoir 0 ou la liste attendue même sans comparaison.
select controle, valeur from (
  values
    ('donnees.vehicules', (select count(*)::text from public.vehicles)),
    ('donnees.clients', (select count(*)::text from public.customers)),
    ('donnees.reservations', (select count(*)::text from public.reservations)),
    ('donnees.paiements', (select count(*)::text from public.payments)),
    ('donnees.ventes', (select count(*)::text from public.sales)),
    ('donnees.importations', (select count(*)::text from public.imports)),
    ('donnees.courtage', (select count(*)::text from public.brokerage_requests)),
    ('donnees.depenses', (select count(*)::text from public.expenses)),
    ('donnees.documents_commerciaux', (select count(*)::text from public.commercial_documents)),
    ('donnees.journal', (select count(*)::text from public.activity_logs)),
    ('donnees.journal_dernier',
      (select coalesce(max(occurred_at)::text, 'aucun') from public.activity_logs)),
    ('donnees.paiements_confirmes_xof',
      (select coalesce(sum(amount_minor), 0)::text from public.payments
       where status = 'confirmed' and currency_code = 'XOF')),
    ('donnees.compteurs_documents',
      (select coalesce(string_agg(kind || ':' || sequence_year || ':' || last_number, ',' order by kind, sequence_year), 'aucun')
       from private.document_counters)),
    -- Sécurité : la restauration ne doit rien ouvrir de plus que la base d'origine.
    ('securite.tables_sans_rls',
      (select count(*)::text from pg_catalog.pg_class c
       join pg_catalog.pg_namespace n on n.oid = c.relnamespace
       where n.nspname in ('public', 'private') and c.relkind = 'r' and not c.relrowsecurity
         and (pg_catalog.has_table_privilege('anon', c.oid, 'select, insert, update, delete')
           or pg_catalog.has_table_privilege('authenticated', c.oid, 'select, insert, update, delete')))),
    ('securite.lectures_anonymes',
      (select coalesce(string_agg(c.relname, ',' order by c.relname), 'aucune')
       from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind in ('r', 'v')
         and pg_catalog.has_table_privilege('anon', c.oid, 'select'))),
    ('securite.fonctions_anonymes',
      (select coalesce(string_agg(p.proname, ',' order by p.proname), 'aucune')
       from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and pg_catalog.has_function_privilege('anon', p.oid, 'execute'))),
    ('securite.politiques_rls', (select count(*)::text from pg_catalog.pg_policies
       where schemaname in ('public', 'storage')))
) as verification (controle, valeur)
order by controle;
