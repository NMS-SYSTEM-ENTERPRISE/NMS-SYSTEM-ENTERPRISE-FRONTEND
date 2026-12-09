const AUTH_API = 'http://192.168.10.38:8005/api/v1/';

const BASE_URLS = {
  /**
   *  PROD
   *
   */
  AUTH_API,
  // NCM (Network Configuration Management) lives on the V2 portal of the same server
  NCM_API: AUTH_API.replace(/\/api\/v1\/?$/, '/api/v2/ncm/'),
};

export { BASE_URLS };
