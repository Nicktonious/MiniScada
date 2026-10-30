/**
 * Конфигурация навигационных вкладок приложения.
 */

export type AppTabId = 'devices' | 'channels' | 'twins' | 'monitoring';

export interface INavTab {
    readonly id: AppTabId;
    readonly label: string;
}

export const DEFAULT_NAV_TABS: readonly INavTab[] = [
    { id: 'devices', label: 'Устройства' },
    { id: 'channels', label: 'Каналы' },
    { id: 'twins', label: 'Цифровые двойники' },
    { id: 'monitoring', label: 'Мониторинг' },
];
