import { authApi } from '@/services/axios';

export const TICKETING_ENDPOINTS = {
  TICKETS: 'ticketing/tickets',
  ASSIGNEES: 'ticketing/assignees',
};

export const fetchTicketsApi = async (params = {}) => {
  return authApi.get(TICKETING_ENDPOINTS.TICKETS, { params });
};

/** The names of the users a ticket can be assigned to. */
export const fetchAssigneesApi = async () => {
  return authApi.get(TICKETING_ENDPOINTS.ASSIGNEES);
};

export const createTicketApi = async (data) => {
  return authApi.post(TICKETING_ENDPOINTS.TICKETS, data);
};

/** data: assignee, priority, description or notes (a note is added to the history). */
export const updateTicketApi = async (ticketId, data) => {
  return authApi.put(`${TICKETING_ENDPOINTS.TICKETS}/${ticketId}`, data);
};

// The name of the comment field of each step
const STEP_COMMENT = {
  acknowledge: 'notes',
  close: 'reason',
  reopen: 'reason',
};

export const ticketStepApi = async (ticketId, step, comment = '') => {
  return authApi.put(`${TICKETING_ENDPOINTS.TICKETS}/${ticketId}/${step}`, { [STEP_COMMENT[step]]: comment });
};
