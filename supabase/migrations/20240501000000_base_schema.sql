-- Esquema base de SATJE para Supabase local (combina supabase-schema.sql, sql/schema.sql y complete-supabase-setup.sql).
-- Va antes de las migraciones de 2024-05-23, que dependen de la tabla users.

-- ===== supabase-schema.sql =====
-- Esquema de base de datos para SATJE Simulator
-- Este archivo contiene todas las tablas necesarias para el sistema

-- Extensión para UUID
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Tabla de usuarios del sistema
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL CHECK (role IN ('juez', 'secretario', 'abogado', 'tercero', 'admin')),
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Tabla de procesos judiciales
CREATE TABLE procesos (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    numero_causa VARCHAR(50) UNIQUE NOT NULL,
    actor TEXT NOT NULL,
    cedula_actor VARCHAR(20),
    correo_actor VARCHAR(255),
    abogado_actor TEXT,
    correo_abogado_actor VARCHAR(255),
    demandado TEXT NOT NULL,
    cedula_demandado VARCHAR(20),
    correo_demandado VARCHAR(255),
    abogado_demandado TEXT,
    correo_abogado_demandado VARCHAR(255),
    materia VARCHAR(100) NOT NULL,
    asunto TEXT NOT NULL,
    lugar VARCHAR(255) NOT NULL,
    juez_id UUID REFERENCES users(id),
    estado VARCHAR(50) DEFAULT 'activo' CHECK (estado IN ('activo', 'acumulado', 'archivado', 'concluido')),
    fecha_creacion TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    fecha_actualizacion TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    acumulado_a UUID REFERENCES procesos(id),
    es_acumulado BOOLEAN DEFAULT false
);

-- Tabla de expedientes (subcategorías por instancia)
CREATE TABLE expedientes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    proceso_id UUID REFERENCES procesos(id) ON DELETE CASCADE,
    numero_expediente INTEGER NOT NULL,
    instancia VARCHAR(50) NOT NULL CHECK (instancia IN ('primera', 'segunda', 'tercera')),
    estado VARCHAR(50) DEFAULT 'activo' CHECK (estado IN ('activo', 'archivado', 'concluido')),
    fecha_creacion TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(proceso_id, numero_expediente)
);

-- Tabla de actividades (providencias, razones, escritos, otros)
CREATE TABLE actividades (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    expediente_id UUID REFERENCES expedientes(id) ON DELETE CASCADE,
    tipo VARCHAR(50) NOT NULL CHECK (tipo IN ('providencia', 'razon', 'escrito', 'otros')),
    titulo VARCHAR(255) NOT NULL,
    contenido TEXT,
    archivo_url TEXT,
    creado_por UUID REFERENCES users(id),
    fecha_creacion TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    metadata JSONB
);

