# MiniScada Backend

Серверная часть SCADA-системы на Python (Flask). Обеспечивает опрос оборудования по протоколу Modbus TCP, первичную обработку и масштабирование сигналов, хранение временных рядов и конфигураций в реляционной БД (SQLite / PostgreSQL), а также предоставление REST API и потоковой SSE-телеметрии для веб-клиента (React).

---

## Архитектура системы

```mermaid
flowchart TD
    subgraph Hardware ["Полевой уровень / Эмулятор"]
        EMU["ModbusSlaveEmu / PLC\n(Modbus TCP Сервер)"]
    end

    subgraph PollingLayer ["Подсистема опроса (Data Acquisition)"]
        CM_TCP["ModbusClientManager\n(Пул TCP-сокетов pymodbus)"]
        MP["ModbusPoller\n(Циклический такт опроса)"]
        CALC["Calculator\n(Масштабирование y=kx+b, IEEE 754)"]
        
        CM_TCP <--> MP
        MP --> CALC
    end

    subgraph BusLayer ["Шина событий (Event-Driven Core)"]
        EB[("EventBus\n(Observer / Blinker)")]
    end

    subgraph StorageLayer ["База данных (SQLite / PostgreSQL)"]
        DB_HIST[("scada_channel_telemetry_history\n(Временные ряды телеметрии)")]
        DB_CFG[("scada_workspaces + scada_configs\n(Конфигурации устройств, двойников, дашбордов)")]
    end

    subgraph CoreServices ["Службы бизнес-логики и хранилища"]
        REC["TelemetryHistoryRecorder\n(Буферизация и batch-запись)"]
        REPO_HIST["History Repository\n(DAL временных рядов)"]
        WM["WorkspaceManager\n(Рабочие пространства)"]
        CFG_MGR["ConfigManager\n(Устройства и каналы)"]
        TWIN_MGR["TwinConfigManager\n(Цифровые двойники)"]
    end

    subgraph WebLayer ["Веб-сервер Flask"]
        REST["REST API\n(/workspaces, /devices, /twins, /telemetry/history)"]
        SSE["SSE Controller\n(GET /api/events)"]
    end

    subgraph FrontendApp ["Frontend (React)"]
        UI["MiniScada UI\n(Дашборды, схемы, мониторинг)"]
    end

    %% Сетевой опрос
    EMU <-->|Modbus TCP: FC01-FC04| CM_TCP
    MP -->|Публикация среза телеметрии| EB

    %% Потоки шины событий
    EB -->|Событие телеметрии| REC
    EB -->|Событие телеметрии| SSE
    REC -->|save_batch| REPO_HIST
    REPO_HIST <-->|INSERT / SELECT точек| DB_HIST

    %% Доступ к данным и конфигурациям
    WM <-->|CRUD пространств и конфигураций| DB_CFG
    CFG_MGR <--> DB_CFG
    TWIN_MGR <--> DB_CFG

    %% Синхронизация рантайма поллера
    WM -->|Активация: обновление списка устройств| MP
    WM -->|Синхронизация| CFG_MGR
    WM -->|Синхронизация| TWIN_MGR

    %% REST API зависимости
    REST <-->|Управление рабочими пространствами| WM
    REST <-->|Конфигурация устройств| CFG_MGR
    REST <-->|Конфигурация цифровых двойников| TWIN_MGR
    REST <-->|Запрос среза истории| REPO_HIST

    %% Связь с фронтендом
    UI <-->|HTTP REST: JSON DTO| REST
    SSE -->|text/event-stream| UI
```

---

## Ключевые компоненты и обмен данными

### 1. Подсистема сбора данных (`poller/`)

Отвечает за сетевое взаимодействие с физическими устройствами или эмулятором:
- **`ModbusClientManager`:** управляет пулом постоянных TCP-соединений к Modbus-устройствам (IP, порт), исключая повторные переподключения на каждый запрос.
- **`ModbusPoller`:** фоновый цикл (по умолчанию каждые 5 с), выполняющий последовательный опрос всех активных устройств.
- **`Calculator`:** производит декодирование типов (IEEE 754 float32, int16/int32) и инженерное масштабирование аналоговых величин по формуле:
  $$y = k \cdot x + b$$
- **Обмен с эмулятором (`ModbusSlaveEmu`):**
  - Протокол: Modbus TCP (порты `5020`, `502`).
  - Команды: чтение дискретных входов и катушек (FC 01, FC 02), чтение регистров хранения и ввода (FC 03, FC 04).
  - Данные: сырые регистры (коды АЦП, флаги состояний). Результат формируется в срез телеметрии с метками качества (`GOOD`, `COMM_ERROR`).

---

### 2. Шина событий и потоковая трансляция (`events/`, `api/sse.py`)

Реализует паттерн **Observer** на базе `blinker`, изолируя цикл опроса от HTTP-сервера:
- **`EventBus`:** потокобезопасная шина публикации событий телеметрии.
- **`SSE Controller`:** преобразует события шины в постоянный поток Server-Sent Events.
- **Обмен с фронтендом:**
  - `GET /api/events` — непрерывный поток `text/event-stream`. Передает срез телеметрии всех устройств (`timestamp`, `poll_interval_s`, словарь каналов с физическими величинами) и `keep-alive` пульс.
  - `GET /api/latest` — возврат последнего среза в формате JSON (для первичной инициализации клиента).

