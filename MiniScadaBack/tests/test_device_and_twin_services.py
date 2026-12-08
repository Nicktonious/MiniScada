"""
Unit-тесты для сервисов-проекций DeviceService и DigitalTwinService.
"""

from __future__ import annotations

import unittest
from unittest.mock import MagicMock

from sqlalchemy.ext.asyncio import create_async_engine
from sqlmodel.ext.asyncio.session import AsyncSession

from MiniScadaBack.database.session import init_db
from MiniScadaBack.domains import (
    ChannelBinding,
    ChannelConfig,
    DTDLTelemetry,
    DeviceConfig,
    DeviceService,
    DigitalTwinConfig,
    DigitalTwinService,
    TcpEndpoint,
    TwinRelationship,
    WorkspaceCreate,
    WorkspaceRepository,
    WorkspaceService,
)


class TestDeviceAndTwinServices(unittest.IsolatedAsyncioTestCase):
    """Тестирование DeviceService и DigitalTwinService."""

    async def asyncSetUp(self) -> None:
        self.engine = create_async_engine("sqlite+aiosqlite:///:memory:", echo=False)
        await init_db(self.engine)
        self.session = AsyncSession(self.engine)
        self.repo = WorkspaceRepository(self.session)
        self.mock_poller = MagicMock()
        self.workspace_service = WorkspaceService(repository=self.repo, poller=self.mock_poller)
        self.device_service = DeviceService(self.workspace_service)
        self.twin_service = DigitalTwinService(self.workspace_service)

        # Создаем активное пространство
        await self.workspace_service.create_workspace(
            WorkspaceCreate(workspace_id="ws_active_stand", name="Тестовый стенд", is_active=True)
        )
        await self.session.commit()

    async def asyncTearDown(self) -> None:
        await self.session.close()
        await self.engine.dispose()

    def _sample_device(self, dev_id: str, slave_id: int = 1, enabled: bool = True) -> DeviceConfig:
        return DeviceConfig(
            device_id=dev_id,
            name=f"Device {dev_id}",
            slave_id=slave_id,
            enabled=enabled,
            tcp=TcpEndpoint(host="192.168.1.10", port=502),
            channels=[
                ChannelConfig(
                    channel_id=f"ch_{dev_id}_1",
                    name="Ch 1",
                    type="AI",
                    table="input_registers",
                    address=0,
                )
            ],
        )

    def _sample_twin(self, twin_id: str, dev_id: str, ch_id: str) -> DigitalTwinConfig:
        return DigitalTwinConfig(
            twin_id=twin_id,
            name=f"Twin {twin_id}",
            type="equipment",
            telemetry=[
                DTDLTelemetry(
                    name="speed",
                    label="Скорость",
                    schema="double",
                    binding=ChannelBinding(
                        device_id=dev_id,
                        channel_id=ch_id,
                    ),
                )
            ],
        )

    async def test_device_service_lifecycle(self) -> None:
        """Проверка работы DeviceService: сохранение, чтение, изменение состояния и сводки."""
        dev1 = self._sample_device("pump_01", slave_id=1, enabled=True)
        dev2 = self._sample_device("valve_02", slave_id=2, enabled=False)

        # Пакетный импорт
        imported_count = await self.device_service.import_devices([dev1, dev2])
        await self.session.commit()
        self.assertEqual(imported_count, 2)

        # Чтение списка всех устройств
        devices = await self.device_service.list_devices()
        self.assertEqual(len(devices), 2)

        # Чтение только активных
        active_devices = await self.device_service.list_devices(active_only=True)
        self.assertEqual(len(active_devices), 1)
        self.assertEqual(active_devices[0].device_id, "pump_01")

        # Чтение конкретного устройства
        fetched = await self.device_service.get_device("pump_01")
        self.assertIsNotNone(fetched)
        assert fetched is not None
        self.assertEqual(fetched.name, "Device pump_01")

        # Проверка сводки
        summaries = await self.device_service.list_device_summaries()
        self.assertEqual(len(summaries), 2)
        self.assertEqual(summaries[0].endpoint, "192.168.1.10:502")

        # Включение valve_02
        patched = await self.device_service.set_device_enabled("valve_02", True)
        await self.session.commit()
        self.assertIsNotNone(patched)
        assert patched is not None
        self.assertTrue(patched.enabled)
        self.assertEqual(len(await self.device_service.list_devices(active_only=True)), 2)

        # Массовое выключение
        updated_ids = await self.device_service.set_devices_batch_enabled(["pump_01", "valve_02"], False)
        await self.session.commit()
        self.assertEqual(len(updated_ids), 2)
        self.assertEqual(len(await self.device_service.list_devices(active_only=True)), 0)

        # Проверяем, что поллер получал оповещения
        self.mock_poller.update_devices.assert_called()

    async def test_twin_service_lifecycle_and_graph(self) -> None:
        """Проверка работы DigitalTwinService: сохранение, топология графа и удаление."""
        # Создаем устройство
        dev = self._sample_device("boiler_unit")
        await self.device_service.save_device(dev)
        await self.session.commit()

        # Создаем два связанных двойника
        twin1 = self._sample_twin("t_boiler", "boiler_unit", "ch_boiler_unit_1")
        twin2 = DigitalTwinConfig(
            twin_id="t_consumer",
            name="Потребитель",
            type="equipment",
            relationships=[TwinRelationship(name="consumes_from", target_twin_id="t_boiler")],
        )

        # Пакетный импорт
        imported_twins = await self.twin_service.import_twins([twin1, twin2])
        await self.session.commit()
        self.assertEqual(imported_twins, 2)

        # Проверка списка
        twins = await self.twin_service.list_twins()
        self.assertEqual(len(twins), 2)

        # Проверка генерации графа топологии для UI мнемосхемы
        graph = await self.twin_service.get_twins_graph()
        self.assertEqual(len(graph["nodes"]), 2)
        self.assertEqual(len(graph["edges"]), 1)
        self.assertEqual(graph["edges"][0]["source"], "t_consumer")
        self.assertEqual(graph["edges"][0]["target"], "t_boiler")
        self.assertEqual(graph["edges"][0]["relation_type"], "consumes_from")

        # Удаление двойника
        deleted = await self.twin_service.delete_twin("t_consumer")
        self.assertTrue(deleted)
        await self.session.commit()
        self.assertEqual(len(await self.twin_service.list_twins()), 1)


if __name__ == "__main__":
    unittest.main()
