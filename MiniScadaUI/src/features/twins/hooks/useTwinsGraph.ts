import { useMemo } from 'react';
import { useTheme } from '../../../hooks/useTheme';
import type { IDigitalTwin } from '../../../types/digitalTwin';
import { TWIN_RELATION_LABELS, TWIN_TYPE_LABELS } from '../../../types/digitalTwin';

export interface UseTwinsGraphOptions {
    readonly twins: readonly IDigitalTwin[];
    readonly searchQuery?: string;
    readonly typeFilter?: string;
}

const TYPE_COLORS: Record<string, string> = {
    equipment: '#3b82f6',
    tank: '#f59e0b',
    conveyor: '#10b981',
    warehouse: '#8b5cf6',
    custom: '#06b6d4',
};

const DEFAULT_NODE_COLOR = '#6b7280';

/**
 * Хук подготовки реактивной модели данных и настроек ECharts Graph для топологии двойников.
 */
export function useTwinsGraph({ twins, searchQuery = '', typeFilter = 'all' }: UseTwinsGraphOptions) {
    const { theme } = useTheme();
    const isDark = theme === 'dark';

    const q = searchQuery.trim().toLowerCase();

    return useMemo(() => {
        const textColor = isDark ? '#f3f4f6' : '#111827';
        const mutedTextColor = isDark ? '#9ca3af' : '#6b7280';
        const edgeColor = isDark ? 'rgba(255, 255, 255, 0.25)' : 'rgba(0, 0, 0, 0.25)';
        const tooltipBg = isDark ? 'rgba(24, 24, 27, 0.95)' : 'rgba(255, 255, 255, 0.95)';
        const tooltipBorder = isDark ? '#3f3f46' : '#e5e7eb';

        // Формируем список категорий для легенды
        const categories = Object.entries(TWIN_TYPE_LABELS).map(([key, label]) => ({
            name: label,
            itemStyle: { color: TYPE_COLORS[key] || DEFAULT_NODE_COLOR },
        }));

        const typeToIndexMap = new Map<string, number>(
            Object.keys(TWIN_TYPE_LABELS).map((key, idx) => [key, idx]),
        );

        // Узлы (Nodes)
        const nodes = twins.map((twin) => {
            const telemetryCount = twin.telemetry?.length ?? 0;
            const componentsCount = Object.keys(twin.components ?? {}).length;
            const nodeColor = TYPE_COLORS[twin.type] || DEFAULT_NODE_COLOR;

            // Подсветка совпадения поиска
            const matchesSearch =
                !q ||
                twin.name.toLowerCase().includes(q) ||
                twin.twin_id.toLowerCase().includes(q) ||
                (twin.dtdl_model_id && twin.dtdl_model_id.toLowerCase().includes(q));

            const matchesType = typeFilter === 'all' || twin.type === typeFilter;
            const isDimmed = !matchesSearch || !matchesType;

            // Размер узла зависит от числа потоков телеметрии (44px..68px)
            const symbolSize = Math.min(68, Math.max(44, 44 + telemetryCount * 3));

            return {
                id: twin.twin_id,
                name: twin.name,
                category: typeToIndexMap.get(twin.type) ?? 0,
                symbolSize,
                itemStyle: {
                    color: nodeColor,
                    opacity: isDimmed ? 0.2 : 1,
                    borderColor: isDark ? '#18181b' : '#ffffff',
                    borderWidth: 2,
                    shadowBlur: isDimmed ? 0 : 8,
                    shadowColor: nodeColor + '40',
                },
                label: {
                    show: true,
                    position: 'bottom',
                    formatter: '{b}',
                    color: isDimmed ? mutedTextColor : textColor,
                    fontSize: 12,
                    fontWeight: 500,
                },
                // Метаданные для тултипа и обработчиков клика
                twinData: {
                    twinId: twin.twin_id,
                    name: twin.name,
                    type: twin.type,
                    dtdlModelId: twin.dtdl_model_id,
                    telemetryCount,
                    componentsCount,
                    relationshipsCount: twin.relationships?.length ?? 0,
                },
            };
        });

        // Ребра (Edges / Relationships)
        const validTwinIds = new Set(twins.map((t) => t.twin_id));
        const edges: Array<{
            source: string;
            target: string;
            value: string;
            label: { show: boolean; formatter: string; fontSize: number; color: string };
            lineStyle: { width: number; curveness: number; color: string; opacity: number };
            edgeData: { sourceName: string; targetName: string; relationName: string };
        }> = [];

        const twinNameMap = new Map<string, string>(twins.map((t) => [t.twin_id, t.name]));

        for (const twin of twins) {
            for (const rel of twin.relationships || []) {
                if (!validTwinIds.has(rel.target_twin_id)) continue;

                const relationLabel = TWIN_RELATION_LABELS[rel.name] || rel.name;
                const sourceName = twin.name;
                const targetName = twinNameMap.get(rel.target_twin_id) || rel.target_twin_id;

                edges.push({
                    source: twin.twin_id,
                    target: rel.target_twin_id,
                    value: rel.name,
                    label: {
                        show: true,
                        formatter: rel.name,
                        fontSize: 10,
                        color: mutedTextColor,
                    },
                    lineStyle: {
                        width: 2,
                        curveness: 0.15,
                        color: edgeColor,
                        opacity: 0.8,
                    },
                    edgeData: {
                        sourceName,
                        targetName,
                        relationName: relationLabel,
                    },
                });
            }
        }

        const chartOption = {
            backgroundColor: 'transparent',
            tooltip: {
                trigger: 'item',
                backgroundColor: tooltipBg,
                borderColor: tooltipBorder,
                textStyle: { color: textColor, fontSize: 12 },
                formatter: (params: any) => {
                    if (params.dataType === 'node') {
                        const d = params.data.twinData;
                        const typeLabel = TWIN_TYPE_LABELS[d.type] || d.type;
                        return `
                            <div style="font-weight: 600; margin-bottom: 4px;">${d.name}</div>
                            <div style="font-size: 11px; color: ${mutedTextColor}; font-family: monospace;">${d.twinId}</div>
                            <div style="font-size: 11px; color: ${mutedTextColor}; margin-bottom: 6px;">DTMI: ${d.dtdlModelId}</div>
                            <hr style="border: none; border-top: 1px solid ${tooltipBorder}; margin: 4px 0;" />
                            <div style="font-size: 11px;">Тип: <b>${typeLabel}</b></div>
                            <div style="font-size: 11px;">Телеметрия: <b>${d.telemetryCount}</b></div>
                            <div style="font-size: 11px;">Компоненты: <b>${d.componentsCount}</b></div>
                            <div style="font-size: 11px;">Связи: <b>${d.relationshipsCount}</b></div>
                            <div style="margin-top: 6px; font-size: 10px; color: #3b82f6;">Кликните для редактирования</div>
                        `;
                    }
                    if (params.dataType === 'edge') {
                        const e = params.data.edgeData;
                        return `
                            <div style="font-weight: 600;">Связь: ${e.relationName}</div>
                            <div style="font-size: 11px; margin-top: 4px;">Откуда: <b>${e.sourceName}</b></div>
                            <div style="font-size: 11px;">Куда: <b>${e.targetName}</b></div>
                        `;
                    }
                    return '';
                },
            },
            legend: {
                data: categories.map((c) => c.name),
                textStyle: { color: mutedTextColor, fontSize: 11 },
                top: 8,
                left: 12,
            },
            series: [
                {
                    name: 'Топология цифровых двойников',
                    type: 'graph',
                    layout: 'force',
                    data: nodes,
                    links: edges,
                    categories,
                    roam: true,
                    draggable: true,
                    focusNodeAdjacency: true,
                    edgeSymbol: ['none', 'arrow'],
                    edgeSymbolSize: [0, 8],
                    force: {
                        repulsion: 280,
                        edgeLength: [90, 180],
                        gravity: 0.1,
                    },
                    emphasis: {
                        focus: 'adjacency',
                        lineStyle: {
                            width: 3.5,
                            color: '#3b82f6',
                        },
                    },
                },
            ],
        };

        return {
            nodesCount: nodes.length,
            edgesCount: edges.length,
            chartOption,
        };
    }, [twins, q, typeFilter, isDark]);
}
