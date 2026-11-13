/**
 * Спецификация цифрового двойника по стандарту Azure Digital Twins Definition Language (DTDL) v2.0.
 * Строгий контракт без дублирующих полей:
 * - Telemetry (read-only поток временных рядов Modbus AI/DI);
 * - Properties (разделение на Desired уставки и Reported факт/паспорт);
 * - Components (модульная иерархическая композиция узлов из интерфейсов);
 * - Relationships (топологический граф связей между двойниками).
 */

export type TwinNodeType = 'equipment' | 'tank' | 'warehouse' | 'conveyor' | 'custom';

export type DTDLSchemaType =
    | 'double'
    | 'float'
    | 'integer'
    | 'long'
    | 'boolean'
    | 'string'
    | 'dateTime';

export type PropertyScalarValue = string | number | boolean;

export interface IChannelBinding {
    readonly device_id: string;
    readonly channel_id: string;
}

/**
 * Поток телеметрии цифрового двойника по спецификации DTDL (read-only).
 */
export interface IDTDLTelemetry {
    readonly name: string;
    readonly label?: string;
    readonly schema: DTDLSchemaType;
    readonly unit?: string;
    readonly binding: IChannelBinding;
}

/**
 * Желаемое состояние / уставка параметра (SCADA Setpoint).
 */
export interface IPropertyDesired {
    readonly value: PropertyScalarValue;
    readonly schema?: DTDLSchemaType;
    readonly unit?: string;
}

/**
 * Фактически подтвержденное состояние из регистров Modbus или паспорта агрегата.
 */
export interface IPropertyReported {
    readonly value?: PropertyScalarValue;
    readonly schema?: DTDLSchemaType;
    readonly unit?: string;
    readonly binding?: IChannelBinding;
    readonly last_sync?: string;
}

/**
 * Свойства цифрового двойника: строгое разделение на Desired и Reported.
 */
export interface ITwinProperties {
    readonly desired: Record<string, IPropertyDesired>;
    readonly reported: Record<string, IPropertyReported>;
}

/**
 * Компонент сложного двойника (вложенный узел, собираемый из интерфейса).
 */
export interface ITwinComponent {
    readonly name: string;
    readonly component_model: string;
    readonly description?: string;
    readonly telemetry: readonly IDTDLTelemetry[];
    readonly properties: ITwinProperties;
}

/**
 * Топологическая связь между двойниками (DTDL Relationship).
 */
export interface ITwinRelationship {
    readonly name: string;
    readonly target_twin_id: string;
    readonly properties?: Record<string, unknown>;
}

/**
 * Спецификация цифрового двойника в стандарте Azure DTDL v2.0.
 */
export interface IDigitalTwin {
    readonly schema_version: '2.0' | string;
    readonly twin_id: string;
    readonly name: string;
    readonly dtdl_model_id: string;
    readonly type: TwinNodeType | string;
    readonly description?: string;
    readonly telemetry: readonly IDTDLTelemetry[];
    readonly properties: ITwinProperties;
    readonly components: Record<string, ITwinComponent>;
    readonly relationships: readonly ITwinRelationship[];
}

export const DEFAULT_TWIN_TYPE: TwinNodeType = 'equipment';
export const DEFAULT_RELATION_TYPE = 'feeds_into';

export const TWIN_TYPE_LABELS: Record<string, string> = {
    equipment: 'Оборудование / Агрегат',
    tank: 'Резервуар / Контур',
    warehouse: 'Склад / Хранилище',
    conveyor: 'Конвейер / Линия',
    custom: 'Пользовательский узел',
};

export const TWIN_RELATION_LABELS: Record<string, string> = {
    feeds_into: 'Подает в (feeds_into)',
    consumes_from: 'Потребляет из (consumes_from)',
    is_part_of: 'Входит в состав (is_part_of)',
    depends_on: 'Зависит от (depends_on)',
};

export interface IResolvedTwinBinding {
    readonly path: string;
    readonly role: string;
    readonly label?: string;
    readonly schema?: DTDLSchemaType;
    readonly unit?: string;
    readonly binding: IChannelBinding;
    readonly kind: 'telemetry' | 'property' | 'component_telemetry' | 'component_property';
}

