import { useMemo } from 'react';
import { isDeviceOnlineState, useIsConnected, useTelemetryStore } from '../../../store/useTelemetryStore';
import { extractAllTwinBindings, type IDigitalTwin } from '../../../types/digitalTwin';
import type { IDeviceConfig } from '../../../types/config';
import { isDeviceConfigEnabled } from '../../devices/utils/deviceAdapter';

export interface ITwinTelemetrySummary {
    /** Общее количество привязанных каналов (телеметрия + свойства + компоненты) */
    readonly total: number;
    /** Количество каналов, чьи устройства находятся онлайн и опрашиваются */
    readonly onlineCount: number;
    /** Каналы, ссылающиеся на отсутствующие устройства или регистры */
    readonly unresolvedCount: number;
    /** Количество потоков телеметрии */
    readonly telemetryCount: number;
    /** Количество компонентов агрегата */
    readonly componentsCount: number;
    /** Количество связей в топологическом графе */
    readonly relationshipsCount: number;
    /** Общий статус готовности двойника: онлайн ли все его привязанные каналы */
    readonly isOnline: boolean;
    /** Наличие расхождений между уставками (Desired) и фактом (Reported) */
    readonly hasDrift: boolean;
    /** Имена свойств с расхождениями Desired vs Reported */
    readonly driftProperties: readonly string[];
}

/**
 * Агрегированная статистика и статус цифрового двойника DTDL в реальном времени.
 * Учитывает:
 * - Все каналы корневой телеметрии;
 * - Reported свойства с привязками к регистрам Modbus;
 * - Каналы всех вложенных компонентов агрегата;
 * - Расхождения между уставками Desired и подтвержденными значениями Reported.
 */
export function useTwinStatus(
    twin: IDigitalTwin,
    devicesMap: ReadonlyMap<string, IDeviceConfig>,
): ITwinTelemetrySummary {
    const isConnected = useIsConnected();
    const telemetryDevices = useTelemetryStore((state) => state.devices);

    return useMemo(() => {
        const bindings = extractAllTwinBindings(twin);
        const total = bindings.length;
        let onlineCount = 0;
        let unresolvedCount = 0;

        for (const item of bindings) {
            const devId = item.binding.device_id;
            const chId = item.binding.channel_id;

            const deviceConfig = devicesMap.get(devId);
            const channelConfig = deviceConfig?.channels?.find((c) => c.channel_id === chId);

            if (!deviceConfig || !channelConfig) {
                unresolvedCount += 1;
                continue;
            }

            const isEnabled = isDeviceConfigEnabled(deviceConfig);
            if (isEnabled && isDeviceOnlineState(isConnected, telemetryDevices[devId])) {
                onlineCount += 1;
            }
        }

        // Анализ расхождения между Desired и Reported
        const driftProperties: string[] = [];
        const desiredEntries = Object.entries(twin.properties?.desired || {});
        for (const [propName, desiredProp] of desiredEntries) {
            const reportedProp = twin.properties?.reported?.[propName];
            if (!reportedProp) {
                driftProperties.push(propName);
                continue;
            }
            if (reportedProp.value !== undefined && reportedProp.value !== desiredProp.value) {
                driftProperties.push(propName);
            }
        }

        const isOnline = total === 0 || (onlineCount === total && unresolvedCount === 0);

        return {
            total,
            onlineCount,
            unresolvedCount,
            telemetryCount: twin.telemetry?.length ?? 0,
            componentsCount: Object.keys(twin.components ?? {}).length,
            relationshipsCount: twin.relationships?.length ?? 0,
            isOnline,
            hasDrift: driftProperties.length > 0,
            driftProperties,
        };
    }, [twin, devicesMap, isConnected, telemetryDevices]);
}
