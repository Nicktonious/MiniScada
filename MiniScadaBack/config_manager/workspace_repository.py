"""
Паттерн Repository для управления рабочими пространствами (Workspaces) и их конфигурациями.
Обеспечивает сохранение структуры рабочих пространств и документов конфигураций
в реляционной базе данных (SQLite / PostgreSQL) согласно схеме scada_workspaces + scada_configs.
"""

from __future__ import annotations

from abc import ABC, abstractmethod
import datetime
import json
import logging
import sqlite3
import threading
from typing import Any, Callable, Dict, List, Optional, Union

from MiniScadaBack.config_manager.workspace_models import WorkspaceDTO, WorkspaceSummaryDTO

logger = logging.getLogger("MiniScadaBack.WorkspaceRepository")


class BaseWorkspaceRepository(ABC):
    """Абстрактный репозиторий рабочих пространств."""

    @abstractmethod
    def list_workspaces(self) -> List[WorkspaceSummaryDTO]:
        """Возвращает список всех сохраненных рабочих пространств со счетчиками сущностей."""

    @abstractmethod
    def get_workspace(self, workspace_id: str) -> Optional[WorkspaceDTO]:
        """Загружает полное рабочее пространство с включенными конфигурациями устройств и двойников."""

    @abstractmethod
    def get_active_workspace(self) -> Optional[WorkspaceDTO]:
        """Возвращает текущее активное рабочее пространство или None, если активных нет."""

    @abstractmethod
    def save_workspace(
        self,
        workspace: WorkspaceDTO,
        make_active: Optional[bool] = None,
    ) -> WorkspaceDTO:
        """Сохраняет (создает или обновляет) рабочее пространство и его конфигурации."""

    @abstractmethod
    def set_active(self, workspace_id: str) -> Optional[WorkspaceDTO]:
        """Устанавливает указанное рабочее пространство активным, сбрасывая флаг у остальных."""

    @abstractmethod
    def delete_workspace(self, workspace_id: str) -> bool:
        """Удаляет рабочее пространство и все связанные с ним конфигурации."""


