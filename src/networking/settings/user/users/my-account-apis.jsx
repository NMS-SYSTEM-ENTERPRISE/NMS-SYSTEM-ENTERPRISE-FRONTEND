import { authApi } from '@/services/axios';

const ME = 'user-settings/users/me';

export const getMyAccountApi = () => authApi.get(ME);
export const updateMyProfileApi = (data) => authApi.put(ME, data);
export const changeMyPasswordApi = (data) => authApi.put(`${ME}/password`, data);
export const resetMyAuthenticatorApi = (data) => authApi.post(`${ME}/authenticator/reset`, data);
export const getMySessionsApi = () => authApi.get(`${ME}/sessions`);
export const endMyOtherSessionsApi = () => authApi.post(`${ME}/sessions/end-others`);
