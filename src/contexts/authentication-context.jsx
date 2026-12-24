import { useToast } from '@/hooks/useToast';
import { logoutApi } from '@/networking/auth/auth-apis';
import { setAxiosSession } from '@/services/auth';
import { getDataFromToken, isTokenExpired } from '@/services/jwt';
import { ROUTE_PATHS } from '@/utils/constants/route-paths';
import { useRouter } from 'next/navigation';
import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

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

  //  Logout
  const logOut = useCallback(() => {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('loggedIn');
    localStorage.removeItem('userData');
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

  //  Sign Out: the server ends the session too, which frees the licensed seat
  const signOut = useCallback(async () => {
    try {
      await logoutApi();
    } catch (error) {
      console.error('The server could not end the session:', error);
    }
    logOut();
  }, [logOut]);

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

  //  After a change in My Account: the top bar shows it at once, and after a reload
  const updateUserData = useCallback(
    (changes) => {
      const user = { ...userData, ...changes };
      localStorage.setItem('userData', JSON.stringify(user));
      setUserData(user);
    },
    [userData]
  );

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
      {props.children}
    </AuthContext.Provider>
  );
};

export { AuthContext, AuthProvider };
