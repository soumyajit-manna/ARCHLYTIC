import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import api from '../services/api.js';
import {
  loginWithRetry,
  logoutWithRetry,
  registerWithRetry,
} from '../services/authRequests.js';
import { clearLastRepository } from '../utils/repositoryNavigation.js';

const AuthContext = createContext(null);

function getRequestMessage(error) {
  const validationErrors = error.response?.data?.errors;
  if (validationErrors?.length) {
    return validationErrors.map(({ message }) => message).join(' ');
  }
  if (error.response?.data?.message) {
    return error.response.data.message;
  }
  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
    return 'The request timed out. ARCHLYTIC may be temporarily slow; please try again.';
  }

  return 'Unable to reach ARCHLYTIC. Check your connection and try again.';
}

export function AuthProvider({ children }) {
  const [auth, setAuth] = useState({
    status: 'loading',
    user: null,
    error: null,
    message: null,
    logoutCompleted: false,
  });
  const initialCheckStarted = useRef(false);

  const refreshUser = useCallback(async () => {
    setAuth({
      status: 'loading',
      user: null,
      error: null,
      message: null,
      logoutCompleted: false,
    });

    try {
      const { data } = await api.get('/auth/me');
      setAuth({
        status: 'authenticated',
        user: data.user,
        error: null,
        message: null,
        logoutCompleted: false,
      });
      return data.user;
    } catch (error) {
      if (error.response?.status === 401) {
        setAuth({
          status: 'unauthenticated',
          user: null,
          error: null,
          message: null,
          logoutCompleted: false,
        });
        return null;
      }

      setAuth({
        status: 'error',
        user: null,
        error: getRequestMessage(error),
        message: null,
        logoutCompleted: false,
      });
      return null;
    }
  }, []);

  useEffect(() => {
    if (initialCheckStarted.current) {
      return;
    }
    initialCheckStarted.current = true;
    void refreshUser();
  }, [refreshUser]);

  const register = useCallback(async (details) => {
    try {
      const { data } = await registerWithRetry(api, details);
      setAuth({
        status: 'authenticated',
        user: data.user,
        error: null,
        message: 'Account created successfully.',
        logoutCompleted: false,
      });
      return data.user;
    } catch (error) {
      const message = getRequestMessage(error);
      setAuth((current) => ({ ...current, error: message }));
      throw new Error(message);
    }
  }, []);

  const updateProfile = useCallback(async (name) => {
    try {
      const { data } = await api.patch('/auth/profile', { name });
      setAuth((current) => ({
        ...current,
        user: data.user,
        error: null,
        message: null,
      }));
      return data.user;
    } catch (error) {
      const message = getRequestMessage(error);
      setAuth((current) => ({ ...current, error: message }));
      throw new Error(message);
    }
  }, []);

  const changePassword = useCallback(async ({ currentPassword, newPassword }) => {
    try {
      const { data } = await api.patch('/auth/password', { currentPassword, newPassword });
      setAuth((current) => ({
        ...current,
        user: data.user,
        error: null,
        message: null,
      }));
      return data;
    } catch (error) {
      const message = getRequestMessage(error);
      setAuth((current) => ({ ...current, error: message }));
      throw new Error(message);
    }
  }, []);

  const deleteAccount = useCallback(async ({ currentPassword, confirmation }) => {
    try {
      const { data } = await api.delete('/auth/account', {
        data: { currentPassword, confirmation },
      });
      clearLastRepository(auth.user?.id);
      setAuth({
        status: 'unauthenticated',
        user: null,
        error: null,
        message: null,
        logoutCompleted: true,
      });
      return data;
    } catch (error) {
      const message = getRequestMessage(error);
      setAuth((current) => ({ ...current, error: message }));
      throw new Error(message);
    }
  }, [auth.user?.id]);

  const login = useCallback(async (credentials) => {
    try {
      const { data } = await loginWithRetry(api, credentials);
      setAuth({
        status: 'authenticated',
        user: data.user,
        error: null,
        message: 'Signed in successfully.',
        logoutCompleted: false,
      });
      return data.user;
    } catch (error) {
      const message = getRequestMessage(error);
      setAuth((current) => ({ ...current, error: message }));
      throw new Error(message);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutWithRetry(api);
      clearLastRepository(auth.user?.id);
      setAuth({
        status: 'unauthenticated',
        user: null,
        error: null,
        message: null,
        logoutCompleted: true,
      });
    } catch (error) {
      const message = getRequestMessage(error);
      setAuth((current) => ({ ...current, error: message }));
      throw new Error(message);
    }
  }, [auth.user?.id]);

  const value = useMemo(
    () => ({
      user: auth.user,
      status: auth.status,
      loading: auth.status === 'loading',
      isAuthenticated: auth.status === 'authenticated',
      error: auth.error,
      message: auth.message,
      logoutCompleted: auth.logoutCompleted,
      register,
      login,
      logout,
      updateProfile,
      changePassword,
      deleteAccount,
      refreshUser,
    }),
    [auth, changePassword, deleteAccount, login, logout, refreshUser, register, updateProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }
  return context;
}
