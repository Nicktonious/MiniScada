# Архитектура компонентов MiniScadaUI

Ниже представлена иерархия React-компонентов фронтенда **MiniScadaUI** с глубиной вложенности от корневого `App` до **4-го уровня включительно**, а также связи со слоем состояния (**Zustand** и **React Context**).

## 1. Общая схема иерархии компонентов (уровни 0–4)

```mermaid
flowchart TD
    %% Уровень 0
    App["0. App"]

    %% Уровень 1
    Layout["1. Layout"]
    DeviceOverview["1. DeviceOverview (DevicesViewProvider)"]
    ChannelsOverview["1. ChannelsOverview"]
    DigitalTwinsOverview["1. DigitalTwinsOverview"]

    App --> Layout
    Layout --> DeviceOverview
    Layout --> ChannelsOverview
    Layout --> DigitalTwinsOverview

    %% Уровень 2: Layout
    NavBar["2. NavBar"]
    Layout --> NavBar

    %% Уровень 3: NavBar
    ConnectionStatusBadge["3. ConnectionStatusBadge"]
    NavBar --> ConnectionStatusBadge

    %% Уровень 2: DeviceOverview
    DO_Header["2. PageHeader (ui)"]
    DeviceConfigPanel["2. DeviceConfigPanel"]
    DeviceTable["2. DeviceTable"]
    DeviceModal["2. DeviceModal"]
    DO_Empty["2. EmptyState (ui)"]

    DeviceOverview --> DO_Header
    DeviceOverview --> DeviceConfigPanel
    DeviceOverview --> DeviceTable
    DeviceOverview --> DO_Empty
    DeviceOverview --> DeviceModal

    %% Уровень 3: Ветка DeviceOverview
    DCP_Upload["3. JsonFileUploadButton (ui)"]
    DCP_Alert["3. AlertBanner (ui)"]
    ConfigBatchList["3. ConfigBatchList"]
    DT_TableCard["3. TableCard (ui)"]
    DeviceTableRow["3. DeviceTableRow"]
    DM_Dialog["3. ModalDialog (ui)"]
    DeviceCard["3. DeviceCard"]

    DeviceConfigPanel --> DCP_Upload
    DeviceConfigPanel --> DCP_Alert
    DeviceConfigPanel --> ConfigBatchList

    DeviceTable --> DT_TableCard
    DT_TableCard --> DeviceTableRow

    DeviceModal --> DM_Dialog
    DM_Dialog --> DeviceCard

    %% Уровень 4: Ветка DeviceOverview
    CBL_Badge["4. StatusBadge (ui)"]
    CBL_Btn["4. Button (ui)"]
    DTR_Status["4. DeviceStatusBadge"]
    DTR_Kebab["4. KebabMenu (ui)"]
    DC_Status["4. DeviceStatusBadge"]
    DeviceChannelsList["4. DeviceChannelsList"]
    DeviceChannelEditor["4. DeviceChannelEditor"]

    ConfigBatchList --> CBL_Badge
    ConfigBatchList --> CBL_Btn

    DeviceTableRow --> DTR_Status
    DeviceTableRow --> DTR_Kebab

    DeviceCard --> DC_Status
    DeviceCard --> DeviceChannelsList
    DeviceCard --> DeviceChannelEditor

    %% Уровень 2: ChannelsOverview
    CO_Header["2. PageHeader (ui)"]
    CO_Field["2. FormField (ui)"]
    CO_TableCard["2. TableCard (ui)"]
    CO_Empty["2. EmptyState (ui)"]

    ChannelsOverview --> CO_Header
    ChannelsOverview --> CO_Field
    ChannelsOverview --> CO_TableCard
    ChannelsOverview --> CO_Empty

    %% Уровень 3: ChannelsOverview
    ChannelTableRow["3. ChannelTableRow"]
    CO_TableCard --> ChannelTableRow

    %% Уровень 4: ChannelsOverview
    CTR_Type["4. ChannelTypeBadge (ui)"]
    CTR_Analog["4. AnalogValueCell"]
    CTR_Digital["4. DigitalValueCell"]
    CTR_Status["4. StatusBadge (ui)"]

    ChannelTableRow --> CTR_Type
    ChannelTableRow --> CTR_Analog
    ChannelTableRow --> CTR_Digital
    ChannelTableRow --> CTR_Status

    %% Уровень 2: DigitalTwinsOverview
    DTO_Header["2. PageHeader (ui)"]
    TwinConfigPanel["2. TwinConfigPanel"]
    TwinTable["2. TwinTable"]
    TwinModal["2. TwinModal"]
    DTO_Empty["2. EmptyState (ui)"]

    DigitalTwinsOverview --> DTO_Header
    DigitalTwinsOverview --> TwinConfigPanel
    DigitalTwinsOverview --> TwinTable
    DigitalTwinsOverview --> DTO_Empty
    DigitalTwinsOverview --> TwinModal

    %% Уровень 3: DigitalTwinsOverview
    TCP_Upload["3. JsonFileUploadButton (ui)"]
    TCP_Alert["3. AlertBanner (ui)"]
    TT_TableCard["3. TableCard (ui)"]
    TwinRow["3. TwinRow"]
    TM_Dialog["3. ModalDialog (ui)"]
    TwinCard["3. TwinCard"]
    TwinEditor["3. TwinEditor"]

    TwinConfigPanel --> TCP_Upload
    TwinConfigPanel --> TCP_Alert

    TwinTable --> TT_TableCard
    TT_TableCard --> TwinRow

    TwinModal --> TM_Dialog
    TM_Dialog --> TwinCard
    TM_Dialog --> TwinEditor

    %% Уровень 4: DigitalTwinsOverview
    TR_Status["4. StatusBadge (ui)"]
    TR_Kebab["4. KebabMenu (ui)"]
    TC_Row["4. TwinLiveChannelRow"]
    TC_Btn["4. Button (ui)"]
    TE_Field["4. FormField (ui)"]
    TE_KV["4. KeyValueListEditor (ui)"]
    TE_Alert["4. AlertBanner (ui)"]

    TwinRow --> TR_Status
    TwinRow --> TR_Kebab

    TwinCard --> TC_Row
    TwinCard --> TC_Btn

    TwinEditor --> TE_Field
    TwinEditor --> TE_KV
    TwinEditor --> TE_Alert
```

