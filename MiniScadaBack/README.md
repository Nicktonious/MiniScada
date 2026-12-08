# MiniScada Backend

Современная серверная часть SCADA-системы на **Python 3.10+** с использованием **FastAPI** и **SQLModel** (Pydantic v2 + асинхронный SQLAlchemy 2.0).

Бэкенд реализует:
- Периодический опрос промышленного оборудования по протоколу **Modbus TCP** (функции FC 01–04) с масштабированием сигналов ($y = kx + b$, IEEE 754 Float32).
- Трансляцию технологических измерений в реальном времени через **Server-Sent Events (SSE)**.
- Буферизованное сохранение временных рядов в БД через фоновый **TelemetryHistoryRecorder**.
- Управление изолированными **рабочими пространствами (Workspaces)** и конфигурациями в БД (**SQLite / PostgreSQL**).
- Семантическое моделирование оборудования в стандарте **Azure DTDL v2.0** (Azure Digital Twins Definition Language).
- Полную типизацию контрактов API, валидацию и интерактивную документацию Swagger UI / ReDoc.

---

## 1. Архитектура и структурная схема модулей

На схеме ниже показано, как фабрика приложения запускает фоновые процессы, подключает маршруты (Routes), а внедрение зависимостей (Dependency Injection) организует сквозной поток данных между контроллерами, доменными сервисами, репозиториями и базой данных.

```mermaid
flowchart TD
    subgraph Lifecycle ["Точка входа и Lifespan (fastapi_app.py)"]
        APP["FastAPI Application\n(create_fastapi_app)"]
        LIFE["lifespan(app)\nAsync Context Manager"]
        INIT_DB["init_db()\nСоздание таблиц SQLModel"]
        BOOT_SYNC["WorkspaceService\nЗагрузка активного пространства"]
        POLLER["ModbusPoller\n(Цикл опроса Modbus TCP)"]
        RECORDER["TelemetryHistoryRecorder\n(Буфер пачек телеметрии)"]
        BUS[("EventBus\n(Blinker In-Memory Core)")]
        
        APP --> LIFE
        LIFE --> INIT_DB
        LIFE --> BOOT_SYNC
        LIFE --> POLLER
        LIFE --> RECORDER
        LIFE --> BUS
    end

    subgraph DependencyInjection ["Внедрение зависимостей (dependencies.py)"]
        DEP_SESSION["Depends(get_session)\nAsyncSession (Unit of Work)"]
        DEP_BUS["Depends(get_event_bus)\nСинглтон EventBus"]
        DEP_POLLER["Depends(get_poller)\nСсылка на активный ModbusPoller"]
        DEP_WS["Depends(get_workspace_service)\nWorkspaceService"]
        DEP_DEV["Depends(get_device_service)\nDeviceService"]
        DEP_TWIN["Depends(get_twin_service)\nDigitalTwinService"]
        DEP_TEL["Depends(get_telemetry_query_service)\nTelemetryQueryService"]

        DEP_SESSION --> DEP_WS
        DEP_BUS --> DEP_WS
        DEP_POLLER --> DEP_WS
        DEP_WS --> DEP_DEV
        DEP_WS --> DEP_TWIN
        DEP_SESSION --> DEP_TEL
    end

    subgraph APILayer ["Модульные роутеры FastAPI (domains/*/routes.py)"]
        R_WS["/api/workspaces\n(CRUD, активация)"]
        R_DEV["/api/devices\n(CRUD, toggle опроса)"]
        R_TWIN["/api/twins\n(DTDL CRUD, топология /graph)"]
        R_TEL["/api/telemetry & /api/events\n(История, статистика, SSE стрим)"]

        APP --> R_WS
        APP --> R_DEV
        APP --> R_TWIN
        APP --> R_TEL
    end

    subgraph DomainLayer ["Службы бизнес-логики (domains/*/service.py)"]
        S_WS["WorkspaceService\n(Управление пространствами и синхронизация рантайма)"]
        S_DEV["DeviceService\n(Проекция устройств активного пространства)"]
        S_TWIN["DigitalTwinService\n(Проекция DTDL-двойников активного пространства)"]
        S_TEL["TelemetryQueryService\n(Выборка временных рядов, прореживание, агрегаты)"]

        R_WS --> S_WS
        R_DEV --> S_DEV
        R_TWIN --> S_TWIN
        R_TEL --> S_TEL
        S_DEV --> S_WS
        S_TWIN --> S_WS
    end

    subgraph DAL ["Слой доступа к данным (Repositories)"]
        REPO_WS["WorkspaceRepository\n(CRUD таблиц scada_workspaces и scada_configs)"]
        REPO_TEL["TelemetryHistoryRepository\n(CRUD таблицы scada_channel_telemetry_history)"]

        S_WS --> REPO_WS
        S_TEL --> REPO_TEL
        RECORDER --> REPO_TEL
    end

    subgraph Database ["Реляционная база данных (SQLite / PostgreSQL)"]
        DB_WS[("scada_workspaces\n(Метаданные пространств)")]
        DB_CFG[("scada_configs\n(JSONB-документы: device, twin, dashboard)")]
        DB_HIST[("scada_channel_telemetry_history\n(Временные ряды телеметрии)")]

        REPO_WS <--> DB_WS
        REPO_WS <--> DB_CFG
        REPO_TEL <--> DB_HIST
    end

    subgraph Hardware ["Полевой уровень и клиенты"]
        PLC["Modbus TCP Устройства / Эмулятор\n(Порты 502, 5020)"]
        UI["Web Frontend (React / Vite)"]
    end

    %% Потоки полевого уровня и шины
    PLC <-->|Modbus TCP: FC01-FC04| POLLER
    POLLER -->|Публикация среза| BUS
    BUS -->|Очередь пачек| RECORDER
    BUS -->|text/event-stream| R_TEL
    
    %% Потоки фронтенда
    UI <-->|HTTP REST JSON| APILayer
    R_TEL -->|SSE Stream| UI

    %% Синхронизация рантайма
    S_WS -.->|Динамическое обновление опрашиваемых устройств| POLLER
```

