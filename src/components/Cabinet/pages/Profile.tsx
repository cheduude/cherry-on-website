// src/components/Cabinet/pages/Profile.tsx
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import styles from './Profile.module.css';
import { useAuth } from '../../../hooks/useAuth';
import { ResolvedAvatar } from '../../ui/ResolvedAvatar';
import TelegramLoginButton from '../../Pages/Auth/TelegramLoginButton';
import { openTelegramLogin, watchTelegramPopup } from '../../Pages/Auth/telegramLogin';
import { useTelegramAuthResult } from '../../Pages/Auth/useTelegramAuthResult';
import type { TelegramUserData } from '../../Pages/Auth/authSession';
import {
  formatLinkingError,
  linkEmailAndPassword,
  linkTelegramAccount,
} from '../../../lib/accountLinking';
import {
  hasRealEmail,
  hasTelegramLinked,
  needsEmailPasswordLink,
  needsTelegramLink,
  readTelegramId,
} from '../../../lib/accountType';
import { useNotifications } from '../../../contexts/NotificationContext';
import {
  User,
  Mail,
  Lock,
  KeyRound,
  CheckCircle,
  Calendar,
  Loader2,
  Send,
  Eye,
  EyeOff,
} from 'lucide-react';

const passwordSchema = z.object({
  currentPassword: z.string().min(6, 'Минимум 6 символов'),
  newPassword: z.string().min(6, 'Минимум 6 символов'),
  confirmPassword: z.string().min(6),
}).refine(data => data.newPassword === data.confirmPassword, {
  message: 'Пароли не совпадают',
  path: ['confirmPassword'],
});

const linkCredentialsSchema = z.object({
  email: z.string().email('Некорректный email'),
  password: z.string().min(6, 'Минимум 6 символов'),
  confirmPassword: z.string().min(6),
}).refine(data => data.password === data.confirmPassword, {
  message: 'Пароли не совпадают',
  path: ['confirmPassword'],
});

type PasswordForm = z.infer<typeof passwordSchema>;
type LinkCredentialsForm = z.infer<typeof linkCredentialsSchema>;

