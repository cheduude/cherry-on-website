// ================================================
// 3. src/components/Auth/Reg.tsx (SignupForm)
// ================================================
import React, { useState } from 'react';
import PasswordStrengthIndicator from './PasswordStrengthIndicator';

interface SignupFormProps {
  formData: {
    signupEmail: string;
    signupPassword: string;
    confirmPassword: string;
  };
  onInputChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onSubmit: (e: React.FormEvent) => void;
  isSubmitting: boolean;
  inactive?: boolean;
}

const SignupForm: React.FC<SignupFormProps> = ({
  formData,
  onInputChange,
  onSubmit,
  isSubmitting,
  inactive = false,
}) => {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const hasPassword = formData.signupPassword.length > 0;
  const hasConfirmPassword = formData.confirmPassword.length > 0;

  return (
    <div className="card-back" inert={inactive ? true : undefined}>
      <div className="center-wrap">
        <div className="section text-center">
          <form onSubmit={onSubmit}>
            <div className="form-group">
              <input
                type="email"
                name="signupEmail"
                required
                className="form-style"
                placeholder="Ваш Email"
                id="signupemail"
                autoComplete="email"
                value={formData.signupEmail}
                onChange={onInputChange}
                disabled={isSubmitting}
              />
              <i className="input-icon uil uil-at"></i>
            </div>  
            <div className="form-group mt-2">
              <input
                type={hasPassword && showPassword ? 'text' : 'password'}
                name="signupPassword"
                autoComplete="new-password"
                required
                className={`form-style${hasPassword ? ' form-style--with-toggle' : ''}`}
                placeholder="Пароль"
                id="signuppass"
                value={formData.signupPassword}
                onChange={(e) => {
                  if (!e.target.value) setShowPassword(false);
                  onInputChange(e);
                }}
                disabled={isSubmitting}
              />
              <i className="input-icon uil uil-lock-alt"></i>
              {hasPassword && (
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
                  tabIndex={-1}
                >
                  <i className={`uil ${showPassword ? 'uil-eye-slash' : 'uil-eye'}`} aria-hidden="true" />
                </button>
              )}
              <PasswordStrengthIndicator password={formData.signupPassword} />
            </div>
            <div className="form-group mt-2">
              <input
                type={hasConfirmPassword && showConfirmPassword ? 'text' : 'password'}
                name="confirmPassword"
                autoComplete="new-password"
                required
                className={`form-style${hasConfirmPassword ? ' form-style--with-toggle' : ''}`}
                placeholder="Подтвердите пароль"
                id="confirmpass"
                value={formData.confirmPassword}
                onChange={(e) => {
                  if (!e.target.value) setShowConfirmPassword(false);
                  onInputChange(e);
                }}
                disabled={isSubmitting}
              />
              <i className="input-icon uil uil-lock-alt"></i>
              {hasConfirmPassword && (
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowConfirmPassword((v) => !v)}
                  aria-label={showConfirmPassword ? 'Скрыть пароль' : 'Показать пароль'}
                  tabIndex={-1}
                >
                  <i className={`uil ${showConfirmPassword ? 'uil-eye-slash' : 'uil-eye'}`} aria-hidden="true" />
                </button>
              )}
            </div>
            <button
              type="submit"
              className="btn mt-4"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Подождите...' : 'Зарегистрироваться'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default SignupForm;