class DatabaseWorkspaceRepository(BaseWorkspaceRepository):
    """
    Реализация репозитория рабочих пространств в реляционной БД.
    Поддерживает SQLite и спроектирована под схему PostgreSQL (scada_workspaces, scada_configs).
    Все операции записи и переключения активности выполняются транзакционно.
    """

    def __init__(
        self,
        dsn_or_path: str = ":memory:",
        connection_factory: Optional[Callable[[], Any]] = None,
    ) -> None:
        self.dsn_or_path = dsn_or_path
        self._lock = threading.RLock()
        self._conn = (
            connection_factory()
            if connection_factory
            else sqlite3.connect(dsn_or_path, check_same_thread=False)
        )
        self._conn.row_factory = sqlite3.Row
        self._ensure_schema()

    def _ensure_schema(self) -> None:
        with self._lock, self._conn:
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS scada_workspaces (
                    workspace_id TEXT PRIMARY KEY,
                    name TEXT NOT NULL UNIQUE,
                    description TEXT,
                    is_active INTEGER NOT NULL DEFAULT 0,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
                """
            )
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS scada_configs (
                    workspace_id TEXT NOT NULL REFERENCES scada_workspaces(workspace_id) ON DELETE CASCADE,
                    kind TEXT NOT NULL CHECK (kind IN ('device', 'twin', 'dashboard')),
                    config_id TEXT NOT NULL,
                    config TEXT NOT NULL,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    PRIMARY KEY (workspace_id, kind, config_id)
                )
                """
            )
            self._conn.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_scada_configs_workspace_kind
                ON scada_configs (workspace_id, kind)
                """
            )

    def list_workspaces(self) -> List[WorkspaceSummaryDTO]:
        with self._lock:
            cursor = self._conn.execute(
                """
                SELECT 
                    w.workspace_id,
                    w.name,
                    w.description,
                    w.is_active,
                    w.created_at,
                    w.updated_at,
                    COALESCE(SUM(CASE WHEN c.kind = 'device' THEN 1 ELSE 0 END), 0) AS device_count,
                    COALESCE(SUM(CASE WHEN c.kind = 'twin' THEN 1 ELSE 0 END), 0) AS twin_count
                FROM scada_workspaces w
                LEFT JOIN scada_configs c ON w.workspace_id = c.workspace_id
                GROUP BY w.workspace_id, w.name, w.description, w.is_active, w.created_at, w.updated_at
                ORDER BY w.updated_at DESC
                """
            )
            rows = cursor.fetchall()

        summaries: List[WorkspaceSummaryDTO] = []
        for r in rows:
            summaries.append(
                WorkspaceSummaryDTO(
                    workspace_id=r["workspace_id"],
                    name=r["name"],
                    description=r["description"],
                    is_active=bool(r["is_active"]),
                    device_count=int(r["device_count"]),
                    twin_count=int(r["twin_count"]),
                    created_at=str(r["created_at"]) if r["created_at"] else None,
                    updated_at=str(r["updated_at"]) if r["updated_at"] else None,
                )
            )
        return summaries

    def get_workspace(self, workspace_id: str) -> Optional[WorkspaceDTO]:
        with self._lock:
            cursor = self._conn.execute(
                """
                SELECT workspace_id, name, description, is_active, created_at, updated_at
                FROM scada_workspaces
                WHERE workspace_id = ?
                """,
                (workspace_id,),
            )
            w_row = cursor.fetchone()
            if not w_row:
                return None

            cursor = self._conn.execute(
                """
                SELECT kind, config_id, config
                FROM scada_configs
                WHERE workspace_id = ?
                ORDER BY config_id
                """,
                (workspace_id,),
            )
            config_rows = cursor.fetchall()

        devices: List[Dict[str, Any]] = []
        twins: List[Dict[str, Any]] = []
        dashboard: Optional[Dict[str, Any]] = None

        for row in config_rows:
            raw_json = row["config"]
            try:
                parsed = json.loads(raw_json) if isinstance(raw_json, str) else raw_json
                if not isinstance(parsed, dict):
                    continue
                if row["kind"] == "device":
                    devices.append(parsed)
                elif row["kind"] == "twin":
                    twins.append(parsed)
                elif row["kind"] == "dashboard":
                    dashboard = parsed
            except Exception as err:
                logger.warning(
                    "Ошибка парсинга конфигурации '%s' (%s) для пространства %s: %s",
                    row["config_id"],
                    row["kind"],
                    workspace_id,
                    err,
                )

        return WorkspaceDTO(
            workspace_id=w_row["workspace_id"],
            name=w_row["name"],
            description=w_row["description"],
            is_active=bool(w_row["is_active"]),
            devices=devices,
            twins=twins,
            dashboard=dashboard,
            created_at=str(w_row["created_at"]) if w_row["created_at"] else None,
            updated_at=str(w_row["updated_at"]) if w_row["updated_at"] else None,
        )

    def get_active_workspace(self) -> Optional[WorkspaceDTO]:
        with self._lock:
            cursor = self._conn.execute(
                "SELECT workspace_id FROM scada_workspaces WHERE is_active = 1 LIMIT 1"
            )
            row = cursor.fetchone()
            if not row:
                return None
            return self.get_workspace(row["workspace_id"])

    def save_workspace(
        self,
        workspace: WorkspaceDTO,
        make_active: Optional[bool] = None,
    ) -> WorkspaceDTO:
        target_active = workspace.is_active if make_active is None else make_active
        now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()

        with self._lock, self._conn:
            # 1. Если данное пространство становится активным, снимаем флаг с остальных
            if target_active:
                self._conn.execute(
                    "UPDATE scada_workspaces SET is_active = 0 WHERE workspace_id != ?",
                    (workspace.workspace_id,),
                )

            # 2. Сохраняем карточку рабочего пространства
            self._conn.execute(
                """
                INSERT INTO scada_workspaces (workspace_id, name, description, is_active, created_at, updated_at)
                VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                ON CONFLICT(workspace_id) DO UPDATE SET
                    name = excluded.name,
                    description = excluded.description,
                    is_active = excluded.is_active,
                    updated_at = CURRENT_TIMESTAMP
                """,
                (
                    workspace.workspace_id,
                    workspace.name,
                    workspace.description,
                    1 if target_active else 0,
                ),
            )

            # 3. Перезаписываем конфигурации устройств
            self._conn.execute(
                "DELETE FROM scada_configs WHERE workspace_id = ? AND kind = 'device'",
                (workspace.workspace_id,),
            )
            for dev in workspace.devices:
                dev_id = str(dev.get("device_id", "")).strip()
                if not dev_id:
                    continue
                self._conn.execute(
                    """
                    INSERT INTO scada_configs (workspace_id, kind, config_id, config, updated_at)
                    VALUES (?, 'device', ?, ?, CURRENT_TIMESTAMP)
                    ON CONFLICT(workspace_id, kind, config_id) DO UPDATE SET
                        config = excluded.config,
                        updated_at = CURRENT_TIMESTAMP
                    """,
                    (
                        workspace.workspace_id,
                        dev_id,
                        json.dumps(dev, ensure_ascii=False),
                    ),
                )

            # 4. Перезаписываем конфигурации цифровых двойников
            self._conn.execute(
                "DELETE FROM scada_configs WHERE workspace_id = ? AND kind = 'twin'",
                (workspace.workspace_id,),
            )
            for twin in workspace.twins:
                twin_id = str(twin.get("twin_id", "")).strip()
                if not twin_id:
                    continue
                self._conn.execute(
                    """
                    INSERT INTO scada_configs (workspace_id, kind, config_id, config, updated_at)
                    VALUES (?, 'twin', ?, ?, CURRENT_TIMESTAMP)
                    ON CONFLICT(workspace_id, kind, config_id) DO UPDATE SET
                        config = excluded.config,
                        updated_at = CURRENT_TIMESTAMP
                    """,
                    (
                        workspace.workspace_id,
                        twin_id,
                        json.dumps(twin, ensure_ascii=False),
                    ),
                )

            # 5. Перезаписываем конфигурацию дашборда
            self._conn.execute(
                "DELETE FROM scada_configs WHERE workspace_id = ? AND kind = 'dashboard'",
                (workspace.workspace_id,),
            )
            if workspace.dashboard:
                self._conn.execute(
                    """
                    INSERT INTO scada_configs (workspace_id, kind, config_id, config, updated_at)
                    VALUES (?, 'dashboard', 'main', ?, CURRENT_TIMESTAMP)
                    ON CONFLICT(workspace_id, kind, config_id) DO UPDATE SET
                        config = excluded.config,
                        updated_at = CURRENT_TIMESTAMP
                    """,
                    (
                        workspace.workspace_id,
                        json.dumps(workspace.dashboard, ensure_ascii=False),
                    ),
                )

        logger.info(
            "Рабочее пространство '%s' (%s) успешно сохранено в БД (устройств: %d, двойников: %d, active: %s)",
            workspace.name,
            workspace.workspace_id,
            len(workspace.devices),
            len(workspace.twins),
            target_active,
        )
        loaded = self.get_workspace(workspace.workspace_id)
        if loaded is None:
            raise RuntimeError(f"Не удалось перезагрузить сохраненное рабочее пространство '{workspace.workspace_id}'")
        return loaded

    def set_active(self, workspace_id: str) -> Optional[WorkspaceDTO]:
        with self._lock, self._conn:
            cursor = self._conn.execute(
                "SELECT workspace_id FROM scada_workspaces WHERE workspace_id = ?",
                (workspace_id,),
            )
            if not cursor.fetchone():
                return None

            self._conn.execute(
                "UPDATE scada_workspaces SET is_active = 0 WHERE workspace_id != ?",
                (workspace_id,),
            )
            self._conn.execute(
                "UPDATE scada_workspaces SET is_active = 1, updated_at = CURRENT_TIMESTAMP WHERE workspace_id = ?",
                (workspace_id,),
            )

        logger.info("Рабочее пространство '%s' активировано в БД", workspace_id)
        return self.get_workspace(workspace_id)

    def delete_workspace(self, workspace_id: str) -> bool:
        with self._lock, self._conn:
            self._conn.execute(
                "DELETE FROM scada_configs WHERE workspace_id = ?",
                (workspace_id,),
            )
            cursor = self._conn.execute(
                "DELETE FROM scada_workspaces WHERE workspace_id = ?",
                (workspace_id,),
            )
            deleted = cursor.rowcount > 0

        if deleted:
            logger.info("Рабочее пространство '%s' удалено из БД", workspace_id)
        return deleted