const Profile: React.FC = () => {
  const { user, userId, fetchUserDetails, refreshUserData, updateUser } = useAuth();
  const { showError, showSuccess } = useNotifications();
  const [userDetails, setUserDetails] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [success, setSuccess] = useState<string | null>(null);
  const [linkBusy, setLinkBusy] = useState(false);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showLinkPassword, setShowLinkPassword] = useState(false);
  const [showLinkConfirmPassword, setShowLinkConfirmPassword] = useState(false);
  const [openEditSection, setOpenEditSection] = useState<'name' | 'email' | 'password' | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  const [emailDraft, setEmailDraft] = useState('');
  const linkInProgressRef = useRef(false);
  const acceptedTelegramHashesRef = useRef(new Set<string>());
  const stopPopupWatchRef = useRef<(() => void) | null>(null);

  const passwordForm = useForm<PasswordForm>({
    resolver: zodResolver(passwordSchema),
  });

  const credentialsForm = useForm<LinkCredentialsForm>({
    resolver: zodResolver(linkCredentialsSchema),
  });

  const accountFlags = {
    tgId: readTelegramId(userDetails?.tgid, userDetails?.tg_id, userDetails?.tgId) ?? user?.tgId ?? null,
    email: (userDetails?.email as string | undefined) ?? user?.email,
    username: (userDetails?.username as string | undefined) ?? user?.username,
  };

  const telegramLinked = hasTelegramLinked(accountFlags);
  const realEmail = hasRealEmail(accountFlags.email);
  const showTelegramLink = needsTelegramLink(accountFlags);
  const showEmailPasswordLink = needsEmailPasswordLink(accountFlags);

  const loadUserDetails = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const details = await fetchUserDetails(userId);
    setUserDetails(details);
    setLoading(false);
  }, [userId, fetchUserDetails]);

  useEffect(() => {
    void loadUserDetails();
  }, [loadUserDetails]);

  const flashSuccess = (message: string) => {
    setSuccess(message);
    setTimeout(() => setSuccess(null), 4000);
  };

  const handleTelegramLink = useCallback(async (payload: TelegramUserData) => {
    if (acceptedTelegramHashesRef.current.has(payload.hash) || linkInProgressRef.current) return;
    acceptedTelegramHashesRef.current.add(payload.hash);
    linkInProgressRef.current = true;
    setLinkBusy(true);

    try {
      await linkTelegramAccount(payload);
      await refreshUserData();
      await loadUserDetails();
      updateUser({
        tgId: payload.id,
        username: payload.username || user?.username,
        avatar: payload.photo_url || user?.avatar,
      });
      showSuccess('Успешно', 'Telegram успешно привязан');
      flashSuccess('Telegram успешно привязан');
    } catch (err) {
      showError(
        'Ошибка привязки Telegram',
        formatLinkingError(err, 'Не удалось привязать Telegram'),
      );
    } finally {
      setLinkBusy(false);
      linkInProgressRef.current = false;
    }
  }, [loadUserDetails, refreshUserData, showError, showSuccess, updateUser, user?.avatar, user?.username]);

  useTelegramAuthResult((userData) => {
    void handleTelegramLink(userData);
  });

  const handleTelegramButton = () => {
    if (linkBusy) return;
    const popup = openTelegramLogin();
    if (!popup) {
      showError(
        'Ошибка привязки Telegram',
        'Браузер заблокировал окно Telegram. Разрешите всплывающие окна и повторите.',
      );
      return;
    }
    stopPopupWatchRef.current?.();
    stopPopupWatchRef.current = watchTelegramPopup(popup, (user) => {
      void handleTelegramLink(user);
    });
  };

  useEffect(() => () => stopPopupWatchRef.current?.(), []);

  const onChangePassword = async (data: PasswordForm) => {
    setSuccess(null);

    try {
      const api = (await import('../../../lib/api')).default;
      await api.post('/client/auth/change-password', {
        currentPassword: data.currentPassword,
        newPassword: data.newPassword,
      });
      showSuccess('Успешно', 'Пароль успешно изменён');
      flashSuccess('Пароль успешно изменён');
      passwordForm.reset();
    } catch (err: unknown) {
      const message = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      showError('Ошибка смены пароля', message || 'Не удалось сменить пароль');
    }
  };

  const onLinkCredentials = async (data: LinkCredentialsForm) => {
    setSuccess(null);
    setLinkBusy(true);

    try {
      await linkEmailAndPassword({ email: data.email, password: data.password });
      await refreshUserData();
      await loadUserDetails();
      updateUser({ email: data.email.trim() });
      credentialsForm.reset();
      showSuccess('Успешно', 'Email и пароль успешно привязаны');
      flashSuccess('Email и пароль успешно привязаны');
    } catch (err) {
      showError(
        'Ошибка привязки',
        formatLinkingError(err, 'Не удалось привязать email и пароль'),
      );
    } finally {
      setLinkBusy(false);
    }
  };

  const getDisplayName = () => {
    if (userDetails?.first_name) return String(userDetails.first_name);
    if (userDetails?.name) return String(userDetails.name);
    if (userDetails?.username) return String(userDetails.username);
    if (user?.displayName) return user.displayName;
    if (user?.name) return user.name;
    if (user?.username) return user.username;
    if (realEmail) return accountFlags.email!;
    return 'Пользователь';
  };

  const toggleEditSection = (section: 'name' | 'email' | 'password') => {
    setOpenEditSection((current) => {
      const next = current === section ? null : section;
      if (next === 'name') {
        const displayName = getDisplayName();
        setNameDraft(displayName === 'Пользователь' ? '' : displayName);
      }
      if (next === 'email') {
        setEmailDraft(realEmail ? String(accountFlags.email ?? '') : '');
      }
      return next;
    });
  };

  const onChangeName = (event: React.FormEvent) => {
    event.preventDefault();
    // API смены имени пока нет
    flashSuccess('Смена имени будет доступна позже');
    setOpenEditSection(null);
  };

  const onChangeEmail = (event: React.FormEvent) => {
    event.preventDefault();
    // API смены почты пока нет
    flashSuccess('Смена почты будет доступна позже');
    setOpenEditSection(null);
  };

  const getRegistrationDate = () => {
    const raw = userDetails?.created_at || userDetails?.registeredAt;
    if (!raw) return 'Нет данных';
    const date = new Date(String(raw));
    if (Number.isNaN(date.getTime())) return 'Нет данных';
    return date.toLocaleDateString('ru-RU', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  };

  if (loading) {
    return (
      <div className={styles.loading}>
        <Loader2 size={24} className={styles.spinner} />
        <span>Загрузка данных...</span>
      </div>
    );
  }

  return (
    <div className={styles.profile}>
      <h1 className={styles.title}>Профиль</h1>

      {success && (
        <div className={styles.successMessage}>
          <CheckCircle size={16} strokeWidth={1.5} />
          {success}
        </div>
      )}

      <div className={styles.card}>
        <div className={styles.avatarSection}>
          <ResolvedAvatar
            avatar={(userDetails?.photo_url as string | undefined) || user?.avatar}
            alt="Аватар"
            className={styles.avatar}
          />
        </div>

        <div className={styles.infoRow}>
          <span className={styles.label}>
            <User size={16} strokeWidth={1.5} />
            Имя
          </span>
          <span>{getDisplayName()}</span>
        </div>

        <div className={styles.infoRow}>
          <span className={styles.label}>
            <Mail size={16} strokeWidth={1.5} />
            Email
          </span>
          <span>{realEmail ? accountFlags.email : 'Не привязан'}</span>
        </div>

        <div className={styles.infoRow}>
          <span className={styles.label}>
            <Send size={16} strokeWidth={1.5} />
            Telegram
          </span>
          <span>
            {telegramLinked
              ? (accountFlags.username ? `@${accountFlags.username}` : `id ${accountFlags.tgId}`)
              : 'Не привязан'}
          </span>
        </div>

        <div className={styles.infoRow}>
          <span className={styles.label}>
            <Calendar size={16} strokeWidth={1.5} />
            Дата регистрации
          </span>
          <span>{getRegistrationDate()}</span>
        </div>
      </div>

      {showTelegramLink && (
        <div className={styles.card}>
          <h2 className={styles.sectionTitle}>Привязка Telegram</h2>
          <p className={styles.linkHint}>
            Привяжите Telegram для получения уведомлений о выполнении заказа, истечении подписки
            и других важных событиях, а также для доступа к дополнительным возможностям
          </p>
          <TelegramLoginButton onClick={handleTelegramButton} disabled={linkBusy} />
          {linkBusy && <p className={styles.linkStatus}>Привязка…</p>}
        </div>
      )}

      {showEmailPasswordLink && (
        <div className={styles.card}>
          <h2 className={styles.sectionTitle}>Привязка email и пароля</h2>
          <p className={styles.linkHint}>
            Добавьте почту и пароль, чтобы входить на сайт не только через Telegram.
          </p>
          <form onSubmit={credentialsForm.handleSubmit(onLinkCredentials)} className={styles.form}>
            <div className={styles.field}>
              <label>
                <Mail size={14} strokeWidth={1.5} />
                Email
              </label>
              <input
                type="email"
                {...credentialsForm.register('email')}
                disabled={linkBusy}
                placeholder="you@example.com"
              />
              {credentialsForm.formState.errors.email && (
                <span className={styles.error}>{credentialsForm.formState.errors.email.message}</span>
              )}
            </div>
            <div className={styles.field}>
              <label>
                <Lock size={14} strokeWidth={1.5} />
                Пароль
              </label>
              <div className={styles.passwordField}>
                <input
                  type={showLinkPassword ? 'text' : 'password'}
                  {...credentialsForm.register('password')}
                  disabled={linkBusy}
                  placeholder="••••••"
                />
                <button
                  type="button"
                  className={styles.passwordToggle}
                  onClick={() => setShowLinkPassword((v) => !v)}
                  aria-label={showLinkPassword ? 'Скрыть пароль' : 'Показать пароль'}
                  tabIndex={-1}
                >
                  {showLinkPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {credentialsForm.formState.errors.password && (
                <span className={styles.error}>{credentialsForm.formState.errors.password.message}</span>
              )}
            </div>
            <div className={styles.field}>
              <label>
                <Lock size={14} strokeWidth={1.5} />
                Подтвердите пароль
              </label>
              <div className={styles.passwordField}>
                <input
                  type={showLinkConfirmPassword ? 'text' : 'password'}
                  {...credentialsForm.register('confirmPassword')}
                  disabled={linkBusy}
                  placeholder="••••••"
                />
                <button
                  type="button"
                  className={styles.passwordToggle}
                  onClick={() => setShowLinkConfirmPassword((v) => !v)}
                  aria-label={showLinkConfirmPassword ? 'Скрыть пароль' : 'Показать пароль'}
                  tabIndex={-1}
                >
                  {showLinkConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {credentialsForm.formState.errors.confirmPassword && (
                <span className={styles.error}>{credentialsForm.formState.errors.confirmPassword.message}</span>
              )}
            </div>
            <button type="submit" className={styles.submitButton} disabled={linkBusy}>
              {linkBusy ? 'Сохранение…' : 'Привязать email и пароль'}
            </button>
          </form>
        </div>
      )}

      <div className={styles.card}>
        <div className={styles.editActions}>
          <button
            type="button"
            className={`${styles.editToggle} ${openEditSection === 'name' ? styles.editToggleActive : ''}`}
            onClick={() => toggleEditSection('name')}
            aria-expanded={openEditSection === 'name'}
          >
            <User size={16} strokeWidth={1.5} />
            Смена имени
          </button>
          <div
            className={`${styles.editPanel} ${openEditSection === 'name' ? styles.editPanelOpen : ''}`}
            aria-hidden={openEditSection !== 'name'}
          >
            <div className={styles.editPanelInner}>
              <form onSubmit={onChangeName} className={styles.form}>
                <div className={styles.field}>
                  <label>
                    <User size={14} strokeWidth={1.5} />
                    Новое имя
                  </label>
                  <input
                    type="text"
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    placeholder="Ваше имя"
                    autoComplete="name"
                    tabIndex={openEditSection === 'name' ? 0 : -1}
                  />
                </div>
                <button
                  type="submit"
                  className={styles.submitButton}
                  tabIndex={openEditSection === 'name' ? 0 : -1}
                >
                  Сохранить имя
                </button>
              </form>
            </div>
          </div>

          <button
            type="button"
            className={`${styles.editToggle} ${openEditSection === 'email' ? styles.editToggleActive : ''}`}
            onClick={() => toggleEditSection('email')}
            aria-expanded={openEditSection === 'email'}
          >
            <Mail size={16} strokeWidth={1.5} />
            Смена почты
          </button>
          <div
            className={`${styles.editPanel} ${openEditSection === 'email' ? styles.editPanelOpen : ''}`}
            aria-hidden={openEditSection !== 'email'}
          >
            <div className={styles.editPanelInner}>
              <form onSubmit={onChangeEmail} className={styles.form}>
                <div className={styles.field}>
                  <label>
                    <Mail size={14} strokeWidth={1.5} />
                    Новый email
                  </label>
                  <input
                    type="email"
                    value={emailDraft}
                    onChange={(e) => setEmailDraft(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    tabIndex={openEditSection === 'email' ? 0 : -1}
                  />
                </div>
                <button
                  type="submit"
                  className={styles.submitButton}
                  tabIndex={openEditSection === 'email' ? 0 : -1}
                >
                  Сохранить почту
                </button>
              </form>
            </div>
          </div>

          {realEmail && (
            <>
              <button
                type="button"
                className={`${styles.editToggle} ${openEditSection === 'password' ? styles.editToggleActive : ''}`}
                onClick={() => toggleEditSection('password')}
                aria-expanded={openEditSection === 'password'}
              >
                <KeyRound size={16} strokeWidth={1.5} />
                Смена пароля
              </button>
              <div
                className={`${styles.editPanel} ${openEditSection === 'password' ? styles.editPanelOpen : ''}`}
                aria-hidden={openEditSection !== 'password'}
              >
                <div className={styles.editPanelInner}>
                  <form onSubmit={passwordForm.handleSubmit(onChangePassword)} className={styles.form}>
                    <div className={styles.field}>
                      <label>
                        <KeyRound size={14} strokeWidth={1.5} />
                        Текущий пароль
                      </label>
                      <div className={styles.passwordField}>
                        <input
                          type={showCurrentPassword ? 'text' : 'password'}
                          {...passwordForm.register('currentPassword')}
                          disabled={passwordForm.formState.isSubmitting}
                          placeholder="••••••"
                          tabIndex={openEditSection === 'password' ? 0 : -1}
                        />
                        <button
                          type="button"
                          className={styles.passwordToggle}
                          onClick={() => setShowCurrentPassword((v) => !v)}
                          aria-label={showCurrentPassword ? 'Скрыть пароль' : 'Показать пароль'}
                          tabIndex={-1}
                        >
                          {showCurrentPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                      {passwordForm.formState.errors.currentPassword && (
                        <span className={styles.error}>{passwordForm.formState.errors.currentPassword.message}</span>
                      )}
                    </div>
                    <div className={styles.field}>
                      <label>
                        <Lock size={14} strokeWidth={1.5} />
                        Новый пароль
                      </label>
                      <div className={styles.passwordField}>
                        <input
                          type={showNewPassword ? 'text' : 'password'}
                          {...passwordForm.register('newPassword')}
                          disabled={passwordForm.formState.isSubmitting}
                          placeholder="••••••"
                          tabIndex={openEditSection === 'password' ? 0 : -1}
                        />
                        <button
                          type="button"
                          className={styles.passwordToggle}
                          onClick={() => setShowNewPassword((v) => !v)}
                          aria-label={showNewPassword ? 'Скрыть пароль' : 'Показать пароль'}
                          tabIndex={-1}
                        >
                          {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                      {passwordForm.formState.errors.newPassword && (
                        <span className={styles.error}>{passwordForm.formState.errors.newPassword.message}</span>
                      )}
                    </div>
                    <div className={styles.field}>
                      <label>
                        <Lock size={14} strokeWidth={1.5} />
                        Подтвердите пароль
                      </label>
                      <div className={styles.passwordField}>
                        <input
                          type={showConfirmPassword ? 'text' : 'password'}
                          {...passwordForm.register('confirmPassword')}
                          disabled={passwordForm.formState.isSubmitting}
                          placeholder="••••••"
                          tabIndex={openEditSection === 'password' ? 0 : -1}
                        />
                        <button
                          type="button"
                          className={styles.passwordToggle}
                          onClick={() => setShowConfirmPassword((v) => !v)}
                          aria-label={showConfirmPassword ? 'Скрыть пароль' : 'Показать пароль'}
                          tabIndex={-1}
                        >
                          {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                      {passwordForm.formState.errors.confirmPassword && (
                        <span className={styles.error}>{passwordForm.formState.errors.confirmPassword.message}</span>
                      )}
                    </div>
                    <button
                      type="submit"
                      className={styles.submitButton}
                      disabled={passwordForm.formState.isSubmitting}
                      tabIndex={openEditSection === 'password' ? 0 : -1}
                    >
                      {passwordForm.formState.isSubmitting ? 'Смена пароля...' : 'Изменить пароль'}
                    </button>
                  </form>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default Profile;
