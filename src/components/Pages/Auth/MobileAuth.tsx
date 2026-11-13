import { useEffect, useLayoutEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { TelegramLogo } from '@phosphor-icons/react';
import CherryLogo from '../../CherryLogo/CherryLogo';
import PasswordStrengthIndicator from './PasswordStrengthIndicator';
import { VALIDATION_RULES } from '../../../constants/validation';
import './MobileAuth.css';

interface MobileAuthForm {
  loginEmail: string;
  loginPassword: string;
  signupEmail: string;
  signupPassword: string;
  confirmPassword: string;
}

interface MobileAuthProps {
  isLogin: boolean;
  isSubmitting: boolean;
  formData: MobileAuthForm;
  onInputChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onToggle: () => void;
  onLogin: (event: FormEvent) => void;
  onSignup: (event: FormEvent) => void;
  onTelegram: () => void;
}

const SLIDE = 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 320ms ease';

const MobileAuth = ({
  isLogin,
  isSubmitting,
  formData,
  onInputChange,
  onToggle,
  onLogin,
  onSignup,
  onTelegram,
}: MobileAuthProps) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const loginPanelRef = useRef<HTMLDivElement>(null);
  const registerPanelRef = useRef<HTMLFormElement>(null);
  const loginTabRef = useRef<HTMLButtonElement>(null);
  const registerTabRef = useRef<HTMLButtonElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  const skipSlideRef = useRef(true);
  const resetInputRef = useRef<HTMLInputElement>(null);
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isResetOpen, setIsResetOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetNotice, setResetNotice] = useState(false);

  const placeBar = () => {
    const tab = (isLogin ? loginTabRef : registerTabRef).current;
    const bar = barRef.current;
    if (!tab || !bar) return;
    const left = tab.offsetLeft + tab.offsetWidth / 2 - bar.offsetWidth / 2;
    bar.style.transform = `translateX(${Math.round(left)}px)`;
  };

  useLayoutEffect(() => {
    const panel = (isLogin ? loginPanelRef : registerPanelRef).current;
    const stage = stageRef.current;
    if (!panel || !stage) return;
    const fit = () => {
      stage.style.height = `${panel.offsetHeight}px`;
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(panel);
    return () => observer.disconnect();
  }, [isLogin, isResetOpen, resetNotice]);

  useLayoutEffect(() => {
    placeBar();
    const onResize = () => placeBar();
    window.addEventListener('resize', onResize);
    const frame = window.requestAnimationFrame(() => barRef.current?.classList.add('is-ready'));
    return () => {
      window.removeEventListener('resize', onResize);
      window.cancelAnimationFrame(frame);
    };
  }, [isLogin]);

  useLayoutEffect(() => {
    const incoming = (isLogin ? loginPanelRef : registerPanelRef).current;
    const outgoing = (isLogin ? registerPanelRef : loginPanelRef).current;
    if (!incoming || !outgoing) return;

    if (skipSlideRef.current) {
      skipSlideRef.current = false;
      return;
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const dir = isLogin ? -1 : 1;
    outgoing.style.visibility = 'visible';
    outgoing.style.transition = SLIDE;
    outgoing.style.opacity = '1';
    outgoing.style.transform = 'translateX(0)';
    incoming.style.visibility = 'visible';
    incoming.style.transition = 'none';
    incoming.style.opacity = '0';
    incoming.style.transform = `translateX(${28 * dir}px)`;

    const frame = window.requestAnimationFrame(() => {
      outgoing.style.opacity = '0';
      outgoing.style.transform = `translateX(${-28 * dir}px)`;
      incoming.style.transition = SLIDE;
      incoming.style.opacity = '1';
      incoming.style.transform = 'translateX(0)';
    });
    const timer = window.setTimeout(() => {
      outgoing.style.transition = '';
      outgoing.style.opacity = '';
      outgoing.style.transform = '';
      outgoing.style.visibility = '';
      incoming.style.transition = '';
      incoming.style.visibility = '';
    }, 320);

    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [isLogin]);

  useEffect(() => {
    if (!isLogin) {
      setIsResetOpen(false);
      setResetNotice(false);
    }
  }, [isLogin]);

  const openReset = () => {
    setIsResetOpen((open) => !open);
    setResetNotice(false);
    setResetEmail(formData.loginEmail);
  };

  const submitReset = () => {
    const input = resetInputRef.current;
    if (!input || !input.checkValidity()) {
      input?.reportValidity();
      return;
    }
    setResetNotice(true);
  };

  return (
    <div className="auth-container mauth">
      <div className="mauth-column">
        <div className="mauth-logo">
          <Link to="/" className="mauth-logo-link" aria-label="На главную">
            <CherryLogo />
          </Link>
        </div>

        <div className="mauth-modes" role="tablist" aria-label="Режим">
          <button
            ref={loginTabRef}
            type="button"
            className={`mauth-mode${isLogin ? ' is-active' : ''}`}
            role="tab"
            aria-selected={isLogin}
            onClick={() => {
              if (!isLogin) onToggle();
            }}
          >
            Вход
          </button>
          <button
            ref={registerTabRef}
            type="button"
            className={`mauth-mode${!isLogin ? ' is-active' : ''}`}
            role="tab"
            aria-selected={!isLogin}
            onClick={() => {
              if (isLogin) onToggle();
            }}
          >
            Регистрация
          </button>
          <span ref={barRef} className="mauth-bar" />
        </div>

        <div ref={stageRef} className="mauth-stage">
          <div
            ref={loginPanelRef}
            className="mauth-panel"
            inert={!isLogin ? true : undefined}
            aria-hidden={!isLogin}
          >
          <form className="mauth-form" onSubmit={onLogin}>
            <label className="mauth-field">
              <span>Email</span>
              <input
                type="email"
                name="loginEmail"
                autoComplete="email"
                value={formData.loginEmail}
                onChange={onInputChange}
                disabled={isSubmitting}
                required
              />
            </label>
            <label className="mauth-field">
              <span>Пароль</span>
              <span className="mauth-line">
                <input
                  type={showLoginPassword ? 'text' : 'password'}
                  name="loginPassword"
                  className={formData.loginPassword ? 'mauth-input--toggle' : undefined}
                  autoComplete="current-password"
                  value={formData.loginPassword}
                  onChange={(event) => {
                    if (!event.target.value) setShowLoginPassword(false);
                    onInputChange(event);
                  }}
                  disabled={isSubmitting}
                  required
                />
                {formData.loginPassword ? (
                  <button
                    type="button"
                    className="mauth-eye"
                    onClick={() => setShowLoginPassword((value) => !value)}
                    aria-label={showLoginPassword ? 'Скрыть пароль' : 'Показать пароль'}
                  >
                    <i className={`uil ${showLoginPassword ? 'uil-eye-slash' : 'uil-eye'}`} aria-hidden="true" />
                  </button>
                ) : null}
              </span>
            </label>
            <button type="submit" className="mauth-pill" disabled={isSubmitting}>
              {isSubmitting ? 'Подождите...' : 'Войти'}
            </button>
          </form>
            <div className="mauth-reset-block">
              <button
                type="button"
                className="mauth-quiet"
                aria-expanded={isResetOpen}
                onClick={openReset}
              >
                Забыли пароль?
              </button>
              <div
                className={`mauth-reset${isResetOpen ? ' is-open' : ''}`}
                inert={!isResetOpen ? true : undefined}
                aria-hidden={!isResetOpen}
              >
                <div className="mauth-reset-inner">
                  <div className="mauth-reset-content">
                  <p className="mauth-reset-label">Укажите email, который вы использовали при регистрации</p>
                  <label className="mauth-field">
                    <span>Email</span>
                    <input
                      ref={resetInputRef}
                      type="email"
                      autoComplete="email"
                      pattern={VALIDATION_RULES.EMAIL_REGEX.source}
                      value={resetEmail}
                      onChange={(event) => {
                        setResetEmail(event.target.value);
                        setResetNotice(false);
                      }}
                      disabled={!isResetOpen}
                      required
                    />
                  </label>
                  <button type="button" className="mauth-pill" onClick={submitReset}>
                    Отправить ссылку
                  </button>
                  {resetNotice ? (
                    <p className="mauth-notice" role="status">
                      Форма готова, но отправка письма пока не подключена.
                    </p>
                  ) : null}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <form
            ref={registerPanelRef}
            className="mauth-panel"
            inert={isLogin ? true : undefined}
            aria-hidden={isLogin}
            onSubmit={onSignup}
          >
            <label className="mauth-field">
              <span>Email</span>
              <input
                type="email"
                name="signupEmail"
                autoComplete="email"
                value={formData.signupEmail}
                onChange={onInputChange}
                disabled={isSubmitting}
                required
              />
            </label>
            <label className="mauth-field">
              <span>Пароль</span>
              <span className="mauth-line">
                <input
                  type={showSignupPassword ? 'text' : 'password'}
                  name="signupPassword"
                  className={formData.signupPassword ? 'mauth-input--toggle' : undefined}
                  autoComplete="new-password"
                  value={formData.signupPassword}
                  onChange={(event) => {
                    if (!event.target.value) setShowSignupPassword(false);
                    onInputChange(event);
                  }}
                  disabled={isSubmitting}
                  required
                />
                {formData.signupPassword ? (
                  <button
                    type="button"
                    className="mauth-eye"
                    onClick={() => setShowSignupPassword((value) => !value)}
                    aria-label={showSignupPassword ? 'Скрыть пароль' : 'Показать пароль'}
                  >
                    <i className={`uil ${showSignupPassword ? 'uil-eye-slash' : 'uil-eye'}`} aria-hidden="true" />
                  </button>
                ) : null}
              </span>
              <PasswordStrengthIndicator password={formData.signupPassword} />
            </label>
            <label className="mauth-field">
              <span>Подтверждение</span>
              <span className="mauth-line">
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  name="confirmPassword"
                  className={formData.confirmPassword ? 'mauth-input--toggle' : undefined}
                  autoComplete="new-password"
                  value={formData.confirmPassword}
                  onChange={(event) => {
                    if (!event.target.value) setShowConfirmPassword(false);
                    onInputChange(event);
                  }}
                  disabled={isSubmitting}
                  required
                />
                {formData.confirmPassword ? (
                  <button
                    type="button"
                    className="mauth-eye"
                    onClick={() => setShowConfirmPassword((value) => !value)}
                    aria-label={showConfirmPassword ? 'Скрыть пароль' : 'Показать пароль'}
                  >
                    <i className={`uil ${showConfirmPassword ? 'uil-eye-slash' : 'uil-eye'}`} aria-hidden="true" />
                  </button>
                ) : null}
              </span>
            </label>
            <button type="submit" className="mauth-pill" disabled={isSubmitting}>
              {isSubmitting ? 'Подождите...' : 'Зарегистрироваться'}
            </button>
          </form>
        </div>

        <div className="mauth-or">или</div>
        <button
          type="button"
          className="mauth-telegram"
          onClick={onTelegram}
          disabled={isSubmitting}
        >
          <TelegramLogo size={20} weight="fill" aria-hidden="true" />
          Войти через Telegram
        </button>
      </div>
    </div>
  );
};

export default MobileAuth;
