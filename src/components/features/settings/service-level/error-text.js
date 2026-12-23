/** What the API says went wrong, e.g. a value out of range. */
export const errorText = (error) => {
  if (Array.isArray(error?.detail)) return error.detail.map((item) => item.msg).join('; ');
  return error?.detail || error?.message || 'Request failed';
};
