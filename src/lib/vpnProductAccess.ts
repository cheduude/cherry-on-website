import api from './api';
import { hasTelegramLinked } from './accountType';

type UserLike = {
  tgId?: number | null;
  email?: string | null;
  username?: string | null;
};

type CapabilitiesResponse = {
  vpnPurchaseAllowed?: boolean;
  telegramLinked?: boolean;
};

export const isCertificateServiceName = (name: string): boolean =>
  /цифров(ой|ые|ых)?\s+сертификат/i.test(name);

export const mentionsCertificate = (text: string): boolean =>
  /сертификат/i.test(text) || /certificate/i.test(text);

/**
 * Блоки «цифровые сертификаты» / покупка VPN видны только если:
 * 1) к аккаунту привязан Telegram (или регистрация через TG → есть tg_id);
 * 2) бэк подтвердил право покупки VPN (ref_id / проверка в боте → vpnPurchaseAllowed).
 *
 * Без флага с API контент скрыт — фронт не угадывает ref_id сам.
 */
export async function canSeeVpnProductContent(
  user: UserLike | null | undefined,
  isAuthenticated: boolean,
): Promise<boolean> {
  if (!isAuthenticated || !user) return false;
  if (!hasTelegramLinked(user)) return false;

  try {
    const { data } = await api.get<CapabilitiesResponse>('/api/users/me/capabilities');
    if (typeof data?.vpnPurchaseAllowed === 'boolean') {
      return data.vpnPurchaseAllowed;
    }
    // Эндпоинт есть, но флага нет — не открываем VPN-контент
    return false;
  } catch {
    // Capabilities ещё нет на бэке — без подтверждения ref_id блок скрыт
    return false;
  }
}
