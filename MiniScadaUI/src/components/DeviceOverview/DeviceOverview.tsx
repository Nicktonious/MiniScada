import { memo, useState } from 'react';
import { useDevicesSummary } from '../../hooks/useDevicesSummary';
import {
  isDeviceConfigEnabled,
  type IDeviceConfigCompat,
} from '../../utils/deviceAdapter';
import DeviceCard from '../DeviceCard/DeviceCard';
import DeviceConfigPanel from '../DeviceConfigPanel/DeviceConfigPanel';
import styles from './DeviceOverview.module.css';

export interface IDeviceOverviewProps {
  /** Список конфигураций устройств */
  readonly devices?: readonly IDeviceConfigCompat[];
  /** Опциональный обработчик переключения дискретного выхода (DO) */
  readonly onChannelToggle?: (channelId: string, nextValue: boolean) => void;
  /** Обработчик импорта (открытия) новых JSON-конфигураций устройств */
  readonly onImportConfigs?: (
    configs: readonly IDeviceConfigCompat[],
    replace: boolean
  ) => Promise<void> | void;
  /** Обработчик включения/выключения выбранных конфигураций устройств */
  readonly onSetDevicesEnabled?: (
    deviceIds: readonly string[],
    enabled: boolean
  ) => Promise<void> | void;
  /** Обработчик сохранения отредактированной конфигурации устройства через REST API */
  readonly onUpdateDeviceConfig?: (
    deviceId: string,
    updatedDevice: IDeviceConfigCompat
  ) => Promise<void> | void;
}

/**
 * Вкладка «Устройства» (DeviceOverview).
 * Отображает панель работы с конфигурациями (импорт/открытие, выключение выбранных конфигов),
 * сводную статистику и сетку карточек модулей ввода-вывода.
 */
function DeviceOverview({
  devices = [],
  onChannelToggle,
  onImportConfigs,
  onSetDevicesEnabled,
  onUpdateDeviceConfig,
}: IDeviceOverviewProps) {
  const [hideDisabledCards, setHideDisabledCards] = useState(false);

  const safeDevices: readonly IDeviceConfigCompat[] = Array.isArray(devices)
    ? devices
    : [];

  const {
    totalDevices,
    enabledDevicesCount,
    onlineDevicesCount,
    totalChannels,
  } = useDevicesSummary(safeDevices);

  const visibleDevices = hideDisabledCards
    ? safeDevices.filter((dev) => isDeviceConfigEnabled(dev))
    : safeDevices;

  const handleCardToggleEnabled = onSetDevicesEnabled
    ? (deviceId: string, enabled: boolean) => {
        void onSetDevicesEnabled([deviceId], enabled);
      }
    : undefined;

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <div className={styles.titleArea}>
          <h2 className={styles.title}>Устройства</h2>
          <p className={styles.subtitle}>
            Сырая конфигурация и текущее состояние модулей ввода-вывода Modbus
          </p>
        </div>

        <div className={styles.statsBar}>
          <div className={styles.statBadge}>
            <span>Активно конфигов:</span>
            <span className={styles.statValue}>
              {enabledDevicesCount}/{totalDevices}
            </span>
          </div>
          <div className={styles.statBadge}>
            <span>В сети:</span>
            <span className={styles.statValue}>
              {onlineDevicesCount}/{enabledDevicesCount} онлайн
            </span>
          </div>
          <div className={styles.statBadge}>
            <span>Каналов:</span>
            <span className={styles.statValue}>{totalChannels}</span>
          </div>
        </div>
      </header>

      {/* Панель управления конфигурациями устройств */}
      <DeviceConfigPanel
        devices={safeDevices}
        hideDisabledCards={hideDisabledCards}
        onToggleHideDisabledCards={setHideDisabledCards}
        onImportConfigs={onImportConfigs}
        onSetDevicesEnabled={onSetDevicesEnabled}
      />

      {visibleDevices.length > 0 ? (
        <section
          className={styles.grid}
          aria-label="Список модулей ввода-вывода"
        >
          {visibleDevices.map((device) => {
            if (!device || !device.device_id) {
              return null;
            }
            return (
              <DeviceCard
                key={device.device_id}
                device={device}
                onChannelToggle={onChannelToggle}
                onToggleDeviceEnabled={handleCardToggleEnabled}
                onSaveDeviceConfig={onUpdateDeviceConfig}
              />
            );
          })}
        </section>
      ) : (
        <div className={styles.emptyState}>
          <div className={styles.emptyTitle}>
            {safeDevices.length > 0 && hideDisabledCards
              ? 'Все конфигурации устройств сейчас выключены'
              : 'Нет подключенных устройств'}
          </div>
          <div className={styles.emptyText}>
            {safeDevices.length > 0 && hideDisabledCards
              ? 'Включите нужные конфигурации в панели выше или снимите галочку «Скрывать выключенные карточки».'
              : 'Импортируйте JSON-конфигурацию устройства с помощью кнопки «Импорт / Открыть JSON…» выше.'}
          </div>
        </div>
      )}
    </div>
  );
}

export default memo(DeviceOverview);
