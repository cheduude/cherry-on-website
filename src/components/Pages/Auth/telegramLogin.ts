/** Публичный id бота из официального виджета oauth.telegram.org, не токен. */
const TELEGRAM_BOT_ID = 8233848937;

/** Окно подтверждения Telegram. Результат приходит postMessage и читается в authSession. */
export const openTelegramLogin = (): boolean => {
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
  if (!popup) return false;
  popup.focus();
  return true;
};
