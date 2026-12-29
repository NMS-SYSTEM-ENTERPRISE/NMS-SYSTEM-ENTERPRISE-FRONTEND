export const DISCOVERY_PROFILE_ENDPOINTS = {
  GET_ALL_PROFILES: 'discovery-settings/discovery_profile/profile/',
  CREATE_PROFILE: 'discovery-settings/discovery_profile/profile/',
  EDIT_PROFILE: 'discovery-settings/discovery_profile/profile/',
  DELETE_PROFILE: 'discovery-settings/discovery_profile/profile/{id}',
  GET_DEVICES: 'discovery-settings/discovery_profile/profile/{id}/devices',
  SCHEDULE_PROFILE: 'discovery-settings/discovery_profile/profile/scheduler',
  COMMISSION_DEVICES: 'discovery-settings/discovery_profile/profile/devices/commission',
  REPLACE_DEVICE: 'discovery-settings/discovery_profile/profile/devices/{id}/replace',
  GET_LOGS: 'discovery-settings/discovery_profile/profile/{id}/logs',
  REDISCOVER_PROFILE: 'discovery-settings/discovery_profile/profile/{id}/rediscover',
  UPLOAD_CSV: 'discovery-settings/discovery_profile/profile/upload-csv',
};
