import { useMemo, useRef, useEffect } from 'react';
import ReactEChartsComponent from 'echarts-for-react';
import { useTwinsGraph } from '../../hooks/useTwinsGraph';
import type { IDigitalTwin } from '../../types/digitalTwin';
import { cn } from '../../utils/cn';
import { EmptyState } from '../ui/EmptyState/EmptyState';
import styles from './TwinsGraphView.module.css';

// Обработка ESM/CJS импорта в Vite
const ReactECharts =
    (ReactEChartsComponent as unknown as { default?: typeof ReactEChartsComponent }).default ||
    ReactEChartsComponent;

export interface ITwinsGraphViewProps {
    readonly twins: readonly IDigitalTwin[];
    readonly searchQuery?: string;
    readonly typeFilter?: string;
    readonly onOpenEdit?: (twin: IDigitalTwin) => void;
    readonly className?: string;
}

export function TwinsGraphView({
    twins,
    searchQuery = '',
    typeFilter = 'all',
    onOpenEdit,
    className,
}: ITwinsGraphViewProps) {
    const echartsRef = useRef<any>(null);

    const { chartOption, nodesCount, edgesCount } = useTwinsGraph({
        twins,
        searchQuery,
        typeFilter,
    });

    useEffect(() => {
        return () => {
            if (echartsRef.current) {
                try {
                    const inst = echartsRef.current.getEchartsInstance?.();
                    if (inst && typeof inst.dispose === 'function') {
                        inst.dispose();
                    }
                } catch {
                    // ignore dispose error
                }
            }
        };
    }, []);

    const onEvents = useMemo(() => ({
        click: (params: any) => {
            if (params.dataType === 'node' && onOpenEdit) {
                const twinId = params.data?.id;
                const twin = twins.find((t) => t.twin_id === twinId);
                if (twin) {
                    onOpenEdit(twin);
                }
            }
        },
    }), [twins, onOpenEdit]);

    if (nodesCount === 0) {
        return (
            <EmptyState
                title="Узлы графа не найдены"
                description="Нет цифровых двойников для отображения топологии связей."
            />
        );
    }

    return (
        <section
            className={cn(styles.container, className)}
            aria-label="Топологический граф связей цифровых двойников"
        >
            <div className={styles.toolbar}>
                <div className={styles.stats}>
                    <div className={styles.statItem}>
                        <span>Двойников (узлов):</span>
                        <span className={styles.statValue}>{nodesCount}</span>
                    </div>
                    <div className={styles.statItem}>
                        <span>Связей (DTDL Relationships):</span>
                        <span className={styles.statValue}>{edgesCount}</span>
                    </div>
                </div>
                <div className={styles.hint}>
                    Колесо мыши: зум / перемещение • Клик по узлу: редактирование
                </div>
            </div>

            <div className={styles.chartWrapper}>
                <ReactECharts
                    ref={echartsRef}
                    option={chartOption}
                    className={styles.echartsContainer}
                    style={{ height: '100%', width: '100%' }}
                    notMerge={true}
                    lazyUpdate={true}
                    onEvents={onEvents}
                />
            </div>
        </section>
    );
}

export default TwinsGraphView;
