import { useToast } from '@/hooks/useToast';
import { logoutApi } from '@/networking/auth/auth-apis';
import { getSsoLogoutUrl } from '@/networking/settings/user/single-sign-on/sso-apis';
import { getMyAccountApi } from '@/networking/settings/user/users/my-account-apis';
import { setAxiosSession } from '@/services/auth';
import { clearUserData, startSignOut } from '@/services/axios';
import { getDataFromToken, isTokenExpired } from '@/services/jwt';
import { ROUTE_PATHS } from '@/utils/constants/route-paths';
import { useRouter } from 'next/navigation';
import {
  createContext,
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

const readUserData = () => JSON.parse(localStorage.getItem('userData')) || {};

//  Auth Context
const AuthContext = createContext();

const AuthProvider = (props) => {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const { showSuccess, showError } = useToast();

  //  States
  const [isInitialized, setIsInitialized] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [userData, setUserData] = useState(null);
  const [formatChanges, setFormatChanges] = useState(0); // a new number draws the open page again

  //  Logout
  const logOut = useCallback(() => {
    clearUserData();
    setUserData(null);
    setAxiosSession(null);
    setIsLoggedIn(false);
  }, []);

  //  Initialize
  const initialize = useCallback(async () => {
    try {
      const loggedIn = localStorage.getItem('loggedIn');
      const token = localStorage.getItem('accessToken');
      setIsInitialized(true);
      setIsLoggedIn(!!loggedIn);

      // Validate token is a string before processing
      if (token && typeof token === 'string' && !isTokenExpired(token)) {
        setAxiosSession(token);
        try {
          const tokenData = await getDataFromToken(token);
          if (loggedIn && tokenData.user_type === 'User') {
            setUserData(tokenData);
          }
        } catch (tokenError) {
          console.error(
            'Token decode error during initialization:',
            tokenError
          );
          logOut();
        }
      } else {
        logOut();
      }
    } catch (error) {
      console.error('Auth initialization error:', error);
      setIsInitialized(true);
      setIsLoggedIn(false);
      logOut();
    }
  }, [logOut]);

  useEffect(() => {
    initialize();
  }, [initialize]);

  useEffect(() => {
    const savedUser = localStorage.getItem('userData');
    if (savedUser) setUserData(JSON.parse(savedUser));
  }, []);

  //  Sign Out: the server ends the session too, which frees the licensed seat. Users of single sign-on
  //  are also signed out at the company login, which then opens the login page again.
  //  Both are a new page load: nothing the user has seen stays in memory
  const signOut = useCallback(async () => {
    let hasCompanyLogout = false;
    try {
      const { data } = await logoutApi();
      hasCompanyLogout = data.company_logout;
    } catch (error) {
      console.error('The server could not end the session:', error);
    }
    startSignOut();
    clearUserData();
    setAxiosSession(null);
    window.location.replace(hasCompanyLogout ? getSsoLogoutUrl() : '/');
  }, []);

  //  Login: `request` is the password, the two-factor code or the new password after an expired one.
  //  Returns the answer when one more step is needed, otherwise opens the dashboard.
  const userLogin = useCallback(
    async (request) => {
      setIsLoading(true);
      try {
        const { data } = await request();
        if (!data.access_token) return data;

        const { access_token: accessToken, user } = data;
        setAxiosSession(accessToken);
        localStorage.setItem('accessToken', accessToken);
        localStorage.setItem('loggedIn', 'true');
        localStorage.setItem('userData', JSON.stringify(user));
        setUserData(user);
        setIsLoggedIn(true);
        showSuccess('Login successful! Welcome back.');
        router.push(ROUTE_PATHS.DASHBOARD);
      } catch (error) {
        showError(error?.detail || error?.message || 'Login failed. Please try again.');
      } finally {
        setIsLoading(false);
      }
      return null;
    },
    [router, showSuccess, showError]
  );

  //  Takes over what My Account holds: the top bar and utils/time.js use it at once, and after a reload
  const updateUserData = useCallback(
    ({ first_name, last_name, email, mobile_number, date_format, time_format }) => {
      const user = { ...readUserData(), first_name, last_name, email, mobile_number, date_format, time_format };
      localStorage.setItem('userData', JSON.stringify(user));
      setUserData(user);
    },
    []
  );

  //  The choices may have been changed on another device since this one signed in
  useEffect(() => {
    if (!isLoggedIn) return undefined;
    let signedIn = true; // an answer after the sign-out must not bring the account back
    getMyAccountApi()
      .then(({ data }) => {
        if (!signedIn) return;
        const { date_format, time_format } = readUserData();
        updateUserData(data);
        if (data.date_format !== date_format || data.time_format !== time_format) setFormatChanges((n) => n + 1);
      })
      .catch((error) => console.error('The account could not be loaded:', error));
    return () => {
      signedIn = false;
    };
  }, [isLoggedIn, updateUserData]);

  //  Context Value
  const memoizedValue = useMemo(
    () => ({
      isInitialized,
      isLoggedIn,
      isLoading,
      userData,
      updateUserData,
      userLogin,
      signOut,
    }),
    [
      isInitialized,
      isLoggedIn,
      isLoading,
      userData,
      updateUserData,
      userLogin,
      signOut,
    ]
  );

  return (
    <AuthContext.Provider value={memoizedValue}>
      <Fragment key={formatChanges}>{props.children}</Fragment>
    </AuthContext.Provider>
  );
};

export { AuthContext, AuthProvider };