-- Tabla de archivos adjuntos
CREATE TABLE archivos (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    actividad_id UUID REFERENCES actividades(id) ON DELETE CASCADE,
    nombre_archivo VARCHAR(255) NOT NULL,
    url TEXT NOT NULL,
    tipo_mime VARCHAR(100),
    tamaño_bytes BIGINT,
    fecha_subida TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Tabla de roles y permisos
CREATE TABLE roles_permisos (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    role VARCHAR(50) NOT NULL,
    permiso VARCHAR(100) NOT NULL,
    descripcion TEXT,
    activo BOOLEAN DEFAULT true
);

-- Insertar permisos básicos
INSERT INTO roles_permisos (role, permiso, descripcion) VALUES
('juez', 'crear_proceso', 'Crear nuevos procesos judiciales'),
('juez', 'crear_expediente', 'Crear expedientes en procesos'),
('juez', 'crear_providencia', 'Crear providencias'),
('juez', 'acumular_procesos', 'Acumular procesos'),
('juez', 'ver_todos_procesos', 'Ver todos los procesos del sistema'),
('secretario', 'crear_razon', 'Crear razones de secretaría'),
('secretario', 'crear_oficio', 'Crear oficios'),
('secretario', 'asignar_procurador', 'Asignar procurador judicial'),
('abogado', 'crear_proceso', 'Crear nuevos procesos judiciales'),
('abogado', 'crear_escrito', 'Crear escritos en procesos'),
('abogado', 'ver_mis_procesos', 'Ver procesos donde participa'),
('tercero', 'crear_escrito', 'Crear escritos como tercero'),
('admin', 'gestionar_usuarios', 'Gestionar usuarios del sistema'),
('admin', 'ver_todos_procesos', 'Ver todos los procesos del sistema');

-- Función para generar número de causa automáticamente
CREATE OR REPLACE FUNCTION generar_numero_causa()
RETURNS TEXT AS $$
DECLARE
    año_actual INTEGER;
    secuencial INTEGER;
    numero_causa TEXT;
BEGIN
    -- Obtener año actual
    año_actual := EXTRACT(YEAR FROM NOW());
    
    -- Obtener siguiente número secuencial para el año
    SELECT COALESCE(MAX(CAST(SPLIT_PART(numero_causa, '-', 3) AS INTEGER)), 0) + 1
    INTO secuencial
    FROM procesos
    WHERE SPLIT_PART(numero_causa, '-', 2) = año_actual::TEXT;
    
    -- Formato: 13999-YYYY-NNNNN
    numero_causa := '13999-' || año_actual || '-' || LPAD(secuencial::TEXT, 5, '0');
    
    RETURN numero_causa;
END;
$$ LANGUAGE plpgsql;

-- Trigger para generar número de causa automáticamente
CREATE OR REPLACE FUNCTION trigger_generar_numero_causa()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.numero_causa IS NULL OR NEW.numero_causa = '' THEN
        NEW.numero_causa := generar_numero_causa();
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_generar_numero_causa
    BEFORE INSERT ON procesos
    FOR EACH ROW
    EXECUTE FUNCTION trigger_generar_numero_causa();

-- Trigger para actualizar fecha_actualizacion
CREATE OR REPLACE FUNCTION trigger_actualizar_fecha()
RETURNS TRIGGER AS $$
BEGIN
    NEW.fecha_actualizacion := NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_actualizar_fecha_procesos
    BEFORE UPDATE ON procesos
    FOR EACH ROW
    EXECUTE FUNCTION trigger_actualizar_fecha();

-- Índices para optimizar consultas
CREATE INDEX idx_procesos_numero_causa ON procesos(numero_causa);
CREATE INDEX idx_procesos_estado ON procesos(estado);
CREATE INDEX idx_procesos_juez ON procesos(juez_id);
CREATE INDEX idx_procesos_fecha_creacion ON procesos(fecha_creacion);
CREATE INDEX idx_expedientes_proceso ON expedientes(proceso_id);
CREATE INDEX idx_actividades_expediente ON actividades(expediente_id);
CREATE INDEX idx_actividades_tipo ON actividades(tipo);
CREATE INDEX idx_actividades_fecha ON actividades(fecha_creacion);
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_users_email ON users(email);

-- Políticas de seguridad (RLS)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE procesos ENABLE ROW LEVEL SECURITY;
ALTER TABLE expedientes ENABLE ROW LEVEL SECURITY;
ALTER TABLE actividades ENABLE ROW LEVEL SECURITY;
ALTER TABLE archivos ENABLE ROW LEVEL SECURITY;

-- Política para usuarios: pueden ver su propia información
CREATE POLICY "Users can view own profile" ON users
    FOR SELECT USING (auth.uid() = id);

-- Política para procesos: diferentes niveles de acceso según rol
CREATE POLICY "Jueces can view all procesos" ON procesos
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM users 
            WHERE users.id = auth.uid() 
            AND users.role = 'juez'
        )
    );

CREATE POLICY "Secretarios can view all procesos" ON procesos
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM users 
            WHERE users.id = auth.uid() 
            AND users.role = 'secretario'
        )
    );

CREATE POLICY "Abogados can view assigned procesos" ON procesos
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM users 
            WHERE users.id = auth.uid() 
            AND users.role = 'abogado'
        )
    );

-- Política para expedientes
CREATE POLICY "Users can view expedientes of accessible procesos" ON expedientes
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM procesos 
            WHERE procesos.id = expedientes.proceso_id
        )
    );

