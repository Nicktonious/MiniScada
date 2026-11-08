/**
 * Слой маршрутизации и бизнес-логики входящих сообщений телеметрии.
 *
 * Обязанности:
 * - Управление жизненным циклом SSEClient.
 * - Прием сообщений и обновление состояния в Zustand useTelemetryStore.
 */

import { SSEClient, type ISSEClientOptions } from '../api/SSEClient.ts';
import { useTelemetryStore } from '../store/useTelemetryStore.ts';
import { API_BASE_URL } from '../api/apiClient.ts';
import type { ITelemetrySnapshot } from '../types/telemetry.ts';

const DEFAULT_SSE_URL = `${API_BASE_URL}/events`;

export interface ITelemetryHandlerOptions extends ISSEClientOptions {
    /** Колбэк обновления данных телеметрии (по умолчанию useTelemetryStore.getState().updateTelemetry) */
    readonly onTelemetry?: (snapshot: ITelemetrySnapshot) => void;
    /** Колбэк изменения статуса связи (по умолчанию useTelemetryStore.getState().setConnectionStatus) */
    readonly onConnectionChange?: (isConnected: boolean) => void;
}

export class TelemetryHandler {
    public readonly url: string;
    public readonly client: SSEClient;
    public isRunning = false;

    private readonly onTelemetry: (snapshot: ITelemetrySnapshot) => void;
    private readonly onConnectionChange: (isConnected: boolean) => void;
    private unsubscribeList: Array<() => void> = [];

    constructor(url: string = DEFAULT_SSE_URL, options: ITelemetryHandlerOptions = {}) {
        this.url = url;
        this.client = new SSEClient(url, options);

        this.onTelemetry =
            options.onTelemetry ??
            ((snapshot) => {
                useTelemetryStore.getState().updateTelemetry(snapshot);
            });

        this.onConnectionChange =
            options.onConnectionChange ??
            ((isConnected) => {
                useTelemetryStore.getState().setConnectionStatus(isConnected);
            });
    }

    /**
     * Запускает прослушивание потока телеметрии.
     */
    public start(): void {
        if (this.isRunning) {
            console.warn('[TelemetryHandler] Сервис уже запущен');
            return;
        }

        this.isRunning = true;
        console.info(`[TelemetryHandler] Запуск обработки телеметрии по адресу: ${this.url}`);

        const unbindOpen = this.client.addEventListener('open', () => {
            this.onConnectionChange(true);
        });

        const unbindError = this.client.addEventListener('error', () => {
            this.onConnectionChange(false);
        });

        const unbindMessage = this.client.addEventListener('message', (event) => {
            const rawData = (event as MessageEvent).data;
            if (!rawData) return;

            try {
                // TODO: add zod/typebox validation
                const snapshot = (
                    typeof rawData === 'string' ? JSON.parse(rawData) : rawData
                ) as ITelemetrySnapshot;
                this.onTelemetry(snapshot);
            } catch (parseErr) {
                console.warn('[TelemetryHandler] Ошибка парсинга сообщения телеметрии:', parseErr);
            }
        });

        this.unsubscribeList = [unbindOpen, unbindError, unbindMessage];
        this.client.connect();
    }

    /**
     * Останавливает сервис и отписывается от событий.
     */
    public stop(): void {
        this.isRunning = false;

        for (const unbind of this.unsubscribeList) {
            try {
                unbind();
            } catch (err) {
                console.error('[TelemetryHandler] Ошибка при отписке слушателя:', err);
            }
        }
        this.unsubscribeList = [];

        this.client.disconnect();
        this.onConnectionChange(false);
        console.info('[TelemetryHandler] Обработка телеметрии остановлена');
    }
}

// Глобальный синглтон для вызова в React
export const telemetryHandler = new TelemetryHandler();

/**
 * React Helper: запускает TelemetryHandler и возвращает функцию очистки для useEffect.
 */
export function initTelemetryService(url?: string, options?: ITelemetryHandlerOptions): () => void {
    const handler =
        url || options ? new TelemetryHandler(url || DEFAULT_SSE_URL, options) : telemetryHandler;
    handler.start();
    return () => {
        handler.stop();
    };
}
