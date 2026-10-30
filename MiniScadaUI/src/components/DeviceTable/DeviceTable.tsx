import { memo } from 'react';
import type { IDeviceConfigCompat } from '../../utils/deviceAdapter';
import { TableCard } from '../ui';
import DeviceTableRow from './DeviceTableRow';
import styles from './DeviceTable.module.css';

export interface IDeviceTableProps {
    /** Список конфигураций устройств для отображения в таблице */
    readonly devices: readonly IDeviceConfigCompat[];
}

/**
 * Таблица сконфигурированных Modbus-источников на вкладке «Устройства».
 * Колонки: | Имя / ID | Подключение | Каналы | Статус | ⋮ |
 */
function DeviceTable({ devices }: IDeviceTableProps) {
    return (
        <TableCard>
            <table
                className={styles.table}
                aria-label="Таблица устройств Modbus"
            >
                <thead>
                    <tr>
                        <th scope="col">Устройство</th>
                        <th scope="col">Подключение</th>
                        <th scope="col">Каналы</th>
                        <th scope="col">Статус</th>
                        <th
                            scope="col"
                            className={styles.thActions}
                        >
                            <span className={styles.srOnly}>Действия</span>
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {devices.map((device) => {
                        if (!device || !device.device_id) return null;
                        return (
                            <DeviceTableRow
                                key={device.device_id}
                                device={device}
                            />
                        );
                    })}
                </tbody>
            </table>
        </TableCard>
    );
}

export default memo(DeviceTable);
