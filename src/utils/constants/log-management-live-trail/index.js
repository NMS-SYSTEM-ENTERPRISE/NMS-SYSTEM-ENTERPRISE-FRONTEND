export const LIVE_TRAIL_SEARCH_MODE_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'any', label: 'Any' },
  { value: 'none', label: 'None' },
];

/** Sources that are not one device; the devices follow in the list. */
export const LIVE_TRAIL_SOURCE_GROUPS = [
  { value: 'all', label: 'All sources' },
  { value: 'network', label: 'Network devices' },
  { value: 'system', label: 'Servers' },
];

/** The chosen source as parameters of the API. */
export const getLiveTrailSourceParams = (source) => {
  if (source === 'all') return {};
  return source === 'network' || source === 'system' ? { kind: source } : { source_ip: source };
};

/** "a, b" -> ["a", "b"], in small letters */
export const splitKeywords = (text) =>
  text.split(',').map((word) => word.trim().toLowerCase()).filter(Boolean);

/** Whether a log is shown: with all, any or none of the keywords. */
export const matchesKeywords = (log, keywords, mode) => {
  if (keywords.length === 0) return true;
  const text = `${log.source_ip} ${log.severity_name} ${log.text}`.toLowerCase();
  if (mode === 'any') return keywords.some((word) => text.includes(word));
  if (mode === 'none') return !keywords.some((word) => text.includes(word));
  return keywords.every((word) => text.includes(word));
};
