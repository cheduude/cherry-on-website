// src/components/Auth/Auth.tsx
import React, { useState, useEffect, useLayoutEffect, useCallback, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../../../hooks/useAuth';
import { useNotifications } from '../../../contexts/NotificationContext';
import { VALIDATION_RULES, VALIDATION_MESSAGES } from '../../../constants/validation';
import LoginForm from './Log';
import SignupForm from './Reg';
import TelegramWidgetPortal from './TelegramWidgetPortal';
import api from '../../../lib/api';
import { useDeviceDetect } from '../../../hooks/useDeviceDetect';
import MobileAuth from './MobileAuth';
import { openTelegramLogin } from './telegramLogin';
import {
  establishSession,
  isFreshTelegramPayload,
  isTelegramUserData,
  loginErrorMessage,
  readTelegramMessage,
  signupErrorMessage,
  telegramErrorMessage,
  userFromCredentials,
  userFromTelegram,
  type TelegramUserData,
} from './authSession';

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
  const [isNarrow, setIsNarrow] = useState(() => window.matchMedia('(max-width: 767px)').matches);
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
  }, [isMobile, isNarrow]);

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

  useEffect(() => {
    const media = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsNarrow(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => {
      media.removeEventListener('change', sync);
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

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateLoginForm()) return;

    setIsSubmitting(true);
    try {
      const { data } = await api.post('/auth/login', {
        login: formData.loginEmail.trim(),
        password: formData.loginPassword,
      });
      await establishSession(data);
      await login(userFromCredentials(data, formData.loginEmail.trim(), formData.loginEmail.split('@')[0]));
      showSuccess('Успешный вход', 'Вы успешно вошли в систему');
    } catch (error) {
      showError('Ошибка входа', loginErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateSignupForm()) return;

    setIsSubmitting(true);
    try {
      const { data } = await api.post('/auth/register', {
        login: formData.signupEmail.trim(),
        password: formData.signupPassword,
      });
      await establishSession(data);
      await signup(userFromCredentials(data, formData.signupEmail.trim(), 'Пользователь'));
      showSuccess('Успешная регистрация', 'Вы успешно зарегистрировались');
    } catch (error) {
      showError('Ошибка регистрации', signupErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTelegramAuth = useCallback(async (userData: TelegramUserData) => {
    if (
      !isTelegramUserData(userData) ||
      !isFreshTelegramPayload(userData) ||
      telegramRequestInProgressRef.current
    ) {
      showError('Ошибка авторизации', 'Не получены данные от Telegram');
      return;
    }

    telegramRequestInProgressRef.current = true;
    setIsSubmitting(true);

    try {
      const { data } = await api.post('/auth/telegram', {
        id: userData.id,
        first_name: userData.first_name,
        last_name: userData.last_name,
        username: userData.username,
        photo_url: userData.photo_url,
        auth_date: userData.auth_date,
        hash: userData.hash,
      });
      await establishSession(data);
      await login(userFromTelegram(data, userData));
      showSuccess('Успешный вход', 'Вы вошли через Telegram');
    } catch (error) {
      showError('Ошибка авторизации', telegramErrorMessage(error));
    } finally {
      setIsSubmitting(false);
      telegramRequestInProgressRef.current = false;
    }
  }, [login, showError, showSuccess]);

  useEffect(() => {
    const telegramCallback = (userData: TelegramUserData) => {
      void handleTelegramAuth(userData);
    };
    const handleTelegramMessage = (event: MessageEvent<unknown>) => {
      const payload = readTelegramMessage(event);
      if (payload) void handleTelegramAuth(payload);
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
    animationTimeoutRef.current = window.setTimeout(
      () => setIsAnimating(false),
      isNarrow ? 320 : isMobile ? 300 : 600,
    );
  }, [isAnimating, isLogin, isMobile, isNarrow, searchParams, setSearchParams]);

  const handleTelegramButton = () => {
    if (isSubmitting) return;
    if (!openTelegramLogin()) {
      showError(
        'Ошибка авторизации',
        'Браузер заблокировал окно Telegram. Разрешите всплывающие окна и повторите.',
      );
    }
  };

  if (isAuthenticated) return null;

  if (isNarrow) {
    return (
      <MobileAuth
        isLogin={isLogin}
        isSubmitting={isSubmitting}
        formData={formData}
        onInputChange={handleInputChange}
        onToggle={handleFormToggle}
        onLogin={handleLoginSubmit}
        onSignup={handleSignupSubmit}
        onTelegram={handleTelegramButton}
      />
    );
  }

  return (
    <div className={`auth-container ${isMobile ? 'auth-mobile-view' : ''}`}>
      <div className="section">
        <div className="container">
          <div className="row full-height justify-content-center">
            <div className="col-12 text-center align-self-center py-5">
              <div className="auth-section pb-5 pt-5 pt-sm-2 text-center">
                <h6 className="mb-0 pb-3 auth-mode-labels auth-text-outside">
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
                  aria-label={isLogin ? 'Показать регистрацию' : 'Показать вход'}
                />
                <label htmlFor="reg-log">
                  <span className="visually-hidden">
                    {isLogin ? 'Показать регистрацию' : 'Показать вход'}
                  </span>
                </label>
                <div
                  ref={cardWrapRef}
                  className={`card-3d-wrap mx-auto ${isMobile ? 'mobile-card-3d' : ''}${isResetOpen ? ' is-reset-open' : ''}`}
                >
                  <div className={`card-3d-wrapper ${isMobile ? 'mobile-card-wrapper' : ''}`}>
                    <LoginForm
                      formData={formData}
                      onInputChange={handleInputChange}
                      onSubmit={handleLoginSubmit}
                      isSubmitting={isSubmitting}
                      isResetOpen={isResetOpen}
                      onResetOpenChange={setIsResetOpen}
                      inactive={!isLogin}
                    />
                    <SignupForm
                      formData={formData}
                      onInputChange={handleInputChange}
                      onSubmit={handleSignupSubmit}
                      isSubmitting={isSubmitting}
                      inactive={isLogin}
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
