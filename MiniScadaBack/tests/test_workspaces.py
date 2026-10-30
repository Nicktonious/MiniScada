"""
Unit и интеграционные тесты для подсистемы рабочих пространств (Workspaces):
- DTO и валидация схемы;
- DatabaseWorkspaceRepository (SQLite / scada_workspaces + scada_configs);
- WorkspaceManager (целостность связей, проверка привязок каналов, синхронизация с рантаймом);
- REST API эндпоинты (/api/workspaces, /api/workspaces/active, activate, delete).
"""

from __future__ import annotations

import json
import unittest

from MiniScadaBack.app import create_app
from MiniScadaBack.config import AppConfig
from MiniScadaBack.config_manager.loader import ConfigManager
from MiniScadaBack.config_manager.twin_repository import (
    DatabaseTwinRepository,
    TwinConfigManager,
)
from MiniScadaBack.config_manager.workspace_manager import WorkspaceManager
from MiniScadaBack.config_manager.workspace_models import (
    WorkspaceDTO,
    WorkspaceSavePayloadDTO,
    WorkspaceSummaryDTO,
)
from MiniScadaBack.config_manager.workspace_repository import DatabaseWorkspaceRepository


def _make_sample_device(device_id: str, slave_id: int = 1, port: int = 5020) -> dict:
    return {
        "schema_version": "1.0",
        "device_id": device_id,
        "name": f"Device {device_id}",
        "slave_id": slave_id,
        "enabled": True,
        "connection": {
            "type": "tcp",
            "tcp": {"host": "127.0.0.1", "port": port, "timeout_ms": 1000},
        },
        "polling": {"poll_interval_ms": 500, "enabled": True},
        "channels": [
            {
                "channel_id": "pressure",
                "name": "Давление",
                "type": "AI",
                "modbus": {"table": "holding_registers", "address": 10},
                "physical_range": {"min_val": 0.0, "max_val": 10.0, "unit": "bar"},
                "coefficients": {
                    "k": {"table": "holding_registers", "address": 100, "default_value": 1.0},
                    "b": {"table": "holding_registers", "address": 102, "default_value": 0.0},
                },
            },
            {
                "channel_id": "state",
                "name": "Состояние",
                "type": "DI",
                "modbus": {"table": "discrete_inputs", "address": 1},
            },
        ],
    }


def _make_sample_twin(twin_id: str, device_id: str, target_twin_id: str | None = None) -> dict:
    twin = {
        "schema_version": "1.0",
        "twin_id": twin_id,
        "name": f"Twin {twin_id}",
        "type": "equipment",
        "properties": {"nominal_power_kw": 45},
        "channels": [
            {
                "role": "discharge_pressure",
                "device_id": device_id,
                "channel_id": "pressure",
                "label": "Давление нагнетания",
            }
        ],
        "relations": [],
    }
    if target_twin_id:
        twin["relations"].append({
            "relation_type": "feeds_into",
            "target_twin_id": target_twin_id,
        })
    return twin


