'use client';

import { useState } from 'react';
import clsx from 'clsx';
import { SelectComponent } from '@/components/ui/select';
import { getStatusClass } from '@/components/features/ticketing/shared/badges';
import sharedStyles from '@/components/features/ticketing/shared/styles.module.css';
import { useTicketing } from '@/hooks/ticketing';
import { ticketStepApi, updateTicketApi } from '@/networking/network-monitoring/ticketing-apis';
import { TICKET_PRIORITY_OPTIONS, UNASSIGNED } from '@/utils/constants/ticketing';
import styles from './styles.module.css';

const STEPS = {
  acknowledge: { label: 'Acknowledge', done: 'acknowledged' },
  close: { label: 'Close', done: 'closed' },
  reopen: { label: 'Reopen', done: 'reopened' },
};

// The steps the server accepts for each status, the usual next one first
const NEXT_STEPS = {
  Open: ['acknowledge', 'close'],
  Acknowledged: ['close'],
  Closed: ['reopen'],
};

export const TicketDetails = () => {
  const { sidebarState, assignees, saveTicket } = useTicketing();
  const ticket = sidebarState.ticketData;
  const [activeTab, setActiveTab] = useState('details');
  const [comment, setComment] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  if (!ticket) return <div className={styles.emptyState}>No ticket selected</div>;

  const save = async (request, message) => {
    setIsSaving(true);
    const saved = await saveTicket(request, message);
    setIsSaving(false);
    return saved;
  };

  const change = (data) => save(() => updateTicketApi(ticket.id, data), 'updated');

  const sendComment = async (request, message) => {
    if (await save(request, message)) setComment('');
  };

  const people = [...new Set([UNASSIGNED, ...assignees, ticket.assignee])];

  const facts = [
    ['Requester', ticket.requester],
    ['Created', ticket.created],
    ['Device', ticket.deviceName],
    ['IP Address', ticket.deviceIp],
    ['Acknowledged By', ticket.acknowledgedBy],
    ['Closed By', ticket.closedBy],
    ['Closed', ticket.closed],
  ].filter(([, value]) => value);

  return (
    <div className={styles.section}>
      <div className={styles.detailsHeader}>
        <div className={styles.ticketId}>{ticket.ref}</div>
        <span className={clsx(sharedStyles.statusBadge, getStatusClass(ticket.status))}>{ticket.status}</span>
      </div>
      <h3 className={styles.ticketSubject}>{ticket.subject}</h3>

      <div className={styles.detailsGrid}>
        <div className={styles.detailItem}>
          <label>Assignee</label>
          <SelectComponent
            value={ticket.assignee}
            onChange={(e) => e.target.value !== ticket.assignee && change({ assignee: e.target.value })}
            options={people.map((name) => ({ value: name, label: name }))}
            isClearable={false}
            isDisabled={isSaving}
          />
        </div>
        <div className={styles.detailItem}>
          <label>Priority</label>
          <SelectComponent
            value={ticket.priority}
            onChange={(e) => e.target.value !== ticket.priority && change({ priority: e.target.value })}
            options={TICKET_PRIORITY_OPTIONS}
            isClearable={false}
            isDisabled={isSaving}
          />
        </div>
        {facts.map(([label, value]) => (
          <div key={label} className={styles.detailItem}>
            <label>{label}</label>
            <div>{value}</div>
          </div>
        ))}
      </div>

      <div className={styles.tabs}>
        <button
          type="button"
          className={clsx(styles.tab, activeTab === 'details' && styles.tabActive)}
          onClick={() => setActiveTab('details')}
        >
          Description
        </button>
        <button
          type="button"
          className={clsx(styles.tab, activeTab === 'activity' && styles.tabActive)}
          onClick={() => setActiveTab('activity')}
        >
          Activity ({ticket.history.length})
        </button>
      </div>

      {activeTab === 'details' && (
        <div className={styles.tabContent}>{ticket.description || 'No description was given.'}</div>
      )}

      {activeTab === 'activity' && (
        <div className={styles.activityList}>
          {ticket.history.length === 0 && <div className={styles.tabContent}>No activity yet.</div>}
          {ticket.history.map((entry, index) => (
            <div key={ticket.history.length - index} className={styles.activityItem}>
              <div className={styles.activityDot} />
              <div className={styles.activityContent}>
                <div className={styles.activityHeader}>
                  <span className={styles.activityUser}>{entry.step}</span>
                  <span className={styles.activityTime}>{entry.time}</span>
                </div>
                <div className={styles.activityText}>{entry.text}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className={styles.formGroup}>
        <label htmlFor="ticket-comment">Note</label>
        <textarea
          id="ticket-comment"
          className={styles.textarea}
          rows={3}
          placeholder="Optional for the buttons below, saved in the activity"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
        />
        <button
          type="button"
          className={styles.secondaryBtn}
          disabled={isSaving || !comment.trim()}
          onClick={() => sendComment(() => updateTicketApi(ticket.id, { notes: comment }), 'updated')}
        >
          Add Note
        </button>
      </div>

      <div className={styles.footerActions}>
        {(NEXT_STEPS[ticket.status] || []).map((step, index) => (
          <button
            key={step}
            type="button"
            className={index === 0 ? styles.primaryBtn : styles.secondaryBtn}
            disabled={isSaving}
            onClick={() => sendComment(() => ticketStepApi(ticket.id, step, comment), STEPS[step].done)}
          >
            {STEPS[step].label}
          </button>
        ))}
      </div>
    </div>
  );
};
