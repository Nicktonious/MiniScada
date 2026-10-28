/**
 * Инфраструктурный транспортный слой для работы с нативным Server-Sent Events (EventSource).
 *
 * Обязанности:
 * - Установка сетевого соединения по заданному URL.
 * - Ручной fallback-реконнект с экспоненциальным backoff при фатальных сетевых ошибках.
 * - Логирование статусов подключения, обрывов и ошибок.
 * - Регистрация внешних слушателей событий без привязки к React/Zustand.
 */

export class SSEClient {
    /**
     * @param {string} url - URL эндпоинта SSE (например, /api/events)
     * @param {Object} [options]
     * @param {number} [options.reconnectInterval=3000] - Базовый интервал реконнекта (мс)
     * @param {number} [options.maxReconnectInterval=15000] - Максимальный интервал backoff (мс)
     * @param {boolean} [options.withCredentials=false]
     */
    constructor(url, options = {}) {
        this.url = url;
        this.reconnectInterval = options.reconnectInterval || 3000;
        this.maxReconnectInterval = options.maxReconnectInterval || 15000;
        this.withCredentials = Boolean(options.withCredentials);

        this.eventSource = null;
        this.isConnected = false;
        this.isManuallyClosed = false;
        this.currentBackoff = this.reconnectInterval;
        this.reconnectTimer = null;

        // Реестры обработчиков
        this.messageListeners = new Set();
        this.openListeners = new Set();
        this.errorListeners = new Set();
        this.namedEventListeners = new Map(); // eventName -> Set<callback>
    }

    /**
     * Устанавливает соединение EventSource с сервером.
     */
    connect() {
        // Если соединение уже открыто или находится в процессе установки - не разрываем его
        if (this.eventSource && this.eventSource.readyState !== 2 /* EventSource.CLOSED */) {
            return;
        }

        if (this.eventSource) {
            this._cleanupEventSource();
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
                this.openListeners.forEach((listener) => {
                    try {
                        listener(event);
                    } catch (err) {
                        console.error('[SSEClient] Ошибка в onopen слушателе:', err);
                    }
                });
            };

            // 2. Получение стандартного сообщения (без явного поля 'event:')
            this.eventSource.onmessage = (event) => {
                this.messageListeners.forEach((listener) => {
                    try {
                        listener(event);
                    } catch (err) {
                        console.error('[SSEClient] Ошибка в onmessage слушателе:', err);
                    }
                });
            };

            // 3. Обработка сетевых ошибок
            this.eventSource.onerror = (event) => {
                this.isConnected = false;
                const readyState = this.eventSource?.readyState;
                console.error(
                    `[SSEClient] Ошибка соединения с ${this.url} (readyState: ${readyState})`,
                );

                this.errorListeners.forEach((listener) => {
                    try {
                        listener(event);
                    } catch (err) {
                        console.error('[SSEClient] Ошибка в onerror слушателе:', err);
                    }
                });

                // Если состояние CLOSED (фатальная ошибка или отказ в подключении),
                // нативный браузерный реконнект может остановиться, активируем ручной fallback
                if (readyState === EventSource.CLOSED && !this.isManuallyClosed) {
                    console.warn(
                        '[SSEClient] Нативный EventSource перешел в статус CLOSED. Запуск ручного таймера реконнекта.',
                    );
                    this._scheduleReconnect();
                }
            };

            // 4. Подключение ранее зарегистрированных именованных событий
            this.namedEventListeners.forEach((listeners, eventName) => {
                this.eventSource.addEventListener(eventName, (e) => {
                    listeners.forEach((fn) => {
                        try {
                            fn(e);
                        } catch (err) {
                            console.error(
                                `[SSEClient] Ошибка в обработчике события '${eventName}':`,
                                err,
                            );
                        }
                    });
                });
            });
        } catch (err) {
            console.error(
                `[SSEClient] Критическая ошибка создания EventSource для ${this.url}:`,
                err,
            );
            this.isConnected = false;
            this._scheduleReconnect();
        }
    }

    /**
     * Добавляет слушателя событий.
     * @param {string} eventName - 'message', 'open', 'error' или кастомное имя события
     * @param {(event: any) => void} callback
     * @returns {() => void} Функция отписки
     */
    addEventListener(eventName, callback) {
        if (typeof callback !== 'function') return () => {};

        if (eventName === 'message') {
            this.messageListeners.add(callback);
            return () => this.messageListeners.delete(callback);
        }
        if (eventName === 'open') {
            this.openListeners.add(callback);
            return () => this.openListeners.delete(callback);
        }
        if (eventName === 'error') {
            this.errorListeners.add(callback);
            return () => this.errorListeners.delete(callback);
        }

        // Именованные SSE-события (event: telemetry, event: ping...)
        if (!this.namedEventListeners.has(eventName)) {
            this.namedEventListeners.set(eventName, new Set());
            if (this.eventSource) {
                this.eventSource.addEventListener(eventName, (e) => {
                    const listeners = this.namedEventListeners.get(eventName);
                    if (listeners) {
                        listeners.forEach((fn) => {
                            try {
                                fn(e);
                            } catch (err) {
                                console.error(
                                    `[SSEClient] Ошибка в кастомном обработчике '${eventName}':`,
                                    err,
                                );
                            }
                        });
                    }
                });
            }
        }
        this.namedEventListeners.get(eventName).add(callback);

        return () => {
            const set = this.namedEventListeners.get(eventName);
            if (set) {
                set.delete(callback);
            }
        };
    }

    /**
     * Удаляет слушателя событий.
     * @param {string} eventName
     * @param {(event: any) => void} callback
     */
    removeEventListener(eventName, callback) {
        if (eventName === 'message') {
            this.messageListeners.delete(callback);
        } else if (eventName === 'open') {
            this.openListeners.delete(callback);
        } else if (eventName === 'error') {
            this.errorListeners.delete(callback);
        } else if (this.namedEventListeners.has(eventName)) {
            this.namedEventListeners.get(eventName).delete(callback);
        }
    }

    /**
     * Закрывает соединение с сервером и предотвращает повторные реконнекты.
     */
    disconnect() {
        this.isManuallyClosed = true;
        if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
        }
        this._cleanupEventSource();
        this.isConnected = false;
        console.info(`[SSEClient] Соединение с ${this.url} закрыто клиентом`);
    }

    /**
     * Запланировать ручной реконнект с backoff.
     * @private
     */
    _scheduleReconnect() {
        if (this.isManuallyClosed) return;
        if (this.reconnectTimer) return;

        this._cleanupEventSource();

        console.warn(
            `[SSEClient] Планирование повторного подключения через ${this.currentBackoff} мс к ${this.url}`,
        );
        this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            if (!this.isManuallyClosed) {
                this.connect();
            }
        }, this.currentBackoff);

        // Увеличение задержки в 1.5 раза вплоть до maxReconnectInterval
        this.currentBackoff = Math.min(
            Math.round(this.currentBackoff * 1.5),
            this.maxReconnectInterval,
        );
    }

    /**
     * @private
     */
    _cleanupEventSource() {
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
