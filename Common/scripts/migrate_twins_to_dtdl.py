#!/usr/bin/env python3
"""
Скрипт миграции базы данных SCADA с устаревшего формата цифровых двойников v1.0
на стандарт Azure Digital Twins Definition Language (DTDL) v2.0.

Требования:
- Выполняет чистую физическую миграцию без рантайм-адаптеров;
- Создает резервную копию базы данных scada.db.bak;
- Валидирует каждый мигрированный двойник через Pydantic DTDL модель DigitalTwinConfig;
- Сохраняет результаты миграции в Common/sql/003_migrate_twins_to_dtdl.sql;
- Обеспечивает идемпотентность выполнения.
"""

from __future__ import annotations

import json
import logging
import os
import shutil
import sqlite3
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

# Добавляем корень репозитория в sys.path
REPO_ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(REPO_ROOT))

from MiniScadaBack.domains.twins.models import DigitalTwinConfig

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("MigrateTwinsDTDL")


def infer_schema_and_unit(name: str, channel_id: str, meta: Optional[Dict[str, Any]] = None) -> Tuple[str, Optional[str]]:
    """Эвристический вывод DTDL schema и unit по имени канала и метаданным."""
    meta = meta or {}
    nominal = str(meta.get("nominal", "")).lower()

    if channel_id.startswith("di_") or channel_id.startswith("do_") or "status" in name or "ready" in name or "cmd" in name:
        return "boolean", None

    if "temp" in name or "temp" in channel_id or "degc" in nominal or "°c" in nominal:
        return "double", "degC"
    if "pressure" in name or "pressure" in channel_id or "bar" in nominal:
        return "double", "bar"
    if "rpm" in name or "speed" in name or "rpm" in nominal:
        return "double", "rpm"
    if "m3" in nominal:
        return "double", "m3"

    return "double", None


def parse_scalar_property(val: Any) -> Tuple[Any, str, Optional[str]]:
    """Определяет тип скалярного значения паспортного свойства и возвращает (typed_value, schema, unit)."""
    if isinstance(val, (int, float, bool)):
        if isinstance(val, bool):
            return val, "boolean", None
        if isinstance(val, int):
            return val, "integer", None
        return val, "double", None

    str_val = str(val).strip()
    if str_val.lower() in ("true", "false"):
        return str_val.lower() == "true", "boolean", None

    # Попытка распарсить как целое число
    try:
        int_val = int(str_val)
        return int_val, "integer", None
    except ValueError:
        pass

    # Попытка распарсить как число с плавающей точкой
    try:
        float_val = float(str_val)
        return float_val, "double", None
    except ValueError:
        pass

    return str_val, "string", None


def migrate_twin_config_v1_to_v2(cfg_v1: Dict[str, Any]) -> Dict[str, Any]:
    """Преобразует JSON-словарь спецификации цифрового двойника v1 в DTDL v2.0."""
    twin_id = cfg_v1.get("twin_id", "unknown_twin")
    twin_type = cfg_v1.get("type", "equipment")
    name = cfg_v1.get("name", twin_id)
    description = cfg_v1.get("description")

    dtdl_model_id = cfg_v1.get("dtdl_model_id") or f"dtmi:miniscada:models:{twin_type};2"

    telemetry: List[Dict[str, Any]] = []
    reported_props: Dict[str, Any] = {}
    desired_props: Dict[str, Any] = {}

    # 1. Миграция каналов (Channels -> Telemetry / Reported Properties)
    for ch in cfg_v1.get("channels", []):
        role = ch.get("role") or ch.get("channel_id")
        ch_id = ch.get("channel_id", "")
        dev_id = ch.get("device_id", "")
        label = ch.get("label")
        meta = ch.get("meta") or {}

        binding = {"device_id": dev_id, "channel_id": ch_id}
        schema, unit = infer_schema_and_unit(role, ch_id, meta)

        # Выходные команды (DO, AO, *_cmd) трактуются как read/write Properties
        if ch_id.startswith("do_") or ch_id.startswith("ao_") or role.endswith("_cmd"):
            init_val = False if schema == "boolean" else 0.0
            reported_props[role] = {
                "value": init_val,
                "schema": schema,
                "unit": unit,
                "binding": binding,
            }
            desired_props[role] = {
                "value": init_val,
                "schema": schema,
                "unit": unit,
            }
        else:
            # Входные датчики и статусы (AI, DI) трактуются как DTDL Telemetry
            telemetry.append({
                "name": role,
                "label": label,
                "schema": schema,
                "unit": unit,
                "binding": binding,
            })

    # 2. Миграция статических паспортных свойств (Properties -> reported / desired)
    for prop_key, prop_val in cfg_v1.get("properties", {}).items():
        parsed_val, schema, unit = parse_scalar_property(prop_val)
        if "temp" in prop_key and unit is None:
            unit = "degC"
        elif "pressure" in prop_key and unit is None:
            unit = "bar"
        elif "volume" in prop_key and unit is None:
            unit = "m3"
        elif "hour" in prop_key and unit is None:
            unit = "h"
        elif "rpm" in prop_key and unit is None:
            unit = "rpm"

        reported_props[prop_key] = {
            "value": parsed_val,
            "schema": schema,
            "unit": unit,
        }
        desired_props[prop_key] = {
            "value": parsed_val,
            "schema": schema,
            "unit": unit,
        }

    # 3. Миграция связей (Relations -> Relationships)
    relationships: List[Dict[str, Any]] = []
    for rel in cfg_v1.get("relations", []):
        relationships.append({
            "name": rel.get("relation_type", "relates_to"),
            "target_twin_id": rel.get("target_twin_id"),
            "properties": {},
        })

    # 4. Собираем итоговую спецификацию DTDL v2.0
    dtdl_twin = {
        "schema_version": "2.0",
        "twin_id": twin_id,
        "dtdl_model_id": dtdl_model_id,
        "name": name,
        "type": twin_type,
        "description": description,
        "telemetry": telemetry,
        "properties": {
            "desired": desired_props,
            "reported": reported_props,
        },
        "components": {},
        "relationships": relationships,
    }

    # Строгая валидация Pydantic моделью
    validated = DigitalTwinConfig.model_validate(dtdl_twin)
    return validated.model_dump(by_alias=True)


