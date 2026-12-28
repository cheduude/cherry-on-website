import { useEffect, useRef } from 'react';
import {
  clearTelegramLocationResult,
  readTelegramLocationResult,
  readTelegramMessage,
  type TelegramUserData,
} from './authSession';

declare global {
  interface Window {
    onTelegramAuth?: (userData: TelegramUserData) => void;
  }
}

/** Слушает единственный результат oauth: postMessage auth_result или #tgAuthResult. */
export const useTelegramAuthResult = (onResult: (user: TelegramUserData) => void): void => {
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;

  useEffect(() => {
    const callback = (userData: TelegramUserData) => {
      onResultRef.current(userData);
    };
    const handleTelegramMessage = (event: MessageEvent<unknown>) => {
      const payload = readTelegramMessage(event);
      if (payload) onResultRef.current(payload);
    };

    window.onTelegramAuth = callback;
    window.addEventListener('message', handleTelegramMessage);

    const fromLocation = readTelegramLocationResult();
    if (fromLocation) {
      clearTelegramLocationResult();
      const opener = window.opener as (Window & { onTelegramAuth?: (user: TelegramUserData) => void }) | null;
      let handedToOpener = false;
      try {
        if (opener && !opener.closed && opener.onTelegramAuth) {
          opener.onTelegramAuth(fromLocation);
          handedToOpener = true;
        }
      } catch {
        handedToOpener = false;
      }
      if (handedToOpener) window.close();
      else onResultRef.current(fromLocation);
    }

    return () => {
      window.removeEventListener('message', handleTelegramMessage);
      if (window.onTelegramAuth === callback) delete window.onTelegramAuth;
    };
  }, []);
};
