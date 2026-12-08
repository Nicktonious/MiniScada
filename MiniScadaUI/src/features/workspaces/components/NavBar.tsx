import { memo, useState } from 'react';
import { useTheme } from '../../../hooks/useTheme';
import { useWorkspaceStore } from '../../../store/useWorkspaceStore';
import { cn } from '../../../utils/cn';
import { TopBarLayout } from '../../../components/layout';
import { Button, DropdownMenu, type IDropdownMenuItem } from '../../../components/ui';
import { WorkspaceModal, type WorkspaceModalMode } from './WorkspaceModal';
import styles from './NavBar.module.css';

export interface INavBarProps {
    readonly className?: string;
}

/**
 * Верхняя панель управления с выпадающим меню «Рабочее пространство»
 * и кнопкой переключения темы оформления.
 */
export function NavBar({ className }: INavBarProps = {}) {
    const activeWorkspace = useWorkspaceStore((state) => state.activeWorkspace);
    const [modalMode, setModalMode] = useState<WorkspaceModalMode | null>(null);
    const { theme, toggleTheme } = useTheme();

    const workspaceDisplayText = activeWorkspace ? activeWorkspace.name : 'Черновик (не сохранено)';

    const workspaceMenuItems: readonly IDropdownMenuItem[] = [
        {
            label: 'Открыть рабочее пространство…',
            onClick: () => setModalMode('open'),
        },
        ...(activeWorkspace
            ? [
                  {
                      label: 'Сохранить изменения',
                      dividerBefore: true,
                      onClick: () => setModalMode('save'),
                  },
                  {
                      label: 'Сохранить как новое…',
                      onClick: () => setModalMode('save_as'),
                  },
              ]
            : [
                  {
                      label: 'Сохранить рабочее пространство…',
                      dividerBefore: true,
                      onClick: () => setModalMode('save_as'),
                  },
              ]),
    ];

    const leftSlot = (
        <DropdownMenu
            align="left"
            ariaLabel="Меню управления рабочим пространством"
            items={workspaceMenuItems}
            trigger={({ isOpen, toggle }) => (
                <button
                    type="button"
                    className={cn(styles.toolbarBtn, isOpen && styles.toolbarBtnActive)}
                    aria-haspopup="menu"
                    aria-expanded={isOpen}
                    onClick={toggle}
                >
                    <span>Пространство:</span>
                    <span
                        className={styles.workspaceName}
                        title={workspaceDisplayText}
                    >
                        {workspaceDisplayText}
                    </span>
                    <span
                        className={cn(styles.chevron, isOpen && styles.chevronOpen)}
                        aria-hidden="true"
                    >
                        ▾
                    </span>
                </button>
            )}
        />
    );

    const rightSlot = (
        <Button
            variant="ghost"
            className={styles.toolbarBtn}
            onClick={toggleTheme}
            title={
                theme === 'dark'
                    ? 'Переключить на светлую тему'
                    : 'Переключить на темную тему'
            }
        >
            <span aria-hidden="true">{theme === 'dark' ? '☀' : '☾'}</span>
            <span>Сменить тему</span>
        </Button>
    );

    return (
        <>
            <TopBarLayout
                className={className}
                leftSlot={leftSlot}
                rightSlot={rightSlot}
            />

            <WorkspaceModal
                isOpen={Boolean(modalMode)}
                mode={modalMode ?? 'open'}
                onClose={() => setModalMode(null)}
            />
        </>
    );
}

export default memo(NavBar);
