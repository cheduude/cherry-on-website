import api from './api';
import { hasRealEmail, hasTelegramLinked } from './accountType';

export type RemnaUser = {
  expiry_time?: { seconds?: number };
};

export type RemnaResponse = {
  users?: RemnaUser[];
};

type CabinetUserLike = {
  tgId?: number | null;
  email?: string | null;
  username?: string | null;
};

/** Email for Remna lookup: real account email, else username@cherryon.art fallback. */
export function remnaLookupEmail(user: CabinetUserLike): string | null {
  if (hasRealEmail(user.email)) return user.email!.trim();
  if (user.username?.trim()) return `${user.username.trim()}@cherryon.art`;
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

export async function fetchHasVpnSubscription(email: string): Promise<boolean> {
  try {
    const { data } = await api.get<RemnaResponse>(
      `/api/remna/users/by-email/${encodeURIComponent(email)}`,
    );
    return hasActiveVpnSubscription(data?.users);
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
