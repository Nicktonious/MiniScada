"""
Unit-тесты для моделей, репозиториев и REST API цифровых двойников (Digital Twins).
"""

from __future__ import annotations

import pathlib
import tempfile
import unittest

from pydantic import ValidationError

from MiniScadaBack.app import create_app
from MiniScadaBack.config_manager.models import ChannelDTO, DeviceDTO, TcpEndpointDTO
from MiniScadaBack.config_manager.twin_models import DigitalTwinDTO
from MiniScadaBack.config_manager.twin_repository import (
    DatabaseTwinRepository,
    JsonFileTwinRepository,
    TwinConfigManager,
)


class TestDigitalTwins(unittest.TestCase):
    """Проверка сериализации, репозиториев (JSON + БД) и REST API цифровых двойников."""

    def test_dto_normalizes_telemetry_dict_and_channels_list(self) -> None:
        raw_telemetry_twin = {
            "twin_id": "pump_station_1",
            "type": "equipment",
            "name": "Насосная станция подачи",
            "properties": {
                "max_pressure_bar": 16.0,
                "maintenance_interval_hours": 5000,
            },
            "telemetry": {
                "run_status": {
                    "device_id": "io_module_combo_01",
                    "channel_id": "di_pump_run_status",
                    "label": "Статус пуска",
                    "meta": {"group": "Управление"},
                },
                "pressure": {
                    "device_id": "io_module_combo_01",
                    "channel_id": "ai_pipe_pressure",
                },
            },
            "relations": [
                {"relation_type": "feeds_into", "target_twin_id": "storage_tank_1"},
            ],
        }

        dto = DigitalTwinDTO(**raw_telemetry_twin)
        self.assertEqual(dto.twin_id, "pump_station_1")
        self.assertEqual(len(dto.channels), 2)
        self.assertEqual(dto.channels[0].role, "run_status")
        self.assertEqual(dto.channels[0].device_id, "io_module_combo_01")
        self.assertEqual(dto.channels[0].channel_id, "di_pump_run_status")
        self.assertEqual(dto.channels[0].meta.get("group"), "Управление")
        self.assertEqual(len(dto.relations), 1)
        self.assertEqual(dto.relations[0].target_twin_id, "storage_tank_1")

        storage_dict = dto.to_storage_dict()
        self.assertNotIn("telemetry", storage_dict)
        self.assertEqual(storage_dict["channels"][1]["channel_id"], "ai_pipe_pressure")
        self.assertEqual(storage_dict["properties"]["max_pressure_bar"], 16.0)

    def test_dto_rejects_invalid_structure(self) -> None:
        base = {"twin_id": "t1", "name": "T1"}

        with self.assertRaises(ValidationError):
            DigitalTwinDTO(**base, type="spaceship")
        with self.assertRaises(ValidationError):
            DigitalTwinDTO(**base, relations=[{"relation_type": "loves", "target_twin_id": "t2"}])
        with self.assertRaises(ValidationError):
            DigitalTwinDTO(**base, relations=[{"relation_type": "feeds_into", "target_twin_id": "t1"}])
        with self.assertRaises(ValidationError):
            DigitalTwinDTO(
                **base,
                relations=[
                    {"relation_type": "feeds_into", "target_twin_id": "t2"},
                    {"relation_type": "feeds_into", "target_twin_id": "t2"},
                ],
            )
        with self.assertRaises(ValidationError):
            DigitalTwinDTO(
                **base,
                channels=[
                    {"role": "p", "device_id": "d", "channel_id": "a"},
                    {"role": "p", "device_id": "d", "channel_id": "b"},
                ],
            )
        with self.assertRaises(ValidationError):
            DigitalTwinDTO(**base, properties={"nested": {"a": 1}})

    def test_manager_validates_relations_and_cascades(self) -> None:
        mgr = TwinConfigManager(repository=DatabaseTwinRepository(":memory:"))

        with self.assertRaises(ValueError):
            mgr.upsert_twin(
                "a",
                {
                    "twin_id": "a",
                    "name": "A",
                    "relations": [{"relation_type": "feeds_into", "target_twin_id": "ghost"}],
                },
            )
        self.assertEqual(len(mgr.twins), 0)

        mgr.import_twins(
            [
                {
                    "twin_id": "a",
                    "name": "A",
                    "relations": [{"relation_type": "feeds_into", "target_twin_id": "b"}],
                },
                {"twin_id": "b", "name": "B"},
            ],
            replace=True,
        )
        self.assertEqual(len(mgr.twins), 2)

        # Переименование b -> c переписывает входящую связь
        mgr.upsert_twin("b", {"twin_id": "c", "name": "C"})
        self.assertEqual(mgr.get_twin("a").relations[0].target_twin_id, "c")
        reloaded = {t.twin_id: t for t in mgr.repository.load_all()}
        self.assertEqual(reloaded["a"].relations[0].target_twin_id, "c")
        self.assertNotIn("b", reloaded)

        # Удаление c убирает входящую связь у a
        self.assertTrue(mgr.delete_twin("c"))
        self.assertEqual(mgr.get_twin("a").relations, [])
        self.assertEqual(mgr.repository.load_all()[0].relations, [])

        # Дубликаты twin_id в импортируемом наборе
        with self.assertRaises(ValueError):
            mgr.import_twins([{"twin_id": "x", "name": "X"}, {"twin_id": "x", "name": "X2"}])

    def test_manager_validates_channel_bindings_against_devices(self) -> None:
        device = DeviceDTO(
            device_id="dev1",
            name="Dev 1",
            slave_id=1,
            tcp=TcpEndpointDTO(host="127.0.0.1", port=502),
            channels=[ChannelDTO(channel_id="di_1", name="DI 1", type="DI", table="discrete_inputs", address=0)],
        )
        mgr = TwinConfigManager(
            repository=DatabaseTwinRepository(":memory:"),
            device_catalog=lambda: [device],
        )

        ok = {"twin_id": "t", "name": "T", "channels": [{"role": "r", "device_id": "dev1", "channel_id": "di_1"}]}
        mgr.upsert_twin("t", ok)

        for bad_channel in (
            {"role": "r", "device_id": "dev1", "channel_id": "missing"},
            {"role": "r", "device_id": "no_dev", "channel_id": "di_1"},
        ):
            with self.assertRaises(ValueError):
                mgr.upsert_twin("t", {"twin_id": "t", "name": "T", "channels": [bad_channel]})

    def test_json_and_database_repositories(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            json_path = pathlib.Path(tmpdir) / "twins.json"
            json_repo = JsonFileTwinRepository(json_path)
            mgr = TwinConfigManager(repository=json_repo)

            self.assertEqual(len(mgr.twins), 0)

            saved = mgr.upsert_twin(
                "twin_1",
                {
                    "twin_id": "twin_1",
                    "name": "Узел 1",
                    "type": "equipment",
                    "properties": {"power_kw": "45"},
                    "channels": [
                        {
                            "role": "pressure",
                            "device_id": "io_module_combo_01",
                            "channel_id": "ai_pipe_pressure",
                            "label": "Давление",
                            "meta": {"unit": "bar"},
                        }
                    ],
                },
            )
            self.assertEqual(saved.name, "Узел 1")
            self.assertTrue(json_path.exists())

            reloaded_mgr = TwinConfigManager(twins_path=json_path)
            self.assertEqual(len(reloaded_mgr.twins), 1)
            self.assertEqual(reloaded_mgr.twins[0].channels[0].label, "Давление")

            # Проверка DatabaseTwinRepository (SQLite in-memory)
            db_repo = DatabaseTwinRepository(":memory:")
            db_mgr = TwinConfigManager(repository=db_repo)
            db_mgr.import_twins([t.to_storage_dict() for t in reloaded_mgr.twins], replace=True)
            self.assertEqual(len(db_mgr.twins), 1)
            self.assertTrue(db_mgr.delete_twin("twin_1"))
            self.assertEqual(len(db_mgr.twins), 0)

    def test_rest_api_endpoints_for_twins(self) -> None:
        db_repo = DatabaseTwinRepository(":memory:")
        twin_mgr = TwinConfigManager(repository=db_repo)
        app = create_app(start_poller=False, twin_manager=twin_mgr)
        client = app.test_client()

        # 1. Изначально список пуст
        res = client.get("/api/twins")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.get_json()["count"], 0)

        # 2. Импорт цифровых двойников
        import_payload = {
            "replace": True,
            "twins": [
                {
                    "twin_id": "station_alpha",
                    "name": "Станция Альфа",
                    "type": "equipment",
                    "properties": {"sector": "A1"},
                    "telemetry": {
                        "inlet_temp": {
                            "device_id": "temp_module_02",
                            "channel_id": "ai_temp_inlet",
                        }
                    },
                }
            ],
        }
        res_imp = client.post("/api/twins/import", json=import_payload)
        self.assertEqual(res_imp.status_code, 200)
        data_imp = res_imp.get_json()
        self.assertEqual(data_imp["imported_count"], 1)
        self.assertEqual(data_imp["count"], 1)

        # 3. Обновление двойника через PUT /api/twins/<id>
        res_put = client.put(
            "/api/twins/station_alpha",
            json={
                "twin_id": "station_alpha",
                "name": "Станция Альфа (Обновлена)",
                "type": "tank",
                "properties": {"sector": "A2", "capacity": "100"},
                "channels": [
                    {
                        "role": "inlet_temp",
                        "device_id": "temp_module_02",
                        "channel_id": "ai_temp_inlet",
                        "label": "Т входа",
                        "meta": {"alarm": "90"},
                    }
                ],
            },
        )
        self.assertEqual(res_put.status_code, 200)
        self.assertEqual(res_put.get_json()["twin"]["name"], "Станция Альфа (Обновлена)")

        # 4. Удаление двойника через DELETE /api/twins/<id>
        res_del = client.delete("/api/twins/station_alpha")
        self.assertEqual(res_del.status_code, 200)
        self.assertEqual(res_del.get_json()["count"], 0)


if __name__ == "__main__":
    unittest.main()
