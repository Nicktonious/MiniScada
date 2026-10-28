import { memo, useRef, type ChangeEvent, type ReactNode } from 'react';
import { Button, type ButtonSize, type ButtonVariant } from './Button';
import styles from './Button.module.css';

export interface IJsonFileUploadButtonProps {
    readonly onFilesSelected: (files: readonly File[]) => Promise<void> | void;
    readonly variant?: ButtonVariant;
    readonly size?: ButtonSize;
    readonly multiple?: boolean;
    readonly disabled?: boolean;
    readonly title?: string;
    readonly onBeforeOpen?: () => void;
    readonly children: ReactNode;
}

/**
 * Переиспользуемая кнопка открытия диалога выбора `.json`-файлов со скрытым `<input type="file">`.
 */
export function JsonFileUploadButton({
    onFilesSelected,
    variant = 'primary',
    size = 'md',
    multiple = true,
    disabled = false,
    title,
    onBeforeOpen,
    children,
}: IJsonFileUploadButtonProps) {
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    const handleTriggerClick = () => {
        onBeforeOpen?.();
        fileInputRef.current?.click();
    };

    const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
        const fileList = event.target.files;
        if (!fileList || fileList.length === 0) return;

        const files = Array.from(fileList);
        try {
            await onFilesSelected(files);
        } finally {
            event.target.value = '';
        }
    };

    return (
        <>
            <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                multiple={multiple}
                className={styles.hiddenFileInput}
                onChange={handleFileChange}
            />
            <Button
                variant={variant}
                size={size}
                disabled={disabled}
                title={title}
                onClick={handleTriggerClick}
            >
                {children}
            </Button>
        </>
    );
}

export default memo(JsonFileUploadButton);
