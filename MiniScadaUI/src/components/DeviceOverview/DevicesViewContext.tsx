import {
    createContext,
    useCallback,
    useContext,
    useMemo,
    useState,
    type ReactNode,
} from 'react';

export type DeviceModalMode = 'details' | 'edit';

export interface IDeviceModalState {
    readonly deviceId: string;
    readonly mode: DeviceModalMode;
}

export interface IDevicesViewContextValue {
    /** Скрывать ли выключенные конфигурации устройств в таблице */
    readonly hideDisabled: boolean;
    /** Переключить скрытие выключенных устройств */
    readonly setHideDisabled: (hide: boolean) => void;
    /** Состояние открытого модального окна карточки устройства (или null) */
    readonly activeModal: IDeviceModalState | null;
    /** Открыть модальное окно устройства в режиме просмотра («Подробнее») */
    readonly openDeviceDetails: (deviceId: string) => void;
    /** Открыть модальное окно устройства в режиме редактирования («Редактировать») */
    readonly openDeviceEdit: (deviceId: string) => void;
    /** Переключить режим внутри уже открытого модального окна ('details' | 'edit') */
    readonly setModalMode: (mode: DeviceModalMode) => void;
    /** Закрыть модальное окно устройства */
    readonly closeModal: () => void;
}

const DevicesViewContext = createContext<IDevicesViewContextValue | null>(null);

export interface IDevicesViewProviderProps {
    readonly children: ReactNode;
}

/**
 * Контекст состояния представления вкладки «Устройства».
 * Избавляет от проброса `onOpenDetails`, `onOpenEdit`, `modalState` и `hideDisabled`
 * через промежуточные компоненты (`DeviceOverview` -> `DeviceTable` -> `DeviceTableRow` и `DeviceModal` -> `DeviceCard`).
 */
export function DevicesViewProvider({ children }: IDevicesViewProviderProps) {
    const [hideDisabled, setHideDisabled] = useState(false);
    const [activeModal, setActiveModal] = useState<IDeviceModalState | null>(null);

    const openDeviceDetails = useCallback((deviceId: string) => {
        setActiveModal({ deviceId, mode: 'details' });
    }, []);

    const openDeviceEdit = useCallback((deviceId: string) => {
        setActiveModal({ deviceId, mode: 'edit' });
    }, []);

    const setModalMode = useCallback((mode: DeviceModalMode) => {
        setActiveModal((prev) => (prev ? { ...prev, mode } : null));
    }, []);

    const closeModal = useCallback(() => {
        setActiveModal(null);
    }, []);

    const value = useMemo<IDevicesViewContextValue>(
        () => ({
            hideDisabled,
            setHideDisabled,
            activeModal,
            openDeviceDetails,
            openDeviceEdit,
            setModalMode,
            closeModal,
        }),
        [hideDisabled, activeModal, openDeviceDetails, openDeviceEdit, setModalMode, closeModal],
    );

    return <DevicesViewContext.Provider value={value}>{children}</DevicesViewContext.Provider>;
}

/**
 * Хук доступа к UI-состоянию вкладки «Устройства» (фильтр видимости и модальное окно).
 */
export function useDevicesView(): IDevicesViewContextValue {
    const ctx = useContext(DevicesViewContext);
    if (!ctx) {
        throw new Error('useDevicesView must be used within a <DevicesViewProvider>');
    }
    return ctx;
}

/**
 * Опциональный хук доступа к `DevicesViewContext` (для компонентов вроде `DeviceCard`,
 * которые могут рендериться как внутри `DevicesViewProvider`, так и изолированно).
 */
export function useOptionalDevicesView(): IDevicesViewContextValue | null {
    return useContext(DevicesViewContext);
}
