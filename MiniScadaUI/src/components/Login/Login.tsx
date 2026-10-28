import { useId, useState, type FormEvent } from 'react';
import styles from './Login.module.css';

export interface ILoginCredentials {
    readonly login: string;
    readonly password: string;
}

export interface ILoginProps {
    /** Колбэк отправки учетных данных пользователя */
    readonly onSubmit?: (credentials: ILoginCredentials) => void;
    /** Флаг выполнения запроса авторизации */
    readonly isLoading?: boolean;
    /** Текст сообщения об ошибке авторизации */
    readonly error?: string;
}

/**
 * Форма аутентификации оператора в системе MiniScada.
 */
export default function Login({ onSubmit, isLoading = false, error = '' }: ILoginProps) {
    const loginInputId = useId();
    const passwordInputId = useId();

    const [login, setLogin] = useState('');
    const [password, setPassword] = useState('');

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        if (typeof onSubmit === 'function') {
            onSubmit({ login, password });
        }
    };

    return (
        <div className={styles.container}>
            <form
                className={styles.form}
                onSubmit={handleSubmit}
            >
                <h2 className={styles.title}>Вход в систему</h2>

                {error && (
                    <div
                        className={styles.error}
                        role="alert"
                    >
                        {error}
                    </div>
                )}

                <div className={styles.inputGroup}>
                    <label
                        htmlFor={loginInputId}
                        className={styles.label}
                    >
                        Логин
                    </label>
                    <input
                        id={loginInputId}
                        name="username"
                        type="text"
                        className={styles.input}
                        value={login}
                        onChange={(e) => setLogin(e.target.value)}
                        placeholder="Введите логин"
                        autoComplete="username"
                        required
                        disabled={isLoading}
                    />
                </div>

                <div className={styles.inputGroup}>
                    <label
                        htmlFor={passwordInputId}
                        className={styles.label}
                    >
                        Пароль
                    </label>
                    <input
                        id={passwordInputId}
                        name="password"
                        type="password"
                        className={styles.input}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Введите пароль"
                        autoComplete="current-password"
                        required
                        disabled={isLoading}
                    />
                </div>

                <button
                    type="submit"
                    className={styles.submitBtn}
                    disabled={isLoading}
                >
                    {isLoading ? 'Загрузка...' : 'Войти'}
                </button>
            </form>
        </div>
    );
}
