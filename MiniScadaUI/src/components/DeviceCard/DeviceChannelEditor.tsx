import { useState, type FormEvent } from 'react';
import { cn } from '../../utils/cn';
import {
  applyChannelEditsToDevice,
  extractChannelEditDrafts,
  type IChannelEditDraft,
  type IDeviceConfigCompat,
} from '../../utils/deviceAdapter';
import styles from './DeviceCard.module.css';

export interface IDeviceChannelEditorProps {
  /** Исходная конфигурация устройства */
  readonly device: IDeviceConfigCompat;
  /** Колбэк сохранения обновленной конфигурации устройства через REST API */
  readonly onSave: (updatedDevice: IDeviceConfigCompat) => Promise<void> | void;
  /** Колбэк отмены режима редактирования */
  readonly onCancel: () => void;
}

/**
 * Форма редактирования параметров каналов внутри карточки устройства (`DeviceCard`).
 * Позволяет изменить пользовательский псевдоним (`alias`), адрес регистра Modbus,
 * единицы измерения (`unit`) и скрыть/показать канал (`hidden`), после чего сохранить изменения.
 */
export default function DeviceChannelEditor({
  device,
  onSave,
  onCancel,
}: IDeviceChannelEditorProps) {
  const [drafts, setDrafts] = useState<IChannelEditDraft[]>(() =>
    extractChannelEditDrafts(device)
  );
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const updateChannelDraft = (
    channelId: string,
    patch: Partial<IChannelEditDraft>
  ) => {
    setDrafts((prev) =>
      prev.map((item) =>
        item.channel_id === channelId ? { ...item, ...patch } : item
      )
    );
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage('');
    setIsSaving(true);

    try {
      const updatedDevice = applyChannelEditsToDevice(device, drafts);
      await onSave(updatedDevice);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Не удалось сохранить конфигурацию каналов'
      );
      setIsSaving(false);
    }
  };

  return (
    <form className={styles.editorForm} onSubmit={handleSubmit}>
      <div className={styles.editorHeader}>
        <span className={styles.groupTitle}>
          Редактирование каналов ({drafts.length})
        </span>
      </div>

      {errorMessage && (
        <div className={styles.editorError} role="alert">
          {errorMessage}
        </div>
      )}

      {drafts.length > 0 ? (
        <div className={styles.editorList}>
          {drafts.map((ch) => (
            <div
              key={ch.channel_id}
              className={cn(
                styles.editorChannelRow,
                ch.hidden && styles.editorChannelHidden
              )}
            >
              <div className={styles.editorRowTop}>
                <div className={styles.editorChannelMeta}>
                  <span className={styles.editorTypeBadge}>{ch.type}</span>
                  <span className={styles.editorChannelId}>{ch.channel_id}</span>
                </div>

                <label className={styles.hideToggleLabel}>
                  <input
                    type="checkbox"
                    checked={ch.hidden}
                    disabled={isSaving}
                    onChange={(e) =>
                      updateChannelDraft(ch.channel_id, {
                        hidden: e.target.checked,
                      })
                    }
                  />
                  <span>Скрыть канал</span>
                </label>
              </div>

              <div className={styles.editorFieldsGrid}>
                <label className={styles.editorField}>
                  <span className={styles.editorFieldLabel}>
                    Alias (псевдоним)
                  </span>
                  <input
                    type="text"
                    className={styles.editorInput}
                    value={ch.alias}
                    disabled={isSaving}
                    placeholder={ch.name || ch.channel_id}
                    onChange={(e) =>
                      updateChannelDraft(ch.channel_id, {
                        alias: e.target.value,
                      })
                    }
                  />
                </label>

                <label className={styles.editorField}>
                  <span className={styles.editorFieldLabel}>Адрес рег.</span>
                  <input
                    type="number"
                    min={0}
                    max={65535}
                    className={styles.editorInput}
                    value={ch.address}
                    disabled={isSaving}
                    required
                    onChange={(e) =>
                      updateChannelDraft(ch.channel_id, {
                        address: Number(e.target.value),
                      })
                    }
                  />
                </label>

                <label className={styles.editorField}>
                  <span className={styles.editorFieldLabel}>Ед. изм.</span>
                  <input
                    type="text"
                    className={styles.editorInput}
                    value={ch.unit}
                    disabled={isSaving}
                    placeholder={ch.type === 'AI' ? 'bar, °C…' : '—'}
                    onChange={(e) =>
                      updateChannelDraft(ch.channel_id, {
                        unit: e.target.value,
                      })
                    }
                  />
                </label>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className={styles.emptyHint}>У устройства нет каналов</div>
      )}

      <div className={styles.editorActions}>
        <button
          type="button"
          className={styles.editorCancelBtn}
          disabled={isSaving}
          onClick={onCancel}
        >
          Отмена
        </button>
        <button
          type="submit"
          className={styles.editorSaveBtn}
          disabled={isSaving}
        >
          {isSaving ? 'Сохранение…' : 'Сохранить'}
        </button>
      </div>
    </form>
  );
}
