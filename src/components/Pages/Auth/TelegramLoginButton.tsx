import type { ButtonHTMLAttributes } from 'react';
import { TelegramLogo } from '@phosphor-icons/react';
import './TelegramLoginButton.css';

type TelegramLoginButtonProps = ButtonHTMLAttributes<HTMLButtonElement>;

const TelegramLoginButton = ({ children = 'Войти через Telegram', ...props }: TelegramLoginButtonProps) => (
  <button type="button" className="telegram-login-button" {...props}>
    <TelegramLogo size={20} weight="fill" aria-hidden="true" />
    {children}
  </button>
);

export default TelegramLoginButton;
