/**
 * Инфраструктурный транспортный слой для работы с нативным Server-Sent Events (EventSource).
 *
 * Обязанности:
 * - Установка сетевого соединения по заданному URL.
 * - Ручной fallback-реконнект с экспоненциальным backoff при фатальных сетевых ошибках.
 * - Логирование статусов подключения, обрывов и ошибок.
 * - Регистрация внешних слушателей событий без привязки к React/Zustand.
 */

export interface ISSEClientOptions {
    readonly reconnectInterval?: number;
    readonly maxReconnectInterval?: number;
    readonly withCredentials?: boolean;
}

export type SSEEventListener = (event: MessageEvent | Event) => void;

export class SSEClient {
    public readonly url: string;
    public readonly reconnectInterval: number;
    public readonly maxReconnectInterval: number;
    public readonly withCredentials: boolean;

    public eventSource: EventSource | null = null;
    public isConnected = false;
    public isManuallyClosed = false;

    private currentBackoff: number;
    private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    private readonly listeners = new Map<string, Set<SSEEventListener>>();

    constructor(url: string, options: ISSEClientOptions = {}) {
        this.url = url;
        this.reconnectInterval = options.reconnectInterval ?? 3000;
        this.maxReconnectInterval = options.maxReconnectInterval ?? 15000;
        this.withCredentials = Boolean(options.withCredentials);
        this.currentBackoff = this.reconnectInterval;
    }

    /**
     * Устанавливает соединение EventSource с сервером.
     */
    public connect(): void {
        // Если соединение уже открыто или находится в процессе установки - не разрываем его
        if (this.eventSource && this.eventSource.readyState !== 2 /* EventSource.CLOSED */) {
            return;
        }

        if (this.eventSource) {
            this.cleanupEventSource();
        }

        this.isManuallyClosed = false;
        console.info(`[SSEClient] Инициализация подключения к ${this.url}`);

        try {
            this.eventSource = new EventSource(this.url, {
                withCredentials: this.withCredentials,
            });

            // 1. Успешное открытие соединения
            this.eventSource.onopen = (event) => {
                this.isConnected = true;
                this.currentBackoff = this.reconnectInterval;
                console.info(`[SSEClient] Соединение успешно установлено: ${this.url}`);
                this.dispatch('open', event);
            };

            // 2. Получение стандартного сообщения (onmessage)
            this.eventSource.onmessage = (event) => {
                this.dispatch('message', event);
            };

            // 3. Обработка сетевых ошибок
            this.eventSource.onerror = (event) => {
                this.isConnected = false;
                const readyState = this.eventSource?.readyState;
                console.error(
                    `[SSEClient] Ошибка соединения с ${this.url} (readyState: ${readyState})`,
                );
                this.dispatch('error', event);

                // Если состояние CLOSED, активируем ручной таймер реконнекта
                if (readyState === 2 /* EventSource.CLOSED */ && !this.isManuallyClosed) {
                    console.warn(
                        '[SSEClient] Нативный EventSource перешел в статус CLOSED. Запуск ручного таймера реконнекта.',
                    );
                    this.scheduleReconnect();
                }
            };

            // 4. Подключение зарегистрированных именованных событий
            for (const [eventName] of this.listeners) {
                if (eventName !== 'open' && eventName !== 'message' && eventName !== 'error') {
                    this.eventSource.addEventListener(eventName, (e) => {
                        this.dispatch(eventName, e);
                    });
                }
            }
        } catch (err) {
            console.error(
                `[SSEClient] Критическая ошибка создания EventSource для ${this.url}:`,
                err,
            );
            this.isConnected = false;
            this.scheduleReconnect();
        }
    }

    /**
     * Добавляет слушателя событий. Возвращает функцию отписки.
     */
    public addEventListener(eventName: string, callback: SSEEventListener): () => void {
        if (typeof callback !== 'function') {
            return () => {};
        }

        let set = this.listeners.get(eventName);
        if (!set) {
            set = new Set();
            this.listeners.set(eventName, set);

            if (
                this.eventSource &&
                eventName !== 'open' &&
                eventName !== 'message' &&
                eventName !== 'error'
            ) {
                this.eventSource.addEventListener(eventName, (e) => {
                    this.dispatch(eventName, e);
                });
            }
        }

        set.add(callback);

        return () => {
            this.removeEventListener(eventName, callback);
        };
    }

    /**
     * Удаляет слушателя событий.
     */
    public removeEventListener(eventName: string, callback: SSEEventListener): void {
        const set = this.listeners.get(eventName);
        if (set) {
            set.delete(callback);
            if (set.size === 0) {
                this.listeners.delete(eventName);
            }
        }
    }

    /**
     * Закрывает соединение с сервером и предотвращает повторные реконнекты.
     */
    public disconnect(): void {
        this.isManuallyClosed = true;
        if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
        }
        this.cleanupEventSource();
        this.isConnected = false;
        console.info(`[SSEClient] Соединение с ${this.url} закрыто клиентом`);
    }

    private dispatch(eventName: string, event: MessageEvent | Event): void {
        const set = this.listeners.get(eventName);
        if (!set) return;
        for (const listener of set) {
            try {
                listener(event);
            } catch (err) {
                console.error(`[SSEClient] Ошибка в обработчике '${eventName}':`, err);
            }
        }
    }

    private scheduleReconnect(): void {
        if (this.isManuallyClosed || this.reconnectTimer) {
            return;
        }

        this.cleanupEventSource();

        console.warn(
            `[SSEClient] Планирование повторного подключения через ${this.currentBackoff} мс к ${this.url}`,
        );

        this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            if (!this.isManuallyClosed) {
                this.connect();
            }
        }, this.currentBackoff);

        // Экспоненциальное увеличение задержки (x1.5) до максимума
        this.currentBackoff = Math.min(
            Math.round(this.currentBackoff * 1.5),
            this.maxReconnectInterval,
        );
    }

    private cleanupEventSource(): void {
        if (this.eventSource) {
            try {
                this.eventSource.close();
            } catch (e) {
                console.debug('[SSEClient] Исключение при закрытии EventSource:', e);
            }
            this.eventSource = null;
        }
    }
}
