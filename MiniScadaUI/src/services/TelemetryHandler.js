/**
 * Слой маршрутизации и бизнес-логики входящих сообщений телеметрии.
 *
 * Обязанности:
 * - Управление жизненным циклом SSEClient.
 * - Периодический активный health-check бэкенда для мгновенного обнаружения падения сервера.
 * - Прием сырых сообщений и маршрутизация по типам (telemetry, ping, system).
 * - Обновление состояния в Zustand useTelemetryStore (channels, devices, isConnected).
 */

import { SSEClient } from './SSEClient.js';
import { useTelemetryStore } from '../store/useTelemetryStore.js';

// URL по умолчанию: сначала переменная окружения, затем относительный путь через origin или 5001
const DEFAULT_SSE_URL =
    (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SSE_URL) ||
    (typeof window !== 'undefined' && window.location?.origin
        ? `${window.location.origin}/api/events`
        : 'http://localhost:5001/api/events');

const DEFAULT_HEALTH_URL =
    (typeof import.meta !== 'undefined' && import.meta.env?.VITE_HEALTH_URL) ||
    (typeof window !== 'undefined' && window.location?.origin
        ? `${window.location.origin}/api/health`
        : 'http://localhost:5001/api/health');

export class TelemetryHandler {
    /**
     * @param {string} [url=DEFAULT_SSE_URL] - URL адрес SSE потока бэкенда
     * @param {Object} [options]
     * @param {string} [options.healthUrl=DEFAULT_HEALTH_URL] - URL для health-check эндпоинта
     * @param {boolean} [options.enableHealthCheck=true] - Включить периодический health-check
     * @param {number} [options.healthCheckIntervalMs=3000] - Период проверки здоровья бэкенда
     */
    constructor(url = DEFAULT_SSE_URL, options = {}) {
        this.url = url;
        this.healthUrl = options.healthUrl || DEFAULT_HEALTH_URL;
        this.enableHealthCheck = options.enableHealthCheck !== false;
        this.healthCheckIntervalMs = options.healthCheckIntervalMs || 3000;

        this.client = new SSEClient(url);
        this.unsubscribeList = [];
        this.isRunning = false;
        this.healthCheckTimer = null;
    }

    /**
     * Запускает прослушивание потока телеметрии и привязку к Zustand store.
     */
    start() {
        if (this.isRunning) {
            console.warn('[TelemetryHandler] Сервис уже запущен');
            return;
        }

        this.isRunning = true;
        console.info(`[TelemetryHandler] Запуск обработки телеметрии по адресу: ${this.url}`);

        // 1. Привязка статуса подключения: onOpen -> isConnected = true
        const unbindOpen = this.client.addEventListener('open', () => {
            useTelemetryStore.getState().setConnectionStatus(true);
        });

        // 2. Привязка ошибок: onError -> isConnected = false
        const unbindError = this.client.addEventListener('error', () => {
            useTelemetryStore.getState().setConnectionStatus(false);
        });

        // 3. Обработка стандартных сообщений onmessage
        const unbindMessage = this.client.addEventListener('message', (event) => {
            this._handleRawMessage(event.data, 'message');
        });

        // 4. Обработка именованных событий (если сервер шлет event: telemetry)
        const unbindTelemetry = this.client.addEventListener('telemetry', (event) => {
            this._handleRawMessage(event.data, 'telemetry');
        });

        // 5. Обработка системных событий и пингов (event: ping, event: system)
        const unbindPing = this.client.addEventListener('ping', (event) => {
            this._handleRawMessage(event.data, 'ping');
        });

        const unbindSystem = this.client.addEventListener('system', (event) => {
            this._handleRawMessage(event.data, 'system');
        });

        this.unsubscribeList = [
            unbindOpen,
            unbindError,
            unbindMessage,
            unbindTelemetry,
            unbindPing,
            unbindSystem,
        ];

        // Инициируем сетевое подключение SSE
        this.client.connect();

        // Запускаем фоновый опрос здоровья бэкенда
        if (this.enableHealthCheck) {
            this._startHealthCheck();
        }
    }

