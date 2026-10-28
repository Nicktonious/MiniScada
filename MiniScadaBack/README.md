# MiniScada Backend (Этап 1)

Серверная часть прототипа SCADA-системы на Python и Flask. Модуль обеспечивает регулярный сбор данных с устройств Modbus TCP по конфигурации, масштабирование сырых значений аналоговых датчиков ($y = kx + b$) и трансляцию телеметрии в реальном времени в веб-интерфейс (React) через Server-Sent Events (SSE).

---

## Архитектура и принципы SOLID

Архитектура построена на принципах слабой связности (**Loose Coupling**) и строгом соблюдении принципов **SOLID**:

```mermaid
flowchart TD
    subgraph Config ["Конфигурация"]
        CM["ConfigManager"]
        CFG[("JSON-конфигурации\nCommon/devices/")]
        CFG --> CM
    end

    subgraph Hardware ["Сетевой опрос (Modbus TCP)"]
        MP["ModbusPoller\n(Фоновый поток, цикл 5.0 с)"]
        CALC["Calculator\n(y = kx + b, IEEE 754)"]
        CP["ModbusClientManager\n(Пул TCP-клиентов pymodbus)"]
        MP --> CALC
        MP --> CP
    end

    subgraph Observer ["Связующий слой (Паттерн Observer)"]
        EB[("EventBus\n(blinker signal)")]
    end

    subgraph WebServer ["Веб-сервер Flask"]
        APP["Flask Application"]
        SSE["SSE Controller\n(GET /api/events)"]
        REST["REST API\n(/api/health, /api/devices, /api/latest)"]
        APP --> SSE
        APP --> REST
    end

    subgraph Client ["Frontend"]
        REACT["React UI\n(EventSource)"]
    end

    CM -->|Список DeviceDTO| MP
    CM -->|Справочник устройств| REST
    MP -->|publish_telemetry| EB
    EB -->|subscribe_telemetry| SSE
    SSE -->|text/event-stream| REACT
```

### Принципы реализации:
1. **Single Responsibility (SRP):**
   - `ConfigManager` отвечает исключительно за загрузку, валидацию Pydantic и фильтрацию Modbus TCP устройств.
   - `ModbusPoller` отвечает исключительно за сетевой такт опроса с фиксированным периодом в 5 секунд.
   - `EventBus` инкапсулирует механизм уведомлений Observer.
   - `sse_event_stream` отвечает за форматирование протокола SSE, изоляцию очередей и освобождение ресурсов при отключении.
2. **Open/Closed (OCP) & Inversion of Control (IoC):**
   - Зависимости (`EventBus`, `ConfigManager`, `ModbusPoller`) передаются в контроллеры и приложение через фабрику `create_app()`, что позволяет легко заменять реализации в тестах без изменения кода модулей.
3. **Dependency Inversion (DIP):**
   - Сетевой опрос (`ModbusPoller`) и HTTP-маршруты (`Flask`) изолированы друг от друга и общаются **исключительно** через шину событий `EventBus`. Прямые ссылки между ними запрещены.

---

## Структура проекта

```text
MiniScadaBack/
├── config.py                 # Настройки приложения (порты, пути, интервал опроса)
├── requirements.txt          # Зависимости: Flask, pymodbus, pydantic, blinker
├── app.py                    # Фабрика приложения create_app() и CLI запуск
├── config_manager/           # Компонент управления конфигурацией
│   ├── models.py             # DTO (Pydantic): DeviceDTO, ChannelDTO, AICoefficientsDTO...
│   └── loader.py             # ConfigManager: парсер, валидатор и фильтр TCP
├── events/                   # Шина событий (Observer)
│   └── bus.py                # EventBus на базе blinker с потокобезопасной изоляцией
├── poller/                   # Фоновый процесс сетевого опроса Modbus TCP
│   ├── calculator.py         # Вычисление y = kx + b и декодирование float32 IEEE 754
│   ├── client_manager.py     # Пул соединений ModbusTcpClient к сокетам host:port
│   └── poller.py             # ModbusPoller: бесконечный цикл 5.0 с и публикация в шину
├── api/                      # REST и SSE контроллеры
│   ├── sse.py                # Генератор Server-Sent Events с очередью и keep-alive
│   └── routes.py             # Маршруты /api/events, /api/health, /api/devices, /api/latest
└── tests/                    # Комплекс автоматических тестов
    ├── test_config_manager.py
    ├── test_event_bus.py
    ├── test_poller.py
    ├── test_sse_api.py
    └── test_integration_live.py  # Сквозной E2E-тест с живым эмулятором ModbusSlaveEmu
```

