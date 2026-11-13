import api from './api';
import { hasRealEmail, hasTelegramLinked } from './accountType';

export type RemnaUser = {
  expiry_time?: { seconds?: number };
  /** Ссылка подписки из Remna (swagger: GET /remna/users/by-email/{email}). */
  sub_url?: string;
};

export type RemnaResponse = {
  users?: RemnaUser[];
};

type CabinetUserLike = {
  tgId?: number | null;
  email?: string | null;
  username?: string | null;
};

/** Remna отдаёт подписку по адресу {username}@cherryon.art. */
export function remnaLookupEmail(user: CabinetUserLike): string | null {
  const username = user.username?.trim();
  if (username) return `${username}@cherryon.art`;
  if (hasRealEmail(user.email)) return user.email!.trim();
  return null;
}

export function hasActiveVpnSubscription(users: RemnaUser[] | undefined): boolean {
  if (!users?.length) return false;
  const now = Date.now();
  return users.some((u) => {
    const sec = u.expiry_time?.seconds;
    return typeof sec === 'number' && sec > 0 && sec * 1000 > now;
  });
}

/** Пользователь Remna по email. Пустой список — подписки нет. */
export async function fetchVpnUser(email: string): Promise<RemnaUser | null> {
  const { data } = await api.get<RemnaResponse>(
    `/api/remna/users/by-email/${encodeURIComponent(email)}`,
  );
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
