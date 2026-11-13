import type { ColumnDef } from '@tanstack/react-table';
import { getChannelAddress, getChannelDisplayName } from '../utils/channelUtils';
import {
    AnalogChannelIndicator,
    DigitalChannelIndicator,
    ChannelTypeBadge,
    StatusBadge,
} from '../../../components/ui';
import type { IDeviceConfig, IChannel } from '../../../types';
import styles from './ChannelsOverview.module.css';

export interface IFlattenedChannelItem {
    readonly key: string;
    readonly device: IDeviceConfig;
    readonly channel: IChannel;
    readonly isConfigEnabled: boolean;
    readonly isOnline: boolean;
    readonly statusCategoryLabel: string;
}

/**
 * Создает колоночную конфигурацию TanStack Table для реестра каналов.
 */
export function getChannelsTableColumns(): ColumnDef<IFlattenedChannelItem>[] {
    return [
        {
            id: 'name',
            header: 'Имя',
            accessorFn: (row) => getChannelDisplayName(row.channel),
            enableSorting: true,
            cell: ({ row }) => {
                const item = row.original;
                const displayName = getChannelDisplayName(item.channel);
                const hasDistinctId = displayName !== item.channel.channel_id;

                return (
                    <div className={styles.cellName}>
                        <div className={styles.nameHeader}>
                            <span className={styles.channelTitle}>{displayName}</span>
                            {item.channel.hidden && (
                                <span className={styles.hiddenBadge}>Скрыт</span>
                            )}
                        </div>
                        {hasDistinctId && (
                            <code className={styles.subId}>{item.channel.channel_id}</code>
                        )}
                    </div>
                );
            },
        },
        {
            id: 'source',
            header: 'Источник',
            accessorFn: (row) => row.device.name || row.device.device_id,
            enableSorting: true,
            enableGrouping: true,
            filterFn: (row, _colId, filterValue) => {
                return filterValue === 'ALL' || row.original.device.device_id === filterValue;
            },
            cell: ({ row }) => {
                const item = row.original;
                return (
                    <div className={styles.cellSource}>
                        <span className={styles.sourceName}>
                            {item.device.name || item.device.device_id}
                        </span>
                        <span className={styles.sourceMeta}>
                            {item.device.device_id} • Slave #{item.device.slave_id ?? 1}
                        </span>
                    </div>
                );
            },
        },
        {
            id: 'type',
            header: 'Тип',
            accessorFn: (row) => row.channel.type,
            enableSorting: true,
            enableGrouping: true,
            filterFn: (row, _colId, filterValue) => {
                return filterValue === 'ALL' || row.original.channel.type === filterValue;
            },
            cell: ({ row }) => {
                const item = row.original;
                const address = getChannelAddress(item.channel);

                return (
                    <div className={styles.cellType}>
                        <ChannelTypeBadge type={item.channel.type} />
                        <span className={styles.addressMeta}>рег. #{address}</span>
                    </div>
                );
            },
        },
        {
            id: 'value',
            header: 'Последнее значение',
            enableSorting: false,
            enableGrouping: false,
            cell: ({ row }) => {
                const item = row.original;
                if (!item.isConfigEnabled) {
                    return (
                        <span
                            className={styles.valueMuted}
                            title="Источник отключен или канал скрыт"
                        >
                            —
                        </span>
                    );
                }
                return item.channel.type === 'AI' ? (
                    <AnalogChannelIndicator
                        channel={item.channel}
                        showLabel={false}
                    />
                ) : (
                    <DigitalChannelIndicator
                        channel={item.channel}
                        showLabel={false}
                        showStatusText
                    />
                );
            },
        },
        {
            id: 'status',
            header: 'Статус',
            accessorFn: (row) => row.statusCategoryLabel,
            enableSorting: true,
            enableGrouping: true,
            filterFn: (row, _colId, filterValue) => {
                if (filterValue === 'all') return true;
                if (filterValue === 'online') return row.original.isOnline;
                if (filterValue === 'offline')
                    return !row.original.isOnline && row.original.isConfigEnabled;
                if (filterValue === 'disabled') return !row.original.isConfigEnabled;
                return true;
            },
            cell: ({ row }) => {
                const item = row.original;
                return (
                    <StatusBadge
                        variant={
                            !item.isConfigEnabled
                                ? 'disabled'
                                : item.isOnline
                                  ? 'online'
                                  : 'offline'
                        }
                        label={item.statusCategoryLabel}
                    />
                );
            },
        },
    ];
}