-- Política para actividades
CREATE POLICY "Users can view actividades of accessible expedientes" ON actividades
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM expedientes 
            JOIN procesos ON procesos.id = expedientes.proceso_id
            WHERE expedientes.id = actividades.expediente_id
        )
    );

-- Tabla de solicitudes de secretaría
CREATE TABLE solicitudes_secretaria (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    proceso_id UUID REFERENCES procesos(id) ON DELETE CASCADE,
    expediente_id UUID REFERENCES expedientes(id) ON DELETE CASCADE,
    juez_id UUID REFERENCES users(id),
    titulo VARCHAR(255) NOT NULL,
    instrucciones TEXT NOT NULL,
    estado VARCHAR(50) DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'completada', 'cancelada')),
    fecha_solicitud TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    fecha_completada TIMESTAMP WITH TIME ZONE,
    completada_por UUID REFERENCES users(id),
    solicitado_por UUID REFERENCES users(id),
    actividad_creada_id UUID REFERENCES actividades(id),
    metadata JSONB
);

-- ===== sql/schema.sql =====
-- Esquema de base de datos para SATJE
-- Crear las tablas necesarias

-- Tabla de usuarios
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'abogado',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Tabla de procesos
CREATE TABLE IF NOT EXISTS processes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    numero_causa VARCHAR(50) UNIQUE NOT NULL,
    actor VARCHAR(255) NOT NULL,
    cedula_actor VARCHAR(20),
    correo_actor VARCHAR(255),
    abogado_actor VARCHAR(255),
    correo_abogado_actor VARCHAR(255),
    demandado VARCHAR(255) NOT NULL,
    cedula_demandado VARCHAR(20),
    correo_demandado VARCHAR(255),
    abogado_demandado VARCHAR(255),
    correo_abogado_demandado VARCHAR(255),
    materia VARCHAR(100) NOT NULL,
    asunto TEXT NOT NULL,
    lugar VARCHAR(100) NOT NULL,
    juez_id UUID REFERENCES users(id),
    estado VARCHAR(20) DEFAULT 'activo',
    fecha_creacion TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    fecha_actualizacion TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    acumulado_a UUID REFERENCES processes(id),
    es_acumulado BOOLEAN DEFAULT FALSE
);

-- Tabla de expedientes
CREATE TABLE IF NOT EXISTS expedientes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    proceso_id UUID REFERENCES processes(id) ON DELETE CASCADE,
    numero_expediente INTEGER NOT NULL,
    instancia VARCHAR(20) NOT NULL DEFAULT 'primera',
    estado VARCHAR(20) DEFAULT 'activo',
    fecha_creacion TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(proceso_id, numero_expediente)
);

-- Tabla de actividades
CREATE TABLE IF NOT EXISTS actividades (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    expediente_id UUID REFERENCES expedientes(id) ON DELETE CASCADE,
    tipo VARCHAR(20) NOT NULL,
    titulo VARCHAR(255) NOT NULL,
    contenido TEXT NOT NULL,
    archivo_url TEXT,
    creado_por VARCHAR(255) NOT NULL,
    fecha_creacion TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    despachado BOOLEAN DEFAULT FALSE,
    fecha_despacho TIMESTAMP WITH TIME ZONE,
    despachado_por VARCHAR(255),
    metadata JSONB
);

-- Índices para mejorar el rendimiento
CREATE INDEX IF NOT EXISTS idx_processes_numero_causa ON processes(numero_causa);
CREATE INDEX IF NOT EXISTS idx_processes_actor ON processes(actor);
CREATE INDEX IF NOT EXISTS idx_processes_demandado ON processes(demandado);
CREATE INDEX IF NOT EXISTS idx_processes_materia ON processes(materia);
CREATE INDEX IF NOT EXISTS idx_processes_estado ON processes(estado);
CREATE INDEX IF NOT EXISTS idx_actividades_expediente_id ON actividades(expediente_id);
CREATE INDEX IF NOT EXISTS idx_actividades_tipo ON actividades(tipo);
CREATE INDEX IF NOT EXISTS idx_actividades_fecha_creacion ON actividades(fecha_creacion);

