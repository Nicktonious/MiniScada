import { memo, useMemo, useState } from 'react';
import {
    useAnalogChannelDisplayData,
    useDigitalChannelDisplayData,
} from '../../hooks/useChannelDisplayData';
import { useDevices } from '../../store/useDeviceConfigStore';
import {
    isDeviceOnlineState,
    useIsConnected,
    useTelemetryStore,
} from '../../store/useTelemetryStore';
import type { ChannelType, IChannel } from '../../types';
import { cn } from '../../utils/cn';
import { isDeviceConfigEnabled, type IDeviceConfigCompat } from '../../utils/deviceAdapter';
import {
    Button,
    ChannelTypeBadge,
    EmptyState,
    FormField,
    PageHeader,
    StatusBadge,
    TableCard,
} from '../ui';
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
                <ChannelTypeBadge type={channel.type} />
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
                    <StatusBadge
                        variant={isConfigEnabled ? 'online' : 'disabled'}
                        label={isConfigEnabled ? 'Вкл' : 'Выкл'}
                        showDot={false}
                    />

                    <StatusBadge
                        variant={
                            !isConfigEnabled ? 'disabled' : isOnline ? 'online' : 'offline'
                        }
                        label={isOnline ? 'Online' : 'Offline'}
                    />
                </div>
            </td>
        </tr>
    );
});

/**
 * Вкладка «Каналы» (ChannelsOverview).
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
            <PageHeader
                title="Каналы"
                subtitle="Сводный реестр каналов ввода-вывода всех источников с фильтрацией и группировкой"
                stats={[
                    {
                        label: 'Показано',
                        value: `${filteredItems.length} из ${allChannelItems.length}`,
                    },
                    {
                        label: 'В сети',
                        value: `${onlineChannelsCount}/${allChannelItems.length} онлайн`,
                    },
                ]}
            />

            <section
                className={styles.controlsPanel}
                aria-label="Фильтрация и группировка каналов"
            >
                <div className={styles.filtersGrid}>
                    <FormField label="Поиск по имени / ID">
                        <input
                            type="search"
                            className={styles.controlInput}
                            placeholder="Найти канал…"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                    </FormField>

                    <FormField label="Источник">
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
                    </FormField>

                    <FormField label="Тип канала">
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
                    </FormField>

                    <FormField label="Активность (Вкл / Выкл)">
                        <select
                            className={styles.controlSelect}
                            value={powerFilter}
                            onChange={(e) => setPowerFilter(e.target.value as ConfigPowerFilter)}
                        >
                            <option value="all">Все (Вкл и Выкл)</option>
                            <option value="enabled">Только Вкл (Активные)</option>
                            <option value="disabled">Только Выкл (Отключенные / Скрытые)</option>
                        </select>
                    </FormField>

                    <FormField label="Связь (Online / Offline)">
                        <select
                            className={styles.controlSelect}
                            value={onlineFilter}
                            onChange={(e) => setOnlineFilter(e.target.value as NetworkOnlineFilter)}
                        >
                            <option value="all">Все (Online и Offline)</option>
                            <option value="online">Только Online</option>
                            <option value="offline">Только Offline</option>
                        </select>
                    </FormField>

                    <FormField label="Группировка">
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
                    </FormField>
                </div>

                {hasActiveFilters && (
                    <div className={styles.controlsFooter}>
                        <Button
                            variant="secondary"
                            size="sm"
                            onClick={handleResetFilters}
                        >
                            Сбросить фильтры и группировку
                        </Button>
                    </div>
                )}
            </section>

            {filteredItems.length > 0 ? (
                <div className={styles.groupsContainer}>
                    {groupedBuckets.map((bucket) => (
                        <TableCard
                            key={bucket.groupKey}
                            groupTitle={bucket.groupTitle || undefined}
                            groupCountLabel={
                                bucket.groupTitle
                                    ? `Каналов: ${bucket.items.length}`
                                    : undefined
                            }
                        >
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
                        </TableCard>
                    ))}
                </div>
            ) : (
                <EmptyState
                    title="Каналы не найдены"
                    description="По выбранным условиям фильтрации нет подходящих каналов. Попробуйте изменить фильтры."
                />
            )}
        </div>
    );
}

export default memo(ChannelsOverview);
