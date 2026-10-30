"""
Паттерн Repository и менеджер конфигураций для Цифровых двойников (Digital Twins).
Поддерживает хранение в JSON-файле (JsonFileTwinRepository) и реляционной БД (DatabaseTwinRepository).
"""

from __future__ import annotations

from abc import ABC, abstractmethod
import json
import logging
import os
import pathlib
import sqlite3
import tempfile
import threading
from typing import Any, Callable, Dict, Iterable, List, Optional, Union

from MiniScadaBack.config_manager.twin_models import DigitalTwinDTO

logger = logging.getLogger("MiniScadaBack.TwinRepository")


class BaseTwinRepository(ABC):
    """Абстрактный репозиторий конфигураций цифровых двойников."""

    @abstractmethod
    def load_all(self) -> List[DigitalTwinDTO]:
        """Загружает все цифровые двойники из хранилища."""

    @abstractmethod
    def save_twin(self, twin: DigitalTwinDTO) -> None:
        """Сохраняет (создает или обновляет) один цифровой двойник."""

    @abstractmethod
    def save_all(self, twins: List[DigitalTwinDTO], replace: bool = False) -> None:
        """Пакетно сохраняет список цифровых двойников."""

    @abstractmethod
    def delete_twin(self, twin_id: str) -> bool:
        """Удаляет цифровой двойник по его идентификатору."""


class JsonFileTwinRepository(BaseTwinRepository):
    """
    Файловая реализация репозитория цифровых двойников (JSON-файл на диске).
    Выполняет атомарную запись через временный файл и `os.replace`.
    """

    def __init__(self, file_path: Union[str, pathlib.Path]) -> None:
        self.file_path = pathlib.Path(file_path).resolve()

    def load_all(self) -> List[DigitalTwinDTO]:
        if not self.file_path.exists():
            return []

        try:
            with open(self.file_path, "r", encoding="utf-8") as f:
                raw_data = json.load(f)
        except Exception as err:
            logger.error("Ошибка чтения файла цифровых двойников %s: %s", self.file_path, err)
            return []

        items = self._extract_raw_list(raw_data)
        twins: List[DigitalTwinDTO] = []
        for item in items:
            try:
                twins.append(DigitalTwinDTO(**item))
            except Exception as err:
                logger.warning("Пропуск невалидной записи цифрового двойника в %s: %s", self.file_path, err)
        return twins

    def save_twin(self, twin: DigitalTwinDTO) -> None:
        existing = self.load_all()
        updated: List[DigitalTwinDTO] = []
        replaced = False
        for item in existing:
            if item.twin_id == twin.twin_id:
                updated.append(twin)
                replaced = True
            else:
                updated.append(item)
        if not replaced:
            updated.append(twin)
        self._write_all(updated)

    def save_all(self, twins: List[DigitalTwinDTO], replace: bool = False) -> None:
        if replace or not self.file_path.exists():
            self._write_all(twins)
            return

        existing = self.load_all()
        by_id: Dict[str, DigitalTwinDTO] = {t.twin_id: t for t in existing}
        order: List[str] = [t.twin_id for t in existing]
        for t in twins:
            if t.twin_id not in by_id:
                order.append(t.twin_id)
            by_id[t.twin_id] = t
        self._write_all([by_id[tid] for tid in order])

    def delete_twin(self, twin_id: str) -> bool:
        existing = self.load_all()
        filtered = [t for t in existing if t.twin_id != twin_id]
        if len(filtered) == len(existing):
            return False
        self._write_all(filtered)
        return True

    def _write_all(self, twins: List[DigitalTwinDTO]) -> None:
        self.file_path.parent.mkdir(parents=True, exist_ok=True)
        payload = [t.to_storage_dict() for t in twins]
        fd, tmp_path = tempfile.mkstemp(
            dir=str(self.file_path.parent),
            prefix=f".{self.file_path.name}.",
            suffix=".tmp",
        )
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as tmp_file:
                json.dump(payload, tmp_file, ensure_ascii=False, indent=2)
                tmp_file.write("\n")
            os.replace(tmp_path, self.file_path)
        except Exception:
            if os.path.exists(tmp_path):
                os.unlink(tmp_path)
            raise

    @staticmethod
    def _extract_raw_list(raw_data: Any) -> List[Dict[str, Any]]:
        if isinstance(raw_data, list):
            return [item for item in raw_data if isinstance(item, dict)]
        if isinstance(raw_data, dict):
            if isinstance(raw_data.get("twins"), list):
                return [item for item in raw_data["twins"] if isinstance(item, dict)]
            if "twin_id" in raw_data:
                return [raw_data]
        return []


