import { memo } from 'react';
import type { IDeviceConfigCompat } from '../../utils/deviceAdapter';
import DeviceTableRow from './DeviceTableRow';
import styles from './DeviceTable.module.css';

export interface IDeviceTableProps {
    /** Список конфигураций устройств для отображения в таблице */
    readonly devices: readonly IDeviceConfigCompat[];
}

/**
 * Таблица сконфигурированных Modbus-источников на вкладке «Устройства».
 * Колонки: | Имя / Alias | Протокол + Эндпоинт | ID | Число каналов | Статус | ⋮ |
 */
function DeviceTable({ devices }: IDeviceTableProps) {
    return (
        <div className={styles.tableCard}>
            <div className={styles.tableScroll}>
                <table
                    className={styles.table}
                    aria-label="Таблица устройств Modbus"
                >
                    <thead>
                        <tr>
                            <th scope="col">Имя / Alias</th>
                            <th scope="col">Протокол и эндпоинт</th>
                            <th scope="col">ID</th>
                            <th scope="col">Число каналов</th>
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
            </div>
        </div>
    );
}

export default memo(DeviceTable);
