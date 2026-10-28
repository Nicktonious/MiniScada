import { memo, useMemo, useState } from 'react';
import {
    useAnalogChannelDisplayData,
    useDigitalChannelDisplayData,
} from '../../hooks/useChannelDisplayData';
import {
    isDeviceOnlineState,
    useIsConnected,
    useTelemetryStore,
} from '../../store/useTelemetryStore';
import { useDevices } from '../../store/useDeviceConfigStore';
import type { ChannelType, IChannel } from '../../types';
import { cn } from '../../utils/cn';
import { isDeviceConfigEnabled, type IDeviceConfigCompat } from '../../utils/deviceAdapter';
import styles from './ChannelsOverview.module.css';

export interface IChannelsOverviewProps {
    /** Список конфигураций источников Modbus и их каналов */
    readonly devices?: readonly IDeviceConfigCompat[];
}

type GroupByMode = 'none' | 'source' | 'type' | 'status';
type ConfigPowerFilter = 'all' | 'enabled' | 'disabled';
type NetworkOnlineFilter = 'all' | 'online' | 'offline';

interface IFlattenedChannelItem {
    readonly key: string;
    readonly device: IDeviceConfigCompat;
    readonly channel: IChannel;
    readonly isConfigEnabled: boolean;
    readonly isOnline: boolean;
    readonly statusCategoryLabel: string;
}

interface IChannelGroupBucket {
    readonly groupKey: string;
    readonly groupTitle: string;
    readonly items: readonly IFlattenedChannelItem[];
}

/**
 * Ячейка отображения последнего значения аналогового канала (AI).
 */
const AnalogValueCell = memo(function AnalogValueCell({
    channel,
    isConfigEnabled,
}: {
    readonly channel: IChannel;
    readonly isConfigEnabled: boolean;
}) {
    const { valueText, isCommFailure, tooltip } = useAnalogChannelDisplayData({
        channel,
    });

    if (!isConfigEnabled) {
        return (
            <span
                className={styles.valueMuted}
                title="Источник отключен"
            >
                —
            </span>
        );
    }

    return (
        <span
            className={cn(styles.valueMono, isCommFailure && styles.valueMuted)}
            title={tooltip}
        >
            {valueText}
        </span>
    );
});

/**
 * Ячейка отображения последнего значения дискретного канала (DI / DO).
 */
const DigitalValueCell = memo(function DigitalValueCell({
    channel,
    isConfigEnabled,
}: {
    readonly channel: IChannel;
    readonly isConfigEnabled: boolean;
}) {
    const { isOn, isCommFailure, statusLabel, tooltip } = useDigitalChannelDisplayData({
        channel,
    });

    if (!isConfigEnabled) {
        return (
            <span
                className={styles.valueMuted}
                title="Источник отключен"
            >
                —
            </span>
        );
    }

    const dotClass = isCommFailure ? styles.dotError : isOn ? styles.dotOn : styles.dotOff;

    return (
        <span
            className={styles.digitalValueWrap}
            title={tooltip}
        >
            <span
                className={cn(styles.digitalDot, dotClass)}
                aria-hidden="true"
            />
            <span className={cn(styles.valueMono, isCommFailure && styles.valueMuted)}>
                {statusLabel}
            </span>
        </span>
    );
});

/**
 * Строка таблицы канала (только для чтения).
 * Колонки: | Имя | Источник | Тип | Последнее значение | Статус |
 */
