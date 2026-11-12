"""
Фабрика и точка входа FastAPI приложения MiniScada.
Объединяет модульные роутеры доменов (Workspaces, Devices, Twins, Telemetry)
в единую спецификацию OpenAPI с поддержкой CORS, Swagger UI, ModbusPoller и SSE.
"""

from __future__ import annotations

import logging
import sys
from contextlib import asynccontextmanager
from typing import Any, AsyncGenerator, Dict

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from MiniScadaBack.config import AppConfig
from MiniScadaBack.database.session import async_session_factory, init_db
from MiniScadaBack.dependencies import get_event_bus, set_runtime_poller
from MiniScadaBack.domains.devices.routes import router as devices_router
from MiniScadaBack.domains.telemetry.recorder import TelemetryHistoryRecorder
from MiniScadaBack.domains.telemetry.routes import router as telemetry_router
from MiniScadaBack.domains.twins.routes import router as twins_router
from MiniScadaBack.domains.workspaces.repository import WorkspaceRepository
from MiniScadaBack.domains.workspaces.routes import router as workspaces_router
from MiniScadaBack.domains.workspaces.service import WorkspaceService
from MiniScadaBack.poller.poller import ModbusPoller

# Настройка системного логирования
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] [%(name)s]: %(message)s",
    handlers=[logging.StreamHandler(sys.stdout)],
)
logger = logging.getLogger("MiniScadaBack.FastAPI")


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    """
    Управление жизненным циклом приложения:
    - Инициализация таблиц базы данных.
    - Загрузка активных устройств из базы данных.
    - Запуск фонового сетевого опроса ModbusPoller.
    - Корректное освобождение ресурсов при завершении.
    """
    cfg = AppConfig()
    await init_db()

    # TODO: Начальное сидирование (seed) тестовыми данными отключено по требованию.
    # TODO: Фоновая запись истории телеметрии в БД (TelemetryHistoryRecorder) отключена по требованию.

    bus = get_event_bus()

    # Загружаем конфигурации опрашиваемых устройств из активного пространства
    active_devices = []
    session_factory = getattr(app.state, "session_factory", async_session_factory)
    try:
        async with session_factory() as session:
            repo = WorkspaceRepository(session)
            ws_service = WorkspaceService(repository=repo, event_bus=bus)
            active_devices = await ws_service.get_active_devices(active_only=True)
    except Exception as e:
        logger.warning("Не удалось загрузить устройства активного пространства на старте: %s", e)

    # Инициализация рантайма ModbusPoller
    poller = ModbusPoller(
        devices=active_devices,
        event_bus=bus,
        interval_seconds=cfg.POLL_INTERVAL_SECONDS,
    )
    set_runtime_poller(poller)

    # Инициализация и запуск фонового сохранения истории телеметрии (Observer)
    recorder: TelemetryHistoryRecorder | None = None
    if cfg.ENABLE_HISTORY_RECORDER:
        recorder = TelemetryHistoryRecorder(
            session_factory=session_factory,
            event_bus=bus,
            batch_size=cfg.HISTORY_BATCH_SIZE,
            flush_interval_seconds=cfg.HISTORY_FLUSH_INTERVAL_SECONDS,
        )
        await recorder.start()
        logger.info(
            "TelemetryHistoryRecorder запущен (batch_size=%d, interval=%.1fс)",
            cfg.HISTORY_BATCH_SIZE,
            cfg.HISTORY_FLUSH_INTERVAL_SECONDS,
        )

    if cfg.START_POLLER:
        poller.start()
        logger.info(
            "ModbusPoller запущен (активных устройств: %d, интервал: %.1fс)",
            len(active_devices),
            cfg.POLL_INTERVAL_SECONDS,
        )

    try:
        yield
    finally:
        # Корректная остановка при выходе из процесса
        if poller is not None and poller.is_running:
            logger.info("Остановка ModbusPoller...")
            poller.stop(timeout=2.0)
        set_runtime_poller(None)
        logger.info("ModbusPoller остановлен, рантайм освобожден")

        if recorder is not None and recorder.is_running:
            logger.info("Остановка TelemetryHistoryRecorder...")
            await recorder.stop()
            logger.info("TelemetryHistoryRecorder остановлен, данные сброшены в БД")


def create_fastapi_app() -> FastAPI:
    """
    Фабрика создания экземпляра FastAPI приложения MiniScada.
    """
    cfg = AppConfig()
    application = FastAPI(
        title="MiniScada API",
        version="2.0.0",
        description=(
            "Современный асинхронный бэкенд SCADA-системы на базе FastAPI и SQLModel. "
            "Обеспечивает опрос устройств Modbus TCP, обработку технологических сигналов, "
            "управление рабочими пространствами и передачу телеметрии в реальном времени (SSE)."
        ),
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
        lifespan=lifespan,
    )

    # Настройка CORS для взаимодействия с Vite React UI
    application.add_middleware(
        CORSMiddleware,
        allow_origins=[getattr(cfg, "CORS_ORIGIN", "*")],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # Корневой маршрут с метаданными сервиса
    @application.get(
        "/",
        response_model=Dict[str, Any],
        summary="Информация о бэкенде MiniScada API",
        tags=["Meta"],
    )
    async def index() -> Dict[str, Any]:
        return {
            "service": "MiniScada Backend API",
            "version": "2.0.0",
            "poll_interval_s": cfg.POLL_INTERVAL_SECONDS,
            "docs": "/docs",
            "redoc": "/redoc",
            "endpoints": {
                "workspaces": "/api/workspaces",
                "active_workspace": "/api/workspaces/active",
                "devices": "/api/devices",
                "twins": "/api/twins",
                "telemetry_history": "/api/telemetry/history",
                "telemetry_statistics": "/api/telemetry/statistics",
                "latest_snapshot": "/api/latest",
                "sse_stream": "/api/events",
                "health": "/api/health",
            },
        }

    # Подключение изолированных доменных роутеров под единым префиксом /api
    application.include_router(workspaces_router, prefix="/api")
    application.include_router(devices_router, prefix="/api")
    application.include_router(twins_router, prefix="/api")
    application.include_router(telemetry_router, prefix="/api")

    return application


# Экземпляр по умолчанию для запуска через uvicorn MiniScadaBack.fastapi_app:app
app = create_fastapi_app()

if __name__ == "__main__":
    import uvicorn

    cfg = AppConfig()
    logger.info("Запуск FastAPI веб-сервера на %s:%d", cfg.HOST, cfg.PORT)
    uvicorn.run(
        "MiniScadaBack.fastapi_app:app",
        host=cfg.HOST,
        port=cfg.PORT,
        reload=cfg.DEBUG,
    )
