/**
 * Конфигурация навигационных вкладок приложения.
 */

export const APP_TABS = {
    DEVICES: 'devices',
    CHANNELS: 'channels',
    TWINS: 'twins',
    MONITORING: 'monitoring',
    GRAFANA: 'grafana',
} as const;

export type AppTabId = (typeof APP_TABS)[keyof typeof APP_TABS];

export interface INavTab {
    readonly id: AppTabId;
    readonly label: string;
}

export const DEFAULT_NAV_TABS: readonly INavTab[] = [
    { id: APP_TABS.DEVICES, label: 'Устройства' },
    { id: APP_TABS.CHANNELS, label: 'Каналы' },
    { id: APP_TABS.TWINS, label: 'Цифровые двойники' },
    { id: APP_TABS.MONITORING, label: 'Мониторинг' },
    { id: APP_TABS.GRAFANA, label: 'Grafana' },
];