const ChannelTableRow = memo(function ChannelTableRow({
    item,
}: {
    readonly item: IFlattenedChannelItem;
}) {
    const { device, channel, isConfigEnabled, isOnline } = item;

    const displayName = channel.alias?.trim() || channel.name || channel.channel_id;
    const hasDistinctId = displayName !== channel.channel_id;
    const address =
        typeof channel.modbus?.address === 'number'
            ? channel.modbus.address
            : typeof channel.address === 'number'
              ? channel.address
              : 0;

    return (
        <tr className={cn(styles.row, !isConfigEnabled && styles.rowDisabled)}>
            {/* 1. Имя канала */}
            <td className={styles.cellName}>
                <div className={styles.nameHeader}>
                    <span className={styles.channelTitle}>{displayName}</span>
                    {channel.hidden && <span className={styles.hiddenBadge}>Скрыт</span>}
                </div>
                {hasDistinctId && <code className={styles.subId}>{channel.channel_id}</code>}
            </td>

            {/* 2. Источник */}
            <td className={styles.cellSource}>
                <span className={styles.sourceName}>{device.name || device.device_id}</span>
                <span className={styles.sourceMeta}>
                    {device.device_id} • Slave #{device.slave_id ?? 1}
                </span>
            </td>

            {/* 3. Тип канала */}
            <td className={styles.cellType}>
                <span
                    className={cn(
                        styles.typeBadge,
                        channel.type === 'AI'
                            ? styles.typeAi
                            : channel.type === 'DO'
                              ? styles.typeDo
                              : styles.typeDi,
                    )}
                >
                    {channel.type}
                </span>
                <span className={styles.addressMeta}>рег. #{address}</span>
            </td>

            {/* 4. Последнее значение */}
            <td className={styles.cellValue}>
                {channel.type === 'AI' ? (
                    <AnalogValueCell
                        channel={channel}
                        isConfigEnabled={isConfigEnabled}
                    />
                ) : (
                    <DigitalValueCell
                        channel={channel}
                        isConfigEnabled={isConfigEnabled}
                    />
                )}
            </td>

            {/* 5. Статус (Вкл/Выкл + Online/Offline) */}
            <td className={styles.cellStatus}>
                <div className={styles.statusBadgesWrap}>
                    <span
                        className={cn(
                            styles.powerBadge,
                            isConfigEnabled ? styles.powerEnabled : styles.powerDisabled,
                        )}
                    >
                        {isConfigEnabled ? 'Вкл' : 'Выкл'}
                    </span>

                    <span
                        className={cn(
                            styles.netBadge,
                            !isConfigEnabled
                                ? styles.netDisabled
                                : isOnline
                                  ? styles.netOnline
                                  : styles.netOffline,
                        )}
                    >
                        <span
                            className={styles.netDot}
                            aria-hidden="true"
                        />
                        <span>{isOnline ? 'Online' : 'Offline'}</span>
                    </span>
                </div>
            </td>
        </tr>
    );
});

/**
 * Вкладка «Каналы» (ChannelsOverview).
 * Отображает сводную таблицу всех каналов всех источников (без редактирования)
 * с поддержкой фильтрации и группировки по источникам, типу канала и статусу (Вкл/Выкл + Online/Offline).
 */
