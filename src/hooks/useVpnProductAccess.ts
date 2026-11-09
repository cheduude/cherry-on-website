import { useEffect, useState } from 'react';
import { useAuth } from './useAuth';
import { hasTelegramLinked } from '../lib/accountType';
import { canSeeVpnProductContent } from '../lib/vpnProductAccess';

/**
 * Видимость контента про цифровые сертификаты / покупку VPN.
 * Условия: tg_id + vpnPurchaseAllowed с бэка. До проверки — скрыто.
 */
export function useVpnProductAccess() {
  const { isAuthenticated, user, userId, fetchUserDetails } = useAuth();
  const [allowed, setAllowed] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      if (!cancelled) {
        setAllowed(false);
        setReady(false);
      }

      if (!isAuthenticated || !user) {
        if (!cancelled) {
          setAllowed(false);
          setReady(true);
        }
        return;
      }

      let account = user;
      if (!hasTelegramLinked(user) && userId && fetchUserDetails) {
        try {
          const details = await fetchUserDetails(userId);
          const raw = details?.tg_id ?? details?.tgId;
          const tgId = typeof raw === 'number' && raw > 0 ? raw : null;
          if (tgId) {
            account = { ...user, tgId };
          }
        } catch {
          // оставляем user как есть
        }
      }

      const ok = await canSeeVpnProductContent(account, true);
      if (!cancelled) {
        setAllowed(ok);
        setReady(true);
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, user, userId, fetchUserDetails, user?.tgId, user?.email, user?.username]);

  return { canSeeVpnProduct: allowed, vpnAccessReady: ready };
}