---

## 2. Схемы движения данных (Data Flow)

### 2.1. Поток REST-запроса (От HTTP-клиента в БД и обратно)

На примере запроса на получение списка цифровых двойников `GET /api/twins` и сохранения нового двойника `PUT /api/twins/{twin_id}`:

```mermaid
sequenceDiagram
    autonumber
    actor UI as React Frontend
    participant Route as twins_router (/api/twins)
    participant DI as FastAPI Dependencies
    participant Svc as DigitalTwinService
    participant WsSvc as WorkspaceService
    participant Repo as WorkspaceRepository
    participant DB as SQLite / PostgreSQL (scada_configs)

    %% ЧТЕНИЕ (GET)
    rect rgb(240, 248, 255)
    note over UI, DB: 1. Поток выборки данных (GET /api/twins)
    UI->>Route: GET /api/twins
    Route->>DI: Разрешение Depends(get_twin_service)
    DI->>DI: Открытие AsyncSession (Unit of Work)
    DI->>Svc: Создание DigitalTwinService(WorkspaceService)
    Route->>Svc: list_twins()
    Svc->>WsSvc: get_active_workspace_id()
    Svc->>Repo: twins.list_by_workspace(active_workspace_id)
    Repo->>DB: SELECT config FROM scada_configs WHERE kind='twin' AND workspace_id=:id
    DB-->>Repo: JSONB строки конфигураций двойников
    Repo->>Repo: Десериализация и валидация моделей DigitalTwinConfig (DTDL)
    Repo-->>Svc: list[DigitalTwinConfig]
    Svc-->>Route: list[DigitalTwinConfig]
    Route-->>UI: 200 OK: TwinsResponse(twins=[...])
    DI->>DI: Закрытие AsyncSession
    end

    %% МУТАЦИЯ (PUT)
    rect rgb(245, 255, 245)
    note over UI, DB: 2. Поток сохранения и синхронизации (PUT /api/twins/{twin_id})
    UI->>Route: PUT /api/twins/furnace_01 (JSON payload)
    Route->>Route: Валидация схемы DTDL DigitalTwinConfig
    Route->>Svc: upsert_twin("furnace_01", twin_config)
    Svc->>WsSvc: get_active_workspace_id()
    Svc->>Repo: twins.upsert(active_workspace_id, "furnace_01", twin_config)
    Repo->>DB: INSERT / UPDATE scada_configs (workspace_id, kind='twin', config_id, config)
    Repo->>DB: UPDATE scada_workspaces SET updated_at = now()
    DB-->>Repo: Зафиксировано в транзакции
    Repo-->>Svc: DigitalTwinConfig
    Svc-->>Route: list_twins() (актуальный реестр)
    Route-->>UI: 200 OK: TwinsResponse(twins=[...])
    DI->>DI: Session Commit & Close
    end
```

