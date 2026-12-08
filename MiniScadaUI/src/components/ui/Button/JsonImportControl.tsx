import { memo, useId, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { readJsonFiles } from '../../../utils/jsonImport';
import { AlertBanner } from '../AlertBanner/AlertBanner';
import { Checkbox } from '../Checkbox/Checkbox';
import { Button, type ButtonSize, type ButtonVariant } from './Button';
import buttonStyles from './Button.module.css';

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
                className={buttonStyles.hiddenFileInput}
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

export interface IJsonImportControlProps<T> {
    readonly entityName: string;
    readonly parseFn: (raw: unknown) => readonly T[];
    readonly onImport: (items: readonly T[], replace: boolean) => Promise<void>;
    readonly buttonLabel?: string;
    readonly replaceCheckboxLabel?: string;
    readonly className?: string;
}

interface IFeedbackState {
    readonly type: 'success' | 'error';
    readonly message: string;
}

/**
 * Автономный контрол импорта конфигураций из JSON.
 * Инкапсулирует выбор файлов, чекбокс режима замены (replace),
 * обработку ошибок парсинга и отображение баннера результата.
 */
export function JsonImportControl<T>({
    entityName,
    parseFn,
    onImport,
    buttonLabel = 'Импорт JSON…',
    replaceCheckboxLabel = 'Заменять при импорте',
    className,
}: IJsonImportControlProps<T>) {
    const replaceId = useId();
    const [replaceOnImport, setReplaceOnImport] = useState(false);
    const [isImporting, setIsImporting] = useState(false);
    const [feedback, setFeedback] = useState<IFeedbackState | null>(null);

    const handleFilesSelected = async (files: readonly File[]) => {
        if (!files.length) return;
        setIsImporting(true);
        setFeedback(null);

        try {
            const { items, errors } = await readJsonFiles(files, parseFn);
            if (items.length === 0) {
                const errorMsg =
                    errors.length > 0
                        ? errors.join('; ')
                        : 'Не удалось прочитать ни одной конфигурации';
                setFeedback({ type: 'error', message: errorMsg });
                return;
            }

            await onImport(items, replaceOnImport);

            const errorsSuffix = errors.length > 0 ? ` (пропущено с ошибками: ${errors.length})` : '';
            const replaceSuffix = replaceOnImport ? 'список заменен' : 'добавлено/обновлено';
            setFeedback({
                type: 'success',
                message: `Загружено ${entityName}: ${items.length} шт. (${replaceSuffix})${errorsSuffix}`,
            });
        } catch (err) {
            setFeedback({
                type: 'error',
                message: err instanceof Error ? err.message : 'Ошибка при сохранении конфигураций',
            });
        } finally {
            setIsImporting(false);
        }
    };

    return (
        <div className={`flex flex-wrap items-center gap-3 ${className || ''}`}>
            <JsonFileUploadButton
                variant="primary"
                size="md"
                disabled={isImporting}
                onFilesSelected={handleFilesSelected}
                onBeforeOpen={() => setFeedback(null)}
                title={`Загрузить конфигурацию ${entityName} из JSON-файлов`}
            >
                {isImporting ? 'Импорт…' : buttonLabel}
            </JsonFileUploadButton>

            <Checkbox
                id={replaceId}
                label={replaceCheckboxLabel}
                checked={replaceOnImport}
                onChange={setReplaceOnImport}
                title="Если включено — текущий список будет полностью перезаписан содержимым файлов"
            />

            {feedback && (
                <AlertBanner
                    type={feedback.type}
                    message={feedback.message}
                    onClose={() => setFeedback(null)}
                />
            )}
        </div>
    );
}

export default memo(JsonImportControl) as typeof JsonImportControl;
