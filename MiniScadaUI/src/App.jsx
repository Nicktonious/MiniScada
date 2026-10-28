import { useState, useEffect, useCallback } from 'react';
import Layout from './components/Layout/Layout';
import DeviceOverview from './components/DeviceOverview/DeviceOverview';
import ChannelsOverview from './components/ChannelsOverview/ChannelsOverview';
import DigitalTwinsOverview from './components/DigitalTwins/DigitalTwinsOverview';
import { initialDevices } from './data/mockDevices';
import { initTelemetryService } from './services/TelemetryHandler';
import {
    fetchDevicesFromApi,
    importDevicesOnBackend,
    updateDeviceConfigOnBackend,
    updateDevicesStateOnBackend,
} from './services/deviceConfigService';
import { withDeviceConfigEnabled } from './utils/deviceAdapter';
import './App.css';

export default function App() {
    const [activeTab, setActiveTab] = useState('devices');
    const [devices, setDevices] = useState(initialDevices);

    // Инициализация слоя SSE и загрузка конфигурации устройств
    useEffect(() => {
        const cleanupSSE = initTelemetryService();

        fetchDevicesFromApi()
            .then((apiDevices) => {
                if (apiDevices && apiDevices.length > 0) {
                    console.info(`[App] Загружено ${apiDevices.length} устройств из API бэкенда`);
                    setDevices(apiDevices);
                }
            })
            .catch((err) => {
                console.warn(
                    '[App] Бэкенд недоступен для /api/devices, используем локальную конфигурацию:',
                    err.message,
                );
            });

        return () => {
            cleanupSSE();
        };
    }, []);

    // Обработчик импорта/открытия JSON-конфигураций устройств
    const handleImportConfigs = useCallback(async (importedConfigs, replace = false) => {
        setDevices((prev) => {
            if (replace) {
                return [...importedConfigs];
            }
            const next = [...prev];
            const indexById = new Map(next.map((d, idx) => [d.device_id, idx]));
            for (const cfg of importedConfigs) {
                if (indexById.has(cfg.device_id)) {
                    next[indexById.get(cfg.device_id)] = cfg;
                } else {
                    indexById.set(cfg.device_id, next.length);
                    next.push(cfg);
                }
            }
            return next;
        });

        try {
            const serverDevices = await importDevicesOnBackend(importedConfigs, replace);
            if (serverDevices) {
                setDevices(serverDevices);
            }
        } catch (err) {
            console.warn(
                '[App] Не удалось синхронизировать импорт с бэкендом (применено локально):',
                err,
            );
        }
    }, []);

    // Обработчик включения/выключения выбранных конфигураций устройств
    const handleSetDevicesEnabled = useCallback(async (deviceIds, enabled) => {
        const targetSet = new Set(deviceIds);

        setDevices((prev) =>
            prev.map((dev) =>
                targetSet.has(dev.device_id) ? withDeviceConfigEnabled(dev, enabled) : dev,
            ),
        );

        try {
            const serverDevices = await updateDevicesStateOnBackend(deviceIds, enabled);
            if (serverDevices) {
                setDevices(serverDevices);
            }
        } catch (err) {
            console.warn(
                '[App] Не удалось синхронизировать статус конфигураций с бэкендом (применено локально):',
                err,
            );
        }
    }, []);

    // Обработчик сохранения отредактированной карточки устройства через REST API
    const handleUpdateDeviceConfig = useCallback(async (deviceId, updatedDevice) => {
        setDevices((prev) => prev.map((dev) => (dev.device_id === deviceId ? updatedDevice : dev)));

        const serverDevices = await updateDeviceConfigOnBackend(deviceId, updatedDevice);
        if (serverDevices) {
            setDevices(serverDevices);
        }
    }, []);

    return (
        <Layout
            activeTab={activeTab}
            onTabChange={setActiveTab}
        >
            {activeTab === 'devices' && (
                <DeviceOverview
                    devices={devices}
                    onImportConfigs={handleImportConfigs}
                    onSetDevicesEnabled={handleSetDevicesEnabled}
                    onUpdateDeviceConfig={handleUpdateDeviceConfig}
                />
            )}

            {activeTab === 'channels' && <ChannelsOverview devices={devices} />}

            {activeTab === 'twins' && <DigitalTwinsOverview devices={devices} />}

            {activeTab === 'monitoring' && (
                <div style={{ textAlign: 'center', padding: '64px 20px', color: 'var(--text)' }}>
                    <h2 style={{ color: 'var(--text-h)', marginBottom: '8px' }}>
                        Вкладка &laquo;Мониторинг&raquo;
                    </h2>
                    <p>
                        Управление группами каналов, кастомные дашборды и сохранение JSON-профилей
                        (ТЗ №3).
                    </p>
                </div>
            )}
        </Layout>
    );
}
