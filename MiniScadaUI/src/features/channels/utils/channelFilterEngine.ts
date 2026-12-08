import { FILTER_ALL } from '../../../constants/filters.ts';
import {
    CustomPredicateCriteria,
    FilterEngine,
    SelectCriteria,
    TextSearchCriteria,
} from '../../../utils/filtering/index.ts';
import { CHANNEL_TYPE_LABELS, type IDeviceConfig } from '../../../types/index.ts';
import type { IFlattenedChannelItem, GroupByMode, ChannelStatusFilter } from '../hooks/useChannelsTable.ts';

/**
 * Создает экземпляр ООП-движка фильтрации для реестра каналов ввода-вывода.
 */
export function createChannelFilterEngine(
    devices: readonly IDeviceConfig[],
): FilterEngine<IFlattenedChannelItem> {
    const engine = new FilterEngine<IFlattenedChannelItem>();

    // 1. Полнотекстовый поиск
    engine.register(
        new TextSearchCriteria<IFlattenedChannelItem>(
            'search',
            'Поиск каналов',
            (item) => [
                item.channel.alias,
                item.channel.name,
                item.channel.channel_id,
                item.device.name,
                item.device.device_id,
            ],
            'Найти канал по имени, ID или источнику…',
        ),
    );

    // 2. Источник (Device)
    engine.register(
        new SelectCriteria<IFlattenedChannelItem, string>(
            'source',
            'Источник Modbus',
            [
                { value: FILTER_ALL, label: `Все источники (${devices.length})` },
                ...devices.map((dev) => ({
                    value: dev.device_id,
                    label: `${dev.name || dev.device_id} (${dev.device_id})`,
                })),
            ],
            (item) => item.device.device_id,
            FILTER_ALL,
        ),
    );

    // 3. Тип канала (DI / DO / AI)
    engine.register(
        new SelectCriteria<IFlattenedChannelItem, string>(
            'type',
            'Тип канала',
            [
                { value: FILTER_ALL, label: 'Все типы (DI / DO / AI)' },
                ...Object.entries(CHANNEL_TYPE_LABELS).map(([value, label]) => ({
                    value,
                    label,
                })),
            ],
            (item) => item.channel.type,
            FILTER_ALL,
        ),
    );

    // 4. Статус связи
    engine.register(
        new SelectCriteria<IFlattenedChannelItem, ChannelStatusFilter>(
            'status',
            'Статус связи',
            [
                { value: FILTER_ALL, label: 'Все статусы' },
                { value: 'online', label: 'Только Online' },
                { value: 'offline', label: 'Только Offline (ошибка связи)' },
                { value: 'disabled', label: 'Отключенные / Скрытые' },
            ],
            (item) => {
                if (!item.isConfigEnabled) return 'disabled';
                return item.isOnline ? 'online' : 'offline';
            },
            FILTER_ALL,
        ),
    );

    // 5. Группировка строк в таблице
    engine.register(
        new CustomPredicateCriteria<IFlattenedChannelItem, GroupByMode>(
            'groupBy',
            'Группировка',
            'select',
            'none',
            () => true,
            [
                { value: 'none', label: 'Без группировки' },
                { value: 'source', label: 'По источникам' },
                { value: 'type', label: 'По типу канала' },
                { value: 'status', label: 'По статусу' },
            ],
        ),
    );

    return engine;
}
