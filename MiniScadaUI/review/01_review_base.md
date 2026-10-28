# Code Review: `MiniScadaUI/src/components`

> **Фокус ревью:** чистота кода, модульность, разделение ответственности (SoC) и расширяемость архитектуры перед разработкой новых разделов (вкладки «Мониторинг», пользовательских дашбордов, профилей и управления каналами). Вопросы микрооптимизаций производительности намеренно опущены.

---

## 1. Архитектура и модульность (Высокий приоритет)

### 1.1. Жесткая привязка индикаторов каналов к `DeviceCard` и `useTelemetryStore`
**Файлы:**
- `src/components/DeviceCard/DigitalChannelIndicator.jsx`
- `src/components/DeviceCard/AnalogChannelIndicator.jsx`
- `src/components/DeviceCard/DeviceCard.module.css`

**Проблема:**
1. **Расположение и стили:** Индикаторы `DigitalChannelIndicator` и `AnalogChannelIndicator` лежат внутри папки `DeviceCard` и импортируют стили напрямую из `DeviceCard.module.css`. При создании других представлений (например, карточек групп мониторинга `MonitoringGroupCard` или таблиц/виджетов) переиспользовать эти индикаторы без затягивания зависимостей `DeviceCard` не получится.
2. **Жесткая привязка к формату `IChannelConfig`:** Оба компонента ожидают полный объект статической конфигурации `channel` (`channel.channel_id`, `channel.physical_range.unit`, `channel.simulation.initial_value`). На кастомных дашбордах (вкладка «Мониторинг») канал может передаваться через облегченную ссылку (`IMonitoringChannelRef`: `channel_id`, пользовательский `alias` вместо `channel_id`, переопределенный `unit`).
3. **Смешение слоя данных и отображения (Smart vs Presentational):** Индикаторы сами ходят в глобальный стор `useTelemetryStore`, сами вычисляют fallback на `simulation.initial_value` и сами форматируют строки.

**Рекомендация:**
- Вынести индикаторы каналов в отдельный независимый модуль (например, `src/components/ChannelIndicators/` или `src/components/ui/ChannelIndicator/`) со своими собственными CSS-модулями.
- Разделить ответственность или расширить контракт пропсов: позволить передавать явно `label` (по умолчанию `channel.channel_id`, но с возможностью переопределить через `alias`) и `unit` (с приоритетом явно переданного пропса над конфигурацией).
- Вынести логику разрешения значения канала (приоритет: `telemetry.engineering_value` -> `telemetry.value` -> `simulation.initial_value` -> `'—'`) и статуса качества (`GOOD` / `COMM_FAILURE` / `DISCONNECTED`) в отдельный хук или чистую функцию-селектор (например, `useChannelDisplayData(channelId, config)`). Сейчас эта логика дублируется между `AnalogChannelIndicator` и `DigitalChannelIndicator`.

---

### 1.2. Нарушение принципа единственной ответственности (SRP) в `DeviceCard`
**Файл:** `src/components/DeviceCard/DeviceCard.jsx` (строки 32–68)

**Проблема:**
Прямо в теле компонента `DeviceCard` находится императивный блок `try...catch` на 35 строк, который занимается нормализацией двух разных схем данных подключения: плоского DTO от бэкенда (`device.tcp` / `device.rtu`) и вложенной схемы `Common/config.schema.json` (`device.connection.tcp` / `device.connection.rtu`).
- Компонент отображения не должен знать о расхождениях форматов API и локальных JSON-схем.
- При появлении новых мест, где нужно вывести адрес или протокол устройства (например, в модальном окне выбора каналов или в списке устройств), этот код придется копировать.

**Рекомендация:**
- Вынести нормализацию/парсинг параметров подключения в чистую утилиту или адаптер (например, `src/utils/deviceAdapter.js` -> `extractConnectionInfo(device, runtimeEndpoint)`).
- В идеале нормализовать данные один раз на границе получения данных от API / моков, чтобы внутри UI-компонентов всегда использовался единый интерфейс `IDeviceConfig`.

---

### 1.3. Отсутствие задела под интерактивность дискретных выходов (`DO`)
**Файлы:**
- `src/components/DeviceCard/DeviceCard.jsx` (строки 124–145)
- `src/components/DeviceCard/DigitalChannelIndicator.jsx`

**Проблема:**
В `DeviceCard` группы каналов `DI` и `DO` рендерятся абсолютно одинаково через `<DigitalChannelIndicator />`. Однако по предметной области SCADA (и наличию `IWriteChannelCommand` в `src/types/telemetry.ts`) каналы `DO` (Coils) предполагают возможность управления (записи состояния оператором), тогда как `DI` — только чтение.