---

### 3. Хранилище временных рядов телеметрии (`history/`)

Отвечает за сохранение истории изменения параметров технологического процесса:
- **`TelemetryHistoryRecorder`:** фоновый подписчик `EventBus`. Накапливает зафиксированные точки каналов во внутренней очереди и асинхронно сбрасывает их пачками через `DatabaseHistoryRepository.save_batch()`.
- **`DatabaseHistoryRepository`:** единая точка доступа (DAL) к таблице `scada_channel_telemetry_history` (SQLite / PostgreSQL) с индексами по `(device_id, channel_id, recorded_at)`.
- **Обмен с фронтендом:**
  - `GET /api/telemetry/history` — выборка точек за заданный временной интервал (`from_time` .. `to_time`, `limit`).
  - Передаваемые данные: массив DTO `{ recorded_at, device_id, channel_id, channel_type, eng_value, raw_value, quality, unit }` для панели «Мониторинг».

---

### 4. Управление конфигурацией устройств (`config_manager/loader.py`)

Обеспечивает парсинг, валидацию Pydantic и фильтрацию конфигураций Modbus-устройств:
- Проверяет схему Modbus TCP (IP, slave_id, таймауты, список каналов, адреса регистров).
- **Обмен с фронтендом:**
  - `GET /api/devices` — получение перечня сконфигурированных устройств и их каналов.
  - `POST /api/devices/import` — массовый импорт JSON-конфигураций.
  - `PATCH /api/devices/<id>/state` — включение/выключение опроса конкретного устройства (`enabled: true/false`).
  - `PUT /api/devices/<id>` — обновление параметров устройства и его каналов.

---

### 5. Менеджер цифровых двойников (`config_manager/twin_repository.py`)

Управляет семантическими моделями оборудования (насосы, теплообменники, резервуары):
- Валидирует структуру двойников, их расчетные параметры, связи (`relations`) и привязку свойств оборудования к реальным каналам телеметрии (`channel_bindings`).
- **Обмен с фронтендом:**
  - `GET /api/twins` — список цифровых двойников.
  - `POST /api/twins/import` — импорт моделей двойников из JSON.
  - `PUT /api/twins/<id>` — создание или редактирование модели двойника.
  - `DELETE /api/twins/<id>` — удаление цифрового двойника.

---

### 6. Управление рабочими пространствами (`config_manager/workspace_manager.py`)

Центральный фасад хранения и переключения рабочих пространств системы:
- **Хранение в БД:** сохраняет метаданные в `scada_workspaces`, а сами конфигурации (устройства, двойники, дашборды) — в нормализованной JSONB-таблице `scada_configs`.
- **Синхронизация рантайма:** при активации пространства атомарно перенастраивает опрашиваемые устройства в `ModbusPoller` и сбрасывает пул TCP-клиентов.
- **Обмен с фронтендом:**
  - `GET /api/workspaces` — перечень рабочих пространств (сводка с количеством устройств и двойников).
  - `GET /api/workspaces/active` — активное рабочее пространство со всей внутренней структурой.
  - `POST /api/workspaces` — создание нового пространства.
  - `PUT /api/workspaces/<id>` — обновление существующего пространства.
  - `POST /api/workspaces/<id>/activate` — активация пространства (переключение источника данных рантайма).
  - `DELETE /api/workspaces/<id>` — удаление рабочего пространства.

---

## База данных

Система использует единую реляционную схему (поддерживаются **SQLite** и **PostgreSQL**):

| Таблица | Назначение |
|---|---|
| `scada_workspaces` | Метаданные рабочих пространств (`workspace_id`, `name`, `description`, `is_active`) |
| `scada_configs` | Конфигурационные документы (`workspace_id`, `kind`, `config_id`, `config: JSON/JSONB`), где `kind IN ('device', 'twin', 'dashboard')` |
| `scada_channel_telemetry_history` | Временные ряды телеметрии (`recorded_at`, `device_id`, `channel_id`, `channel_type`, `raw_value`, `eng_value`, `quality`, `unit`) |

---

## Запуск и конфигурация

### 1. Установка зависимостей
```bash
pip install -r MiniScadaBack/requirements.txt
```

### 2. Запуск бэкенда
```bash
python3 -m MiniScadaBack.app
```
Сервер запускается по адресу `http://0.0.0.0:5001`.

### 3. Переменные окружения
| Переменная | По умолчанию | Назначение |
|---|---|---|
| `SCADA_DB_PATH` | `Common/scada.db` | Путь к SQLite БД (или URI подключения к PostgreSQL) |
| `SCADA_POLL_INTERVAL_SECONDS` | `5.0` | Интервал цикла опроса устройств Modbus |
| `SCADA_SERVER_PORT` | `5001` | Порт HTTP-сервера Flask |
| `SCADA_SERVER_HOST` | `0.0.0.0` | Хост привязки веб-сервера |

### 4. Запуск тестов
```bash
python3 -m unittest discover -s MiniScadaBack/tests -p "test_*.py"
```
Автоматический тестовый набор (52 теста) проверяет валидацию моделей, изоляцию шины `EventBus`, цикл опроса `ModbusPoller`, сохранение в БД, REST API маршруты и SSE-поток.
