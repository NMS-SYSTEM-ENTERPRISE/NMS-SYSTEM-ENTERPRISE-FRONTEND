import { BASE_URLS } from '@/services/config/base-urls';
import axios from 'axios';

const getAuthToken = () => {
  try {
    // Get accessToken from localStorage
    return localStorage.getItem('accessToken') || null;
  } catch {
    return null;
  }
};

const createAxiosInstance = (baseURL) => {
  const instance = axios.create({ baseURL });

  instance.interceptors.request.use(
    (request) => {
      const token = getAuthToken();
      if (token) {
        request.headers.Authorization = `Bearer ${token}`;
      }
      return request;
    },
    (error) => Promise.reject(error)
  );

  instance.interceptors.response.use(
    (response) => response,
    (error) =>
      Promise.reject(
        (error.response && error.response.data) || {
          // No answer from the server: say whether it timed out (code kept for callers)
          message: error.code === 'ECONNABORTED' ? 'The server took too long to answer' : 'Something went wrong',
          code: error.code,
        }
      )
  );

  return instance;
};

const API_URLS = {
  auth: BASE_URLS.AUTH_API,
  ncm: BASE_URLS.NCM_API,
};

const authApi = createAxiosInstance(API_URLS.auth);
const ncmApi = createAxiosInstance(API_URLS.ncm);

export { authApi, ncmApi, createAxiosInstance };
