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

// Pages that work without a login. The manual and the developer documentation need one
const OPEN_PAGES = ['/', '/setup'];

export const isOpenPage = (pathname) => OPEN_PAGES.includes(pathname);

/** Everything the browser keeps about the user; the display choices of NCM stay */
export const clearUserData = () => {
  ['accessToken', 'loggedIn', 'userData', 'userType', 'ncm.recent'].forEach((key) => localStorage.removeItem(key));
  sessionStorage.clear();
};

let isSigningOut = false;

/** The page is left for the sign-out: a late 401 must not open the login page instead of the company logout */
export const startSignOut = () => {
  isSigningOut = true;
};

/** The API says nobody is signed in (no token, expired, or signed out elsewhere): go to the login page. */
const goToLogin = () => {
  if (isSigningOut || isOpenPage(window.location.pathname)) return;
  clearUserData();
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
