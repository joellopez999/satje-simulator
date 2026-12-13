-- Login seguro (2026-12): las contraseñas solo se leen desde el servidor (clave de servicio).
-- 1) user_passwords: sin acceso para anon/authenticated (la clave de servicio salta RLS).
DROP POLICY IF EXISTS "Enable all operations for user_passwords" ON user_passwords;
DROP POLICY IF EXISTS "Allow all operations on user_passwords" ON user_passwords;
ALTER TABLE user_passwords ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE user_passwords FROM anon, authenticated;

-- 2) users: el navegador puede leer (listas de abogados, jueces), pero no crear, cambiar ni
--    borrar usuarios; eso va por /api/users con sesión de administrador.
REVOKE INSERT, UPDATE, DELETE ON TABLE users FROM anon, authenticated;

-- 3) Quitar las contraseñas de prueba conocidas (admin123, juez123, ...) que venían en el
--    esquema base. El administrador se crea con scripts/crear-admin.mjs.
DELETE FROM user_passwords
WHERE password IN ('admin123', 'juez123', 'secretario123', 'abogado123', 'tercero123');
