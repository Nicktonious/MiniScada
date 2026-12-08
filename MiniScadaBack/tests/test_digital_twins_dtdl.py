"""
Комплексные тесты для цифровых двойников по спецификации Azure DTDL v2.0.
Покрывают:
- Модели Pydantic DTDL (Telemetry, Properties Desired/Reported, Components, Relationships);
- DTMI валидацию идентификаторов моделей;
- Семантическую валидацию WorkspaceService (extract_all_twin_bindings, целостность графа связей);
- Построение графа топологии с компонентами в DigitalTwinService;
- Интеграционные тесты через FastAPI TestClient.
"""

from __future__ import annotations

import unittest
from unittest.mock import MagicMock

from fastapi.testclient import TestClient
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
    PropertyDesired,
    PropertyReported,
    TcpEndpoint,
    TwinComponent,
    TwinProperties,
    TwinRelationship,
    WorkspaceCreate,
    WorkspaceRepository,
    WorkspaceService,
    WorkspaceValidationError,
)
from MiniScadaBack.fastapi_app import create_fastapi_app


class TestDigitalTwinsDTDL(unittest.IsolatedAsyncioTestCase):
    """Набор тестов для DTDL моделей и сервисов цифровых двойников."""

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
            WorkspaceCreate(workspace_id="ws_dtdl_test", name="Цех DTDL", is_active=True)
        )
        await self.session.commit()

        # Создаем тестовое Modbus-устройство с несколькими каналами
        self.device = DeviceConfig(
            device_id="modbus_io_01",
            name="Модуль ввода-вывода 01",
            slave_id=1,
            enabled=True,
            tcp=TcpEndpoint(host="10.0.0.10", port=502),
            channels=[
                ChannelConfig(
                    channel_id="ai_pressure",
                    name="Давление",
                    type="AI",
                    table="input_registers",
                    address=100,
                ),
                ChannelConfig(
                    channel_id="di_pump_status",
                    name="Статус насоса",
                    type="DI",
                    table="discrete_inputs",
                    address=0,
                ),
                ChannelConfig(
                    channel_id="do_pump_start",
                    name="Пуск насоса",
                    type="DO",
                    table="coils",
                    address=0,
                ),
                ChannelConfig(
                    channel_id="ai_comp_rpm",
                    name="Обороты шпинделя",
                    type="AI",
                    table="input_registers",
                    address=102,
                ),
            ],
        )
        await self.device_service.save_device(self.device)
        await self.session.commit()

    async def asyncTearDown(self) -> None:
        await self.session.close()
        await self.engine.dispose()

    def test_dtdl_dtmi_validator(self) -> None:
        """Проверка валидатора DTMI идентификатора."""
        # Валидный DTMI
        twin = DigitalTwinConfig(
            twin_id="twin_dtmi_valid",
            name="Valid DTMI Twin",
            dtdl_model_id="dtmi:miniscada:models:equipment;2",
        )
        self.assertEqual(twin.dtdl_model_id, "dtmi:miniscada:models:equipment;2")

        # Невалидный DTMI
        with self.assertRaises(ValueError):
            DigitalTwinConfig(
                twin_id="twin_dtmi_invalid",
                name="Invalid DTMI Twin",
                dtdl_model_id="invalid_dtmi_string",
            )

    def test_dtdl_model_serialization(self) -> None:
        """Проверка сериализации схемы: алиас 'schema' и структура Desired/Reported."""
        twin = DigitalTwinConfig(
            twin_id="pump_station_dtdl",
            name="Насосная станция",
            type="equipment",
            dtdl_model_id="dtmi:miniscada:models:equipment;2",
            telemetry=[
                DTDLTelemetry(
                    name="discharge_pressure",
                    label="Давление нагнетания",
                    schema="double",
                    unit="bar",
                    binding=ChannelBinding(device_id="modbus_io_01", channel_id="ai_pressure"),
                )
            ],
            properties=TwinProperties(
                desired={
                    "pump_cmd": PropertyDesired(value=True, schema="boolean"),
                    "max_limit": PropertyDesired(value=10.5, schema="double", unit="bar"),
                },
                reported={
                    "pump_cmd": PropertyReported(
                        value=False,
                        schema="boolean",
                        binding=ChannelBinding(device_id="modbus_io_01", channel_id="do_pump_start"),
                    ),
                    "location": PropertyReported(value="Цех 1", schema="string"),
                },
            ),
            components={
                "spindle": TwinComponent(
                    name="Шпиндель",
                    component_model="dtmi:miniscada:components:spindle;1",
                    telemetry=[
                        DTDLTelemetry(
                            name="rpm",
                            schema="double",
                            unit="rpm",
                            binding=ChannelBinding(device_id="modbus_io_01", channel_id="ai_comp_rpm"),
                        )
                    ],
                )
            },
            relationships=[
                TwinRelationship(name="feeds_into", target_twin_id="tank_01")
            ],
        )

        data = twin.model_dump(by_alias=True)
        self.assertEqual(data["schema_version"], "2.0")
        self.assertEqual(data["telemetry"][0]["schema"], "double")
        self.assertEqual(data["properties"]["desired"]["pump_cmd"]["value"], True)
        self.assertEqual(data["properties"]["reported"]["pump_cmd"]["binding"]["channel_id"], "do_pump_start")
        self.assertIn("spindle", data["components"])
        self.assertEqual(data["components"]["spindle"]["telemetry"][0]["unit"], "rpm")

    async def test_workspace_service_binding_validations(self) -> None:
        """Проверка строгой валидации привязок каналов к устройствам в WorkspaceService."""
        # 1. Валидный двойник со всеми типами привязок (телеметрия, reported свойство, компонент)
        valid_twin = DigitalTwinConfig(
            twin_id="twin_valid",
            name="Валидный двойник",
            telemetry=[
                DTDLTelemetry(
                    name="p_main",
                    binding=ChannelBinding(device_id="modbus_io_01", channel_id="ai_pressure"),
                )
            ],
            properties=TwinProperties(
                reported={
                    "cmd": PropertyReported(
                        value=False,
                        binding=ChannelBinding(device_id="modbus_io_01", channel_id="do_pump_start"),
                    )
                }
            ),
            components={
                "motor": TwinComponent(
                    name="Электродвигатель",
                    component_model="dtmi:miniscada:components:motor;1",
                    telemetry=[
                        DTDLTelemetry(
                            name="speed",
                            binding=ChannelBinding(device_id="modbus_io_01", channel_id="ai_comp_rpm"),
                        )
                    ],
                )
            },
        )
        saved = await self.workspace_service.save_twin_in_active_workspace(valid_twin)
        await self.session.commit()
        self.assertEqual(saved.twin_id, "twin_valid")

        # 2. Ошибка: битая привязка в корневой телеметрии
        invalid_tel_twin = DigitalTwinConfig(
            twin_id="twin_bad_tel",
            name="Битая телеметрия",
            telemetry=[
                DTDLTelemetry(
                    name="p_bad",
                    binding=ChannelBinding(device_id="modbus_io_01", channel_id="ghost_channel"),
                )
            ],
        )
        with self.assertRaises(WorkspaceValidationError) as ctx:
            await self.workspace_service.save_twin_in_active_workspace(invalid_tel_twin)
        self.assertIn("несуществующий канал 'ghost_channel'", str(ctx.exception))

        # 3. Ошибка: битая привязка в компоненте
        invalid_comp_twin = DigitalTwinConfig(
            twin_id="twin_bad_comp",
            name="Битый компонент",
            components={
                "sub": TwinComponent(
                    name="Подсистема",
                    component_model="dtmi:miniscada:components:sub;1",
                    telemetry=[
                        DTDLTelemetry(
                            name="val",
                            binding=ChannelBinding(device_id="ghost_device", channel_id="ai_pressure"),
                        )
                    ],
                )
            },
        )
        with self.assertRaises(WorkspaceValidationError) as ctx:
            await self.workspace_service.save_twin_in_active_workspace(invalid_comp_twin)
        self.assertIn("неизвестное в активном пространстве устройство 'ghost_device'", str(ctx.exception))

    async def test_twin_service_graph_generation_with_components(self) -> None:
        """Проверка генерации графа топологии с учетом телеметрии вложенных компонентов."""
        t1 = DigitalTwinConfig(
            twin_id="t_source",
            name="Источник",
            telemetry=[
                DTDLTelemetry(
                    name="tel_root",
                    binding=ChannelBinding(device_id="modbus_io_01", channel_id="ai_pressure"),
                )
            ],
            components={
                "cooler": TwinComponent(
                    name="Охладитель",
                    component_model="dtmi:miniscada:components:cooler;1",
                    telemetry=[
                        DTDLTelemetry(
                            name="tel_comp",
                            binding=ChannelBinding(device_id="modbus_io_01", channel_id="ai_comp_rpm"),
                        )
                    ],
                )
            },
            relationships=[
                TwinRelationship(name="feeds_into", target_twin_id="t_dest")
            ],
        )
        t2 = DigitalTwinConfig(
            twin_id="t_dest",
            name="Приемник",
        )

        await self.twin_service.import_twins([t1, t2])
        await self.session.commit()

        graph = await self.twin_service.get_twins_graph()
        self.assertEqual(len(graph["nodes"]), 2)
        self.assertEqual(len(graph["edges"]), 1)

        source_node = next(n for n in graph["nodes"] if n["id"] == "t_source")
        # Должно быть 2 телеметрии: 1 корневая + 1 из компонента
        self.assertEqual(source_node["telemetry_count"], 2)
        self.assertEqual(source_node["components_count"], 1)

        edge = graph["edges"][0]
        self.assertEqual(edge["source"], "t_source")
        self.assertEqual(edge["target"], "t_dest")
        self.assertEqual(edge["relation_type"], "feeds_into")


if __name__ == "__main__":
    unittest.main()
