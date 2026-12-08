"""
Unit-тесты для сервисного слоя WorkspaceService.
Проверяют семантическую валидацию, координацию рантайма с ModbusPoller,
устранение Dual Write Path и корректность проекций устройств и цифровых двойников.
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
    DigitalTwinConfig,
    NoActiveWorkspaceError,
    TcpEndpoint,
    TwinRelationship,
    WorkspaceCreate,
    WorkspaceNotFoundError,
    WorkspaceRepository,
    WorkspaceService,
    WorkspaceUpdate,
    WorkspaceValidationError,
)


class TestWorkspaceService(unittest.IsolatedAsyncioTestCase):
    """Тестирование бизнес-логики WorkspaceService."""

    async def asyncSetUp(self) -> None:
        self.engine = create_async_engine("sqlite+aiosqlite:///:memory:", echo=False)
        await init_db(self.engine)
        self.session = AsyncSession(self.engine)
        self.repo = WorkspaceRepository(self.session)
        self.mock_poller = MagicMock()
        self.service = WorkspaceService(repository=self.repo, poller=self.mock_poller)

    async def asyncTearDown(self) -> None:
        await self.session.close()
        await self.engine.dispose()

    def _sample_device(self, dev_id: str, port: int = 502, slave_id: int = 1) -> DeviceConfig:
        return DeviceConfig(
            device_id=dev_id,
            name=f"Device {dev_id}",
            slave_id=slave_id,
            tcp=TcpEndpoint(host="127.0.0.1", port=port),
            channels=[
                ChannelConfig(
                    channel_id=f"ch_{dev_id}",
                    name="Test Channel",
                    type="AI",
                    table="input_registers",
                    address=10,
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
                    name="primary",
                    label="Primary",
                    schema="double",
                    binding=ChannelBinding(
                        device_id=dev_id,
                        channel_id=ch_id,
                    ),
                )
            ],
        )

    async def test_create_and_activate_workspace_notifies_poller(self) -> None:
        """Создание активного пространства и активация оповещают поллер со списком активных устройств."""
        dev = self._sample_device("d1")
        twin = self._sample_twin("t1", "d1", "ch_d1")

        create_dto = WorkspaceCreate(
            workspace_id="ws_act",
            name="Цех №1",
            is_active=True,
            devices=[dev.model_dump(mode="json")],
            twins=[twin.model_dump(mode="json")],
        )

        created = await self.service.create_workspace(create_dto)
        await self.session.commit()

        self.assertTrue(created.is_active)
        # Проверяем, что поллер получил список активных устройств
        self.mock_poller.update_devices.assert_called()
        passed_devices = self.mock_poller.update_devices.call_args[0][0]
        self.assertEqual(len(passed_devices), 1)
        self.assertEqual(passed_devices[0].device_id, "d1")

    async def test_validation_duplicate_device_id(self) -> None:
        """Валидация ловит дублирующийся device_id."""
        dev1 = self._sample_device("d_same", port=502, slave_id=1)
        dev2 = self._sample_device("d_same", port=503, slave_id=2)

        dto = WorkspaceCreate(
            name="Конфликтный цех",
            devices=[dev1.model_dump(mode="json"), dev2.model_dump(mode="json")],
        )
        with self.assertRaises(WorkspaceValidationError) as ctx:
            await self.service.create_workspace(dto)
        self.assertIn("Дублирующийся идентификатор устройства", str(ctx.exception))

    async def test_validation_modbus_endpoint_conflict(self) -> None:
        """Валидация ловит конфликт одинакового slave_id на одном TCP хосте и порту."""
        dev1 = self._sample_device("d1", port=502, slave_id=1)
        dev2 = self._sample_device("d2", port=502, slave_id=1)

        dto = WorkspaceCreate(
            name="Конфликт Modbus",
            devices=[dev1.model_dump(mode="json"), dev2.model_dump(mode="json")],
        )
        with self.assertRaises(WorkspaceValidationError) as ctx:
            await self.service.create_workspace(dto)
        self.assertIn("Конфликт Modbus адреса", str(ctx.exception))

    async def test_validation_broken_twin_channel_binding(self) -> None:
        """Валидация ловит привязку двойника к несуществующему каналу устройства."""
        dev = self._sample_device("d1")
        # Привязываем к ch_missing, которого нет в d1
        broken_twin = self._sample_twin("t1", "d1", "ch_missing")

        dto = WorkspaceCreate(
            name="Битый двойник",
            devices=[dev.model_dump(mode="json")],
            twins=[broken_twin.model_dump(mode="json")],
        )
        with self.assertRaises(WorkspaceValidationError) as ctx:
            await self.service.create_workspace(dto)
        self.assertIn("несуществующий канал", str(ctx.exception))

    async def test_validation_broken_twin_relation(self) -> None:
        """Валидация ловит связь (relation) на несуществующий в проекте двойник."""
        dev = self._sample_device("d1")
        twin = self._sample_twin("t1", "d1", "ch_d1")
        twin.relationships = [TwinRelationship(name="feeds_into", target_twin_id="twin_ghost")]

        dto = WorkspaceCreate(
            name="Битые связи",
            devices=[dev.model_dump(mode="json")],
            twins=[twin.model_dump(mode="json")],
        )
        with self.assertRaises(WorkspaceValidationError) as ctx:
            await self.service.create_workspace(dto)
        self.assertIn("ссылается на несуществующий в этом пространстве двойник", str(ctx.exception))

    async def test_device_projection_crud(self) -> None:
        """Проекция устройств: добавление, изменение активности и чтение через активное пространство."""
        # 1. Создаем активное пространство
        await self.service.create_workspace(
            WorkspaceCreate(workspace_id="ws_main", name="Главный цех", is_active=True)
        )
        await self.session.commit()

        # 2. Сохраняем устройство через проекцию
        dev1 = self._sample_device("sensor_press")
        saved = await self.service.save_device_in_active_workspace(dev1)
        await self.session.commit()
        self.assertEqual(saved.device_id, "sensor_press")

        # Проверяем, что поллер синхронизирован
        self.mock_poller.update_devices.assert_called()

        # 3. Читаем активные устройства
        active_devs = await self.service.get_active_devices()
        self.assertEqual(len(active_devs), 1)
        self.assertEqual(active_devs[0].device_id, "sensor_press")

        # 4. Выключаем опрос через set_device_enabled
        patched = await self.service.set_device_enabled_in_active_workspace("sensor_press", False)
        await self.session.commit()
        self.assertIsNotNone(patched)
        assert patched is not None
        self.assertFalse(patched.enabled)

        # 5. Проверяем active_only фильтр
        only_active = await self.service.get_active_devices(active_only=True)
        self.assertEqual(len(only_active), 0)

    async def test_twin_projection_crud(self) -> None:
        """Проекция цифровых двойников: добавление с валидацией привязок к устройствам."""
        dev1 = self._sample_device("motor_dev")
        await self.service.create_workspace(
            WorkspaceCreate(
                workspace_id="ws_twins",
                name="Цех двойников",
                is_active=True,
                devices=[dev1.model_dump(mode="json")],
            )
        )
        await self.session.commit()

        # Сохраняем двойник с валидной привязкой
        twin = self._sample_twin("motor_twin", "motor_dev", "ch_motor_dev")
        saved = await self.service.save_twin_in_active_workspace(twin)
        await self.session.commit()
        self.assertEqual(saved.twin_id, "motor_twin")

        twins_list = await self.service.get_active_twins()
        self.assertEqual(len(twins_list), 1)

        # Удаление
        deleted = await self.service.delete_twin_from_active_workspace("motor_twin")
        self.assertTrue(deleted)
        await self.session.commit()
        self.assertEqual(len(await self.service.get_active_twins()), 0)

    async def test_no_active_workspace_error(self) -> None:
        """Операции проекций без активного пространства выбрасывают NoActiveWorkspaceError."""
        # Создаем неактивное пространство
        await self.service.create_workspace(
            WorkspaceCreate(workspace_id="ws_inactive", name="Архив", is_active=False)
        )
        await self.session.commit()

        dev = self._sample_device("d1")
        with self.assertRaises(NoActiveWorkspaceError):
            await self.service.save_device_in_active_workspace(dev)

    async def test_activate_non_existent_workspace_raises(self) -> None:
        """Попытка активации несуществующего пространства вызывает WorkspaceNotFoundError."""
        with self.assertRaises(WorkspaceNotFoundError):
            await self.service.activate_workspace("non_existent_ws_id")


if __name__ == "__main__":
    unittest.main()
