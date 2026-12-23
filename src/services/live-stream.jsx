/** Opens a live stream (WebSocket) of the API. Browsers cannot send headers with one, so the
 *  login token goes along as a protocol name (login_check.py in the API reads it). */
export const openStream = (url) => new WebSocket(url, ['nms-login', localStorage.getItem('accessToken') || 'none']);
