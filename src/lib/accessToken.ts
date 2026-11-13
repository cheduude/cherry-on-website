/** Access JWT живёт только в памяти вкладки. Refresh остаётся в httpOnly cookie. */

let accessToken: string | null = null;

export const getAccessToken = (): string | null => accessToken;

export const setAccessToken = (token: string | null): void => {
  accessToken = token && token.length > 0 ? token : null;
};

export const clearAccessToken = (): void => {
  accessToken = null;
};
