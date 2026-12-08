import { FILTER_ALL } from '../../../constants/filters.ts';
import {
    FilterEngine,
    SelectCriteria,
    TextSearchCriteria,
} from '../../../utils/filtering/index.ts';
import type { IDeviceConfig } from '../../../types/index.ts';
import { extractConnectionInfo, isDeviceConfigEnabled } from './deviceAdapter.ts';

export type DeviceStatusFilter = typeof FILTER_ALL | 'ACTIVE' | 'DISABLED';

/**
 * Создает экземпляр ООП-движка фильтрации для списка Modbus-устройств.
 */
export function createDeviceFilterEngine(): FilterEngine<IDeviceConfig> {
    const engine = new FilterEngine<IDeviceConfig>();

    engine.register(
        new TextSearchCriteria<IDeviceConfig>(
            'search',
            'Поиск устройств',
            (dev) => {
                const conn = extractConnectionInfo(dev);
                return [dev.name, dev.device_id, conn.endpoint, conn.slaveId];
            },
            'Поиск по имени, ID, хосту или Unit ID…',
        ),
    );

    engine.register(
        new SelectCriteria<IDeviceConfig, DeviceStatusFilter>(
            'status',
            'Статус',
            [
                { value: FILTER_ALL, label: 'Все устройства' },
                { value: 'ACTIVE', label: 'Только активные' },
                { value: 'DISABLED', label: 'Только выключенные' },
            ],
            (dev) => (isDeviceConfigEnabled(dev) ? 'ACTIVE' : 'DISABLED'),
            FILTER_ALL,
        ),
    );

    return engine;
}