/**
 * Извлекает все физические привязки к Modbus-каналам из двойника:
 * - Корневая телеметрия (twin.telemetry);
 * - Reported свойства с привязкой (twin.properties.reported);
 * - Телеметрия и свойства вложенных компонентов (twin.components).
 */
export function extractAllTwinBindings(twin: IDigitalTwin): IResolvedTwinBinding[] {
    const list: IResolvedTwinBinding[] = [];

    // 1. Корневая телеметрия
    for (const t of twin.telemetry || []) {
        if (t?.binding?.device_id && t?.binding?.channel_id) {
            list.push({
                path: `telemetry.${t.name}`,
                role: t.name,
                label: t.label,
                schema: t.schema,
                unit: t.unit,
                binding: t.binding,
                kind: 'telemetry',
            });
        }
    }

    // 2. Reported свойства с привязкой к Modbus
    if (twin.properties?.reported) {
        for (const [propName, prop] of Object.entries(twin.properties.reported)) {
            if (prop?.binding?.device_id && prop?.binding?.channel_id) {
                list.push({
                    path: `properties.reported.${propName}`,
                    role: propName,
                    label: propName,
                    schema: prop.schema,
                    unit: prop.unit,
                    binding: prop.binding,
                    kind: 'property',
                });
            }
        }
    }

    // 3. Компоненты
    if (twin.components) {
        for (const [compKey, comp] of Object.entries(twin.components)) {
            for (const t of comp.telemetry || []) {
                if (t?.binding?.device_id && t?.binding?.channel_id) {
                    list.push({
                        path: `components.${compKey}.telemetry.${t.name}`,
                        role: `${compKey}.${t.name}`,
                        label: t.label ? `${comp.name}: ${t.label}` : `${comp.name}: ${t.name}`,
                        schema: t.schema,
                        unit: t.unit,
                        binding: t.binding,
                        kind: 'component_telemetry',
                    });
                }
            }
            if (comp.properties?.reported) {
                for (const [propName, prop] of Object.entries(comp.properties.reported)) {
                    if (prop?.binding?.device_id && prop?.binding?.channel_id) {
                        list.push({
                            path: `components.${compKey}.properties.reported.${propName}`,
                            role: `${compKey}.${propName}`,
                            label: `${comp.name}: ${propName}`,
                            schema: prop.schema,
                            unit: prop.unit,
                            binding: prop.binding,
                            kind: 'component_property',
                        });
                    }
                }
            }
        }
    }

    return list;
}

/**
 * Извлекает массив цифровых двойников из импортируемого JSON (массив или { twins: [...] }).
 */
export function parseDigitalTwinsJsonPayload(raw: unknown): IDigitalTwin[] {
    if (Array.isArray(raw)) {
        return raw.filter(
            (item): item is IDigitalTwin =>
                Boolean(item && typeof item === 'object' && 'twin_id' in item),
        );
    }
    if (raw && typeof raw === 'object') {
        const obj = raw as Record<string, unknown>;
        if (Array.isArray(obj.twins)) {
            return obj.twins.filter(
                (item): item is IDigitalTwin =>
                    Boolean(item && typeof item === 'object' && 'twin_id' in item),
            );
        }
        if ('twin_id' in obj) {
            return [obj as unknown as IDigitalTwin];
        }
    }
    return [];
}

/**
 * Узел топологического графа цифровых двойников.
 */
export interface ITwinGraphNode {
    readonly id: string;
    readonly label: string;
    readonly type: string;
    readonly dtdl_model_id: string;
    readonly telemetry_count: number;
    readonly components_count: number;
}

/**
 * Направленное ребро топологического графа связей цифровых двойников.
 */
export interface ITwinGraphEdge {
    readonly source: string;
    readonly target: string;
    readonly name: string;
    readonly relation_type: string;
    readonly properties?: Record<string, unknown>;
}

/**
 * Данные топологического графа, возвращаемые бэкендом (GET /api/twins/graph).
 */
export interface ITwinsGraphData {
    readonly nodes: readonly ITwinGraphNode[];
    readonly edges: readonly ITwinGraphEdge[];
}
