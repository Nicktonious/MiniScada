import { useState } from 'react';
import { useTheme } from '../../../hooks/useTheme';
import { useWorkspaceStore } from '../../../store/useWorkspaceStore';
import { cn } from '../../../utils/cn';
import { TopBarLayout } from '../../../components/layout';
import { Button, DropdownMenu, type IDropdownMenuItem } from '../../../components/ui';
import OpenWorkspaceModal from './OpenWorkspaceModal';
import SaveWorkspaceModal from './SaveWorkspaceModal';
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

    const [isOpenModalOpen, setIsOpenModalOpen] = useState(false);
    const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
    const [saveModalMode, setSaveModalMode] = useState<'update' | 'create_new'>('update');

    const { theme, toggleTheme } = useTheme();

    const handleTriggerOpen = () => {
        setIsOpenModalOpen(true);
    };

    const handleTriggerSave = (mode: 'update' | 'create_new') => {
        setSaveModalMode(mode);
        setIsSaveModalOpen(true);
    };

    const workspaceDisplayText = activeWorkspace ? activeWorkspace.name : 'Черновик (не сохранено)';

    const workspaceMenuItems: readonly IDropdownMenuItem[] = [
        {
            label: 'Открыть рабочее пространство…',
            onClick: handleTriggerOpen,
        },
        ...(activeWorkspace
            ? [
                  {
                      label: 'Сохранить изменения',
                      dividerBefore: true,
                      onClick: () => handleTriggerSave('update'),
                  },
                  {
                      label: 'Сохранить как новое…',
                      onClick: () => handleTriggerSave('create_new'),
                  },
              ]
            : [
                  {
                      label: 'Сохранить рабочее пространство…',
                      dividerBefore: true,
                      onClick: () => handleTriggerSave('create_new'),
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

            <OpenWorkspaceModal
                isOpen={isOpenModalOpen}
                onClose={() => setIsOpenModalOpen(false)}
            />

            <SaveWorkspaceModal
                isOpen={isSaveModalOpen}
                initialMode={saveModalMode}
                onClose={() => setIsSaveModalOpen(false)}
            />
        </>
    );
}

export default NavBar;
