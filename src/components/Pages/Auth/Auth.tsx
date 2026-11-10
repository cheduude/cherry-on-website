// src/components/Auth/Auth.tsx
import React, { useState, useEffect, useLayoutEffect, useCallback, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../../../hooks/useAuth';
import { useNotifications } from '../../../contexts/NotificationContext';
import { VALIDATION_RULES, VALIDATION_MESSAGES } from '../../../constants/validation';
import { resolveAvatarUrl } from '../../../constants/auth';
import LoginForm from './Log';
import SignupForm from './Reg';
import TelegramWidgetPortal from './TelegramWidgetPortal';
import api from '../../../lib/api';
import { useDeviceDetect } from '../../../hooks/useDeviceDetect';

interface TelegramUserData {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  auth_date: number;
  hash: string;
}

const isTelegramUserData = (value: unknown): value is TelegramUserData => {
  if (typeof value !== 'object' || value === null) return false;
  const user = value as Record<string, unknown>;
  return typeof user.id === 'number' && typeof user.first_name === 'string' &&
    typeof user.auth_date === 'number' && typeof user.hash === 'string';
};

declare global {
  interface Window {
    onTelegramAuth?: (userData: TelegramUserData) => void;
  }
}

const Auth: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [isLogin, setIsLogin] = useState(() =>
    searchParams.get('mode') !== 'register' && searchParams.get('form') !== 'register',
  );
  const { login, signup, isAuthenticated } = useAuth();
  const { showError, showSuccess } = useNotifications();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isAnimating, setIsAnimating] = useState(false);
  const { isMobile } = useDeviceDetect();
  const navigate = useNavigate();
  const animationTimeoutRef = useRef<number | null>(null);
  const telegramRequestInProgressRef = useRef(false);
  const telegramButtonRef = useRef<HTMLDivElement>(null);
  const cardWrapRef = useRef<HTMLDivElement>(null);
  const [isResetOpen, setIsResetOpen] = useState(false);

  const [formData, setFormData] = useState({
    loginEmail: '',
    loginPassword: '',
    signupEmail: '',
    signupPassword: '',
    confirmPassword: '',
  });

  // Редирект если уже авторизован
  useEffect(() => {
    if (isAuthenticated) {
      navigate('/', { replace: true });
    }
  }, [isAuthenticated, navigate]);

  // Высота 3D-карточки = max(login, signup) через offsetHeight.
  // Иначе при flip wrap сжимается/растёт → Telegram и тоггл прыгают по вертикали.
  // getBoundingClientRect при rotateY раздувает высоту — не используем.
  useLayoutEffect(() => {
    const wrap = cardWrapRef.current;
    if (!wrap) return;

    const frontContent = wrap.querySelector('.card-front .center-wrap') as HTMLElement | null;
    const backContent = wrap.querySelector('.card-back .center-wrap') as HTMLElement | null;
    if (!frontContent || !backContent) return;

    const syncHeight = () => {
      const nextHeight = Math.max(frontContent.offsetHeight, backContent.offsetHeight);
      if (nextHeight <= 0) return;
      wrap.style.setProperty('--auth-card-height', `${nextHeight}px`);
    };

    syncHeight();
    const observer = new ResizeObserver(syncHeight);
    observer.observe(frontContent);
    observer.observe(backContent);

    return () => observer.disconnect();
  }, [isMobile, formData.signupPassword]);

  // Пока анимируется reset — догоняем max(front, back) каждый кадр
  useLayoutEffect(() => {
    const wrap = cardWrapRef.current;
    if (!wrap || !isLogin) return;

    const frontContent = wrap.querySelector('.card-front .center-wrap') as HTMLElement | null;
    const backContent = wrap.querySelector('.card-back .center-wrap') as HTMLElement | null;
    if (!frontContent || !backContent) return;

    let raf = 0;
    let running = true;
    const startedAt = performance.now();
    const tick = () => {
      if (!running) return;
      const nextHeight = Math.max(frontContent.offsetHeight, backContent.offsetHeight);
      if (nextHeight > 0) {
        wrap.style.setProperty('--auth-card-height', `${nextHeight}px`);
      }
      if (performance.now() - startedAt < 320) {
        raf = window.requestAnimationFrame(tick);
      }
    };
    raf = window.requestAnimationFrame(tick);

    return () => {
      running = false;
      window.cancelAnimationFrame(raf);
    };
  }, [isResetOpen, isLogin]);

  // Определение мобильного устройства
  useEffect(() => {
    return () => {
      if (animationTimeoutRef.current) clearTimeout(animationTimeoutRef.current);
    };
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  // Валидация пароля с детальными проверками
  const validatePassword = useCallback((password: string): string[] => {
    const errors: string[] = [];

    if (!password.trim()) {
      errors.push(VALIDATION_MESSAGES.PASSWORD_REQUIRED);
      return errors;
    }

    if (password.length < VALIDATION_RULES.MIN_PASSWORD_LENGTH) {
      errors.push(VALIDATION_MESSAGES.PASSWORD_TOO_SHORT);
    }

    if (password.length > VALIDATION_RULES.MAX_PASSWORD_LENGTH) {
      errors.push(VALIDATION_MESSAGES.PASSWORD_TOO_LONG);
    }

    if (!/[A-Z]/.test(password)) {
      errors.push('Пароль должен содержать заглавную букву (A-Z)');
    }

    if (!/[a-z]/.test(password)) {
      errors.push('Пароль должен содержать строчную букву (a-z)');
    }

    if (!/\d/.test(password)) {
      errors.push('Пароль должен содержать цифру (0-9)');
    }

    if (!VALIDATION_RULES.PASSWORD_SPECIAL_CHAR_REGEX.test(password)) {
      errors.push(`Пароль должен содержать специальный символ (${VALIDATION_RULES.PASSWORD_SPECIAL_CHARACTERS})`);
    }

    return errors;
  }, []);

  const validateLoginForm = (): boolean => {
    const errors: string[] = [];

    if (!formData.loginEmail.trim()) {
      errors.push(VALIDATION_MESSAGES.EMAIL_REQUIRED);
    } else if (!VALIDATION_RULES.EMAIL_REGEX.test(formData.loginEmail)) {
      errors.push(VALIDATION_MESSAGES.EMAIL_INVALID);
    }

    if (!formData.loginPassword) {
      errors.push(VALIDATION_MESSAGES.PASSWORD_REQUIRED);
    }

    if (errors.length > 0) {
      showError('Ошибка входа', errors.join('. '));
      return false;
    }
    return true;
  };

  const validateSignupForm = (): boolean => {
    const errors: string[] = [];

    if (!formData.signupEmail.trim()) {
      errors.push(VALIDATION_MESSAGES.EMAIL_REQUIRED);
    } else if (!VALIDATION_RULES.EMAIL_REGEX.test(formData.signupEmail)) {
      errors.push(VALIDATION_MESSAGES.EMAIL_INVALID);
    }

    errors.push(...validatePassword(formData.signupPassword));

    if (!formData.confirmPassword.trim()) {
      errors.push('Подтвердите пароль');
    } else if (formData.signupPassword !== formData.confirmPassword) {
      errors.push(VALIDATION_MESSAGES.PASSWORDS_NOT_MATCH);
    }

    if (errors.length > 0) {
      showError('Ошибка регистрации', errors.join('. '));
      return false;
    }
    return true;
  };

  // Создание объекта пользователя из ответа сервера
  const createUserObject = (data: any, email: string, defaultName?: string) => {
    const userFromServer = data.user || data.data?.user || {};
    const token = data.token || data.accessToken || data.jwt || data.JWT;

    if (!token) {
      throw new Error('Сервер не вернул токен авторизации');
    }

    const userId = userFromServer.id ?? userFromServer._id ?? Date.now();
    const numericId = typeof userId === 'string' ? parseInt(userId, 10) : userId;

    return {
      id: numericId,
      name: userFromServer.name || userFromServer.username || defaultName || 'Пользователь',
      email: userFromServer.email || email,
      avatar: resolveAvatarUrl(userFromServer.avatar),
      role: userFromServer.role || 'user',
      username: userFromServer.username || email.split('@')[0],
      token,
    };
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateLoginForm()) return;

    setIsSubmitting(true);
    try {
      const response = await api.post('/auth/login', {
        login: formData.loginEmail.trim(),
        password: formData.loginPassword,
      });

      const data = response.data;
      const token = data.token || data.accessToken || data.jwt || data.JWT;

      if (!token) {
        throw new Error('Сервер не вернул токен');
      }

      localStorage.setItem('accessToken', token);

      // Принудительное обновление refresh_token
      try {
        const refreshResponse = await api.post('/auth/refresh', {}, {
          withCredentials: true,
        });
        if (refreshResponse.data.jwt) {
          localStorage.setItem('accessToken', refreshResponse.data.jwt);
        }
      } catch (refreshError) {
        console.warn('⚠️ Не удалось обновить refresh_token:', refreshError);
      }

      const user = createUserObject(data, formData.loginEmail, formData.loginEmail.split('@')[0]);
      user.token = localStorage.getItem('accessToken') || token;
      await login(user);
      showSuccess('Успешный вход', 'Вы успешно вошли в систему');
    } catch (error: any) {
      console.error('Login error:', error);

      let errorMessage = 'Неверный email или пароль';
      const statusCode = error.response?.status;
      const errorText = error.response?.data?.message?.toLowerCase() || error.message?.toLowerCase() || '';

      if (statusCode === 404 || errorText.includes('not found') || errorText.includes('не найден')) {
        errorMessage = 'Пользователь с таким email не найден';
      } else if (statusCode === 401 || errorText.includes('unauthorized') || errorText.includes('не авторизован')) {
        errorMessage = 'Неверный пароль';
      } else if (statusCode === 403 || errorText.includes('forbidden')) {
        errorMessage = 'Доступ запрещён. Возможно, аккаунт заблокирован';
      } else if (statusCode === 400 || errorText.includes('bad request')) {
        errorMessage = 'Некорректные данные для входа';
      } else if (statusCode === 500 || errorText.includes('internal server')) {
        errorMessage = 'Ошибка на сервере. Попробуйте позже';
      } else if (errorText.includes('password') || errorText.includes('пароль')) {
        errorMessage = 'Неверный пароль';
      } else if (errorText.includes('user') && (errorText.includes('not exist') || errorText.includes('не существует'))) {
        errorMessage = 'Пользователь с таким email не найден';
      } else if (error.response?.data?.message) {
        errorMessage = error.response.data.message;
      }

      showError('Ошибка входа', errorMessage);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateSignupForm()) return;

    setIsSubmitting(true);
    try {
      const response = await api.post('/auth/register', {
        login: formData.signupEmail.trim(),
        password: formData.signupPassword,
      });

      const data = response.data;
      const token = data.token || data.accessToken || data.jwt || data.JWT;

      if (!token) {
        throw new Error('Сервер не вернул токен');
      }

      localStorage.setItem('accessToken', token);

      // Принудительное обновление refresh_token
      try {
        const refreshResponse = await api.post('/auth/refresh', {}, {
          withCredentials: true,
        });
        if (refreshResponse.data.jwt) {
          localStorage.setItem('accessToken', refreshResponse.data.jwt);
        }
      } catch (refreshError) {
        console.warn('⚠️ Не удалось обновить refresh_token:', refreshError);
      }

      const user = createUserObject(data, formData.signupEmail, 'Пользователь');
      user.token = localStorage.getItem('accessToken') || token;
      await signup(user);
      showSuccess('Успешная регистрация', 'Вы успешно зарегистрировались');
    } catch (error: any) {
      console.error('Registration error:', error);

      let errorMessage = 'Ошибка регистрации';
      const statusCode = error.response?.status;
      const errorText = error.response?.data?.message?.toLowerCase() || error.message?.toLowerCase() || '';

      if (statusCode === 409 ||
          errorText.includes('already exists') ||
          errorText.includes('already exist') ||
          errorText.includes('already registered') ||
          errorText.includes('уже существует') ||
          errorText.includes('уже зарегистрирован')) {
        errorMessage = 'Пользователь с таким email уже существует';
      } else if (statusCode === 400 && (errorText.includes('password') || errorText.includes('пароль'))) {
        errorMessage = 'Пароль не соответствует требованиям безопасности';
      } else if (statusCode === 500 || errorText.includes('internal server')) {
        errorMessage = 'Ошибка на сервере. Попробуйте позже';
      } else if (error.response?.data?.message) {
        errorMessage = error.response.data.message;
      }

      showError('Ошибка регистрации', errorMessage);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Telegram авторизация
  const handleTelegramAuth = useCallback(async (userData: TelegramUserData) => {
    if (!isTelegramUserData(userData) || telegramRequestInProgressRef.current) {
      showError('Ошибка авторизации', 'Не получены данные от Telegram');
      return;
    }

    telegramRequestInProgressRef.current = true;
    setIsSubmitting(true);

    try {
      const response = await api.post('/auth/telegram', {
        id: userData.id,
        first_name: userData.first_name,
        last_name: userData.last_name,
        username: userData.username,
        photo_url: userData.photo_url,
        auth_date: userData.auth_date,
        hash: userData.hash,
      });

      const data = response.data;
      // Ищем токен
      const token = data.JWT || data.token || data.accessToken || data.jwt;

      if (!token) {
        console.warn('⚠️ No token in response');
        throw new Error('Сервер не вернул токен авторизации');
      }

      // Сохраняем JWT
      localStorage.setItem('accessToken', token);

      // Принудительное обновление refresh_token через refresh эндпоинт
      try {
        const refreshResponse = await api.post('/auth/refresh', {}, {
          withCredentials: true,
        });

        // Если пришел новый JWT, обновляем его
        if (refreshResponse.data.jwt) {
          localStorage.setItem('accessToken', refreshResponse.data.jwt);
        }
      } catch (refreshError) {
        console.warn('⚠️ Не удалось обновить refresh_token:', refreshError);
        // Не фатально, продолжаем с тем что есть
      }

      // Получаем данные пользователя из ответа
      const userFromServer = data.user || data.data?.user || data.result?.user || {};

      const name = userFromServer.name ||
                   `${userData.first_name || ''} ${userData.last_name || ''}`.trim() ||
                   userData.username ||
                   `User${userData.id}`;

      const email = userFromServer.email ||
                    (userData.username ? `${userData.username}@telegram.com` : `tg${userData.id}@telegram.com`);

      const avatar = resolveAvatarUrl(userFromServer.avatar || userData.photo_url);

      const userRole = userFromServer.role === 'admin' ? 'admin' : 'user';

      const user = {
        id: userFromServer.user_uuid || userFromServer.id || userData.id,
        name,
        email,
        avatar,
        username: userFromServer.username || userData.username || `user${userData.id}`,
        displayName: userFromServer.displayName || name,
        role: userRole as 'user' | 'admin',
        token: localStorage.getItem('accessToken') || token,
        tgId: userFromServer.tg_id || userData.id,
      };

      await login(user);
      showSuccess('Успешный вход', 'Вы вошли через Telegram');
    } catch (error: any) {
      console.error('Telegram auth error:', error);

      let errorMessage = 'Ошибка авторизации через Telegram';
      const statusCode = error.response?.status;
      const errorText = error.response?.data?.message?.toLowerCase() || error.message?.toLowerCase() || '';

      if (statusCode === 401 || errorText.includes('unauthorized') || errorText.includes('invalid hash')) {
        errorMessage = 'Недействительные данные Telegram. Попробуйте еще раз';
      } else if (statusCode === 409 || errorText.includes('already exists')) {
        errorMessage = 'Аккаунт Telegram уже привязан к другому пользователю';
      } else if (statusCode === 500 || errorText.includes('internal server')) {
        errorMessage = 'Ошибка на сервере. Попробуйте позже';
      } else if (error.response?.data?.message) {
        errorMessage = error.response.data.message;
      }

      showError('Ошибка авторизации', errorMessage);
    } finally {
      setIsSubmitting(false);
      telegramRequestInProgressRef.current = false;
    }
  }, [login, showError, showSuccess]);

  // Слушаем события от Telegram
  useEffect(() => {
    const telegramCallback = (userData: TelegramUserData) => {
      void handleTelegramAuth(userData);
    };
    const handleTelegramMessage = (event: MessageEvent<unknown>) => {
      const allowedOrigins = [
        'https://oauth.telegram.org',
        'https://telegram.org',
        'https://web.telegram.org',
      ];
      if (!allowedOrigins.includes(event.origin) && event.origin !== window.location.origin) return;

      let payload: unknown = event.data;
      if (typeof payload === 'string') {
        try {
          payload = JSON.parse(payload);
        } catch {
          return;
        }
      }
      if (typeof payload === 'object' && payload !== null) {
        const message = payload as Record<string, unknown>;
        if (message.event === 'auth_result') payload = message.result;
      }
      if (isTelegramUserData(payload)) void handleTelegramAuth(payload);
    };

    window.onTelegramAuth = telegramCallback;
    window.addEventListener('message', handleTelegramMessage);
    return () => {
      window.removeEventListener('message', handleTelegramMessage);
      if (window.onTelegramAuth === telegramCallback) delete window.onTelegramAuth;
    };
  }, [handleTelegramAuth]);

  const handleFormToggle = useCallback(() => {
    if (isAnimating) return;
    const nextIsLogin = !isLogin;
    setIsLogin(nextIsLogin);
    if (!nextIsLogin) setIsResetOpen(false);
    setIsAnimating(true);

    const nextSearchParams = new URLSearchParams(searchParams);
    nextSearchParams.delete('form');
    if (nextIsLogin) nextSearchParams.delete('mode');
    else nextSearchParams.set('mode', 'register');
    setSearchParams(nextSearchParams, { replace: true });

    if (animationTimeoutRef.current) clearTimeout(animationTimeoutRef.current);
    // Совпадает с CSS transition 0.3s (+ небольшой запас); 600ms давало ощутимую задержку
    animationTimeoutRef.current = window.setTimeout(() => setIsAnimating(false), 320);
  }, [isAnimating, isLogin, searchParams, setSearchParams]);

  if (isAuthenticated) return null;

  return (
    <div className={`auth-container ${isMobile ? 'auth-mobile-view' : ''}`}>
      <div className="section">
        <div className="container">
          <div className="row full-height justify-content-center">
            <div className="col-12 text-center align-self-center py-5">
              <div className="auth-section pb-5 pt-5 pt-sm-2 text-center">
                <h6 className="mb-0 pb-3 auth-mode-labels">
                  <span>Вход</span>
                  <span>Регистрация</span>
                </h6>
                <input
                  className={`checkbox ${isAnimating ? 'animate-on-load' : ''} ${isMobile ? 'mobile-checkbox' : ''}`}
                  type="checkbox"
                  id="reg-log"
                  name="reg-log"
                  checked={!isLogin}
                  onChange={handleFormToggle}
                />
                <label htmlFor="reg-log"></label>
                <div
                  ref={cardWrapRef}
                  className={`card-3d-wrap mx-auto ${isMobile ? 'mobile-card-3d' : ''}${isResetOpen ? ' is-reset-open' : ''}`}
                >
                  <div
                    className={`card-3d-wrapper${isMobile ? ' mobile-card-wrapper' : ''}${isAnimating ? ' is-flipping' : ''}`}
                  >
                    <LoginForm
                      formData={formData}
                      onInputChange={handleInputChange}
                      onSubmit={handleLoginSubmit}
                      isSubmitting={isSubmitting}
                      isResetOpen={isResetOpen}
                      onResetOpenChange={setIsResetOpen}
                    />
                    <SignupForm
                      formData={formData}
                      onInputChange={handleInputChange}
                      onSubmit={handleSignupSubmit}
                      isSubmitting={isSubmitting}
                    />
                  </div>
                </div>

                <div className="telegram-auth-outside">
                  <div className="telegram-auth-container">
                    <p className="telegram-text">Быстрый вход через Telegram</p>
                    <div
                      ref={telegramButtonRef}
                      className="telegram-widget-placeholder"
                      aria-busy={isSubmitting}
                    />
                    <TelegramWidgetPortal
                      buttonRef={telegramButtonRef}
                      isVisible
                      placement="inline"
                      userpic={false}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Auth;
