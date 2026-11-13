import api, { restoreSession } from './api';
import { getAccessToken } from './accessToken';
import { hasTelegramLinked } from './accountType';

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
 * Ящик подписки, который ждёт бэк: {tgid}@cherryon.art.
 * @ в пути не кодируем: %40 бэк не считает этим адресом и отвечает 404.
 */
export function remnaLookupEmail(user: CabinetUserLike): string | null {
  const tgId = user.tgId;
  if (typeof tgId === 'number' && Number.isFinite(tgId) && tgId > 0) {
    return `${Math.trunc(tgId)}@cherryon.art`;
  }
  return null;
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

/** Подписка + Рефералы: нужен tg_id и активная VPN-подписка в Remna. */
export async function canSeeVpnCabinetTabs(user: CabinetUserLike | null | undefined): Promise<boolean> {
  if (!user || !hasTelegramLinked(user)) return false;
  const email = remnaLookupEmail(user);
  if (!email) return false;
  return fetchHasVpnSubscription(email);
}
