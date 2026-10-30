import type { IDeviceConfigCompat } from '../utils/deviceAdapter.ts';
import type { IDigitalTwin } from './digitalTwin.ts';
import type { IDashboardConfig } from './monitoring.ts';

/**
 * Краткая сводка рабочего пространства для списков и селекторов.
 */
export interface IWorkspaceSummary {
    readonly workspace_id: string;
    readonly name: string;
    readonly description?: string | null;
    readonly is_active: boolean;
    readonly device_count?: number;
    readonly twin_count?: number;
    readonly created_at?: string;
    readonly updated_at?: string;
}

/**
 * Полное рабочее пространство, включающее конфигурации устройств, цифровых двойников и дашборда мониторинга.
 */
export interface IWorkspace extends IWorkspaceSummary {
    readonly devices: readonly IDeviceConfigCompat[];
    readonly twins: readonly IDigitalTwin[];
    readonly dashboard?: IDashboardConfig;
}

/**
 * Полезная нагрузка запроса создания/обновления рабочего пространства.
 */
export interface IWorkspaceSavePayload {
    readonly name: string;
    readonly description?: string;
    readonly is_active?: boolean;
    readonly devices: readonly IDeviceConfigCompat[];
    readonly twins: readonly IDigitalTwin[];
    readonly dashboard?: IDashboardConfig;
}

/**
 * Ответ REST API для списка или одного рабочего пространства.
 */
export interface IWorkspacesApiResponse {
    readonly count: number;
    readonly active_id?: string | null;
    readonly workspace?: IWorkspace;
    readonly workspaces: readonly IWorkspaceSummary[];
}
