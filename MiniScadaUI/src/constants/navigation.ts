/**
 * Конфигурация навигационных вкладок приложения.
 */

export type AppTabId = 'devices' | 'channels' | 'monitoring' | (string & {});

export interface INavTab<T extends string = AppTabId> {
  readonly id: T;
  readonly label: string;
}

export const DEFAULT_NAV_TABS: readonly INavTab<AppTabId>[] = [
  { id: 'devices', label: 'Устройства' },
  { id: 'channels', label: 'Каналы' },
  { id: 'monitoring', label: 'Мониторинг' },
];
