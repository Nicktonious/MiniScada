/**
 * Конфигурация навигационных вкладок приложения.
 */

export type AppTabId = 'devices' | 'channels' | 'twins' | 'monitoring' | (string & {});

export interface INavTab<T extends string = AppTabId> {
    readonly id: T;
    readonly label: string;
}

export const DEFAULT_NAV_TABS: readonly INavTab<AppTabId>[] = [
    { id: 'devices', label: 'Устройства' },
    { id: 'channels', label: 'Каналы' },
    { id: 'twins', label: 'Цифровые двойники' },
    { id: 'monitoring', label: 'Мониторинг' },
];
