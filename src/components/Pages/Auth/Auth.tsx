// src/components/Auth/Auth.tsx
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../../../hooks/useAuth';
import { useNotifications } from '../../../contexts/NotificationContext';
import { VALIDATION_RULES, VALIDATION_MESSAGES } from '../../../constants/validation';
import api from '../../../lib/api';
import MobileAuth from './MobileAuth';
import { openTelegramLogin, watchTelegramPopup } from './telegramLogin';
import {
  clearTelegramLocationResult,
  establishSession,
  loginErrorMessage,
  normalizeTelegramUser,
  readTelegramLocationResult,
  readTelegramMessage,
  signupErrorMessage,
  telegramAuthBody,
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
  const navigate = useNavigate();
  const animationTimeoutRef = useRef<number | null>(null);
  const telegramRequestInProgressRef = useRef(false);
  const acceptedTelegramHashesRef = useRef(new Set<string>());
  const stopPopupWatchRef = useRef<(() => void) | null>(null);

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

  const handleTelegramAuth = useCallback(async (rawUser: unknown) => {
    const userData = normalizeTelegramUser(rawUser);
    if (!userData) {
      showError('Ошибка авторизации', 'Не получены данные от Telegram');
      return;
    }
    if (acceptedTelegramHashesRef.current.has(userData.hash) || telegramRequestInProgressRef.current) return;
    acceptedTelegramHashesRef.current.add(userData.hash);

    telegramRequestInProgressRef.current = true;
    setIsSubmitting(true);

    try {
      const { data } = await api.post('/auth/telegram', telegramAuthBody(userData));
      await establishSession(data);
      await login(userFromTelegram(data, userData));
      showSuccess('Успешный вход', 'Вы вошли через Telegram');
    } catch (error) {
      acceptedTelegramHashesRef.current.delete(userData.hash);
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

    const fromLocation = readTelegramLocationResult();
    if (fromLocation) {
      clearTelegramLocationResult();
      const opener = window.opener as (Window & { onTelegramAuth?: (user: TelegramUserData) => void }) | null;
      let handedToOpener = false;
      try {
        if (opener && !opener.closed && opener.onTelegramAuth) {
          opener.onTelegramAuth(fromLocation);
          handedToOpener = true;
        }
      } catch {
        handedToOpener = false;
      }
      if (handedToOpener) {
        window.close();
      } else {
        void handleTelegramAuth(fromLocation);
      }
    }

    return () => {
      window.removeEventListener('message', handleTelegramMessage);
      if (window.onTelegramAuth === telegramCallback) delete window.onTelegramAuth;
    };
  }, [handleTelegramAuth]);

  const handleFormToggle = useCallback(() => {
    if (isAnimating) return;
    const nextIsLogin = !isLogin;
    setIsLogin(nextIsLogin);
    setIsAnimating(true);

    const nextSearchParams = new URLSearchParams(searchParams);
    nextSearchParams.delete('form');
    if (nextIsLogin) nextSearchParams.delete('mode');
    else nextSearchParams.set('mode', 'register');
    setSearchParams(nextSearchParams, { replace: true });

    if (animationTimeoutRef.current) clearTimeout(animationTimeoutRef.current);
    animationTimeoutRef.current = window.setTimeout(() => setIsAnimating(false), 320);
  }, [isAnimating, isLogin, searchParams, setSearchParams]);

  const handleTelegramButton = () => {
    if (isSubmitting) return;
    const popup = openTelegramLogin();
    if (!popup) {
      showError(
        'Ошибка авторизации',
        'Браузер заблокировал окно Telegram. Разрешите всплывающие окна и повторите.',
      );
      return;
    }
    stopPopupWatchRef.current?.();
    stopPopupWatchRef.current = watchTelegramPopup(popup, (user) => {
      void handleTelegramAuth(user);
    });
  };

  useEffect(() => () => stopPopupWatchRef.current?.(), []);

  if (isAuthenticated) return null;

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
};

export default Auth;
