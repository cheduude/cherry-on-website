import { normalizeTelegramUser, type TelegramUserData } from './authSession';

/** Публичный id бота из официального виджета oauth.telegram.org, не токен. */
const TELEGRAM_BOT_ID = 8233848937;

/** Окно подтверждения Telegram. Результат читает исходная вкладка, не само окно. */
export const openTelegramLogin = (): Window | null => {
  const width = 550;
  const height = 470;
  const left = Math.max(0, (screen.width - width) / 2);
  const top = Math.max(0, (screen.height - height) / 2);
  const params = new URLSearchParams({
    bot_id: String(TELEGRAM_BOT_ID),
    origin: window.location.origin,
    embed: '1',
    return_to: window.location.href,
  });
  const popup = window.open(
    `https://oauth.telegram.org/auth?${params.toString()}`,
    'telegram_oauth',
    `width=${width},height=${height},left=${left},top=${top},status=0,location=0,menubar=0,toolbar=0`,
  );
  if (!popup) return null;
  popup.focus();
  return popup;
};

/** Сессия oauth после закрытия окна. Без этого Firefox теряет postMessage и запрос не уходит. */
const pullTelegramAuthUser = async (): Promise<TelegramUserData | null> => {
  const response = await fetch('https://oauth.telegram.org/auth/get', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'X-Requested-With': 'XMLHttpRequest',
    },
    body: `bot_id=${encodeURIComponent(String(TELEGRAM_BOT_ID))}`,
  });
  if (!response.ok) return null;
  const data = await response.json() as { user?: unknown };
  return normalizeTelegramUser(data.user);
};

/**
 * Ждёт закрытия окна и забирает пользователя с oauth.telegram.org.
 * Вызов onUser происходит в исходной вкладке, до POST /api/auth/telegram.
 */
export const watchTelegramPopup = (
  popup: Window,
  onUser: (user: TelegramUserData) => void,
): (() => void) => {
  let stopped = false;
  let attemptsAfterClose = 0;

  const timer = window.setInterval(() => {
    if (stopped) return;
    let closed = false;
    try {
      closed = popup.closed;
    } catch {
      closed = true;
    }
    if (!closed) return;

    attemptsAfterClose += 1;
    if (attemptsAfterClose > 15) {
      stopped = true;
      window.clearInterval(timer);
      return;
    }

    void pullTelegramAuthUser()
      .then((user) => {
        if (stopped || !user) return;
        stopped = true;
        window.clearInterval(timer);
        onUser(user);
      })
      .catch(() => {
        // Окно уже закрыто: повторяем, пока сессия oauth не отдаст user.
      });
  }, 200);

  return () => {
    stopped = true;
    window.clearInterval(timer);
  };
};
