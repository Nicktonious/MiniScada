-- =============================================================================
-- MiniScada: схема PostgreSQL для хранения конфигураций (JSONB).
-- Требуется PostgreSQL 13+ (gen_random_uuid() доступна без расширений).
--
-- Рабочее пространство (workspace) — именованный набор конфигураций устройств и
-- цифровых двойников. Сами конфигурации лежат в JSONB-колонке единой таблицы
-- scada_configs. Формат документов описывают JSON Schema:
--   * kind = 'device' -> Common/config.schema.json
--   * kind = 'twin'   -> Common/digital_twin.schema.json
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- Рабочие пространства
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS scada_workspaces (
    workspace_id UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    name         TEXT        NOT NULL CHECK (length(btrim(name)) > 0),
    description  TEXT,
    is_active    BOOLEAN     NOT NULL DEFAULT FALSE,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT scada_workspaces_name_key UNIQUE (name)
);

-- Не более одного активного рабочего пространства
CREATE UNIQUE INDEX IF NOT EXISTS scada_workspaces_single_active
    ON scada_workspaces (is_active)
    WHERE is_active;

-- -----------------------------------------------------------------------------
-- Конфигурации (устройства и цифровые двойники)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS scada_configs (
    workspace_id UUID        NOT NULL REFERENCES scada_workspaces (workspace_id) ON DELETE CASCADE,
    kind         TEXT        NOT NULL CHECK (kind IN ('device', 'twin', 'dashboard')),
    config_id    TEXT        NOT NULL CHECK (config_id ~ '^[a-zA-Z0-9_-]+$'),
    config       JSONB       NOT NULL,
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),

    PRIMARY KEY (workspace_id, kind, config_id),

    -- Общие требования к документу
    CONSTRAINT scada_configs_is_object
        CHECK (jsonb_typeof(config) = 'object'),
    CONSTRAINT scada_configs_has_schema_version
        CHECK (kind = 'dashboard' OR config ? 'schema_version'),

    -- Идентификатор внутри JSON совпадает с config_id (нет расхождения "колонка / документ")
    CONSTRAINT scada_configs_id_matches
        CHECK (
            (kind = 'device'    AND config ->> 'device_id' = config_id) OR
            (kind = 'twin'      AND config ->> 'twin_id'   = config_id) OR
            (kind = 'dashboard' AND config_id = 'main')
        ),

    -- Минимальная структура дашборда мониторинга
    CONSTRAINT scada_configs_dashboard_shape
        CHECK (
            kind <> 'dashboard' OR (
                config ? 'mode'
                AND jsonb_typeof(config -> 'charts') = 'array'
            )
        ),

    -- Минимальная структура устройства
    CONSTRAINT scada_configs_device_shape
        CHECK (
            kind <> 'device' OR (
                config ? 'name'
                AND jsonb_typeof(config -> 'channels') = 'array'
            )
        ),

    -- Структура цифрового двойника: тип, свойства, телеметрия (channels), связи
    CONSTRAINT scada_configs_twin_shape
        CHECK (
            kind <> 'twin' OR (
                length(btrim(config ->> 'name')) > 0
                AND config ->> 'type' IN ('equipment', 'tank', 'warehouse', 'conveyor', 'custom')
                AND jsonb_typeof(config -> 'properties') = 'object'
                AND jsonb_typeof(config -> 'channels')   = 'array'
                AND jsonb_typeof(config -> 'relations')  = 'array'
                AND NOT (config ? 'telemetry')            -- устаревший дублирующий формат запрещен
            )
        )
);

-- Поиск по содержимому документов: config @> '{"type": "tank"}', config ? 'relations' и т.д.
CREATE INDEX IF NOT EXISTS scada_configs_config_gin
    ON scada_configs USING GIN (config jsonb_path_ops);

-- Быстрая выборка двойников по типу
CREATE INDEX IF NOT EXISTS scada_configs_twin_type
    ON scada_configs (workspace_id, (config ->> 'type'))
    WHERE kind = 'twin';

-- -----------------------------------------------------------------------------
-- Автоматическое обновление updated_at
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION scada_touch_updated_at() RETURNS trigger AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS scada_configs_touch ON scada_configs;
CREATE TRIGGER scada_configs_touch
    BEFORE UPDATE ON scada_configs
    FOR EACH ROW EXECUTE FUNCTION scada_touch_updated_at();

DROP TRIGGER IF EXISTS scada_workspaces_touch ON scada_workspaces;
CREATE TRIGGER scada_workspaces_touch
    BEFORE UPDATE ON scada_workspaces
    FOR EACH ROW EXECUTE FUNCTION scada_touch_updated_at();

-- -----------------------------------------------------------------------------
-- Представления для работы с сетью двойников
-- -----------------------------------------------------------------------------

-- Все связи двойников в виде строк (ребра графа)
CREATE OR REPLACE VIEW scada_twin_relations AS
SELECT
    c.workspace_id,
    c.config_id                   AS source_twin_id,
    rel ->> 'relation_type'       AS relation_type,
    rel ->> 'target_twin_id'      AS target_twin_id
FROM scada_configs AS c
CROSS JOIN LATERAL jsonb_array_elements(c.config -> 'relations') AS rel
WHERE c.kind = 'twin';

-- Все привязки телеметрии двойников к каналам устройств
CREATE OR REPLACE VIEW scada_twin_bindings AS
SELECT
    c.workspace_id,
    c.config_id                   AS twin_id,
    b ->> 'role'                  AS role,
    b ->> 'device_id'             AS device_id,
    b ->> 'channel_id'            AS channel_id
FROM scada_configs AS c
CROSS JOIN LATERAL jsonb_array_elements(c.config -> 'channels') AS b
WHERE c.kind = 'twin';

-- Аудит целостности: связи на несуществующие двойники
-- (внешний ключ на элементы JSONB-массива невозможен, поэтому ссылочная целостность
--  гарантируется приложением, а это представление позволяет проверять ее в БД)
CREATE OR REPLACE VIEW scada_twin_dangling_relations AS
SELECT r.*
FROM scada_twin_relations AS r
WHERE NOT EXISTS (
    SELECT 1
    FROM scada_configs AS t
    WHERE t.workspace_id = r.workspace_id
      AND t.kind = 'twin'
      AND t.config_id = r.target_twin_id
);

-- Аудит целостности: привязки к несуществующим устройствам или каналам
CREATE OR REPLACE VIEW scada_twin_dangling_bindings AS
SELECT b.*
FROM scada_twin_bindings AS b
WHERE NOT EXISTS (
    SELECT 1
    FROM scada_configs AS d
    CROSS JOIN LATERAL jsonb_array_elements(d.config -> 'channels') AS ch
    WHERE d.workspace_id = b.workspace_id
      AND d.kind = 'device'
      AND d.config_id = b.device_id
      AND ch ->> 'channel_id' = b.channel_id
);

COMMIT;