function ChannelsOverview({ devices }: IChannelsOverviewProps) {
    const storeDevices = useDevices();
    const [sourceFilter, setSourceFilter] = useState<string>('ALL');
    const [typeFilter, setTypeFilter] = useState<'ALL' | ChannelType>('ALL');
    const [powerFilter, setPowerFilter] = useState<ConfigPowerFilter>('all');
    const [onlineFilter, setOnlineFilter] = useState<NetworkOnlineFilter>('all');
    const [groupBy, setGroupBy] = useState<GroupByMode>('none');
    const [searchQuery, setSearchQuery] = useState<string>('');

    const isConnected = useIsConnected();
    const devicesRuntime = useTelemetryStore((state) => state.devices);
    const channelsRuntime = useTelemetryStore((state) => state.channels);

    const safeDevices: readonly IDeviceConfigCompat[] = useMemo(
        () => (Array.isArray(devices) ? devices : storeDevices),
        [devices, storeDevices],
    );

    // Формируем плоский список всех каналов с вычисленным статусом (Вкл/Выкл + Online/Offline)
    const allChannelItems: readonly IFlattenedChannelItem[] = useMemo(() => {
        const items: IFlattenedChannelItem[] = [];

        for (const dev of safeDevices) {
            if (!dev || !dev.device_id) continue;
            const devEnabled = isDeviceConfigEnabled(dev);
            const devRuntime = devicesRuntime[dev.device_id];
            const devOnline = devEnabled && isDeviceOnlineState(isConnected, devRuntime);

            const channels = Array.isArray(dev.channels) ? dev.channels : [];
            for (const ch of channels) {
                if (!ch || !ch.channel_id) continue;
                const chRuntime = channelsRuntime[ch.channel_id];
                const chCommOk = chRuntime?.quality !== 'COMM_FAILURE';
                const isConfigEnabled = devEnabled && !ch.hidden;
                const isOnline = isConfigEnabled && devOnline && chCommOk;

                const statusCategoryLabel = !isConfigEnabled
                    ? 'Выкл • Offline'
                    : isOnline
                      ? 'Вкл • Online'
                      : 'Вкл • Offline';

                items.push({
                    key: `${dev.device_id}::${ch.channel_id}`,
                    device: dev,
                    channel: ch,
                    isConfigEnabled,
                    isOnline,
                    statusCategoryLabel,
                });
            }
        }

        return items;
    }, [safeDevices, isConnected, devicesRuntime, channelsRuntime]);

    // Фильтрация по источнику, типу, статусу (Вкл/Выкл и Online/Offline) и поисковому запросу
    const filteredItems: readonly IFlattenedChannelItem[] = useMemo(() => {
        const query = searchQuery.trim().toLowerCase();

        return allChannelItems.filter((item) => {
            if (sourceFilter !== 'ALL' && item.device.device_id !== sourceFilter) {
                return false;
            }
            if (typeFilter !== 'ALL' && item.channel.type !== typeFilter) {
                return false;
            }
            if (powerFilter === 'enabled' && !item.isConfigEnabled) {
                return false;
            }
            if (powerFilter === 'disabled' && item.isConfigEnabled) {
                return false;
            }
            if (onlineFilter === 'online' && !item.isOnline) {
                return false;
            }
            if (onlineFilter === 'offline' && item.isOnline) {
                return false;
            }
            if (query) {
                const alias = item.channel.alias?.toLowerCase() || '';
                const name = item.channel.name?.toLowerCase() || '';
                const id = item.channel.channel_id.toLowerCase();
                const devName = (item.device.name || item.device.device_id).toLowerCase();
                if (
                    !alias.includes(query) &&
                    !name.includes(query) &&
                    !id.includes(query) &&
                    !devName.includes(query)
                ) {
                    return false;
                }
            }
            return true;
        });
    }, [allChannelItems, sourceFilter, typeFilter, powerFilter, onlineFilter, searchQuery]);

    // Группировка отфильтрованных каналов
    const groupedBuckets: readonly IChannelGroupBucket[] = useMemo(() => {
        if (groupBy === 'none') {
            return [
                {
                    groupKey: 'all',
                    groupTitle: '',
                    items: filteredItems,
                },
            ];
        }

        const map = new Map<string, { title: string; list: IFlattenedChannelItem[] }>();

        for (const item of filteredItems) {
            let key = '';
            let title = '';

            if (groupBy === 'source') {
                key = item.device.device_id;
                title = `Источник: ${item.device.name || item.device.device_id} (${
                    item.device.device_id
                })`;
            } else if (groupBy === 'type') {
                key = item.channel.type;
                const typeNames: Record<ChannelType, string> = {
                    DI: 'Дискретные входы (DI)',
                    DO: 'Дискретные выходы (DO)',
                    AI: 'Аналоговые входы (AI)',
                };
                title = `Тип: ${typeNames[item.channel.type] || item.channel.type}`;
            } else if (groupBy === 'status') {
                key = item.statusCategoryLabel;
                title = `Статус: ${item.statusCategoryLabel}`;
            }

            const existing = map.get(key);
            if (existing) {
                existing.list.push(item);
            } else {
                map.set(key, { title, list: [item] });
            }
        }

        return Array.from(map.entries()).map(([groupKey, val]) => ({
            groupKey,
            groupTitle: val.title,
            items: val.list,
        }));
    }, [filteredItems, groupBy]);

    const onlineChannelsCount = useMemo(
        () => allChannelItems.filter((i) => i.isOnline).length,
        [allChannelItems],
    );

    const handleResetFilters = () => {
        setSourceFilter('ALL');
        setTypeFilter('ALL');
        setPowerFilter('all');
        setOnlineFilter('all');
        setGroupBy('none');
        setSearchQuery('');
    };

    const hasActiveFilters =
        sourceFilter !== 'ALL' ||
        typeFilter !== 'ALL' ||
        powerFilter !== 'all' ||
        onlineFilter !== 'all' ||
        groupBy !== 'none' ||
        searchQuery.trim() !== '';

    return (
        <div className={styles.container}>
            {/* Шапка вкладки */}
            <header className={styles.header}>
                <div className={styles.titleArea}>
                    <h2 className={styles.title}>Каналы</h2>
                    <p className={styles.subtitle}>
                        Сводный реестр каналов ввода-вывода всех источников с фильтрацией и
                        группировкой
                    </p>
                </div>

                <div className={styles.statsBar}>
                    <div className={styles.statBadge}>
                        <span>Показано:</span>
                        <span className={styles.statValue}>
                            {filteredItems.length} из {allChannelItems.length}
                        </span>
                    </div>
                    <div className={styles.statBadge}>
                        <span>В сети:</span>
                        <span className={styles.statValue}>
                            {onlineChannelsCount}/{allChannelItems.length} онлайн
                        </span>
                    </div>
                </div>
            </header>

            {/* Панель фильтрации и группировки */}
            <section
                className={styles.controlsPanel}
                aria-label="Фильтрация и группировка каналов"
            >
                <div className={styles.filtersGrid}>
                    <label className={styles.controlField}>
                        <span className={styles.controlLabel}>Поиск по имени / ID</span>
                        <input
                            type="search"
                            className={styles.controlInput}
                            placeholder="Найти канал…"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                    </label>

                    <label className={styles.controlField}>
                        <span className={styles.controlLabel}>Источник</span>
                        <select
                            className={styles.controlSelect}
                            value={sourceFilter}
                            onChange={(e) => setSourceFilter(e.target.value)}
                        >
                            <option value="ALL">Все источники ({safeDevices.length})</option>
                            {safeDevices.map((dev) => (
                                <option
                                    key={dev.device_id}
                                    value={dev.device_id}
                                >
                                    {dev.name || dev.device_id} ({dev.device_id})
                                </option>
                            ))}
                        </select>
                    </label>

                    <label className={styles.controlField}>
                        <span className={styles.controlLabel}>Тип канала</span>
                        <select
                            className={styles.controlSelect}
                            value={typeFilter}
                            onChange={(e) => setTypeFilter(e.target.value as 'ALL' | ChannelType)}
                        >
                            <option value="ALL">Все типы (DI / DO / AI)</option>
                            <option value="DI">DI (Дискретный вход)</option>
                            <option value="DO">DO (Дискретный выход)</option>
                            <option value="AI">AI (Аналоговый вход)</option>
                        </select>
                    </label>

                    <label className={styles.controlField}>
                        <span className={styles.controlLabel}>Активность (Вкл / Выкл)</span>
                        <select
                            className={styles.controlSelect}
                            value={powerFilter}
                            onChange={(e) => setPowerFilter(e.target.value as ConfigPowerFilter)}
                        >
                            <option value="all">Все (Вкл и Выкл)</option>
                            <option value="enabled">Только Вкл (Активные)</option>
                            <option value="disabled">Только Выкл (Отключенные / Скрытые)</option>
                        </select>
                    </label>

                    <label className={styles.controlField}>
                        <span className={styles.controlLabel}>Связь (Online / Offline)</span>
                        <select
                            className={styles.controlSelect}
                            value={onlineFilter}
                            onChange={(e) => setOnlineFilter(e.target.value as NetworkOnlineFilter)}
                        >
                            <option value="all">Все (Online и Offline)</option>
                            <option value="online">Только Online</option>
                            <option value="offline">Только Offline</option>
                        </select>
                    </label>

                    <label className={styles.controlField}>
                        <span className={styles.controlLabel}>Группировка</span>
                        <select
                            className={styles.controlSelect}
                            value={groupBy}
                            onChange={(e) => setGroupBy(e.target.value as GroupByMode)}
                        >
                            <option value="none">Без группировки</option>
                            <option value="source">По источникам</option>
                            <option value="type">По типу канала</option>
                            <option value="status">По статусу</option>
                        </select>
                    </label>
                </div>

                {hasActiveFilters && (
                    <div className={styles.controlsFooter}>
                        <button
                            type="button"
                            className={styles.resetBtn}
                            onClick={handleResetFilters}
                        >
                            Сбросить фильтры и группировку
                        </button>
                    </div>
                )}
            </section>

            {/* Таблица каналов (с поддержкой секций группировки) */}
            {filteredItems.length > 0 ? (
                <div className={styles.groupsContainer}>
                    {groupedBuckets.map((bucket) => (
                        <div
                            key={bucket.groupKey}
                            className={styles.tableCard}
                        >
                            {bucket.groupTitle && (
                                <div className={styles.groupBanner}>
                                    <span className={styles.groupBannerTitle}>
                                        {bucket.groupTitle}
                                    </span>
                                    <span className={styles.groupBannerCount}>
                                        Каналов: {bucket.items.length}
                                    </span>
                                </div>
                            )}

                            <div className={styles.tableScroll}>
                                <table
                                    className={styles.table}
                                    aria-label={bucket.groupTitle || 'Таблица каналов'}
                                >
                                    <thead>
                                        <tr>
                                            <th scope="col">Имя</th>
                                            <th scope="col">Источник</th>
                                            <th scope="col">Тип</th>
                                            <th scope="col">Последнее значение</th>
                                            <th scope="col">Статус</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {bucket.items.map((item) => (
                                            <ChannelTableRow
                                                key={item.key}
                                                item={item}
                                            />
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                <div className={styles.emptyState}>
                    <div className={styles.emptyTitle}>Каналы не найдены</div>
                    <div className={styles.emptyText}>
                        По выбранным условиям фильтрации нет подходящих каналов. Попробуйте изменить
                        фильтры.
                    </div>
                </div>
            )}
        </div>
    );
}

export default memo(ChannelsOverview);