class DatabaseTwinRepository(BaseTwinRepository):
    """
    Реализация репозитория цифровых двойников для реляционной БД (PostgreSQL / SQLite).
    Хранит конфигурации в таблице `scada_digital_twins` с поддержкой JSON-сериализации.
    """

    def __init__(
        self,
        dsn_or_path: str = ":memory:",
        connection_factory: Optional[Any] = None,
    ) -> None:
        self.dsn_or_path = dsn_or_path
        self._conn = (
            connection_factory()
            if connection_factory
            else sqlite3.connect(dsn_or_path, check_same_thread=False)
        )
        self._ensure_schema()

    def _ensure_schema(self) -> None:
        with self._conn:
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS scada_digital_twins (
                    twin_id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    type TEXT NOT NULL DEFAULT 'equipment',
                    config_json TEXT NOT NULL,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
                """
            )

    def load_all(self) -> List[DigitalTwinDTO]:
        cursor = self._conn.execute(
            "SELECT config_json FROM scada_digital_twins ORDER BY twin_id"
        )
        results: List[DigitalTwinDTO] = []
        for (config_json_str,) in cursor.fetchall():
            try:
                raw = json.loads(config_json_str)
                if isinstance(raw, dict):
                    results.append(DigitalTwinDTO(**raw))
            except Exception as err:
                logger.warning("Ошибка десериализации двойника из БД: %s", err)
        return results

    def save_twin(self, twin: DigitalTwinDTO) -> None:
        raw_dict = twin.to_storage_dict()
        with self._conn:
            self._conn.execute(
                """
                INSERT INTO scada_digital_twins (twin_id, name, type, config_json, updated_at)
                VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
                ON CONFLICT(twin_id) DO UPDATE SET
                    name = excluded.name,
                    type = excluded.type,
                    config_json = excluded.config_json,
                    updated_at = CURRENT_TIMESTAMP
                """,
                (
                    twin.twin_id,
                    twin.name,
                    twin.type,
                    json.dumps(raw_dict, ensure_ascii=False),
                ),
            )

    def save_all(self, twins: List[DigitalTwinDTO], replace: bool = False) -> None:
        if replace:
            with self._conn:
                self._conn.execute("DELETE FROM scada_digital_twins")
        for twin in twins:
            self.save_twin(twin)

    def delete_twin(self, twin_id: str) -> bool:
        with self._conn:
            cursor = self._conn.execute(
                "DELETE FROM scada_digital_twins WHERE twin_id = ?",
                (twin_id,),
            )
            return cursor.rowcount > 0


DeviceCatalog = Callable[[], Iterable[Any]]


class TwinConfigManager:
    """
    Потокобезопасный менеджер конфигураций цифровых двойников.
    Обеспечивает импорт, сохранение и удаление цифровых двойников через Repository
    и проверяет целостность сети: связи ссылаются только на существующие двойники,
    а привязки телеметрии — на существующие устройства и каналы (если передан `device_catalog`).
    """

    def __init__(
        self,
        twins_path: Optional[Union[str, pathlib.Path]] = None,
        repository: Optional[BaseTwinRepository] = None,
        device_catalog: Optional[DeviceCatalog] = None,
    ) -> None:
        """
        :param device_catalog: Опциональный провайдер списка DeviceDTO для проверки привязок каналов.
        """
        if repository is not None:
            self._repository = repository
        elif twins_path is not None:
            self._repository = JsonFileTwinRepository(twins_path)
        else:
            raise ValueError("Необходимо указать twins_path или repository для TwinConfigManager")

        self._device_catalog = device_catalog
        self._lock = threading.RLock()
        self._twins: List[DigitalTwinDTO] = self._repository.load_all()

    @property
    def repository(self) -> BaseTwinRepository:
        return self._repository

    @property
    def twins(self) -> List[DigitalTwinDTO]:
        with self._lock:
            return list(self._twins)

    def get_twin(self, twin_id: str) -> Optional[DigitalTwinDTO]:
        with self._lock:
            for t in self._twins:
                if t.twin_id == twin_id:
                    return t
            return None

    def validate_integrity(
        self,
        twins: List[DigitalTwinDTO],
        check_bindings_for: Optional[Iterable[str]] = None,
    ) -> List[str]:
        """
        Возвращает список проблем целостности набора двойников (пустой список — проблем нет).

        - связи (`relations`) должны ссылаться на существующие двойники набора;
        - привязки (`channels`) двойников из `check_bindings_for` должны ссылаться на существующие
          устройства и каналы (проверка выполняется только при наличии `device_catalog`).
        """
        problems: List[str] = []
        known_ids = {t.twin_id for t in twins}

        for twin in twins:
            for rel in twin.relations:
                if rel.target_twin_id not in known_ids:
                    problems.append(
                        f"Двойник '{twin.twin_id}': связь {rel.relation_type} ссылается "
                        f"на несуществующий двойник '{rel.target_twin_id}'"
                    )

        if self._device_catalog is not None:
            channels_by_device: Dict[str, set] = {
                dev.device_id: {ch.channel_id for ch in dev.channels}
                for dev in self._device_catalog()
            }
            targets = set(check_bindings_for) if check_bindings_for is not None else known_ids
            for twin in twins:
                if twin.twin_id not in targets:
                    continue
                for binding in twin.channels:
                    device_channels = channels_by_device.get(binding.device_id)
                    if device_channels is None:
                        problems.append(
                            f"Двойник '{twin.twin_id}', роль '{binding.role}': "
                            f"устройство '{binding.device_id}' не найдено"
                        )
                    elif binding.channel_id not in device_channels:
                        problems.append(
                            f"Двойник '{twin.twin_id}', роль '{binding.role}': "
                            f"канал '{binding.channel_id}' отсутствует в устройстве '{binding.device_id}'"
                        )
        return problems

    def _ensure_valid(
        self,
        twins: List[DigitalTwinDTO],
        check_bindings_for: Optional[Iterable[str]] = None,
    ) -> None:
        problems = self.validate_integrity(twins, check_bindings_for)
        if problems:
            raise ValueError("Нарушена целостность сети двойников: " + "; ".join(problems))

    @staticmethod
    def _retarget_relations(
        twins: List[DigitalTwinDTO],
        old_id: str,
        new_id: Optional[str],
    ) -> List[DigitalTwinDTO]:
        """Переименовывает (new_id) или удаляет (None) входящие связи на двойник old_id."""
        result: List[DigitalTwinDTO] = []
        for twin in twins:
            if not any(rel.target_twin_id == old_id for rel in twin.relations):
                result.append(twin)
                continue
            relations = []
            for rel in twin.relations:
                if rel.target_twin_id != old_id:
                    relations.append(rel)
                elif new_id:
                    relations.append(rel.model_copy(update={"target_twin_id": new_id}))
            result.append(twin.model_copy(update={"relations": relations}))
        return result

    def _persist_changed(self, before: List[DigitalTwinDTO], after: List[DigitalTwinDTO]) -> None:
        before_by_id = {t.twin_id: t for t in before}
        for twin in after:
            if before_by_id.get(twin.twin_id) != twin:
                self._repository.save_twin(twin)

    def upsert_twin(
        self,
        twin_id: str,
        payload: Dict[str, Any],
        persist: bool = True,
    ) -> DigitalTwinDTO:
        """Создает или обновляет цифровой двойник (при смене twin_id обновляет входящие связи)."""
        data = dict(payload)
        data["twin_id"] = str(data.get("twin_id") or twin_id).strip()
        dto = DigitalTwinDTO(**data)

        with self._lock:
            before = list(self._twins)
            candidate: List[DigitalTwinDTO] = []
            replaced = False
            for existing in before:
                if existing.twin_id in (twin_id, dto.twin_id):
                    if not replaced:
                        candidate.append(dto)
                        replaced = True
                    continue
                candidate.append(existing)
            if not replaced:
                candidate.append(dto)

            if twin_id != dto.twin_id and any(t.twin_id == twin_id for t in before):
                candidate = self._retarget_relations(candidate, twin_id, dto.twin_id)

            self._ensure_valid(candidate, check_bindings_for=[dto.twin_id])
            self._twins = candidate

            if persist:
                if twin_id != dto.twin_id:
                    self._repository.delete_twin(twin_id)
                self._persist_changed(before, candidate)

        return dto

    def import_twins(
        self,
        raw_payload: Any,
        replace: bool = False,
        persist: bool = True,
    ) -> List[DigitalTwinDTO]:
        """Импортирует список цифровых двойников из JSON-структуры с проверкой целостности итоговой сети."""
        raw_items = JsonFileTwinRepository._extract_raw_list(raw_payload)
        if not raw_items:
            raise ValueError("Переданный JSON не содержит валидных описаний цифровых двойников")

        imported: List[DigitalTwinDTO] = [DigitalTwinDTO(**item) for item in raw_items]
        imported_ids = [t.twin_id for t in imported]
        duplicates = sorted({i for i in imported_ids if imported_ids.count(i) > 1})
        if duplicates:
            raise ValueError(f"В импортируемом наборе дублируются twin_id: {duplicates}")

        with self._lock:
            before = list(self._twins)
            if replace:
                candidate = list(imported)
            else:
                candidate = list(before)
                index_by_id = {t.twin_id: idx for idx, t in enumerate(candidate)}
                for dto in imported:
                    if dto.twin_id in index_by_id:
                        candidate[index_by_id[dto.twin_id]] = dto
                    else:
                        index_by_id[dto.twin_id] = len(candidate)
                        candidate.append(dto)

            self._ensure_valid(candidate, check_bindings_for=imported_ids)
            self._twins = candidate

            if persist:
                self._repository.save_all(self._twins, replace=replace)

        return imported

    def delete_twin(self, twin_id: str, persist: bool = True) -> bool:
        """Удаляет двойник и все входящие связи на него из остальных двойников."""
        with self._lock:
            before = list(self._twins)
            remaining = [t for t in before if t.twin_id != twin_id]
            if len(remaining) == len(before):
                return False

            candidate = self._retarget_relations(remaining, twin_id, None)
            self._twins = candidate

            if persist:
                self._repository.delete_twin(twin_id)
                self._persist_changed(remaining, candidate)
            return True
