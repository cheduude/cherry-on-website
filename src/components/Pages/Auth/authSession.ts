import type { User } from '../../../types';
import api from '../../../lib/api';
import { setAccessToken } from '../../../lib/accessToken';
import { resolveAvatarUrl } from '../../../constants/auth';

export interface TelegramUserData {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  auth_date: number;
  hash: string;
}

const TELEGRAM_ORIGINS = [
  'https://oauth.telegram.org',
  'https://telegram.org',
  'https://web.telegram.org',
];

export const isTelegramUserData = (value: unknown): value is TelegramUserData => {
  if (typeof value !== 'object' || value === null) return false;
  const user = value as Record<string, unknown>;
  return typeof user.id === 'number' && typeof user.first_name === 'string' &&
    typeof user.auth_date === 'number' && typeof user.hash === 'string';
};

export const isFreshTelegramPayload = (user: TelegramUserData): boolean => {
  const authAgeSec = Math.floor(Date.now() / 1000) - user.auth_date;
  return authAgeSec <= 15 * 60 && authAgeSec >= -60;
};

export const readTelegramMessage = (event: MessageEvent<unknown>): TelegramUserData | null => {
  if (!TELEGRAM_ORIGINS.includes(event.origin)) return null;

  let payload: unknown = event.data;
  if (typeof payload === 'string') {
    try {
      payload = JSON.parse(payload);
    } catch {
      return null;
    }
  }
  if (typeof payload === 'object' && payload !== null) {
    const message = payload as Record<string, unknown>;
    if (message.event === 'auth_result') payload = message.result;
  }
  return isTelegramUserData(payload) ? payload : null;
};

const readToken = (data: Record<string, unknown>): string | null => {
  const token = data.token || data.accessToken || data.jwt || data.JWT;
  return typeof token === 'string' && token.length > 0 ? token : null;
};

const statusOf = (error: unknown): number | undefined =>
  (error as { response?: { status?: number } })?.response?.status;

const messageOf = (error: unknown): string => {
  const message = (error as { response?: { data?: { message?: string } }; message?: string })
    ?.response?.data?.message
    || (error as { message?: string })?.message
    || '';
  return message.toLowerCase();
};

/** Кладёт access JWT в память вкладки и пробует обновить его через cookie refresh. */
export const establishSession = async (data: Record<string, unknown>): Promise<void> => {
  const token = readToken(data);
  if (!token) throw new Error('Сервер не вернул токен авторизации');

  setAccessToken(token);
  try {
    const refreshResponse = await api.post('/auth/refresh', {}, { withCredentials: true });
    if (typeof refreshResponse.data?.jwt === 'string') {
      setAccessToken(refreshResponse.data.jwt);
    }
  } catch {
    // Login JWT остаётся в памяти, если cookie refresh ещё не готов.
  }
};

export const userFromCredentials = (
  data: Record<string, unknown>,
  email: string,
  defaultName?: string,
): User => {
  const userFromServer = (data.user || (data.data as { user?: Record<string, unknown> } | undefined)?.user || {}) as Record<string, unknown>;
  const userId = userFromServer.user_uuid ?? userFromServer.id ?? userFromServer._id ?? email;
  const username = typeof userFromServer.username === 'string'
    ? userFromServer.username
    : email.split('@')[0];

  return {
    id: userId as string | number,
    name: (userFromServer.name as string) || username || defaultName || 'Пользователь',
    email: (userFromServer.email as string) || email,
    avatar: resolveAvatarUrl(userFromServer.avatar as string | undefined),
    role: 'user',
    username,
  };
};

export const userFromTelegram = (
  data: Record<string, unknown>,
  userData: TelegramUserData,
): User => {
  const nested = data.data as { user?: Record<string, unknown> } | undefined;
  const result = data.result as { user?: Record<string, unknown> } | undefined;
  const userFromServer = (data.user || nested?.user || result?.user || {}) as Record<string, unknown>;
  const name = (userFromServer.name as string)
    || `${userData.first_name || ''} ${userData.last_name || ''}`.trim()
    || userData.username
    || `User${userData.id}`;
  const email = (userFromServer.email as string)
    || (userData.username ? `${userData.username}@telegram.com` : `tg${userData.id}@telegram.com`);

  return {
    id: (userFromServer.user_uuid || userFromServer.id || userData.id) as string | number,
    name,
    email,
    avatar: resolveAvatarUrl((userFromServer.avatar as string) || userData.photo_url),
    username: (userFromServer.username as string) || userData.username || `user${userData.id}`,
    displayName: (userFromServer.displayName as string) || name,
    role: 'user',
    tgId: (userFromServer.tg_id as number) || userData.id,
  };
};

export const loginErrorMessage = (error: unknown): string => {
  const statusCode = statusOf(error);
  if (statusCode === 403) return 'Доступ запрещён. Возможно, аккаунт заблокирован';
  if (statusCode === 400) return 'Некорректные данные для входа';
  if (statusCode === 500) return 'Ошибка на сервере. Попробуйте позже';
  return 'Неверный email или пароль';
};

export const signupErrorMessage = (error: unknown): string => {
  const statusCode = statusOf(error);
  const errorText = messageOf(error);
  if (
    statusCode === 409 ||
    errorText.includes('already exists') ||
    errorText.includes('already exist') ||
    errorText.includes('already registered') ||
    errorText.includes('уже существует') ||
    errorText.includes('уже зарегистрирован')
  ) {
    return 'Пользователь с таким email уже существует';
  }
  if (statusCode === 400 && (errorText.includes('password') || errorText.includes('пароль'))) {
    return 'Пароль не соответствует требованиям безопасности';
  }
  if (statusCode === 500 || errorText.includes('internal server')) {
    return 'Ошибка на сервере. Попробуйте позже';
  }
  return 'Ошибка регистрации';
};

export const telegramErrorMessage = (error: unknown): string => {
  const statusCode = statusOf(error);
  const errorText = messageOf(error);
  if (statusCode === 401 || errorText.includes('unauthorized') || errorText.includes('invalid hash')) {
    return 'Недействительные данные Telegram. Попробуйте еще раз';
  }
  if (statusCode === 409 || errorText.includes('already exists')) {
    return 'Аккаунт Telegram уже привязан к другому пользователю';
  }
  if (statusCode === 500 || errorText.includes('internal server')) {
    return 'Ошибка на сервере. Попробуйте позже';
  }
  return 'Ошибка авторизации через Telegram';
};