---

## Спецификация API

### 1. `GET /api/events` (Поток телеметрии SSE)
- **MIME-тип:** `text/event-stream`
- **Заголовки:**
  - `Cache-Control: no-cache, no-transform`
  - `Connection: keep-alive`
  - `X-Accel-Buffering: no`
  - `Access-Control-Allow-Origin: *`
- **Формат сообщений:**
  ```http
  data: {"timestamp":"2026-10-16T12:00:00Z","poll_interval_s":5.0,"devices":{"io_module_combo_01":{...}}}
  ```
- **Heartbeat:** каждые 15 секунд при отсутствии событий отправляется комментарий `: keep-alive\n\n`.
- **Очистка ресурсов:** при дисконнекте клиента (закрытие вкладки браузера) перехватывается `GeneratorExit` и слушатель автоматически отписывается от шины событий.

### 2. `GET /api/latest`
Возвращает последний сформированный срез телеметрии в формате JSON:
```json
{
  "timestamp": "2026-10-16T12:00:00+00:00",
  "poll_interval_s": 5.0,
  "devices": {
    "io_module_combo_01": {
      "device_id": "io_module_combo_01",
      "name": "Комбинированный модуль ввода-вывода МВ-01",
      "slave_id": 1,
      "endpoint": "127.0.0.1:5020",
      "status": "ONLINE",
      "channels": {
        "di_pump_run_status": {
          "channel_id": "di_pump_run_status",
          "name": "Состояние работы насоса",
          "type": "DI",
          "raw_value": 1,
          "value": true,
          "quality": "GOOD",
          "timestamp": "2026-10-16T12:00:00+00:00"
        },
        "ai_pipe_pressure": {
          "channel_id": "ai_pipe_pressure",
          "name": "Давление в напорной магистрали",
          "type": "AI",
          "raw_value": 2400,
          "value": 8.0,
          "unit": "bar",
          "k": 0.005,
          "b": -4.0,
          "quality": "GOOD",
          "timestamp": "2026-10-16T12:00:00+00:00"
        }
      }
    }
  }
}
```

### 3. `GET /api/devices`
Возвращает перечень сконфигурированных Modbus TCP устройств и их каналов.

### 4. `GET /api/health`
Возвращает статус работоспособности сервиса, количество опрашиваемых устройств и метку времени последнего среза.

---

## Запуск и использование

### 1. Установка зависимостей
```bash
pip install -r MiniScadaBack/requirements.txt
```

### 2. Запуск бэкенда
```bash
python3 -m MiniScadaBack.app
```
Сервер запустится на `http://0.0.0.0:5001`.

### 3. Переменные окружения
- `SCADA_CONFIG_PATH`: Путь к каталогу или файлу конфигурации (по умолчанию `Common/devices`).
- `SCADA_POLL_INTERVAL_SECONDS`: Интервал опроса устройств в секундах (по умолчанию `5.0`).
- `SCADA_SERVER_PORT`: Порт веб-сервера (по умолчанию `5001`).
- `SCADA_SERVER_HOST`: Хост привязки (по умолчанию `0.0.0.0`).

### 4. Запуск тестов
```bash
python3 -m unittest discover -s MiniScadaBack/tests -p "test_*.py"
```
Все 26 модульных и интеграционных тестов проверяют:
- Валидацию схем конфигурации и фильтрацию TCP.
- Корректность и потокобезопасность шины `EventBus`.
- Фоновый цикл опроса 5.0 с, расчет формулы $y = kx + b$, чтение IEEE 754 и обработку аварий связи.
- Работу контроллеров Flask, генератора SSE и очистку памяти при дисконнекте.
- Сквозной сбор телеметрии с реального эмулятора Modbus TCP `ModbusSlaveEmu`.