class TestWorkspaceRepository(unittest.TestCase):
    """Тестирование SQLite репозитория рабочих пространств."""

    def setUp(self) -> None:
        self.repo = DatabaseWorkspaceRepository(":memory:")

    def test_save_and_get_workspace(self) -> None:
        ws = WorkspaceDTO(
            workspace_id="ws_main",
            name="Главная котельная",
            description="Тестовый стенд",
            is_active=False,
            devices=[_make_sample_device("dev_01")],
            twins=[_make_sample_twin("twin_01", "dev_01")],
        )
        saved = self.repo.save_workspace(ws)
        self.assertEqual(saved.workspace_id, "ws_main")
        self.assertEqual(saved.name, "Главная котельная")
        self.assertEqual(len(saved.devices), 1)
        self.assertEqual(len(saved.twins), 1)

        loaded = self.repo.get_workspace("ws_main")
        self.assertIsNotNone(loaded)
        assert loaded is not None
        self.assertEqual(loaded.name, "Главная котельная")
        self.assertEqual(loaded.devices[0]["device_id"], "dev_01")
        self.assertEqual(loaded.twins[0]["twin_id"], "twin_01")

    def test_single_active_constraint(self) -> None:
        ws1 = WorkspaceDTO(
            workspace_id="ws_1",
            name="Пространство 1",
            is_active=True,
            devices=[],
            twins=[],
        )
        ws2 = WorkspaceDTO(
            workspace_id="ws_2",
            name="Пространство 2",
            is_active=True,
            devices=[],
            twins=[],
        )
        self.repo.save_workspace(ws1, make_active=True)
        self.assertEqual(self.repo.get_active_workspace().workspace_id, "ws_1")  # type: ignore

        # Сохранение второго как активного должно снять активность с первого
        self.repo.save_workspace(ws2, make_active=True)
        active = self.repo.get_active_workspace()
        self.assertIsNotNone(active)
        assert active is not None
        self.assertEqual(active.workspace_id, "ws_2")

        loaded_ws1 = self.repo.get_workspace("ws_1")
        assert loaded_ws1 is not None
        self.assertFalse(loaded_ws1.is_active)

    def test_list_summaries_and_counts(self) -> None:
        ws = WorkspaceDTO(
            workspace_id="ws_complex",
            name="Комплекс",
            devices=[_make_sample_device("d1", 1, 5020), _make_sample_device("d2", 2, 5020)],
            twins=[_make_sample_twin("t1", "d1"), _make_sample_twin("t2", "d2")],
        )
        self.repo.save_workspace(ws)
        summaries = self.repo.list_workspaces()
        self.assertEqual(len(summaries), 1)
        self.assertEqual(summaries[0].device_count, 2)
        self.assertEqual(summaries[0].twin_count, 2)

    def test_delete_workspace(self) -> None:
        ws = WorkspaceDTO(
            workspace_id="ws_del",
            name="Удаляемое",
            devices=[_make_sample_device("d1")],
            twins=[],
        )
        self.repo.save_workspace(ws)
        self.assertTrue(self.repo.delete_workspace("ws_del"))
        self.assertIsNone(self.repo.get_workspace("ws_del"))
        self.assertFalse(self.repo.delete_workspace("ws_nonexistent"))

    def test_save_and_load_workspace_with_dashboard(self) -> None:
        dashboard_data = {
            "mode": "history",
            "history_window_minutes": 60,
            "charts": [
                {
                    "id": "chart_1",
                    "device_id": "d1",
                    "channel_id": "pressure",
                    "channel_type": "AI",
                    "custom_title": "Давление котла",
                    "unit": "bar",
                }
            ],
        }
        ws = WorkspaceDTO(
            workspace_id="ws_with_dash",
            name="Рабочее пространство с мониторингом",
            devices=[_make_sample_device("d1")],
            twins=[],
            dashboard=dashboard_data,
        )
        saved = self.repo.save_workspace(ws)
        self.assertEqual(saved.dashboard, dashboard_data)

        loaded = self.repo.get_workspace("ws_with_dash")
        assert loaded is not None
        self.assertEqual(loaded.dashboard, dashboard_data)


class TestWorkspaceManager(unittest.TestCase):
    """Тестирование валидации и синхронизации WorkspaceManager."""

    def setUp(self) -> None:
        self.repo = DatabaseWorkspaceRepository(":memory:")
        self.config_manager = ConfigManager()
        self.twin_manager = TwinConfigManager(repository=DatabaseTwinRepository(":memory:"))
        self.poller_sync_called = False

        def on_sync():
            self.poller_sync_called = True

        self.manager = WorkspaceManager(
            repository=self.repo,
            config_manager=self.config_manager,
            twin_manager=self.twin_manager,
            sync_poller_callback=on_sync,
        )

    def test_validation_fails_on_duplicate_device_id(self) -> None:
        d1 = _make_sample_device("dup_dev", 1, 5020)
        d2 = _make_sample_device("dup_dev", 2, 5021)
        payload = WorkspaceSavePayloadDTO(
            name="Дубликаты",
            devices=[d1, d2],
            twins=[],
        )
        with self.assertRaises(ValueError) as ctx:
            self.manager.save_workspace(payload)
        self.assertIn("Дублирующийся идентификатор устройства", str(ctx.exception))

    def test_validation_fails_on_slave_id_port_conflict(self) -> None:
        d1 = _make_sample_device("dev1", slave_id=1, port=5020)
        d2 = _make_sample_device("dev2", slave_id=1, port=5020)
        payload = WorkspaceSavePayloadDTO(
            name="Конфликт адресов",
            devices=[d1, d2],
            twins=[],
        )
        with self.assertRaises(ValueError) as ctx:
            self.manager.save_workspace(payload)
        self.assertIn("Конфликт Modbus адреса", str(ctx.exception))

    def test_validation_fails_on_dangling_twin_relation(self) -> None:
        d1 = _make_sample_device("dev1")
        t1 = _make_sample_twin("t1", "dev1", target_twin_id="missing_target")
        payload = WorkspaceSavePayloadDTO(
            name="Битые связи",
            devices=[d1],
            twins=[t1],
        )
        with self.assertRaises(ValueError) as ctx:
            self.manager.save_workspace(payload)
        self.assertIn("связь 'feeds_into' ссылается на несуществующий", str(ctx.exception))

    def test_validation_fails_on_dangling_channel_binding(self) -> None:
        d1 = _make_sample_device("dev1")
        t1 = {
            "schema_version": "1.0",
            "twin_id": "t1",
            "name": "Twin 1",
            "type": "equipment",
            "properties": {},
            "channels": [
                {
                    "role": "temp",
                    "device_id": "dev1",
                    "channel_id": "nonexistent_channel",
                }
            ],
            "relations": [],
        }
        payload = WorkspaceSavePayloadDTO(
            name="Битые каналы",
            devices=[d1],
            twins=[t1],
        )
        with self.assertRaises(ValueError) as ctx:
            self.manager.save_workspace(payload)
        self.assertIn("ссылается на несуществующий канал", str(ctx.exception))

    def test_save_and_apply_to_runtime(self) -> None:
        d1 = _make_sample_device("dev_rt", 1, 5020)
        t1 = _make_sample_twin("twin_rt", "dev_rt")
        payload = WorkspaceSavePayloadDTO(
            workspace_id="ws_runtime",
            name="Рантайм стенд",
            is_active=True,
            devices=[d1],
            twins=[t1],
        )
        saved = self.manager.save_workspace(payload)
        self.assertEqual(saved.workspace_id, "ws_runtime")
        self.assertTrue(self.poller_sync_called)
        self.assertEqual(len(self.config_manager.devices), 1)
        self.assertEqual(self.config_manager.devices[0].device_id, "dev_rt")


