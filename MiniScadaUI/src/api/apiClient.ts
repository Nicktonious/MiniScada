// Определение интерфейса для кастомных конфигураций запроса, расширяющего стандартный RequestInit
interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
    body?: any;
}

// Интерфейс для структурированных ошибок сервера (например, при 400, 404, 500)
export interface ApiErrorResponse {
    status: number;
    statusText: string;
    data: any;
}

/**
 * Извлекает читаемый текст ошибки из ApiErrorResponse, Error или произвольного объекта.
 * Приоритет отдается полю detail (FastAPI) и error.
 */
export function getApiErrorMessage(error: unknown, fallbackMessage = 'Неизвестная ошибка'): string {
    if (!error) return fallbackMessage;
    if (typeof error === 'object' && error !== null) {
        const apiErr = error as Partial<ApiErrorResponse>;
        if (apiErr.data && typeof apiErr.data === 'object') {
            const payload = apiErr.data as { detail?: string; error?: string };
            if (payload.detail) return payload.detail;
            if (payload.error) return payload.error;
        }
        if (typeof apiErr.data === 'string' && apiErr.data.trim()) {
            return apiErr.data;
        }
        if (apiErr.statusText) {
            return `${apiErr.statusText} (${apiErr.status ?? 0})`;
        }
    }
    if (error instanceof Error) {
        return error.message;
    }
    return String(error);
}

export class ApiClient {
    private baseUrl: string;
    private defaultOptions: ApiRequestOptions;

    /**
     * @param baseUrl - Базовый URL вашего API (например, 'https://example.com')
     * @param defaultOptions - Глобальные настройки fetch (например, дефолтные заголовки)
     */
    constructor(baseUrl: string, defaultOptions: ApiRequestOptions = {}) {
        this.baseUrl = baseUrl.replace(/\/$/, ''); // Удаляем завершающий слэш, если он есть
        this.defaultOptions = defaultOptions;
    }

    /**
     * Главный движок для выполнения HTTP-запросов с поддержкой Generics <T>
     */
    public async request<T>(endpoint: string, options: ApiRequestOptions = {}): Promise<T> {
        const url = `${this.baseUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

        const headers = new Headers(this.defaultOptions.headers);
        if (options.headers) {
            new Headers(options.headers).forEach((value, key) => {
                headers.set(key, value);
            });
        }

        const config: RequestInit = {
            ...this.defaultOptions,
            ...options,
        };

        // Автоматическая сериализация объектов в JSON-строку и установка Content-Type при наличии тела
        if (config.body !== undefined && config.body !== null) {
            if (typeof config.body === 'object' && !(config.body instanceof FormData)) {
                config.body = JSON.stringify(config.body);
            }
            if (!headers.has('Content-Type') && !(config.body instanceof FormData)) {
                headers.set('Content-Type', 'application/json');
            }
        }

        config.headers = headers;

        try {
            const response = await fetch(url, config);
            return await this.handleResponse<T>(response);
        } catch (error) {
            return this.handleError(error);
        }
    }

    /**
     * Разбор ответа и генерация строго типизированной ошибки в случае неудачи
     */
    private async handleResponse<T>(response: Response): Promise<T> {
        const contentType = response.headers?.get?.('content-type');
        let data: any = null;

        if (contentType && contentType.includes('application/json')) {
            data = await response.json();
        } else if (typeof response.json === 'function') {
            try {
                data = await response.json();
            } catch {
                data = await response.text();
            }
        } else {
            data = await response.text();
        }

        if (!response.ok) {
            const errorDetails: ApiErrorResponse = {
                status: response.status,
                statusText: response.statusText,
                data: data,
            };
            throw new Error(JSON.stringify(errorDetails));
        }

        return data as T;
    }

    /**
     * Перехват и унификация сетевых ошибок или ошибок парсинга
     */
    private handleError(error: any): Promise<never> {
        console.error('API Client Error:', error);
        try {
            // Если это наша кастомная ошибка, парсим её обратно в объект ApiErrorResponse
            return Promise.reject(JSON.parse(error.message) as ApiErrorResponse);
        } catch {
            // Фолбэк для нативных сетевых ошибок (например, CORS или отсутствие интернета)
            return Promise.reject({
                status: 0,
                statusText: 'Network Error',
                data: error.message || 'Unknown network error',
            } as ApiErrorResponse);
        }
    }

    // Удобные сокращения (Shorthands) для HTTP-методов

    public get<T>(endpoint: string, options: ApiRequestOptions = {}): Promise<T> {
        return this.request<T>(endpoint, { ...options, method: 'GET' });
    }

    public post<T>(endpoint: string, body?: any, options: ApiRequestOptions = {}): Promise<T> {
        return this.request<T>(endpoint, { ...options, method: 'POST', body });
    }

    public put<T>(endpoint: string, body?: any, options: ApiRequestOptions = {}): Promise<T> {
        return this.request<T>(endpoint, { ...options, method: 'PUT', body });
    }

    public patch<T>(endpoint: string, body?: any, options: ApiRequestOptions = {}): Promise<T> {
        return this.request<T>(endpoint, { ...options, method: 'PATCH', body });
    }

    public delete<T>(endpoint: string, options: ApiRequestOptions = {}): Promise<T> {
        return this.request<T>(endpoint, { ...options, method: 'DELETE' });
    }
}

/**
 * Базовый URL API из .env (VITE_API_BASE_URL), с дефолтным '/api' для браузера
 * и fallback для среды тестирования Node.js.
 */
const envUrl = typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL;

export const API_BASE_URL: string =
    (envUrl ? envUrl.replace(/\/+$/, '') : '') ||
    (typeof window !== 'undefined' ? '/api' : 'http://localhost:5001/api');

/**
 * Глобальный экземпляр ApiClient для выполнения REST-запросов.
 */
export const apiClient = new ApiClient(API_BASE_URL);