---

## 2. Таблица распределения компонентов по уровням вложенности

| Уровень | Компоненты | Назначение |
| :--- | :--- | :--- |
| **0 (Root)** | `App` | Инициализация фонового SSE-сервиса телеметрии, первичный запрос конфигураций устройств в `useDeviceConfigStore` и переключение активной вкладки. |
| **1 (Shell & Pages)** | `Layout`, `DeviceOverview`, `ChannelsOverview`, `DigitalTwinsOverview` | Каркас приложения и корневые контейнеры разделов («Устройства», «Каналы», «Цифровые двойники»). |
| **2 (Page Sections)** | `NavBar`, `PageHeader`, `DeviceConfigPanel`, `DeviceTable`, `DeviceModal`, `TwinConfigPanel`, `TwinTable`, `TwinModal`, `TableCard`, `FormField`, `EmptyState` | Крупные функциональные блоки страницы: навигация, панели импорта/конфигураций, обертки таблиц и модальных окон. |
| **3 (Domain Rows & Cards)** | `ConnectionStatusBadge`, `ConfigBatchList`, `DeviceTableRow`, `ModalDialog`, `DeviceCard`, `ChannelTableRow`, `TwinRow`, `TwinCard`, `TwinEditor`, `JsonFileUploadButton`, `AlertBanner` | Строки таблиц с атомарными подписками на стор, карточки просмотра и формы редактирования внутри модальных окон. |
| **4 (Leaf Widgets & Micro-UI)** | `DeviceStatusBadge`, `DeviceChannelsList`, `DeviceChannelEditor`, `TwinLiveChannelRow`, `AnalogValueCell`, `DigitalValueCell`, `StatusBadge`, `ChannelTypeBadge`, `KebabMenu`, `KeyValueListEditor`, `Button`, `FormField` | Листовые списки каналов, редакторы каналов и атомарные UI-примитивы из `src/components/ui/`. |

---

## 3. Стилизация и дизайн-система (CSS Tokens & Themes)

В проекте используется модульная архитектура стилей: **CSS Modules** (`*.module.css`) для изоляции стилей компонентов и единый слой **дизайн-токенов** (CSS Custom Properties) в `src/index.css`.

Все стили, цвета, тени и скругления централизованы в константах и автоматически адаптируются под **светлую** (`light`) и **темную** (`dark`) темы.

### 3.1. Переключение тем
- Управление темой реализовано через хук `src/hooks/useTheme.ts` и переключатель в шапке `NavBar` («Сменить тему»).
- Тема выставляется через атрибут `data-theme="light"` / `data-theme="dark"` на корневом элементе `<html>`, а также синхронизируется с системными настройками ОС через `@media (prefers-color-scheme: dark)`.