---

### 2.2. Поток реального времени (Modbus TCP -> Шина -> БД и SSE)

Фоновый процесс опроса изолирован от HTTP-запросов и работает асинхронно:

```mermaid
sequenceDiagram
    autonumber
    actor HW as Modbus TCP Устройства
    participant Poller as ModbusPoller
    participant Calc as Calculator
    participant Bus as EventBus (Blinker)
    participant Rec as TelemetryHistoryRecorder
    participant DB as scada_channel_telemetry_history
    participant SSE as GET /api/events (FastAPI StreamingResponse)
    actor UI as React Dashboard

    loop Каждые POLL_INTERVAL_SECONDS (по умолчанию 5 сек)
        Poller->>HW: Modbus TCP FC01-FC04 (опрос регистров по пулу TCP-сокетов)
        HW-->>Poller: Сырые байты / коды регистров
        Poller->>Calc: Масштабирование raw -> eng (y = kx + b, IEEE 754 float32)
        Calc-->>Poller: Рассчитанные значения + метки качества (GOOD / COMM_ERROR)
        Poller->>Bus: publish_telemetry(срез данных всех активных устройств)
        
        par Сохранение истории (Observer)
            Bus->>Rec: on_telemetry(data)
            Rec->>Rec: Добавление точек в буферную очередь (In-Memory Queue)
            opt Буфер заполнен (>= batch_size) или прошел flush_interval (0.5c)
                Rec->>DB: save_batch(пакетный INSERT точек телеметрии)
                DB-->>Rec: OK
            end
        and Трансляция в веб-клиент (SSE)
            Bus->>SSE: on_telemetry(data)
            SSE->>SSE: Форматирование кадра "data: {...}\n\n"
            SSE-->>UI: text/event-stream срез измерений для графиков
        end
    end
```

---

## 3. Модель данных цифровых двойников (DTDL v2.0)

Реестр цифровых двойников соответствует спецификации **Azure Digital Twins Definition Language (DTDL v2.0)**:

- **DTMI идентификатор (`dtdl_model_id`):** строго вида `dtmi:miniscada:models:{type};1` (например, `dtmi:miniscada:models:equipment;1`).
- **Telemetry (`telemetry`):** потоки показаний только для чтения (`read-only`), привязанные к физическим Modbus-каналам через `ChannelBinding (device_id, channel_id)`.
- **Properties (`properties`):**
  - `desired`: целевые технологические уставки, заданные оператором SCADA.
  - `reported`: фактические значения, подтвержденные контроллером.
- **Components (`components`):** вложенные подсистемы оборудования (например, двигатель, система охлаждения).
- **Relationships (`relationships`):** направленный граф технологических связей между двойниками (`feeds`, `controls`, `monitors`, `contains`, `supplies`).

> [!IMPORTANT]
> **Единый контракт API:** Все эндпоинты реестра и мутаций двойников возвращают строго единообразный объект:
> ```json
> {
>   "twins": [
>     {
>       "twin_id": "conveyor_main",
>       "name": "Главный сборочный конвейер",
>       "type": "conveyor",
>       "dtdl_model_id": "dtmi:miniscada:models:conveyor;1",
>       "telemetry": [...],
>       "properties": { "desired": {}, "reported": {} },
>       "components": {},
>       "relationships": [...]
>     }
>   ]
> }
> ```

---

## 4. База данных и схема хранения

Система использует единую асинхронную схему (поддерживаются **SQLite** через `aiosqlite` и **PostgreSQL** через `asyncpg`):

| Таблица | Назначение | Ключевые поля |
|---|---|---|
| `scada_workspaces` | Метаданные рабочих пространств | `workspace_id` (PK), `name`, `description`, `is_active`, `created_at`, `updated_at` |
| `scada_configs` | Полиморфные документы конфигураций | `workspace_id`, `kind` (`'device'`, `'twin'`, `'dashboard'`), `config_id`, `config` (JSON/JSONB) |
| `scada_channel_telemetry_history` | Временные ряды технологических измерений | `id`, `device_id`, `channel_id`, `channel_type`, `recorded_at`, `raw_value`, `eng_value`, `quality`, `unit` |

---