**Рекомендация:**
- Заложить в `DigitalChannelIndicator` опциональные пропсы для интерактивного режима (`interactive` / `onToggle` / `disabled`), либо предусмотреть обёртку для `DO`-каналов, чтобы при добавлении команд управления не пришлось переписывать разметку `DeviceCard`.

---

## 2. Расширяемость навигации и каркаса (`Layout` и `NavBar`)

### 2.1. Хардкод вкладок и отсутствие слотов расширения в `NavBar`
**Файлы:**
- `src/components/NavBar/NavBar.jsx`
- `src/components/Layout/Layout.jsx`

**Проблема:**
1. Массив вкладок `tabs` захардкожен внутри тела `NavBar`. При добавлении новых разделов (например, «Аварии/Журнал», «Настройки», «Профили») придется модифицировать сам компонент `NavBar`.
2. В `NavBar` нет слота (`children` или `actions` / `toolbar`) для размещения дополнительных элементов управления в шапке (например, селектора активного профиля мониторинга или кнопки выхода пользователя после авторизации).
3. `Layout` транзитивно пробрасывает `activeTab`, `onTabChange`, `systemStatus` напрямую в `NavBar` (prop drilling). Если `NavBar` потребует новых пропсов, придется менять и сигнатуру `Layout`.

**Рекомендация:**
- Вынести конфигурацию вкладок в константу уровня приложения или передавать `tabs` пропсом со значением по умолчанию.
- Добавить в `NavBar` (и/или `Layout`) проп для рендера дополнительных действий в правой части шапки (например, `headerActions?: ReactNode`).
- Выделить индикатор статуса сети (`statusIndicator` в `NavBar.jsx`, строки 68–77) в отдельный компактный подкомпонент `ConnectionStatusBadge`, чтобы `NavBar` отвечал только за навигацию и компоновку шапки.

---

## 3. Чистота кода и консистентность

### 3.1. Игнорирование готовых селекторов хранилища (`useTelemetryStore`)
**Файлы:**
- `src/components/DeviceCard/AnalogChannelIndicator.jsx` (строка 18)
- `src/components/DeviceCard/DigitalChannelIndicator.jsx` (строка 18)
- `src/components/DeviceCard/DeviceCard.jsx` (строки 22–23)

**Проблема:**
В `src/store/useTelemetryStore.js` уже экспортированы специализированные хуки-селекторы `useChannelTelemetry(channelId)` и `useDeviceState(deviceId)`. Однако компоненты в `src/components/` их не используют, а пишут инлайн-селекторы `useTelemetryStore((state) => state.channels[channelId])`. Если структура стора изменится, придется править все компоненты вместо одного селектора в файле стора.

**Рекомендация:**
- Использовать экспортированные селекторы `useChannelTelemetry` и `useDeviceState` во всех компонентах.
- Добавить в стор селектор `useIsConnected()` или общий хук статуса устройства `useIsDeviceOnline(deviceId)`, так как логика `const isOnline = isConnected && Boolean(device?.is_online)` сейчас дублируется в `DeviceCard.jsx` (строка 30) и `DeviceOverview.jsx` (строка 30).

---

### 3.2. Дублирование бизнес-правил в `DeviceOverview`
**Файл:** `src/components/DeviceOverview/DeviceOverview.jsx` (строки 24–37)

**Проблема:**
Компонент `DeviceOverview` вручную обходит массив `safeDevices` через `forEach`, достает рантайм-словарь `devicesRuntime` из стора и вычисляет `onlineDevicesCount` и `totalChannels`.
- Правило «устройство онлайн, если `isConnected && devicesRuntime[id]?.is_online`» продублировано из `DeviceCard`.
- Подсчет сводной статистики смешан с кодом рендеринга страницы.

**Рекомендация:**
- Вынести подсчет агрегированной статистики по устройствам в чистую функцию или кастомный хук (например, `useDevicesSummary(devices)`).

---

### 3.3. Компонент `Login` изолирован от архитектуры приложения и содержит учебные комментарии
**Файлы:**
- `src/components/Login/Login.jsx`
- `src/components/Login/Login.module.css`

