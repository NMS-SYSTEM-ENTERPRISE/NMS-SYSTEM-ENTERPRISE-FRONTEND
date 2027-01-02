'use client';

import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_TICKETING_CATEGORY,
  DEFAULT_TICKETING_EXPANDED_SECTIONS,
  DEFAULT_TICKETING_FILTERS,
  TICKET_STATUSES,
  UNASSIGNED,
  buildTicketParams,
} from '@/utils/constants/ticketing';
import { fetchAssigneesApi, fetchTicketsApi } from '@/networking/network-monitoring/ticketing-apis';
import { toast } from 'sonner';
import { useDateRange } from '@/contexts/date-range';
import { formatDayTime, formatTimesInText } from '@/utils/time';

export const TicketingContext = createContext(null);

const SEARCH_DELAY = 300; // ms without a key press before the server is asked
const LATEST_TICKETS_LIMIT = 5; // on the dashboard
const NO_ANSWER_MESSAGE = 'The server did not answer. The screen tries again by itself.';
const REFRESH_INTERVAL = 30000; // ms; alerts open and resolve tickets by themselves

const formatDate = (value) => (value ? formatDayTime(value) : '');

/** The history is one text: "[2026-12-24 10:12:08 IST] STEP: text", with an empty line between the entries. */
const parseHistory = (notes) => {
  const entries = [];
  (notes || '').split(/\n\s*\n(?=\[)/).forEach((part) => {
    const match = part.trim().match(/^\[(\d{4}-\d\d-\d\d) (\d\d:\d\d(?::\d\d)?) IST\] ([A-Z][A-Z -]*): ?([\s\S]*)$/);
    if (match) {
      const [, day, time, step, text] = match;
      entries.push({ step: step[0] + step.slice(1).toLowerCase(), time: formatDate(`${day}T${time}+05:30`), text: formatTimesInText(text) });
    } else if (part.trim()) {
      entries.push({ step: 'Note', time: '', text: formatTimesInText(part.trim()) });
    }
  });
  return entries.reverse(); // the newest first
};

const isStatus = (category) => TICKET_STATUSES.some(({ id }) => id === category);

const mapTicket = (item) => ({
  id: item.id,
  ref: item.ticket_ref,
  subject: item.subject,
  description: formatTimesInText(item.description) || '',
  deviceName: item.device_name || '',
  deviceIp: item.device_ip || '',
  requester: item.requester || item.created_by || '',
  assignee: item.assignee || UNASSIGNED,
  status: item.status === 'Resolved' ? 'Closed' : item.status,
  priority: item.priority,
  created: formatDate(item.created_at),
  acknowledgedBy: item.acknowledged_by || '',
  closedBy: item.resolved_by || '',
  closed: formatDate(item.closed_at || item.resolved_at),
  history: parseHistory(item.notes),
});

/** The reason the server gives, as text. */
const getErrorMessage = (error) => {
  const detail = error?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail) && detail[0]?.msg) return `${detail[0].loc?.at(-1) ?? ''}: ${detail[0].msg}`;
  return error?.message || 'Something went wrong';
};