## 5. Обзор маршрутов API

Все маршруты сгруппированы под префиксом `/api`:

### Рабочие пространства (`/api/workspaces`)
- `GET /api/workspaces` — список всех пространств с подсчетом количества устройств и двойников.
- `GET /api/workspaces/active` — полная конфигурация активного пространства.
- `POST /api/workspaces` — создание нового рабочего пространства.
- `PUT /api/workspaces/{workspace_id}` — обновление метаданных и конфигураций.
- `POST /api/workspaces/{workspace_id}/activate` — активация пространства (переключение рантайма опроса).
- `DELETE /api/workspaces/{workspace_id}` — удаление рабочего пространства.

### Конфигурация устройств (`/api/devices`)
- `GET /api/devices` — список Modbus TCP устройств и их каналов активного пространства.
- `POST /api/devices/import` — импорт JSON-пакета устройств.
- `PUT /api/devices/{device_id}` — создание или редактирование устройства.
- `PATCH /api/devices/{device_id}/state` — включение/отключение опроса устройства.
- `DELETE /api/devices/{device_id}` — удаление устройства.

### Цифровые двойники (`/api/twins`)
- `GET /api/twins` — реестр всех цифровых двойников активного пространства (`TwinsResponse`).
- `GET /api/twins/graph` — топологический граф (узлы и связи) для визуализации.
- `GET /api/twins/{twin_id}` — детальная конфигурация конкретного двойника.
- `POST /api/twins/import` — массовый импорт JSON-пакета двойников.
- `PUT /api/twins/{twin_id}` — создание или обновление цифрового двойника.
- `DELETE /api/twins/{twin_id}` — удаление цифрового двойника.

### Телеметрия и события (`/api/telemetry`, `/api/latest`, `/api/events`)
- `GET /api/events` — постоянный поток Server-Sent Events (`text/event-stream`).
- `GET /api/latest` — моментальный срез телеметрии всех каналов из оперативной памяти.
- `GET /api/telemetry/history` — выборка исторических точек за диапазон времени с опциональным прореживанием (`downsample_limit`).
- `GET /api/telemetry/statistics` — агрегированная статистика по аналоговому сигналу (min, max, avg, count).
- `GET /api/health` — проверка здоровья сервиса и статуса подключения к БД.

---

## 6. Запуск и окружение

### Установка зависимостей
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r MiniScadaBack/requirements.txt
```

### Запуск веб-сервера
```bash
# Через модуль Python:
python3 -m MiniScadaBack

# Напрямую через Uvicorn (с автоперезагрузкой при разработке):
uvicorn MiniScadaBack.fastapi_app:app --host 0.0.0.0 --port 5001 --reload
```

- **Swagger UI:** [http://127.0.0.1:5001/docs](http://127.0.0.1:5001/docs)
- **ReDoc:** [http://127.0.0.1:5001/redoc](http://127.0.0.1:5001/redoc)
- **OpenAPI Schema:** [http://127.0.0.1:5001/openapi.json](http://127.0.0.1:5001/openapi.json)

### Переменные конфигурации (`AppConfig`)
| Переменная | По умолчанию | Описание |
|---|---|---|
| `SCADA_DB_PATH` | `Common/scada.db` | Путь к SQLite файлу (или `postgresql+asyncpg://...`) |
| `SCADA_POLL_INTERVAL_SECONDS` | `5.0` | Период цикла опроса Modbus TCP устройств |
| `SCADA_SERVER_PORT` | `5001` | Порт HTTP-сервера FastAPI |
| `SCADA_SERVER_HOST` | `0.0.0.0` | Хост привязки сервиса |
| `SCADA_ENABLE_HISTORY_RECORDER` | `true` | Фоновое сохранение временных рядов телеметрии в БД |
| `SCADA_HISTORY_BATCH_SIZE` | `50` | Размер пакета для сброса точек в БД |
| `SCADA_HISTORY_FLUSH_INTERVAL` | `0.5` | Интервал сброса буфера в секундах |

### Запуск модульных и интеграционных тестов
```bash
python3 -m unittest discover -s MiniScadaBack/tests -p "test_*.py"
```
Тестовый набор покрывает инициализацию SQLModel, семантику DTDL v2.0, изоляцию шины `EventBus`, асинхронный опрос `ModbusPoller`, сохранение срезов в `TelemetryHistoryRecorder` и все эндпоинты FastAPI.