-- Insertar datos de ejemplo
INSERT INTO users (id, email, name, role) VALUES 
    ('550e8400-e29b-41d4-a716-446655440000', 'admin@satje.com', 'Administrador', 'admin'),
    ('550e8400-e29b-41d4-a716-446655440001', 'juez1@satje.com', 'Dr. Juan Pérez', 'juez'),
    ('550e8400-e29b-41d4-a716-446655440002', 'juez2@satje.com', 'Dra. María García', 'juez'),
    ('550e8400-e29b-41d4-a716-446655440003', 'secretario1@satje.com', 'Carlos López', 'secretario'),
    ('550e8400-e29b-41d4-a716-446655440004', 'abogado1@satje.com', 'Ana Martínez', 'abogado')
ON CONFLICT (id) DO NOTHING;

INSERT INTO processes (id, numero_causa, actor, cedula_actor, correo_actor, abogado_actor, correo_abogado_actor, demandado, cedula_demandado, correo_demandado, abogado_demandado, correo_abogado_demandado, materia, asunto, lugar, juez_id, estado) VALUES 
    ('660e8400-e29b-41d4-a716-446655440000', '13999-2025-00123', 'Juan Pérez', '1234567890', 'juan@email.com', 'Dr. Carlos López', 'carlos@abogado.com', 'María García', '0987654321', 'maria@email.com', 'Dra. Ana Martínez', 'ana@abogado.com', 'Civil', 'Demanda de pago de deuda', 'Quito', '550e8400-e29b-41d4-a716-446655440001', 'activo'),
    ('660e8400-e29b-41d4-a716-446655440001', '13999-2025-00124', 'Carlos López', '1122334455', 'carlos@email.com', 'Dr. Pedro Ramírez', 'pedro@abogado.com', 'Ana Martínez', '5566778899', 'ana@email.com', 'Dra. Laura Silva', 'laura@abogado.com', 'Penal', 'Robo con violencia', 'Guayaquil', '550e8400-e29b-41d4-a716-446655440002', 'activo'),
    ('660e8400-e29b-41d4-a716-446655440002', '13999-2025-00125', 'María Rodríguez', '9988776655', 'maria@email.com', 'Dr. Roberto Torres', 'roberto@abogado.com', 'Luis Fernández', '4433221100', 'luis@email.com', 'Dra. Carmen Vega', 'carmen@abogado.com', 'Laboral', 'Despido injustificado', 'Cuenca', '550e8400-e29b-41d4-a716-446655440001', 'activo')
ON CONFLICT (numero_causa) DO NOTHING;

-- (Quitado: expedientes de ejemplo de sql/schema.sql apuntaban a 'processes', pero la FK es a 'procesos'.)

-- ===== complete-supabase-setup.sql =====
-- =============================================
-- Script para completar la configuración de Supabase
-- Sistema SSATJE - Simulador de Tribunales
-- =============================================

-- Verificar si la tabla users ya existe y su estructura
SELECT column_name, data_type, is_nullable 
FROM information_schema.columns 
WHERE table_name = 'users' AND table_schema = 'public';

-- Crear tabla de contraseñas de usuarios (si no existe)
CREATE TABLE IF NOT EXISTS user_passwords (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  password VARCHAR(255) NOT NULL,
  is_temporary BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Crear tabla de logs de actividad (si no existe)
CREATE TABLE IF NOT EXISTS activity_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  user_email VARCHAR(255),
  user_name VARCHAR(255),
  user_role VARCHAR(50),
  action VARCHAR(100) NOT NULL,
  description TEXT,
  timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  ip_address INET,
  user_agent TEXT
);

