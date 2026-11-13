// src/hooks/useAuth.ts
import { useState, useEffect, useCallback } from 'react';
import { jwtDecode } from 'jwt-decode';
import type { User } from '../types';
import api, { endBrowserSession, restoreSession } from '../lib/api';
import {
  getAccessToken,
  getAuthEpoch,
  isAuthEpochCurrent,
  isSessionRestoreSuspended,
  resumeSessionRestore,
} from '../lib/accessToken';
import { resolveAvatarUrl } from '../constants/auth';

interface DecodedToken {
  sub: string;
  exp: number;
  iat?: number;
}

interface UseAuthReturn {
  isAuthenticated: boolean;
  user: User | null;
  loading: boolean;
  userId: string | null;
  login: (userData: User) => Promise<void>;
  logout: () => void;
  signup: (userData: User) => Promise<void>;
  updateUser: (userData: Partial<User>) => void;
  fetchUserDetails: (uuid: string) => Promise<any>;
  refreshUserData: () => Promise<void>;
}

let globalAuthState = {
  isAuthenticated: false,
  user: null as User | null,
  loading: true,
  userId: null as string | null,
};

const listeners = new Set<(state: typeof globalAuthState) => void>();

const notifyListeners = () => {
  listeners.forEach(listener => listener(globalAuthState));
};

const updateGlobalAuthState = (newState: typeof globalAuthState) => {
  globalAuthState = newState;
  notifyListeners();
};

// Извлечение UUID из токена
const persistUser = (userData: User) => {
  const { token: _token, ...safeUser } = userData;
  localStorage.setItem('user', JSON.stringify(safeUser));
};

const readStoredUser = (): User | null => {
  const savedUser = localStorage.getItem('user');
  if (!savedUser) return null;
  try {
    const parsed = JSON.parse(savedUser) as User;
    delete parsed.token;
    return parsed;
  } catch {
    localStorage.removeItem('user');
    return null;
  }
};

const getUserIdFromToken = (): string | null => {
  const token = getAccessToken();
  if (!token) return null;
  
  try {
    const decoded = jwtDecode<DecodedToken>(token);
    return decoded.sub;
  } catch (error) {
    console.error('Failed to decode token:', error);
    return null;
  }
};

export const useAuth = (): UseAuthReturn => {
  const [localState, setLocalState] = useState(globalAuthState);

  // Получение данных пользователя с бэкенда по UUID
  const fetchUserDetails = useCallback(async (uuid: string) => {
    try {
      const { data } = await api.get(`/users/${uuid}`);
      return data;
    } catch (err) {
      console.error('Failed to fetch user details');
      return null;
    }
  }, []);

  // Обновление данных пользователя из бэкенда
  const refreshUserData = useCallback(async () => {
    const epoch = getAuthEpoch();
    if (isSessionRestoreSuspended()) return;

    const userId = getUserIdFromToken();
    if (!userId) {
      console.warn('No user ID in token');
      return;
    }

    try {
      const userData = await fetchUserDetails(userId);
      if (!isAuthEpochCurrent(epoch) || isSessionRestoreSuspended()) return;
      if (userData) {
        // Сохраняем старые данные из localStorage (чтобы не потерять имя/аватар)
        const oldUserData = readStoredUser() ?? ({} as User);
        
        const tgIdRaw = userData.tg_id ?? userData.tgId ?? (oldUserData as User).tgId;
        const tgId =
          typeof tgIdRaw === 'number' && tgIdRaw > 0
            ? tgIdRaw
            : typeof tgIdRaw === 'string' && Number(tgIdRaw) > 0
              ? Number(tgIdRaw)
              : null;

        const updatedUser: User = {
          id: userData.user_uuid || userData.id || userId,
          email: userData.email || (oldUserData as User).email || '',
          name: userData.first_name || userData.name || (oldUserData as User).name || (oldUserData as User).displayName,
          username: userData.username || (oldUserData as User).username,
          displayName: userData.first_name || userData.name || (oldUserData as User).displayName || (oldUserData as User).name,
          avatar: resolveAvatarUrl(userData.photo_url || (oldUserData as User).avatar),
          role: userData.roles?.includes('admin') ? 'admin' : 'user',
          tgId,
        };
        
        persistUser(updatedUser);
        
        updateGlobalAuthState({
          isAuthenticated: true,
          user: updatedUser,
          loading: false,
          userId: userId,
        });
      }
    } catch (err) {
      console.error('Failed to refresh user data:', err);
    }
  }, [fetchUserDetails]);

  useEffect(() => {
    const handleChange = (state: typeof globalAuthState) => {
      setLocalState(state);
    };

    listeners.add(handleChange);

    let cancelled = false;
    void (async () => {
      const epoch = getAuthEpoch();
      const restored = await restoreSession();
      if (cancelled || !isAuthEpochCurrent(epoch) || isSessionRestoreSuspended()) return;

      if (!restored) {
        localStorage.removeItem('user');
        updateGlobalAuthState({
          isAuthenticated: false,
          user: null,
          loading: false,
          userId: null,
        });
        return;
      }

      const parsedUser = readStoredUser();
      const userId = getUserIdFromToken();
      if (parsedUser) {
        updateGlobalAuthState({
          isAuthenticated: true,
          user: parsedUser,
          loading: false,
          userId,
        });
      }
      await refreshUserData();
      if (!cancelled && isAuthEpochCurrent(epoch) && !isSessionRestoreSuspended() && globalAuthState.loading) {
        updateGlobalAuthState({
          isAuthenticated: Boolean(getAccessToken()),
          user: globalAuthState.user,
          loading: false,
          userId: getUserIdFromToken(),
        });
      }
    })();

    return () => {
      cancelled = true;
      listeners.delete(handleChange);
    };
  }, [refreshUserData]);

  const login = useCallback(async (userData: User) => {
    resumeSessionRestore();
    const userId = getUserIdFromToken();
    persistUser(userData);

    updateGlobalAuthState({
      isAuthenticated: true,
      user: userData,
      loading: false,
      userId: userId,
    });
    
    // Обновляем данные из API для получения полной информации
    await refreshUserData();
  }, [refreshUserData]);

  const signup = useCallback(async (userData: User) => {
    resumeSessionRestore();
    const userId = getUserIdFromToken();
    persistUser(userData);

    updateGlobalAuthState({
      isAuthenticated: true,
      user: userData,
      loading: false,
      userId: userId,
    });
    
    await refreshUserData();
  }, [refreshUserData]);

  const logout = useCallback(() => {
    endBrowserSession();

    updateGlobalAuthState({
      isAuthenticated: false,
      user: null,
      loading: false,
      userId: null,
    });
  }, []);

  const updateUser = useCallback((userData: Partial<User>) => {
    if (!localState.user) return;

    const updatedUser = { ...localState.user, ...userData };
    persistUser(updatedUser);

    updateGlobalAuthState({
      isAuthenticated: true,
      user: updatedUser,
      loading: false,
      userId: localState.userId,
    });
  }, [localState.user, localState.userId]);

  return {
    isAuthenticated: localState.isAuthenticated,
    user: localState.user,
    loading: localState.loading,
    userId: localState.userId,
    login,
    logout,
    signup,
    updateUser,
    fetchUserDetails,
    refreshUserData,
  };
};
