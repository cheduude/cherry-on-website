import { jwtDecode } from 'jwt-decode';
import api, { restoreSession } from './api';
import { getAccessToken } from './accessToken';
import { telegramIdFromPayload } from './accountType';

export type RemnaUser = {
  expiry_time?: { seconds?: number };
  /** Ссылка подписки из Remna (swagger: GET /remna/users/by-email/{email}). */
  sub_url?: string;
};

type CabinetUserLike = {
  tgId?: number | null;
  email?: string | null;
  username?: string | null;
};

/**
 * Ящик подписки {tg_id}@cherryon.art.
 * tg_id читается из GET /api/users/{uuid}: ответ входа — только JWT,
 * id виджета Telegram в этот адрес не подставляется.
 * @ в пути не кодируем: %40 бэк не считает этим адресом и отвечает 404.
 */
export async function remnaEmailForSession(): Promise<string | null> {
  const token = await remnaAccessToken();
  let uuid: string | null = null;
  try {
    uuid = jwtDecode<{ sub?: string }>(token).sub ?? null;
  } catch {
    uuid = null;
  }
  if (!uuid) return null;

  const { data } = await api.get(`/users/${uuid}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const tgId = telegramIdFromPayload(data);
  if (!tgId) return null;
  return `${tgId}@cherryon.art`;
}

export function remnaByEmailPath(email: string): string {
  return `/api/remna/users/by-email/${email}`;
}

export function hasActiveVpnSubscription(users: RemnaUser[] | undefined): boolean {
  if (!users?.length) return false;
  const now = Date.now();
  return users.some((u) => {
    const sec = u.expiry_time?.seconds;
    return typeof sec === 'number' && sec > 0 && sec * 1000 > now;
  });
}

/** Access JWT для Remna. Swagger: заголовок Authorization обязателен вместе с email. */
async function remnaAccessToken(): Promise<string> {
  const current = getAccessToken();
  if (current) return current;
  await restoreSession();
  const restored = getAccessToken();
  if (!restored) throw new Error('Нет токена авторизации');
  return restored;
}

/** Пользователь Remna по email. Пустой список — подписки нет. */
export async function fetchVpnUser<T extends RemnaUser = RemnaUser>(email: string): Promise<T | null> {
  const token = await remnaAccessToken();
  const { data } = await api.get<{ users?: T[] }>(remnaByEmailPath(email), {
    headers: { Authorization: `Bearer ${token}` },
  });
  return data?.users?.[0] ?? null;
}

export async function fetchHasVpnSubscription(email: string): Promise<boolean> {
  try {
    const user = await fetchVpnUser(email);
    return hasActiveVpnSubscription(user ? [user] : undefined);
  } catch {
    return false;
  }
}

/** Подписка + Рефералы: tg_id с aut и активная VPN-подписка в Remna. */
export async function canSeeVpnCabinetTabs(user: CabinetUserLike | null | undefined): Promise<boolean> {
  if (!user) return false;
  try {
    const email = await remnaEmailForSession();
    if (!email) return false;
    return fetchHasVpnSubscription(email);
  } catch {
    return false;
  }
}
