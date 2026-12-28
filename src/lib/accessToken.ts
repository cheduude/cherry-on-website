/** Access JWT живёт только в памяти вкладки. Refresh остаётся в httpOnly cookie. */

const LOGOUT_MARK = 'authLoggedOut';

let accessToken: string | null = null;
let authEpoch = 0;

export const getAccessToken = (): string | null => accessToken;

export const setAccessToken = (token: string | null): void => {
  accessToken = token && token.length > 0 ? token : null;
};

export const clearAccessToken = (): void => {
  accessToken = null;
};

export const getAuthEpoch = (): number => authEpoch;

export const isAuthEpochCurrent = (epoch: number): boolean => epoch === authEpoch;

/** Явный выход: cookie refresh не должна снова поднять сессию в этой вкладке. */
export const isSessionRestoreSuspended = (): boolean => {
  try {
    return sessionStorage.getItem(LOGOUT_MARK) === '1';
  } catch {
    return false;
  }
};

export const suspendSessionRestore = (): void => {
  authEpoch += 1;
  accessToken = null;
  try {
    sessionStorage.setItem(LOGOUT_MARK, '1');
  } catch {
    /* приватный режим не должен ломать выход */
  }
};

export const resumeSessionRestore = (): void => {
  authEpoch += 1;
  try {
    sessionStorage.removeItem(LOGOUT_MARK);
  } catch {
    /* приватный режим не должен ломать вход */
  }
};
