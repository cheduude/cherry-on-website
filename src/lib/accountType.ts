/** Синтетический email, который фронт раньше подставлял при TG-логине. */
const SYNTHETIC_TG_EMAIL_RE = /@telegram\.com$/i;

export type AccountFlags = {
  tgId?: number | null;
  email?: string | null;
  username?: string | null;
};

/** id из ответа aut: поле `tg_id` (также tgid / tgId), без id виджета Telegram. */
export const readTelegramId = (...candidates: unknown[]): number | null => {
  for (const raw of candidates) {
    if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return Math.trunc(raw);
    if (typeof raw === 'string' && /^[1-9]\d*$/.test(raw.trim())) {
      const value = Number(raw.trim());
      if (Number.isSafeInteger(value) && value > 0) return value;
    }
  }
  return null;
};

/** Достаёт tg_id из тела GET /api/users/{uuid} или вложенного user/data. */
export const telegramIdFromPayload = (payload: unknown, depth = 0): number | null => {
  if (!payload || typeof payload !== 'object' || depth > 3) return null;
  const record = payload as Record<string, unknown>;
  const direct = readTelegramId(record.tg_id, record.tgId, record.tgid, record.TG_ID, record.TGID);
  if (direct) return direct;
  for (const key of ['user', 'data', 'result']) {
    const nested = telegramIdFromPayload(record[key], depth + 1);
    if (nested) return nested;
  }
  return null;
};

/** Telegram привязан: явный tg_id с API (не эвристики по username/id). */
export const hasTelegramLinked = (account?: AccountFlags | null): boolean => {
  const tgId = account?.tgId;
  return typeof tgId === 'number' && Number.isFinite(tgId) && tgId > 0;
};

/** Реальный email для логина/пароля (не заглушка @telegram.com). */
export const hasRealEmail = (email?: string | null): boolean => {
  if (!email || typeof email !== 'string') return false;
  const trimmed = email.trim();
  if (!trimmed.includes('@')) return false;
  return !SYNTHETIC_TG_EMAIL_RE.test(trimmed);
};

/** TG-учётка без нормального email — нужна привязка почты и пароля. */
export const needsEmailPasswordLink = (account?: AccountFlags | null): boolean => {
  return hasTelegramLinked(account) && !hasRealEmail(account?.email);
};

/** Сайтовая учётка без TG — нужна привязка Telegram. */
export const needsTelegramLink = (account?: AccountFlags | null): boolean => {
  return hasRealEmail(account?.email) && !hasTelegramLinked(account);
};