class TestWorkspaceApiRoutes(unittest.TestCase):
    """Интеграционное тестирование эндпоинтов REST API для рабочих пространств."""

    def setUp(self) -> None:
        repo = DatabaseWorkspaceRepository(":memory:")
        cfg_mgr = ConfigManager()
        cfg = AppConfig()
        twin_mgr = TwinConfigManager(
            repository=DatabaseTwinRepository(":memory:"),
            device_catalog=lambda: cfg_mgr.all_devices,
        )
        ws_mgr = WorkspaceManager(
            repository=repo,
            config_manager=cfg_mgr,
            twin_manager=twin_mgr,
        )
        app = create_app(
            config=cfg,
            start_poller=False,
            config_manager=cfg_mgr,
            twin_manager=twin_mgr,
            workspace_manager=ws_mgr,
        )
        app.testing = True
        self.client = app.test_client()

    def test_workspaces_crud_lifecycle(self) -> None:
        # 1. Сначала список пуст
        resp = self.client.get("/api/workspaces")
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertEqual(data["count"], 0)

        # Активное отсутствует
        resp_act = self.client.get("/api/workspaces/active")
        self.assertEqual(resp_act.status_code, 200)
        self.assertIsNone(resp_act.get_json()["workspace"])

        # 2. Создаем новое рабочее пространство
        dev = _make_sample_device("pump_module", 1, 5020)
        twin = _make_sample_twin("pump_twin", "pump_module")
        create_payload = {
            "name": "Основное производство",
            "description": "Стенд насосных агрегатов",
            "is_active": True,
            "devices": [dev],
            "twins": [twin],
        }
        resp_create = self.client.post("/api/workspaces", json=create_payload)
        self.assertEqual(resp_create.status_code, 201)
        created_ws = resp_create.get_json()["workspace"]
        ws_id = created_ws["workspace_id"]
        self.assertTrue(ws_id)
        self.assertEqual(created_ws["name"], "Основное производство")

        # 3. Проверяем, что оно теперь активно
        resp_act2 = self.client.get("/api/workspaces/active")
        self.assertEqual(resp_act2.status_code, 200)
        self.assertEqual(resp_act2.get_json()["workspace"]["workspace_id"], ws_id)

        # 4. Обновляем описание через PUT
        update_payload = dict(create_payload)
        update_payload["description"] = "Обновленное описание"
        resp_put = self.client.put(f"/api/workspaces/{ws_id}", json=update_payload)
        self.assertEqual(resp_put.status_code, 200)
        self.assertEqual(resp_put.get_json()["workspace"]["description"], "Обновленное описание")

        # 5. Проверяем GET /api/workspaces/:id
        resp_get = self.client.get(f"/api/workspaces/{ws_id}")
        self.assertEqual(resp_get.status_code, 200)
        self.assertEqual(resp_get.get_json()["workspace"]["description"], "Обновленное описание")

        # 6. Удаляем рабочее пространство
        resp_del = self.client.delete(f"/api/workspaces/{ws_id}")
        self.assertEqual(resp_del.status_code, 200)
        self.assertTrue(resp_del.get_json()["success"])

        # 7. Повторный GET возвращает 404
        resp_get_after = self.client.get(f"/api/workspaces/{ws_id}")
        self.assertEqual(resp_get_after.status_code, 404)

    def test_create_workspace_validation_error(self) -> None:
        # Попытка создать пространство с пустым именем
        bad_payload = {
            "name": "   ",
            "devices": [],
            "twins": [],
        }
        resp = self.client.post("/api/workspaces", json=bad_payload)
        self.assertEqual(resp.status_code, 400)
        self.assertIn("error", resp.get_json())


if __name__ == "__main__":
    unittest.main()
