import type { ChartChannelType } from '../types/monitoring.ts';

/**
 * Форматирует значение телеметрии для отображения в UI виджетов мониторинга.
 * Для DI возвращает текстовый статус 'ВКЛ' / 'ОТКЛ'.
 * Для AI возвращает число с 2 знаками после запятой и единицей измерения (при наличии).
 * При отсутствии данных возвращает '—'.
 */
export function formatTelemetryValue(
    value: number | boolean | null | undefined,
    channelType: ChartChannelType,
    unit?: string | null,
): string {
    if (value === null || value === undefined) {
        return '—';
    }

    if (channelType === 'DI') {
        const isTrue = value === true || value === 1;
        return isTrue ? 'ВКЛ' : 'ОТКЛ';
    }

    const num = typeof value === 'number' ? value : Number(value);
    if (Number.isNaN(num)) {
        return '—';
    }

    const formatted = num.toFixed(2);
    return unit ? `${formatted} ${unit}` : formatted;
}

/**
 * Преобразует ISO-строку временной метки в локальное время ЧЧ:ММ:СС.
 */
export function formatTimestamp(isoString: string): string {
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) {
        return isoString;
    }
    return d.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
    });
}
