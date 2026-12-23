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

// Pages that work without a login
const OPEN_PAGES = ['/', '/setup', '/manual', '/developer-documentation'];

/** The API says nobody is signed in (no token, expired, or signed out elsewhere): go to the login page. */
const goToLogin = () => {
  const { pathname } = window.location;
  if (OPEN_PAGES.some((page) => pathname === page || (page !== '/' && pathname.startsWith(`${page}/`)))) return;
  ['accessToken', 'loggedIn', 'userData', 'userType'].forEach((key) => localStorage.removeItem(key));
  window.location.replace('/');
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
    (error) => {
      if (error.response?.status === 401) goToLogin();
      return Promise.reject(
        (error.response && error.response.data) || {
          // No answer from the server: say whether it timed out (code kept for callers)
          message: error.code === 'ECONNABORTED' ? 'The server took too long to answer' : 'Something went wrong',
          code: error.code,
        }
      );
    }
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
