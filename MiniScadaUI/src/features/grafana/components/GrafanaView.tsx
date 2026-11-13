import { useState, useEffect, useMemo } from 'react';
import { useDeviceConfigStore } from '../../../store/useDeviceConfigStore';
import { Select, type ISelectOption } from '../../../components/ui';
import { cn } from '../../../utils/cn';
import styles from './GrafanaView.module.css';

export interface IGrafanaViewProps {
    readonly className?: string;
    readonly src?: string;
}

interface IGrafanaDashboardItem {
    readonly uid: string;
    readonly title: string;
    readonly url: string;
}

const DEFAULT_GRAFANA_URL =
    (typeof import.meta !== 'undefined' && import.meta.env?.VITE_GRAFANA_URL) ||
    'http://localhost:5005';

// Резервный дашборд по умолчанию
const FALLBACK_DASHBOARD_URL = '/d/admb2lz/test1';

export function GrafanaView({ className, src }: IGrafanaViewProps) {
    const devices = useDeviceConfigStore((s) => s.devices);
    const [dashboards, setDashboards] = useState<readonly IGrafanaDashboardItem[]>([]);
    const [selectedPath, setSelectedPath] = useState<string>(FALLBACK_DASHBOARD_URL);

    // Загрузка списка доступных дашбордов из Grafana
    useEffect(() => {
        let isMounted = true;

        async function fetchDashboards() {
            try {
                // Пробуем запросить через Vite-прокси (/grafana-api)
                let res = await fetch('/grafana-api/search?type=dash-db').catch(() => null);

                // Если прокси недоступен, пробуем напрямую
                if (!res || !res.ok) {
                    res = await fetch(`${DEFAULT_GRAFANA_URL}/api/search?type=dash-db`).catch(() => null);
                }

                if (res && res.ok) {
                    const data = (await res.json()) as Array<{ uid: string; title: string; url: string }>;
                    if (isMounted && Array.isArray(data) && data.length > 0) {
                        const items: IGrafanaDashboardItem[] = data.map((d) => ({
                            uid: d.uid,
                            title: d.title || d.uid,
                            url: d.url || `/d/${d.uid}`,
                        }));
                        setDashboards(items);

                        // Если выбранный путь еще дефолтный или его нет в списке, выбираем первый
                        setSelectedPath((current) => {
                            const exists = items.some((item) => item.url === current);
                            return exists ? current : items[0].url;
                        });
                    }
                }
            } catch (err) {
                // Ошибку не ломаем, fallback на test1 продолжит работать
                console.warn('[GrafanaView] Не удалось загрузить список дашбордов:', err);
            }
        }

        void fetchDashboards();

        return () => {
            isMounted = false;
        };
    }, []);

    // Список каналов, опрос которых сейчас включен в активном рабочем пространстве
    const activeChannels = useMemo(() => {
        return devices
            .filter((dev) => dev.enabled)
            .flatMap((dev) =>
                (dev.channels || []).map((ch) => ({
                    deviceId: dev.device_id,
                    deviceName: dev.name,
                    channelId: ch.channel_id,
                    channelName: ch.name,
                    channelType: ch.type,
                    unit: ch.unit,
                })),
            );
    }, [devices]);

    // Опции для выпадающего списка
    const dashboardOptions: readonly ISelectOption[] = useMemo(() => {
        if (dashboards.length === 0) {
            return [{ value: FALLBACK_DASHBOARD_URL, label: 'test1' }];
        }
        return dashboards.map((d) => ({
            value: d.url,
            label: d.title,
        }));
    }, [dashboards]);

    const effectivePath = src || selectedPath || FALLBACK_DASHBOARD_URL;
    const iframeSrc = src || `${DEFAULT_GRAFANA_URL}${effectivePath}?kiosk`;
    const openDirectUrl = `${DEFAULT_GRAFANA_URL}${effectivePath}`;

    return (
        <section
            className={cn(styles.container, className)}
            aria-label="Встроенная аналитическая панель Grafana"
        >
            <header className={styles.headerBar}>
                <div className={styles.titleGroup}>
                    <h2 className={styles.title}>Аналитика Grafana</h2>
                    <span className={styles.badge}>
                        ● Активных каналов: {activeChannels.length}
                    </span>
                </div>

                <div className={styles.channelsSummary}>
                    <span>Включенные каналы:</span>
                    {activeChannels.length === 0 ? (
                        <span>нет активных каналов</span>
                    ) : (
                        activeChannels.map((ch) => (
                            <span
                                key={`${ch.deviceId}_${ch.channelId}`}
                                className={styles.channelChip}
                                title={`Устройство: ${ch.deviceName} (${ch.deviceId}) • Тип: ${ch.channelType} ${ch.unit ? `[${ch.unit}]` : ''}`}
                            >
                                {ch.channelId}
                            </span>
                        ))
                    )}
                </div>

                <div className={styles.actionsGroup}>
                    <div className={styles.dashboardPicker}>
                        <label
                            htmlFor="grafana-dashboard-select"
                            className={styles.pickerLabel}
                        >
                            Дашборд:
                        </label>
                        <Select
                            id="grafana-dashboard-select"
                            selectSize="sm"
                            options={dashboardOptions}
                            value={effectivePath}
                            onChange={(e) => setSelectedPath(e.target.value)}
                            className={styles.select}
                            aria-label="Выбор дашборда Grafana"
                        />
                    </div>

                    <a
                        href={openDirectUrl}
                        target="_blank"
                        rel="noreferrer noopener"
                        className={styles.openLink}
                        title="Открыть выбранный дашборд в Grafana в отдельной вкладке браузера"
                    >
                        Открыть в Grafana ↗
                    </a>
                </div>
            </header>

            <div className={styles.iframeWrapper}>
                <iframe
                    src={iframeSrc}
                    title="SCADA Grafana Dashboard"
                    className={styles.iframe}
                    allow="fullscreen"
                />
            </div>
        </section>
    );
}

export default GrafanaView;
