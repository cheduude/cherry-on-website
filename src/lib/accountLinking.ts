/**
 * Контракт привязки аккаунтов (фронт ↔ бэк).
 *
 * В swagger CherryOnGo API 1.0 этих путей ещё нет — бэк должен добавить их.
 * Пока эндпоинты отсутствуют, UI покажет понятную ошибку 404/501.
 *
 * UserResponseDTO уже содержит `tg_id` (GET /api/users/{uuid}).
 */
import api from './api';

/** Payload Telegram Login Widget (как у /auth/telegram). */
export type TelegramAuthPayload = {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  auth_date: number | string;
  hash: string;
};

export type UserApiDto = {
  user_uuid?: string;
  email?: string;
  first_name?: string;
  username?: string;
  photo_url?: string;
  tg_id?: number;
  roles?: string[];
  active?: boolean;
  trial?: boolean;
  referral_uuid?: string;
};

/**
 * E1 — привязать Telegram к текущей JWT-сессии (email-аккаунт).
 * Ожидаемый путь: POST /api/auth/telegram/link
 * Authorization: Bearer <jwt>
 */
export async function linkTelegramAccount(payload: TelegramAuthPayload): Promise<UserApiDto | void> {
  const body: Record<string, string | number> = {
    id: payload.id,
    auth_date: typeof payload.auth_date === 'number' ? payload.auth_date : Number(payload.auth_date),
    hash: payload.hash,
  };
  if (payload.first_name) body.first_name = payload.first_name;
  if (payload.last_name) body.last_name = payload.last_name;
  if (payload.username) body.username = payload.username;
  if (payload.photo_url) body.photo_url = payload.photo_url;

  const { data } = await api.post('/auth/telegram/link', body);
  return data?.user ?? data;
}

/**
 * E2 — привязать email и задать пароль для TG-учётки.
 * Ожидаемый путь: POST /api/auth/link-credentials
 * Authorization: Bearer <jwt>
 */
export async function linkEmailAndPassword(input: {
  email: string;
  password: string;
}): Promise<UserApiDto | void> {
  const { data } = await api.post('/auth/link-credentials', {
    email: input.email.trim(),
    password: input.password,
  });
  return data?.user ?? data;
}

export function formatLinkingError(error: unknown, fallback: string): string {
  const err = error as {
    response?: { status?: number; data?: { message?: string } };
    message?: string;
  };
  const status = err.response?.status;
  const serverMessage = err.response?.data?.message;

  if (status === 404 || status === 501 || status === 405) {
    return 'Привязка пока недоступна на сервере. Эндпоинт ещё не добавлен в API.';
  }
  if (status === 409) {
    return serverMessage || 'Эти данные уже привязаны к другому аккаунту';
  }
  if (status === 401) {
    return serverMessage || 'Сессия истекла или данные Telegram недействительны';
  }
  return serverMessage || err.message || fallback;
}
