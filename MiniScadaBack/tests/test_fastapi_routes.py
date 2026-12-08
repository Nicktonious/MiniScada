"""
Unit-тесты для FastAPI роутеров и контрактов API (Этап 4).
Проверяют интеграцию роутеров с WorkspaceService, DeviceService, DigitalTwinService
и TelemetryQueryService через FastAPI Dependency Injection.
"""

from __future__ import annotations

import asyncio
import os
import tempfile
import unittest
from typing import AsyncGenerator

from fastapi.testclient import TestClient
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.orm import sessionmaker
from sqlmodel.ext.asyncio.session import AsyncSession

from MiniScadaBack.database.session import init_db
from MiniScadaBack.dependencies import get_session
from MiniScadaBack.domains.workspaces.models import WorkspaceCreate
from MiniScadaBack.domains.workspaces.repository import WorkspaceRepository
from MiniScadaBack.domains.workspaces.service import WorkspaceService
from MiniScadaBack.fastapi_app import create_fastapi_app


class TestFastAPIRoutes(unittest.TestCase):
    """Интеграционное тестирование маршрутов и валидации FastAPI приложения."""

    @classmethod
    def setUpClass(cls) -> None:
        cls.temp_dir = tempfile.TemporaryDirectory()
        cls.db_path = os.path.join(cls.temp_dir.name, "test_api.db")
        cls.engine = create_async_engine(f"sqlite+aiosqlite:///{cls.db_path}", echo=False)

        # Инициализируем схемы таблиц
        asyncio.run(init_db(cls.engine))

        cls.session_factory = sessionmaker(
            bind=cls.engine,
            class_=AsyncSession,
            expire_on_commit=False,
            autocommit=False,
            autoflush=False,
        )

        async def override_get_session() -> AsyncGenerator[AsyncSession, None]:
            async with cls.session_factory() as session:
                try:
                    yield session
                    await session.commit()
                except Exception:
                    await session.rollback()
                    raise

        cls.app = create_fastapi_app()
        cls.app.dependency_overrides[get_session] = override_get_session

        # Создаем базовое активное пространство для тестов устройств и двойников
        async def seed_active_workspace() -> None:
            async with cls.session_factory() as session:
                repo = WorkspaceRepository(session)
                service = WorkspaceService(repo)
                await service.create_workspace(
                    WorkspaceCreate(
                        workspace_id="ws_default_active",
                        name="Базовый тестовый цех",
                        description="Изолированное тестовое пространство",
                        is_active=True,
                    )
                )
                await session.commit()

        asyncio.run(seed_active_workspace())
        cls.client = TestClient(cls.app)

    @classmethod
    def tearDownClass(cls) -> None:
        cls.client.close()
        cls.app.dependency_overrides.clear()
        asyncio.run(cls.engine.dispose())
        cls.temp_dir.cleanup()

    def test_openapi_schema_generated(self) -> None:
        """Проверка автоматической генерации схемы OpenAPI /openapi.json."""
        resp = self.client.get("/openapi.json")
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data["info"]["title"], "MiniScada API")
        self.assertIn("/api/workspaces", data["paths"])
        self.assertIn("/api/devices", data["paths"])
        self.assertIn("/api/twins", data["paths"])
        self.assertIn("/api/telemetry/history", data["paths"])
        self.assertIn("/api/telemetry/statistics", data["paths"])
        self.assertIn("/api/events", data["paths"])
        self.assertIn("/api/health", data["paths"])

    def test_health_check_endpoint(self) -> None:
        """Проверка эндпоинта /api/health."""
        resp = self.client.get("/api/health")
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data["status"], "UP")
        self.assertIn("timestamp", data)
        self.assertIn("devices_monitored", data)

    def test_root_index_endpoint(self) -> None:
        """Проверка корневого эндпоинта /."""
        resp = self.client.get("/")
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data["service"], "MiniScada Backend API")
        self.assertIn("endpoints", data)

    def test_workspaces_crud_flow(self) -> None:
        """Проверка полного CRUD цикла рабочих пространств."""
        # GET /api/workspaces
        res_list = self.client.get("/api/workspaces", follow_redirects=False)
        self.assertEqual(res_list.status_code, 200)
        self.assertIsInstance(res_list.json(), list)
        self.assertGreaterEqual(len(res_list.json()), 1)

        # GET /api/workspaces/active
        res_active = self.client.get("/api/workspaces/active")
        self.assertEqual(res_active.status_code, 200)
        self.assertEqual(res_active.json()["workspace_id"], "ws_default_active")

        # POST /api/workspaces (валидный запрос)
        valid_ws = {
            "workspace_id": "ws_flow_test",
            "name": "Новый отдельный цех",
            "description": "Описание цеха",
            "is_active": False,
        }
        res_create = self.client.post("/api/workspaces", json=valid_ws, follow_redirects=False)
        self.assertEqual(res_create.status_code, 201)
        created_data = res_create.json()
        self.assertEqual(created_data["name"], "Новый отдельный цех")
        self.assertEqual(created_data["workspace_id"], "ws_flow_test")

        # POST /api/workspaces (невалидный запрос: отсутствует обязательное поле name)
        res_invalid = self.client.post("/api/workspaces", json={"description": "Нет имени"})
        self.assertEqual(res_invalid.status_code, 422)  # Валидация FastAPI

        # PUT /api/workspaces/:id
        res_update = self.client.put("/api/workspaces/ws_flow_test", json={"name": "Обновленный цех"})
        self.assertEqual(res_update.status_code, 200)
        self.assertEqual(res_update.json()["name"], "Обновленный цех")

        # POST /api/workspaces/:id/activate
        res_activate = self.client.post("/api/workspaces/ws_flow_test/activate")
        self.assertEqual(res_activate.status_code, 200)
        self.assertTrue(res_activate.json()["is_active"])

        # DELETE /api/workspaces/:id
        res_delete = self.client.delete("/api/workspaces/ws_flow_test")
        self.assertEqual(res_delete.status_code, 200)
        self.assertEqual(res_delete.json()["deleted_id"], "ws_flow_test")

        # GET удаленного пространства -> 404
        res_get_del = self.client.get("/api/workspaces/ws_flow_test")
        self.assertEqual(res_get_del.status_code, 404)

    def test_devices_endpoints(self) -> None:
        """Проверка маршрутов /api/devices."""
        # GET /api/devices
        res_list = self.client.get("/api/devices", follow_redirects=False)
        self.assertEqual(res_list.status_code, 200)
        self.assertIn("devices", res_list.json())

        # POST /api/devices/import
        import_body = {
            "devices": [
                {
                    "device_id": "dev_01",
                    "name": "Device 1",
                    "slave_id": 1,
                    "tcp": {"host": "127.0.0.1", "port": 502},
                    "channels": [
                        {
                            "channel_id": "t1",
                            "name": "Температура",
                            "type": "AI",
                            "table": "holding_registers",
                            "address": 100,
                        }
                    ],
                }
            ],
            "replace": False,
        }
        res_import = self.client.post("/api/devices/import", json=import_body)
        self.assertEqual(res_import.status_code, 201)
        self.assertEqual(res_import.json()["imported"], 1)

        # GET /api/devices/dev_01
        res_get_one = self.client.get("/api/devices/dev_01")
        self.assertEqual(res_get_one.status_code, 200)
        self.assertEqual(res_get_one.json()["device_id"], "dev_01")

        # PATCH /api/devices/state
        res_batch_state = self.client.patch("/api/devices/state", json={"device_ids": ["dev_01"], "enabled": False})
        self.assertEqual(res_batch_state.status_code, 200)
        self.assertFalse(res_batch_state.json()["enabled"])

        # PATCH /api/devices/:id/state
        res_dev_state = self.client.patch("/api/devices/dev_01/state", json={"enabled": True})
        self.assertEqual(res_dev_state.status_code, 200)
        self.assertTrue(res_dev_state.json()["enabled"])

        # PUT /api/devices/:id
        dev_full = {
            "device_id": "dev_01",
            "name": "Updated Dev 1",
            "slave_id": 1,
            "tcp": {"host": "localhost", "port": 502},
            "channels": [
                {
                    "channel_id": "t1",
                    "name": "Температура",
                    "type": "AI",
                    "table": "holding_registers",
                    "address": 100,
                }
            ],
        }
        res_put = self.client.put("/api/devices/dev_01", json=dev_full)
        self.assertEqual(res_put.status_code, 200)
        self.assertEqual(res_put.json()["name"], "Updated Dev 1")

    def test_twins_endpoints(self) -> None:
        """Проверка маршрутов /api/twins."""
        # GET /api/twins
        res_list = self.client.get("/api/twins", follow_redirects=False)
        self.assertEqual(res_list.status_code, 200)
        self.assertIn("twins", res_list.json())

        # POST /api/twins/import -> всегда возвращает {"twins": [...]}
        twin_data = {
            "schema_version": "2.0",
            "twin_id": "twin_01",
            "name": "Twin 1",
            "dtdl_model_id": "dtmi:miniscada:models:equipment;2",
            "type": "equipment",
            "telemetry": [],
            "properties": {"desired": {}, "reported": {}},
            "components": {},
            "relationships": [],
        }
        res_import = self.client.post("/api/twins/import", json={"twins": [twin_data]})
        self.assertEqual(res_import.status_code, 201)
        self.assertIn("twins", res_import.json())
        self.assertEqual(len(res_import.json()["twins"]), 1)

        # GET /api/twins/:id
        res_get_twin = self.client.get("/api/twins/twin_01")
        self.assertEqual(res_get_twin.status_code, 200)
        self.assertEqual(res_get_twin.json()["name"], "Twin 1")

        # GET /api/twins/graph
        res_graph = self.client.get("/api/twins/graph")
        self.assertEqual(res_graph.status_code, 200)
        self.assertIn("nodes", res_graph.json())
        self.assertIn("edges", res_graph.json())

        # PUT /api/twins/:id -> всегда возвращает {"twins": [...]}
        twin_data["name"] = "Updated Twin 1"
        res_put = self.client.put("/api/twins/twin_01", json=twin_data)
        self.assertEqual(res_put.status_code, 200)
        self.assertIn("twins", res_put.json())
        self.assertEqual(res_put.json()["twins"][0]["name"], "Updated Twin 1")

        # DELETE /api/twins/:id -> всегда возвращает {"twins": [...]}
        res_del = self.client.delete("/api/twins/twin_01")
        self.assertEqual(res_del.status_code, 200)
        self.assertIn("twins", res_del.json())
        self.assertEqual(len(res_del.json()["twins"]), 0)

        # GET удаленного двойника -> 404
        res_get_del = self.client.get("/api/twins/twin_01")
        self.assertEqual(res_get_del.status_code, 404)

    def test_telemetry_history_and_events(self) -> None:
        """Проверка маршрутов истории телеметрии, статистики и SSE."""
        # GET /api/telemetry/history
        res_hist = self.client.get(
            "/api/telemetry/history",
            params={"device_id": "dev_01", "channel_id": "t1", "limit": 50},
        )
        self.assertEqual(res_hist.status_code, 200)
        hist_data = res_hist.json()
        self.assertEqual(hist_data["count"], 0)
        self.assertEqual(hist_data["points"], [])
        self.assertIsInstance(hist_data["points"], list)

        # GET /api/telemetry/statistics
        res_stats = self.client.get(
            "/api/telemetry/statistics",
            params={"device_id": "dev_01", "channel_id": "t1"},
        )
        self.assertEqual(res_stats.status_code, 200)
        self.assertEqual(res_stats.json()["count"], 0)

        # GET /api/latest
        res_latest = self.client.get("/api/latest")
        self.assertEqual(res_latest.status_code, 200)
        self.assertIn("timestamp", res_latest.json())

        # GET /api/events (SSE stream)
        with self.client.stream("GET", "/api/events") as response:
            self.assertEqual(response.status_code, 200)
            self.assertIn("text/event-stream", response.headers["content-type"])
            chunk = next(response.iter_lines())
            self.assertTrue(chunk.startswith(": ping") or chunk.startswith("data:"))


if __name__ == "__main__":
    unittest.main()
