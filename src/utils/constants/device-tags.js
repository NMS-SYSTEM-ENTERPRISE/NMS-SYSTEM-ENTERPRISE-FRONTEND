/** A tag of a device, the same rule as on the server */
export const TAG_MAX_LENGTH = 50;
export const TAG_RULE_TEXT =
  'Letters, digits, spaces and - _ . : / only, up to 50 characters';

export const isValidTag = (tag) =>
  /^[A-Za-z0-9 _.:/-]+$/.test(tag) &&
  !!tag.trim() &&
  tag.trim().length <= TAG_MAX_LENGTH;
