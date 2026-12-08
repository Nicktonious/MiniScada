-- =============================================================================
-- MiniScada: схема таблицы временных рядов (Time-Series) телеметрии каналов
-- =============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS scada_channel_telemetry_history (
    id           BIGSERIAL PRIMARY KEY,
    recorded_at  TIMESTAMPTZ NOT NULL,
    device_id    TEXT NOT NULL,
    channel_id   TEXT NOT NULL,
    channel_type TEXT NOT NULL,
    raw_value    DOUBLE PRECISION,
    eng_value    DOUBLE PRECISION,
    quality      TEXT NOT NULL DEFAULT 'GOOD',
    unit         TEXT
);

-- Индекс для выборки срезов графиков и трендов
CREATE INDEX IF NOT EXISTS idx_telemetry_history_query
    ON scada_channel_telemetry_history (device_id, channel_id, recorded_at DESC);

-- Индекс по времени
CREATE INDEX IF NOT EXISTS idx_telemetry_history_timestamp
    ON scada_channel_telemetry_history (recorded_at);

COMMIT;
