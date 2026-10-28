/**
 * Интерфейсы и DTO для управления группами мониторинга и JSON-профилями.
 * Подготовлены для выполнения ТЗ №3.
 */

export interface IMonitoringChannelRef {
    /** Идентификатор устройства */
    readonly device_id: string;
    /** Идентификатор канала */
    readonly channel_id: string;
    /** Пользовательское отображаемое имя (alias) */
    readonly alias: string;
    /** Единица измерения */
    readonly unit?: string;
}

export interface IMonitoringGroup {
    /** Уникальный строковый ID группы */
    readonly id: string;
    /** Название группы каналов */
    readonly name: string;
    /** Список каналов в группе */
    readonly channels: readonly IMonitoringChannelRef[];
}

export interface IMonitoringProfile {
    /** Уникальный строковый ID профиля */
    readonly id: string;
    /** Человекочитаемое имя профиля */
    readonly name: string;
    /** Список групп каналов */
    readonly groups: readonly IMonitoringGroup[];
    /** Время создания (ISO 8601) */
    readonly created_at?: string;
    /** Время последнего изменения (ISO 8601) */
    readonly updated_at?: string;
}
