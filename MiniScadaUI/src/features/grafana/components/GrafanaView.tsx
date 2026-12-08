import { useState, useEffect, useMemo, memo } from 'react';
import { useDeviceConfigStore } from '../../../store/useDeviceConfigStore';
import { OverviewPageLayout } from '../../../components/layout';
import { PageHeader, Select, type ISelectOption } from '../../../components/ui';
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
                let res = await fetch('/grafana-api/search?type=dash-db').catch(() => null);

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

                        setSelectedPath((current) => {
                            const exists = items.some((item) => item.url === current);
                            return exists ? current : items[0].url;
                        });
                    }
                }
            } catch (err) {
                console.warn('[GrafanaView] Не удалось загрузить список дашбордов:', err);
            }
        }

        void fetchDashboards();

        return () => {
            isMounted = false;
        };
    }, []);

    const activeChannelsCount = useMemo(() => {
        return devices
            .filter((dev) => dev.enabled)
            .reduce((acc, dev) => acc + (dev.channels?.length || 0), 0);
    }, [devices]);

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
    const selectedDashboardTitle = dashboards.find((d) => d.url === effectivePath)?.title || 'test1';

    return (
        <OverviewPageLayout
            className={className}
            header={
                <PageHeader
                    title="Аналитика Grafana"
                    subtitle="Встроенная аналитическая панель Grafana и ретроспективные графики телеметрии"
                    stats={[
                        { label: 'Активных сигналов', value: activeChannelsCount },
                        { label: 'Текущий дашборд', value: selectedDashboardTitle },
                    ]}
                    actions={
                        <a
                            href={openDirectUrl}
                            target="_blank"
                            rel="noreferrer noopener"
                            className={styles.openLink}
                            title="Открыть выбранный дашборд в Grafana в отдельной вкладке браузера"
                        >
                            Открыть в Grafana ↗
                        </a>
                    }
                />
            }
            filterBar={
                <div className={styles.filterToolbar}>
                    <div className={styles.dashboardPicker}>
                        <label
                            htmlFor="grafana-dashboard-select"
                            className={styles.pickerLabel}
                        >
                            Выбор дашборда:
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
                </div>
            }
        >
            <div className={styles.iframeWrapper}>
                <iframe
                    src={iframeSrc}
                    title="SCADA Grafana Dashboard"
                    className={styles.iframe}
                    allow="fullscreen"
                />
            </div>
        </OverviewPageLayout>
    );
}

export default memo(GrafanaView);
