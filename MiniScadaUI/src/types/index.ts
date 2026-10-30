/**
 * Единая точка экспорта слоя типов и DTO фронтенд-приложения MiniScadaUI.
 */

export * from './config.ts';
export * from './telemetry.ts';
export * from './monitoring.ts';
export * from './digitalTwin.ts';
export * from './workspace.ts';

import type { IChannel, IDigitalChannel, IAnalogChannel } from './config.ts';

/** Type guard для проверки, является ли канал аналоговым */
export function isAnalogChannel(channel: IChannel): channel is IAnalogChannel {
    return channel.type === 'AI';
}

/** Type guard для проверки, является ли канал дискретным */
export function isDigitalChannel(channel: IChannel): channel is IDigitalChannel {
    return channel.type === 'DI' || channel.type === 'DO';
}

/**
 * Расчет физической величины y = k * x + b
 */
export function calculateEngineeringValue(raw: number, k: number, b: number): number {
    return k * raw + b;
}

/**
 * Расчет сырого кода регистра x = (y - b) / k
 */
export function calculateRawValue(eng: number, k: number, b: number): number {
    if (Math.abs(k) < 1e-9) {
        return 0;
    }
    return Math.round((eng - b) / k);
}
