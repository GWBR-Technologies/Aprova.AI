-- Papéis de grupo que o pg_dump não carrega (pertencem ao cluster, não ao banco). Precisam existir ANTES do
-- pg_restore: sem eles os GRANTs do backup falham e a migração, já registrada no banco restaurado, não os refaz.
-- Mesmos papéis da migração 0001_database_roles.sql. Os logins vêm depois, com create-db-logins.sh.
SELECT 'CREATE ROLE aprova_api NOLOGIN' WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'aprova_api') \gexec
SELECT 'CREATE ROLE aprova_worker NOLOGIN' WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'aprova_worker') \gexec
