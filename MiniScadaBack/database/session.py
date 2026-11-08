"""
Инфраструктура доступа к данным (Data Access Layer Core).
Инициализация асинхронного движка SQLAlchemy/SQLModel и управление сессиями.
Поддерживает SQLite (aiosqlite) и PostgreSQL (asyncpg).
"""

from __future__ import annotations

import os
from collections.abc import AsyncGenerator
from typing import Any

from sqlalchemy import JSON, event
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.engine import Engine
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.orm import sessionmaker
from sqlmodel import SQLModel
from sqlmodel.ext.asyncio.session import AsyncSession


@event.listens_for(Engine, "connect")
def _set_sqlite_pragma(dbapi_connection: Any, connection_record: Any) -> None:
    """Включает поддержку внешних ключей (PRAGMA foreign_keys=ON) для соединений SQLite."""
    try:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()
    except Exception:
        pass

# Кросс-платформенный тип JSON: в PostgreSQL разворачивается в нативный JSONB, в SQLite — в JSON
JSON_VARIANT = JSON().with_variant(JSONB(), "postgresql")


def resolve_database_url(raw_url: str | None = None) -> str:
    """
    Приводит строку подключения к асинхронному диалекту драйвера:
    - sqlite:///path -> sqlite+aiosqlite:///path
    - postgresql://... -> postgresql+asyncpg://...
    """
    url = raw_url or os.getenv("SCADA_DB_URL") or os.getenv("SCADA_DB_PATH") or "Common/scada.db"

    # Если передан просто путь к файлу SQLite
    if not url.startswith(("sqlite", "postgresql")):
        return f"sqlite+aiosqlite:///{url}"

    if url.startswith("sqlite:///") and not url.startswith("sqlite+aiosqlite:///"):
        return url.replace("sqlite:///", "sqlite+aiosqlite:///", 1)

    if url.startswith("postgresql://") and not url.startswith("postgresql+asyncpg://"):
        return url.replace("postgresql://", "postgresql+asyncpg://", 1)

    return url


DATABASE_URL = resolve_database_url()

# Создаем асинхронный движок с автоматическим пулом соединений
async_engine = create_async_engine(
    DATABASE_URL,
    echo=os.getenv("SCADA_SQL_ECHO", "0") in ("1", "true", "True"),
    future=True,
    connect_args={"check_same_thread": False} if "sqlite" in DATABASE_URL else {},
)

# Фабрика асинхронных сессий
async_session_factory = sessionmaker(
    bind=async_engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autocommit=False,
    autoflush=False,
)


async def get_session() -> AsyncGenerator[AsyncSession, None]:
    """
    FastAPI Dependency: поставщик асинхронной сессии БД.
    Гарантирует закрытие сессии и откат при исключении.
    """
    async with async_session_factory() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


async def init_db(engine: Any = None) -> None:
    """Создает все таблицы БД в соответствии с зарегистрированными метаданными SQLModel."""
    target_engine = engine or async_engine
    async with target_engine.begin() as conn:
        await conn.run_sync(SQLModel.metadata.create_all)
