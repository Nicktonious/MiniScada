"""
Unit-тесты для единого репозитория WorkspaceRepository, ScadaConfigRepository
и TelemetryHistoryRepository на базе SQLModel + AsyncSession.
"""

from __future__ import annotations

import asyncio
import unittest
from typing import Any, Dict

from sqlalchemy.ext.asyncio import create_async_engine
from sqlmodel.ext.asyncio.session import AsyncSession

from MiniScadaBack.database.session import init_db
from MiniScadaBack.domains import (
    DeviceConfig,
    DigitalTwinConfig,
    ScadaConfigRepository,
    TelemetryFilter,
    TelemetryHistoryRecord,
    TelemetryHistoryRepository,
    TelemetryPointCreate,
    WorkspaceCreate,
    WorkspaceRepository,
    WorkspaceUpdate,
)


class TestSqlModelRepositories(unittest.IsolatedAsyncioTestCase):
    """Асинхронные тесты единого репозитория конфигураций и телеметрии."""

    async def asyncSetUp(self) -> None:
        self.engine = create_async_engine("sqlite+aiosqlite:///:memory:", echo=False)
        await init_db(self.engine)
        self.session = AsyncSession(self.engine)
        self.repo = WorkspaceRepository(self.session)
        self.telemetry_repo = TelemetryHistoryRepository(self.session)

    async def asyncTearDown(self) -> None:
        await self.session.close()
        await self.engine.dispose()

    async def test_create_and_get_workspace_with_configs(self) -> None:
        """Проверка создания рабочего пространства с вложенными устройствами, двойниками и дашбордом."""
        device_payload = {
            "device_id": "boiler_dev_01",
            "name": "Основной котел",
            "slave_id": 1,
            "tcp": {"host": "192.168.1.100", "port": 502, "timeout_ms": 1000},
            "polling": {"interval_ms": 500, "enabled": True},
            "channels": [
                {
                    "channel_id": "ch_temp",
                    "name": "Температура котла",
                    "type": "AI",
                    "table": "holding_registers",
                    "address": 10,
                    "unit": "°C",
                }
            ],
        }

        twin_payload = {
            "twin_id": "twin_boiler",
            "name": "Цифровой двойник котла",
            "type": "equipment",
            "layout": {"x": 100, "y": 200},
            "bindings": [
                {
                    "property_key": "temperature",
                    "device_id": "boiler_dev_01",
                    "channel_id": "ch_temp",
                }
            ],
        }

        dashboard_payload = {
            "title": "Главный экран",
            "refresh_interval_ms": 1000,
            "widgets": [{"id": "w1", "type": "gauge", "channel_id": "ch_temp"}],
        }

        create_dto = WorkspaceCreate(
            workspace_id="ws_boiler",
            name="Котельный цех",
            description="Основная котельная установка",
            is_active=True,
            devices=[device_payload],
            twins=[twin_payload],
            dashboard=dashboard_payload,
        )

        created = await self.repo.create_workspace(create_dto)
        await self.session.commit()

        self.assertEqual(created.workspace_id, "ws_boiler")
        self.assertEqual(created.name, "Котельный цех")
        self.assertTrue(created.is_active)
        self.assertEqual(len(created.devices), 1)
        self.assertEqual(created.devices[0]["device_id"], "boiler_dev_01")
        self.assertEqual(len(created.twins), 1)
        self.assertEqual(created.twins[0]["twin_id"], "twin_boiler")
        self.assertIsNotNone(created.dashboard)
        assert created.dashboard is not None
        self.assertEqual(created.dashboard["title"], "Главный экран")

        # Проверка получения через get_workspace
        fetched = await self.repo.get_workspace("ws_boiler")
        self.assertIsNotNone(fetched)
        assert fetched is not None
        self.assertEqual(fetched.name, "Котельный цех")
        self.assertEqual(len(fetched.devices), 1)

        # Проверка get_active_workspace
        active_ws = await self.repo.get_active_workspace()
        self.assertIsNotNone(active_ws)
        assert active_ws is not None
        self.assertEqual(active_ws.workspace_id, "ws_boiler")

    async def test_workspace_single_active_invariant(self) -> None:
        """Инвариант: активно ровно одно рабочее пространство."""
        ws1 = await self.repo.create_workspace(
            WorkspaceCreate(workspace_id="ws_1", name="Цех 1", is_active=True)
        )
        ws2 = await self.repo.create_workspace(
            WorkspaceCreate(workspace_id="ws_2", name="Цех 2", is_active=True)
        )
        await self.session.commit()

        # ws_1 должен был деактивироваться, ws_2 стать активным
        read_ws1 = await self.repo.get_workspace("ws_1")
        read_ws2 = await self.repo.get_workspace("ws_2")
        self.assertIsNotNone(read_ws1)
        self.assertIsNotNone(read_ws2)
        assert read_ws1 is not None and read_ws2 is not None

        self.assertFalse(read_ws1.is_active)
        self.assertTrue(read_ws2.is_active)

        # Переключаем активность на ws_1 через set_active
        await self.repo.set_active("ws_1")
        await self.session.commit()

        read_ws1 = await self.repo.get_workspace("ws_1")
        read_ws2 = await self.repo.get_workspace("ws_2")
        assert read_ws1 is not None and read_ws2 is not None

        self.assertTrue(read_ws1.is_active)
        self.assertFalse(read_ws2.is_active)

    async def test_list_workspaces_summary_counts(self) -> None:
        """Проверка list_workspaces с корректным подсчетом дочерних сущностей."""
        await self.repo.create_workspace(
            WorkspaceCreate(
                workspace_id="ws_summary",
                name="Стенд сводки",
                devices=[
                    {"device_id": "d1", "name": "D1", "slave_id": 1, "tcp": {"host": "127.0.0.1", "port": 502}, "polling": {}, "channels": []},
                    {"device_id": "d2", "name": "D2", "slave_id": 2, "tcp": {"host": "127.0.0.1", "port": 502}, "polling": {}, "channels": []},
                ],
                twins=[
                    {"twin_id": "t1", "name": "T1", "type": "equipment", "layout": {}, "bindings": []},
                ],
            )
        )
        await self.session.commit()

        summaries = await self.repo.list_workspaces()
        self.assertEqual(len(summaries), 1)
        summary = summaries[0]
        self.assertEqual(summary.workspace_id, "ws_summary")
        self.assertEqual(summary.device_count, 2)
        self.assertEqual(summary.twin_count, 1)

    async def test_update_workspace(self) -> None:
        """Проверка частичного обновления атрибутов и конфигураций пространства."""
        await self.repo.create_workspace(
            WorkspaceCreate(
                workspace_id="ws_update",
                name="Старое имя",
                description="Старое описание",
                devices=[{"device_id": "d1", "name": "D1", "slave_id": 1, "tcp": {"host": "127.0.0.1", "port": 502}, "polling": {}, "channels": []}],
            )
        )
        await self.session.commit()

        updated = await self.repo.update_workspace(
            "ws_update",
            WorkspaceUpdate(
                name="Новое имя",
                devices=[
                    {"device_id": "d2", "name": "D2", "slave_id": 2, "tcp": {"host": "127.0.0.1", "port": 502}, "polling": {}, "channels": []},
                    {"device_id": "d3", "name": "D3", "slave_id": 3, "tcp": {"host": "127.0.0.1", "port": 502}, "polling": {}, "channels": []},
                ],
            ),
        )
        await self.session.commit()

        self.assertIsNotNone(updated)
        assert updated is not None
        self.assertEqual(updated.name, "Новое имя")
        self.assertEqual(updated.description, "Старое описание")  # не менялось
        self.assertEqual(len(updated.devices), 2)
        dev_ids = [d["device_id"] for d in updated.devices]
        self.assertIn("d2", dev_ids)
        self.assertIn("d3", dev_ids)
        self.assertNotIn("d1", dev_ids)

    async def test_delete_workspace_cascade(self) -> None:
        """Проверка каскадного удаления связанных конфигураций при удалении пространства."""
        await self.repo.create_workspace(
            WorkspaceCreate(
                workspace_id="ws_del",
                name="Удаляемое",
                devices=[{"device_id": "d1", "name": "D1", "slave_id": 1, "tcp": {"host": "127.0.0.1", "port": 502}, "polling": {}, "channels": []}],
                twins=[{"twin_id": "t1", "name": "T1", "type": "conveyor", "layout": {}, "bindings": []}],
            )
        )
        await self.session.commit()

        # Удаляем пространство
        deleted = await self.repo.delete_workspace("ws_del")
        self.assertTrue(deleted)
        await self.session.commit()

        # Пространство должно отсутствовать
        self.assertIsNone(await self.repo.get_workspace("ws_del"))

        # Дочерние конфигурации в scada_configs должны быть удалены каскадом
        dev_count = await self.repo.devices.count_by_workspace("ws_del")
        twin_count = await self.repo.twins.count_by_workspace("ws_del")
        self.assertEqual(dev_count, 0)
        self.assertEqual(twin_count, 0)

    async def test_sub_repository_typed_device_crud(self) -> None:
        """Проверка типизированного CRUD через self.repo.devices (ScadaConfigRepository[DeviceConfig])."""
        await self.repo.create_workspace(WorkspaceCreate(workspace_id="ws_dev_test", name="Тест устройств"))
        await self.session.commit()

        dev_config = DeviceConfig(
            device_id="sensor_42",
            name="Датчик давления",
            slave_id=5,
            tcp={"host": "localhost", "port": 502, "timeout_ms": 1500},
            polling={"interval_ms": 250, "enabled": True},
            channels=[
                {
                    "channel_id": "p_main",
                    "name": "Давление в магистрали",
                    "type": "AI",
                    "table": "holding_registers",
                    "address": 4,
                    "unit": "bar",
                }
            ],
        )

        saved = await self.repo.devices.save("ws_dev_test", "sensor_42", dev_config)
        self.assertEqual(saved.device_id, "sensor_42")
        self.assertEqual(saved.name, "Датчик давления")
        await self.session.commit()

        # Загружаем обратно и проверяем строгую типизацию
        loaded = await self.repo.devices.get("ws_dev_test", "sensor_42")
        self.assertIsNotNone(loaded)
        assert loaded is not None
        self.assertIsInstance(loaded, DeviceConfig)
        self.assertEqual(loaded.slave_id, 5)
        self.assertEqual(loaded.channels[0].unit, "bar")

        # Удаление
        deleted = await self.repo.devices.delete("ws_dev_test", "sensor_42")
        self.assertTrue(deleted)
        await self.session.commit()
        self.assertIsNone(await self.repo.devices.get("ws_dev_test", "sensor_42"))

    async def test_telemetry_history_repository(self) -> None:
        """Проверка сохранения и аналитической выборки временных рядов телеметрии."""
        points = [
            TelemetryPointCreate(
                recorded_at="2026-10-30T10:00:00Z",
                device_id="dev_01",
                channel_id="ch_temp",
                channel_type="AI",
                raw_value=100.0,
                eng_value=25.0,
                quality="GOOD",
                unit="°C",
            ),
            TelemetryPointCreate(
                recorded_at="2026-10-30T10:01:00Z",
                device_id="dev_01",
                channel_id="ch_temp",
                channel_type="AI",
                raw_value=110.0,
                eng_value=27.5,
                quality="GOOD",
                unit="°C",
            ),
            TelemetryPointCreate(
                recorded_at="2026-10-30T10:02:00Z",
                device_id="dev_02",
                channel_id="ch_press",
                channel_type="AI",
                raw_value=2048.0,
                eng_value=5.1,
                quality="GOOD",
                unit="bar",
            ),
        ]

        saved_count = await self.telemetry_repo.save_batch(points)
        self.assertEqual(saved_count, 3)
        await self.session.commit()

        total = await self.telemetry_repo.count_records()
        self.assertEqual(total, 3)

        # Выборка по фильтру канала
        res = await self.telemetry_repo.query_history(
            TelemetryFilter(device_id="dev_01", channel_id="ch_temp")
        )
        self.assertEqual(len(res), 2)
        # Сортировка по убыванию времени
        self.assertEqual(res[0].eng_value, 27.5)
        self.assertEqual(res[1].eng_value, 25.0)

        # Очистка
        cleared = await self.telemetry_repo.clear_history()
        self.assertEqual(cleared, 3)
        await self.session.commit()
        self.assertEqual(await self.telemetry_repo.count_records(), 0)


if __name__ == "__main__":
    unittest.main()