**Проблема:**
1. **Шум в комментариях:** В `Login.jsx` присутствуют многострочные обучающие комментарии (`Best practice 1: preventDefault()`, `Best practice 2: Тег <form> вместо обычного <div>` и т.д.), которые сильно отличаются по стилю от лаконичных JSDoc-комментариев в остальных компонентах и затрудняют чтение кода.
2. **Статические `id` элементов формы:** Поля ввода используют захардкоженные `id="login-input"` и `id="password-input"`. В React 18/19 для связки `<label>` и `<input>` чище использовать хук `useId()`.
3. **Несогласованность дизайн-токенов в CSS:** В `Login.module.css` используются фолбэки цветов (`#374151`, `#d1d5db`), отличающиеся от палитры в остальных модулях (`#6b6375`, `#e5e4e7`), а для состояния ошибки (`.error`) цвета захардкожены без CSS-переменных, что ухудшит читаемость в темной теме (`prefers-color-scheme: dark` в `index.css`).

**Рекомендация:**
- Заменить обучающие комментарии внутри JSX на стандартный JSDoc-заголовок компонента с описанием пропсов (`onSubmit`, `isLoading`, `error`).
- Использовать `useId()` для генерации `id` полей формы.

---

### 3.4. Работа с CSS-модулями и темами оформления
**Файлы:**
- `src/components/DeviceCard/DeviceCard.module.css`
- `src/components/NavBar/NavBar.module.css`
- `src/components/Login/Login.module.css`

**Проблема:**
1. **Хардкод семантических цветов:** Цвета статусов (зеленый `#22c55e` / `#dcfce7`, красный `#ef4444` / `#fee2e2`, серый `#94a3b8`) захардкожены прямо в CSS-модулях каждого компонента (`NavBar`, `DeviceCard`, `Login`). При включении темной темы (которая объявлена в `src/index.css`) светлые бейджи `.statusOnline` (`background: #dcfce7`) и `.statusOffline` (`background: #fee2e2`) будут выглядеть контрастными светлыми пятнами, а при добавлении новых компонентов цвета придется копировать.
2. **Ручная склейка классов:** Конструкции вида ``className={`${styles.tabBtn} ${isActive ? styles.tabBtnActive : ''}`}`` при усложнении состояний (active, disabled, warning, error) быстро теряют читаемость.

**Рекомендация:**
- Вынести семантические переменные статусов (`--status-online`, `--status-online-bg`, `--status-offline`, `--status-offline-bg`, `--status-warning`) в `:root` (`src/index.css`) с поддержкой темной темы.
- Использовать микро-утилиту `clsx` / `classnames` (или написать 3-строчный хелпер `cn(...classes)`) для чистой композиции CSS-классов.

---

### 3.5. Несоответствие расширений файлов и типизации
**Проблема:**
В проекте создана отличная система TypeScript-интерфейсов в `src/types/` (`config.ts`, `telemetry.ts`, `monitoring.ts`), однако все компоненты в `src/components/` написаны в `.jsx` файлах и используют JSDoc `@param {import('../../types').IDeviceConfig}`. При этом в `Login.jsx` JSDoc-аннотации типов отсутствуют вовсе, а в `DeviceCard.jsx` и индикаторах обращения к полям, которых нет в строгом интерфейсе `IChannelTelemetry` (например, `telemetry.value` вместо `telemetry.raw_value` / `telemetry.engineering_value`), не подсвечиваются компилятором.

**Рекомендация:**
- Перед масштабированием кодовой базы определиться со стандартом: либо перевести компоненты на `.tsx` для прямой проверки типов из `src/types/`, либо зафиксировать обязательный JSDoc + `// @ts-check` во всех `.jsx` компонентах и синхронизировать типы в `src/types/telemetry.ts` с фактической структурой объектов в `useTelemetryStore`.

---

## 4. Итоговый чек-лист рефакторинга перед следующим этапом

1. **Выделить общие UI-примитивы каналов:** перенести `AnalogChannelIndicator` и `DigitalChannelIndicator` из `DeviceCard/` в самостоятельный модуль, отвязав их от жесткой структуры `DeviceCard` и позволив передавать кастомные `label` (`alias`) и `unit`.
2. **Убрать бизнес-логику и парсинг из JSX:** вынести парсинг конфигурации подключения из `DeviceCard` в утилиту-адаптер, а вычисление статуса и отображаемого значения канала — в единый хук/селектор.
3. **Централизовать работу со стором:** использовать готовые селекторы из `useTelemetryStore` вместо дублирования инлайн-колбэков и проверок `isConnected && device.is_online`.
4. **Подготовить `NavBar` и `Layout` к расширению:** добавить поддержку слота для элементов управления в шапке (например, выбор профиля мониторинга) и отвязать список вкладок от реализации `NavBar`.
5. **Унифицировать дизайн-токены статусов:** вынести цвета состояний (`online`, `offline`, `error`) в глобальные CSS-переменные в `index.css`.
