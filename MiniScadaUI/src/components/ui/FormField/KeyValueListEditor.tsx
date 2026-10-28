import { memo } from 'react';
import { cn } from '../../../utils/cn';
import styles from './FormField.module.css';

export interface IKeyValueDraftItem {
    readonly id: string;
    readonly key: string;
    readonly value: string;
}

export interface IKeyValueListEditorProps {
    readonly items: readonly IKeyValueDraftItem[];
    readonly keyPlaceholder?: string;
    readonly valuePlaceholder?: string;
    readonly removeTitle?: string;
    readonly compact?: boolean;
    readonly onChange: (id: string, field: 'key' | 'value', nextVal: string) => void;
    readonly onRemove: (id: string) => void;
}

/**
 * Переиспользуемый редактор динамического списка пар «Ключ — Значение» с кнопкой удаления `✕`.
 */
export function KeyValueListEditor({
    items,
    keyPlaceholder = 'Ключ',
    valuePlaceholder = 'Значение',
    removeTitle = 'Удалить строку',
    compact = false,
    onChange,
    onRemove,
}: IKeyValueListEditorProps) {
    return (
        <div className={styles.kvList}>
            {items.map((item) => (
                <div
                    key={item.id}
                    className={styles.kvRow}
                >
                    <input
                        type="text"
                        className={cn(styles.kvInput, compact && styles.kvInputSm)}
                        placeholder={keyPlaceholder}
                        value={item.key}
                        onChange={(e) => onChange(item.id, 'key', e.target.value)}
                    />
                    <input
                        type="text"
                        className={cn(styles.kvInput, compact && styles.kvInputSm)}
                        placeholder={valuePlaceholder}
                        value={item.value}
                        onChange={(e) => onChange(item.id, 'value', e.target.value)}
                    />
                    <button
                        type="button"
                        className={styles.kvRemoveBtn}
                        onClick={() => onRemove(item.id)}
                        title={removeTitle}
                    >
                        ✕
                    </button>
                </div>
            ))}
        </div>
    );
}

export default memo(KeyValueListEditor);