    /**
     * Останавливает сервис и отписывается от событий.
     */
    stop() {
        this.isRunning = false;
        this._stopHealthCheck();

        this.unsubscribeList.forEach((fn) => {
            try {
                fn();
            } catch (err) {
                console.error('[TelemetryHandler] Ошибка при отписке слушателя:', err);
            }
        });
        this.unsubscribeList = [];

        this.client.disconnect();
        useTelemetryStore.getState().setConnectionStatus(false);
        console.info('[TelemetryHandler] Обработка телеметрии остановлена');
    }

    /**
     * Периодический health-check эндпоинта бэкенда /api/health.
     * @private
     */
    _startHealthCheck() {
        this._stopHealthCheck();

        const runHealthCheck = async () => {
            if (!this.isRunning) return;

            try {
                let signal;
                if (
                    typeof AbortSignal !== 'undefined' &&
                    typeof AbortSignal.timeout === 'function'
                ) {
                    signal = AbortSignal.timeout(2000);
                }

                const res = await fetch(this.healthUrl, { signal });
                if (res.ok) {
                    const data = await res.json();
                    if (data && data.status === 'UP') {
                        useTelemetryStore.getState().setConnectionStatus(true);
                        // Если SSE оборвался, но сервер ожил - форсируем переподключение
                        if (
                            this.client &&
                            !this.client.isConnected &&
                            !this.client.isManuallyClosed
                        ) {
                            this.client.connect();
                        }
                        return;
                    }
                }
                useTelemetryStore.getState().setConnectionStatus(false);
            } catch {
                // Бэкенд упал или недоступен
                useTelemetryStore.getState().setConnectionStatus(false);
            }
        };

        // Выполняем первичную проверку сразу при старте
        runHealthCheck();

        // Запускаем периодическую проверку с интервалом
        this.healthCheckTimer = setInterval(runHealthCheck, this.healthCheckIntervalMs);
    }

    /**
     * @private
     */
    _stopHealthCheck() {
        if (this.healthCheckTimer) {
            clearInterval(this.healthCheckTimer);
            this.healthCheckTimer = null;
        }
    }

    /**
     * Разбор и маршрутизация сырого сообщения от сервера.
     *
     * @private
     * @param {string} rawData
     * @param {string} eventType
     */
    _handleRawMessage(rawData, eventType) {
        if (!rawData) return;

        // Игнорируем комментарии keep-alive протокола SSE (на случай прямого проброса)
        if (typeof rawData === 'string' && rawData.trim().startsWith(':')) {
            return;
        }

        let payload;
        try {
            payload = JSON.parse(rawData);
        } catch (parseErr) {
            console.warn('[TelemetryHandler] Получено не-JSON сообщение:', rawData, parseErr);
            return;
        }

        // Определение типа сообщения
        const type = payload?.event || payload?.type || eventType;

        switch (type) {
            case 'ping':
                console.info('[TelemetryHandler] Получен ping от сервера:', payload);
                break;

            case 'system':
                console.info('[TelemetryHandler] Получено системное сообщение:', payload);
                break;

            case 'telemetry':
            case 'message':
            default:
                // TODO: реализовать валидацию входящих данных по DTO-схемам
                try {
                    useTelemetryStore.getState().updateTelemetry(payload);
                } catch (updateErr) {
                    console.error(
                        '[TelemetryHandler] Ошибка при обновлении Zustand store:',
                        updateErr,
                    );
                }
                break;
        }
    }
}

// Глобальный синглтон для удобного вызова в React
export const telemetryHandler = new TelemetryHandler();

/**
 * React Helper: запускает TelemetryHandler и возвращает функцию очистки для useEffect.
 *
 * @param {string} [url]
 * @param {Object} [options]
 * @returns {() => void} cleanup
 */
export function initTelemetryService(url, options) {
    const handler =
        url || options ? new TelemetryHandler(url || DEFAULT_SSE_URL, options) : telemetryHandler;
    handler.start();
    return () => {
        handler.stop();
    };
}
