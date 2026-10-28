import type { StoreApi, UseBoundStore } from 'zustand';
import type { IChannelTelemetry, IDeviceRuntimeInfo } from '../types';

export interface ITelemetryStoreState {
    readonly isConnected: boolean;
    readonly channels: Readonly<Record<string, IChannelTelemetry>>;
    readonly devices: Readonly<Record<string, IDeviceRuntimeInfo>>;
    readonly lastPollTimestamp: string | null;
    readonly setConnectionStatus: (status: boolean) => void;
    readonly updateTelemetry: (data: unknown) => void;
    readonly reset: () => void;
}

export declare const useTelemetryStore: UseBoundStore<StoreApi<ITelemetryStoreState>>;

export declare function isDeviceOnlineState(
    isConnected: boolean,
    deviceState?: { readonly is_online?: boolean } | null,
): boolean;

export declare function useIsConnected(): boolean;

export declare function useChannelTelemetry(channelId?: string): IChannelTelemetry | undefined;

export declare function useDeviceState(deviceId?: string): IDeviceRuntimeInfo | undefined;

export declare function useIsDeviceOnline(deviceId?: string): boolean;
