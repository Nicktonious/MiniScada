import type { StatusBadgeVariant } from '../components/ui/StatusBadge/StatusBadge';

export interface IStatusBadgeMeta {
    readonly variant: StatusBadgeVariant;
    readonly label: string;
    readonly tooltip?: string;
}

/**
 * Чистый маппинг состояния Modbus-устройства в унифицированный вариант и подпись бейджа.
 */
export function getDeviceStatusMeta(
    isConfigEnabled: boolean,
    isOnline: boolean,
    isConnected?: boolean
): IStatusBadgeMeta {
    if (!isConfigEnabled) {
        return {
            variant: 'disabled',
            label: 'Отключен',
            tooltip: 'Конфигурация устройства отключена пользователем',
        };
    }
    if (isConnected === false) {
        return {
            variant: 'offline',
            label: 'Offline',
            tooltip: 'Потеряна связь с сервером телеметрии',
        };
    }
    if (isOnline) {
        return {
            variant: 'online',
            label: 'Online',
            tooltip: 'Устройство на связи',
        };
    }
    return {
        variant: 'offline',
        label: 'Offline',
        tooltip: 'Ошибка опроса устройства (Offline)',
    };
}

/**
 * Чистый маппинг сводки телеметрии цифрового двойника DTDL в бейдж статуса.
 */
export function getTwinStatusMeta(summary: {
    readonly total: number;
    readonly onlineCount: number;
}): IStatusBadgeMeta {
    if (summary.total === 0) {
        return { variant: 'disabled', label: 'Нет каналов', tooltip: 'К двойнику не привязано ни одного канала' };
    }
    if (summary.onlineCount === summary.total) {
        return { variant: 'online', label: 'Online', tooltip: 'Все привязанные каналы на связи' };
    }
    if (summary.onlineCount > 0) {
        return {
            variant: 'warning',
            label: `Частично ${summary.onlineCount}/${summary.total}`,
            tooltip: `На связи ${summary.onlineCount} из ${summary.total} каналов`,
        };
    }
    return { variant: 'offline', label: 'Offline', tooltip: 'Все привязанные каналы оффлайн' };
}

/**
 * Обратная совместимость для вспомогательного вызова в таблицах.
 */
export const getDeviceStatusBadge = getDeviceStatusMeta;