def run_migration(db_path: Path) -> None:
    if not db_path.exists():
        logger.error("База данных не найдена по пути: %s", db_path)
        sys.exit(1)

    # 1. Резервная копия базы данных
    backup_path = db_path.with_name("scada.db.bak")
    shutil.copy2(db_path, backup_path)
    logger.info("Резервная копия базы данных сохранена: %s", backup_path)

    # 2. Подключение к БД
    con = sqlite3.connect(db_path)
    cur = con.cursor()

    rows = cur.execute(
        "SELECT workspace_id, config_id, config FROM scada_configs WHERE kind = 'twin'"
    ).fetchall()

    logger.info("Найдено записей цифровых двойников для миграции: %d", len(rows))

    sql_statements: List[str] = [
        "-- 003_migrate_twins_to_dtdl.sql: Physical Migration of Digital Twins to Azure DTDL v2.0",
        "BEGIN TRANSACTION;",
    ]

    migrated_count = 0
    already_v2_count = 0

    for ws_id, cfg_id, cfg_str in rows:
        cfg = json.loads(cfg_str)
        if cfg.get("schema_version") == "2.0":
            logger.info("Двойник '%s' (workspace: %s) уже использует схему v2.0, пропуск", cfg_id, ws_id)
            already_v2_count += 1
            continue

        migrated_cfg = migrate_twin_config_v1_to_v2(cfg)
        migrated_json = json.dumps(migrated_cfg, ensure_ascii=False)

        # Обновляем в БД
        cur.execute(
            "UPDATE scada_configs SET config = ? WHERE workspace_id = ? AND kind = 'twin' AND config_id = ?",
            (migrated_json, ws_id, cfg_id),
        )

        escaped_json = migrated_json.replace("'", "''")
        sql_statements.append(
            f"UPDATE scada_configs SET config = '{escaped_json}' "
            f"WHERE workspace_id = '{ws_id}' AND kind = 'twin' AND config_id = '{cfg_id}';"
        )
        migrated_count += 1
        logger.info("Успешно мигрирован двойник '%s' (workspace: %s) в формат DTDL v2.0", cfg_id, ws_id)

    con.commit()
    con.close()

    sql_statements.append("COMMIT;")
    sql_path = REPO_ROOT / "Common" / "sql" / "003_migrate_twins_to_dtdl.sql"
    with open(sql_path, "w", encoding="utf-8") as f:
        f.write("\n".join(sql_statements) + "\n")

    logger.info("SQL миграции записан в: %s", sql_path)
    logger.info("Миграция завершена! Мигрировано: %d, ранее мигрировано: %d, всего: %d", migrated_count, already_v2_count, len(rows))


if __name__ == "__main__":
    db_file = REPO_ROOT / "Common" / "scada.db"
    run_migration(db_file)