### 3.2. Матрица дизайн-токенов (`src/index.css`)

#### 1. Поверхности и фоны (Surfaces & Backgrounds)
| Токен | Назначение | Светлая тема | Темная тема |
|---|---|---|---|
| `--bg` / `--bg-surface` | Фон карточек, модальных окон, таблиц | `#ffffff` | `#14161f` |
| `--bg-subtle` | Шапки таблиц, ховер строк, фон тегов | `#f8fafc` | `#1c1f2b` |
| `--bg-muted` | Неактивные элементы, разделители | `#f1f5f9` | `#282c3d` |
| `--bg-overlay` | Полупрозрачный бэкдроп модальных окон | `rgba(15, 23, 42, 0.55)` | `rgba(0, 0, 0, 0.75)` |

#### 2. Текст (Typography Colors)
| Токен | Назначение | Светлая тема | Темная тема |
|---|---|---|---|
| `--text-h` | Главные заголовки, ключевые числовые значения | `#0f172a` | `#f8fafc` |
| `--text` | Основной текст интерфейса, описания | `#475569` | `#cbd5e1` |
| `--text-muted` | Вторичные подписи, ID, единицы измерения | `#64748b` | `#828ba4` |
| `--text-on-accent` | Контрастный белый текст на акцентных кнопках | `#ffffff` | `#ffffff` |

#### 3. Акцент бренда SCADA
| Токен | Назначение | Светлая тема | Темная тема |
|---|---|---|---|
| `--accent` | Основной акцентный цвет (кнопки, активные табы) | `#9333ea` (Purple) | `#c084fc` (Light Purple) |
| `--accent-bg` | Полупрозрачная подложка активных элементов | `rgba(147, 51, 234, 0.08)`| `rgba(192, 132, 252, 0.12)`|
| `--accent-border` | Граница активных элементов и ховеров | `rgba(147, 51, 234, 0.35)`| `rgba(192, 132, 252, 0.4)` |

#### 4. Семантические статусы SCADA
Каждый статус снабжен палитрой: основной цвет, цвет текста, цвет фона, цвет границы и неоновое свечение (для онлайн/оффлайн):
- **Online / Success (`--status-online-*`):** Зеленый индикатор нормальной связи и исправности.
- **Offline / Danger (`--status-offline-*`):** Красный индикатор обрыва связи, аварий и ошибок.
- **Warning / Alert (`--status-warning-*`):** Янтарный индикатор предупреждений и каналов типа `DO`.
- **Info / Blue (`--status-info-*`):** Синий индикатор информационных сообщений и каналов типа `DI`.
- **Neutral / Disabled (`--status-neutral-*`):** Серый индикатор отключенных/скрытых объектов.

#### 5. Унифицированные скругления (Border Radius)
В кодовой базе строго зафиксирована шкала из 4 значений:
- `--radius-sm: 6px` — компактные инпуты (`sizeSm`), бейджи типов каналов, пункты меню.
- `--radius-md: 8px` — стандартные кнопки, основные инпуты (`sizeMd`), селекты, вкладки.
- `--radius-lg: 12px` — карточки реестров, виджеты дашборда, выпадающие окна (Popover), модалки.
- `--radius-full: 9999px` — овальные бейджи статусов, круглые пульсирующие точки телеметрии.

#### 6. Тени и кольца фокуса (Elevation & Focus)
- `--shadow-sm` — легкая тень покоя для карточек и контейнеров таблиц.
- `--shadow-md` — тень при наведении (`hover`) и для выпадающих меню/поповеров.
- `--shadow-lg` — глубокая тень для модальных окон `ModalDialog`.
- `--focus-ring` — кольцо фокуса доступности `0 0 0 3px rgba(accent, 0.2)`.
- `--focus-ring-error` — кольцо фокуса при валидационной ошибке ввода.

---

### 3.3. Памятка по ручной работе над UI

При создании новых компонентов или стилизации существующих:
1. **Никаких сырых HEX/RGB-значений в модулях:** Вместо `#16a34a` или `#ffffff` используйте `var(--status-online)` или `var(--bg)`.
2. **Используйте семантические токены скруглений:** `border-radius: var(--radius-md);` вместо `8px` или `7px`.
3. **Используйте токены теней:** `box-shadow: var(--shadow-sm);` вместо кастомных `rgba(...)`.
4. **Проверка темной темы:** Чтобы убедиться, что контрастность соблюдена, нажмите кнопку «Сменить тему» в `NavBar` — все фоны, тексты и бейджи переключатся автоматически.

