import { authApi } from '@/services/axios';
import { AUTH_ENDPOINTS } from './auth-endpoints';

export const loginApi = async (data) =>
  authApi.post(AUTH_ENDPOINTS.LOGIN, data);

export const verifyTfaApi = async (data) =>
  authApi.post(AUTH_ENDPOINTS.VERIFY_TFA, data);

export const replaceExpiredPasswordApi = async (data) =>
  authApi.post(AUTH_ENDPOINTS.NEW_PASSWORD, data);

export const tfaSetupApi = async (data) =>
  authApi.post(AUTH_ENDPOINTS.TFA_SETUP, data);

export const requestTfaResetApi = async (data) =>
  authApi.post(AUTH_ENDPOINTS.TFA_RESET_REQUEST, data);

export const verifyTfaResetApi = async (data) =>
  authApi.post(AUTH_ENDPOINTS.TFA_RESET_VERIFY, data);

export const requestPasswordResetApi = async (data) =>
  authApi.post(AUTH_ENDPOINTS.PASSWORD_RESET_REQUEST, data);

export const resetPasswordApi = async (data) =>
  authApi.post(AUTH_ENDPOINTS.PASSWORD_RESET_VERIFY, data);

export const logoutApi = async () =>
  authApi.post(AUTH_ENDPOINTS.LOGOUT, null, { timeout: 5000 });