export const TicketingProvider = ({ children, initialCategory = DEFAULT_TICKETING_CATEGORY }) => {
  const [activeCategory, setActiveCategory] = useState(initialCategory);
  const [searchQuery, setSearchQuery] = useState('');
  const [filters, setFilters] = useState(DEFAULT_TICKETING_FILTERS);
  const dateRange = useDateRange();
  const { hasDateRange, from, to, startTime, endTime, setDays, clearDateRange } = dateRange;
  const [showFilterSidebar, setShowFilterSidebar] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [expandedSections, setExpandedSections] = useState(
    () => new Set(DEFAULT_TICKETING_EXPANDED_SECTIONS)
  );
  // mode: 'create', 'open-tickets' (the bell) or 'details'
  const [sidebarState, setSidebarState] = useState({ isOpen: false, mode: 'details', ticketData: null });

  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(50);

  const [tickets, setTickets] = useState([]);
  const [summary, setSummary] = useState(null);
  const [totalTickets, setTotalTickets] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [assignees, setAssignees] = useState([]);

  const lastRequest = useRef(0);
  const shownTickets = useRef(null); // the filters and the page of the tickets on the screen

  /** quiet: keep the screen as it is while loading. */
  const loadTickets = useCallback(async ({ quiet = false } = {}) => {
    const request = ++lastRequest.current; // an older, slower answer must not replace a newer one
    const selection = JSON.stringify([filters, searchQuery, startTime, endTime, activeCategory, currentPage, itemsPerPage]);
    if (!quiet) setIsLoading(true);
    try {
      // The dashboard is about all tickets (of the date range), the list about what is searched and filtered
      const { data } = await fetchTicketsApi(activeCategory === 'dashboard'
        ? { limit: LATEST_TICKETS_LIMIT, created_from: startTime, created_to: endTime }
        : {
          ...buildTicketParams(filters, searchQuery, dateRange),
          mine: activeCategory === 'my-tickets' || undefined,
          page: currentPage,
          limit: itemsPerPage,
        });
      if (request !== lastRequest.current) return;

      const loaded = data.tickets.map(mapTicket);
      setTickets(loaded);
      shownTickets.current = selection;
      setLoadError(null);
      // Unchanged numbers keep the same object, so the charts are not drawn again at every refresh
      setSummary((prev) => (JSON.stringify(prev) === JSON.stringify(data.summary) ? prev : data.summary));
      setTotalTickets(data.total_tickets);
      if (data.total_pages > 0 && currentPage > data.total_pages) setCurrentPage(data.total_pages);
      // The ticket on the screen can have changed too
      setSidebarState((prev) => {
        const fresh = loaded.find((ticket) => ticket.id === prev.ticketData?.id);
        return fresh ? { ...prev, ticketData: fresh } : prev;
      });
    } catch (error) {
      if (request !== lastRequest.current) return;
      console.error('Error fetching tickets:', error);
      if (!quiet || shownTickets.current !== selection) {
        // The tickets on the screen can belong to another period or filter
        setTickets([]);
        shownTickets.current = null;
        setSummary(null);
        setTotalTickets(0);
        setLoadError(error?.detail ? getErrorMessage(error) : NO_ANSWER_MESSAGE);
      }
    } finally {
      if (request === lastRequest.current) setIsLoading(false);
    }
  }, [filters, searchQuery, dateRange, startTime, endTime, activeCategory, currentPage, itemsPerPage]);

  // For after a save: the user can have changed the category or the filters meanwhile
  const latestLoad = useRef(loadTickets);
  useEffect(() => {
    latestLoad.current = loadTickets;
  }, [loadTickets]);

  useEffect(() => {
    const timer = setTimeout(loadTickets, SEARCH_DELAY);
    const refresh = setInterval(() => loadTickets({ quiet: true }), REFRESH_INTERVAL);
    return () => {
      clearTimeout(timer);
      clearInterval(refresh);
    };
  }, [loadTickets]);

  useEffect(() => {
    setCurrentPage(1);
  }, [filters, searchQuery, dateRange, activeCategory, itemsPerPage]);

  useEffect(() => {
    fetchAssigneesApi()
      .then(({ data }) => setAssignees(Array.isArray(data) ? data : []))
      .catch((error) => console.error('Error fetching the assignees:', error));
  }, []);

  const toggleSection = useCallback((section) => {
    setExpandedSections((prev) => {
      const next = new Set(prev);
      if (next.has(section)) next.delete(section);
      else next.add(section);
      return next;
    });
  }, []);

  /** The states in the menu are the status filter, so the menu and the filter panel always agree. */
  const setCategory = useCallback((categoryId) => {
    setActiveCategory(categoryId);
    if (categoryId === 'dashboard') {
      setFilters(DEFAULT_TICKETING_FILTERS);
      setSearchQuery('');
    } else {
      setFilters((prev) => ({ ...prev, status: isStatus(categoryId) ? categoryId : '' }));
    }
  }, []);

  // What is searched or filtered is seen in the list
  const handleSearch = useCallback((text) => {
    setSearchQuery(text);
    if (text.trim()) setActiveCategory((prev) => (prev === 'dashboard' ? 'all' : prev));
  }, []);

  const handleFilterChange = useCallback((key, value) => {
    // The dashboard follows the days too
    if (key === 'createdFrom') return setDays(value, to);
    if (key === 'createdTo') return setDays(from, value);
    setFilters((prev) => ({ ...prev, [key]: value }));
    return setActiveCategory((prev) => {
      if (key === 'status' && prev !== 'my-tickets') return value || 'all';
      return prev === 'dashboard' ? 'all' : prev;
    });
  }, [from, to, setDays]);

  const handleResetFilters = useCallback(() => {
    setFilters(DEFAULT_TICKETING_FILTERS);
    setSearchQuery('');
    clearDateRange();
    setActiveCategory((prev) => (isStatus(prev) ? 'all' : prev));
  }, [clearDateRange]);

  const handleOpenSidebar = useCallback((mode, ticketData = null) => {
    setSidebarState({ isOpen: true, mode, ticketData });
  }, []);

  const handleCloseSidebar = useCallback(() => {
    setSidebarState((prev) => ({ ...prev, isOpen: false }));
  }, []);

  /** Sends a new ticket or a change, then shows the ticket as the server saved it. Returns true when saved. */
  const saveTicket = useCallback(async (request, message) => {
    let saved = false;
    try {
      const { data } = await request();
      setSidebarState((prev) => (prev.isOpen ? { ...prev, mode: 'details', ticketData: mapTicket(data) } : prev));
      toast.success(`${data.ticket_ref} ${message}`);
      saved = true;
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
    latestLoad.current({ quiet: true });
    return saved;
  }, []);

  const loadOpenTickets = useCallback(async () => {
    const { data } = await fetchTicketsApi({ status: 'open', limit: 10, created_from: startTime, created_to: endTime });
    return data.tickets.map(mapTicket);
  }, [startTime, endTime]);

  const statusCounts = useMemo(() => ({
    open: summary?.open_tickets || 0,
    acknowledged: summary?.acknowledged_tickets || 0,
    closed: (summary?.resolved_tickets || 0) + (summary?.closed_tickets || 0),
  }), [summary]);

  const value = {
    activeCategory,
    setActiveCategory: setCategory,
    searchQuery,
    setSearchQuery: handleSearch,
    filters: { ...filters, createdFrom: from, createdTo: to },
    handleFilterChange,
    handleResetFilters,
    showFilterSidebar,
    setShowFilterSidebar,
    isSidebarOpen,
    setIsSidebarOpen,
    expandedSections,
    toggleSection,
    sidebarState,
    handleOpenSidebar,
    handleCloseSidebar,
    saveTicket,
    loadOpenTickets,
    assignees,
    hasDateRange,
    isLoading,
    loadError,
    tickets,
    summary,
    statusCounts,
    totalTickets,
    currentPage,
    setCurrentPage,
    itemsPerPage,
    setItemsPerPage,
  };

  return <TicketingContext.Provider value={value}>{children}</TicketingContext.Provider>;
};