-- Crear índices para optimizar consultas
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_active ON users(is_active);
CREATE INDEX IF NOT EXISTS idx_user_passwords_user_id ON user_passwords(user_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_user_id ON activity_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_timestamp ON activity_logs(timestamp);

-- Configurar Row Level Security (RLS)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_passwords ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_logs ENABLE ROW LEVEL SECURITY;

-- Eliminar políticas existentes si las hay
DROP POLICY IF EXISTS "Allow all operations on users" ON users;
DROP POLICY IF EXISTS "Allow all operations on user_passwords" ON user_passwords;
DROP POLICY IF EXISTS "Allow all operations on activity_logs" ON activity_logs;

-- Crear políticas de seguridad más específicas
CREATE POLICY "Enable all operations for authenticated users" ON users
  FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Enable all operations for user_passwords" ON user_passwords
  FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Enable all operations for activity_logs" ON activity_logs
  FOR ALL USING (true) WITH CHECK (true);

-- Insertar usuarios de prueba (si no existen)
INSERT INTO users (email, name, role, is_active) VALUES
('admin@satje.ec', 'Administrador del Sistema', 'admin', true),
('juez@satje.ec', 'Dr. Juan Pérez', 'juez', true),
('secretario@satje.ec', 'Lic. María González', 'secretario', true),
('abogado@satje.ec', 'Abg. Carlos López', 'abogado', true),
('tercero@satje.ec', 'Sr. Roberto Silva', 'tercero', true)
ON CONFLICT (email) DO NOTHING;

-- Insertar contraseñas de prueba
INSERT INTO user_passwords (user_id, password, is_temporary) 
SELECT id, 'admin123', false FROM users WHERE email = 'admin@satje.ec'
ON CONFLICT DO NOTHING;

INSERT INTO user_passwords (user_id, password, is_temporary) 
SELECT id, 'juez123', false FROM users WHERE email = 'juez@satje.ec'
ON CONFLICT DO NOTHING;

INSERT INTO user_passwords (user_id, password, is_temporary) 
SELECT id, 'secretario123', false FROM users WHERE email = 'secretario@satje.ec'
ON CONFLICT DO NOTHING;

INSERT INTO user_passwords (user_id, password, is_temporary) 
SELECT id, 'abogado123', false FROM users WHERE email = 'abogado@satje.ec'
ON CONFLICT DO NOTHING;

INSERT INTO user_passwords (user_id, password, is_temporary) 
SELECT id, 'tercero123', false FROM users WHERE email = 'tercero@satje.ec'
ON CONFLICT DO NOTHING;

-- Crear función para actualizar updated_at automáticamente
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Crear trigger para actualizar updated_at en users
DROP TRIGGER IF EXISTS update_users_updated_at ON users;
CREATE TRIGGER update_users_updated_at 
  BEFORE UPDATE ON users 
  FOR EACH ROW 
  EXECUTE FUNCTION update_updated_at_column();

-- Crear función para validar contraseñas
CREATE OR REPLACE FUNCTION validate_user_password(user_email VARCHAR, user_password VARCHAR)
RETURNS BOOLEAN AS $$
DECLARE
  user_record RECORD;
  password_record RECORD;
BEGIN
  -- Buscar usuario por email
  SELECT * INTO user_record FROM users WHERE email = user_email AND is_active = true;
  
  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;
  
  -- Buscar contraseña del usuario
  SELECT * INTO password_record FROM user_passwords WHERE user_id = user_record.id;
  
  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;
  
  -- Verificar contraseña
  RETURN password_record.password = user_password;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Crear función para obtener usuario por email
CREATE OR REPLACE FUNCTION get_user_by_email(user_email VARCHAR)
RETURNS TABLE (
  id UUID,
  email VARCHAR,
  name VARCHAR,
  role VARCHAR,
  is_active BOOLEAN,
  created_at TIMESTAMP WITH TIME ZONE,
  updated_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT u.id, u.email, u.name, u.role, u.is_active, u.created_at, u.updated_at
  FROM users u
  WHERE u.email = user_email AND u.is_active = true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Insertar log inicial
INSERT INTO activity_logs (user_email, user_name, user_role, action, description, ip_address, user_agent)
VALUES ('system@satje.ec', 'Sistema', 'admin', 'database_init', 'Base de datos inicializada', '127.0.0.1', 'setup-script');

-- Mostrar resumen de la inicialización
SELECT 
  'Configuración completada' as status,
  (SELECT COUNT(*) FROM users) as total_users,
  (SELECT COUNT(*) FROM user_passwords) as total_passwords,
  (SELECT COUNT(*) FROM activity_logs) as total_logs;
