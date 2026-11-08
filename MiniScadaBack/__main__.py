"""
Точка входа пакета MiniScadaBack при запуске через `python -m MiniScadaBack`.
Запускает асинхронный FastAPI бэкенд на базе Uvicorn.
"""

from __future__ import annotations

import logging
import sys

import uvicorn

from MiniScadaBack.config import AppConfig

if __name__ == "__main__":
    cfg = AppConfig()
    logging.info("Запуск MiniScada FastAPI на %s:%d", cfg.HOST, cfg.PORT)
    uvicorn.run(
        "MiniScadaBack.fastapi_app:app",
        host=cfg.HOST,
        port=cfg.PORT,
        reload=cfg.DEBUG,
    )
