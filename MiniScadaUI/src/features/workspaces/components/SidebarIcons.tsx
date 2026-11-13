import type { ReactNode } from 'react';
import type { AppTabId } from '../../../constants/navigation';

export function TabIcon({ tabId }: { readonly tabId: AppTabId }): ReactNode {
    switch (tabId) {
        case 'devices':
            return (
                <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                >
                    <rect
                        x="2"
                        y="3"
                        width="20"
                        height="7"
                        rx="2"
                    />
                    <rect
                        x="2"
                        y="14"
                        width="20"
                        height="7"
                        rx="2"
                    />
                    <line
                        x1="6"
                        y1="6.5"
                        x2="6.01"
                        y2="6.5"
                    />
                    <line
                        x1="6"
                        y1="17.5"
                        x2="6.01"
                        y2="17.5"
                    />
                </svg>
            );
        case 'channels':
            return (
                <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                >
                    <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
                </svg>
            );
        case 'twins':
            return (
                <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                >
                    <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                    <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                    <line
                        x1="12"
                        y1="22.08"
                        x2="12"
                        y2="12"
                    />
                </svg>
            );
        case 'monitoring':
            return (
                <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                >
                    <path d="M3 3v18h18" />
                    <path d="m19 9-5 5-4-4-3 3" />
                </svg>
            );
        case 'grafana':
            return (
                <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                >
                    <rect
                        x="3"
                        y="3"
                        width="18"
                        height="18"
                        rx="2"
                    />
                    <path d="M7 17v-4" />
                    <path d="M12 17V7" />
                    <path d="M17 17v-7" />
                </svg>
            );
    }
}
