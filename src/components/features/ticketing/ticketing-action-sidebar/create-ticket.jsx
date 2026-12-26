'use client';

import { useState } from 'react';
import { SelectComponent } from '@/components/ui/select';
import { useTicketing } from '@/hooks/ticketing';
import { createTicketApi } from '@/networking/network-monitoring/ticketing-apis';
import { TICKET_PRIORITY_OPTIONS } from '@/utils/constants/ticketing';
import styles from './styles.module.css';

const EMPTY_TICKET = {
  subject: '',
  priority: 'Medium',
  assignee: '',
  device_name: '',
  device_ip: '',
  description: '',
};

export const CreateTicket = () => {
  const { assignees, saveTicket, handleCloseSidebar } = useTicketing();
  const [ticket, setTicket] = useState(EMPTY_TICKET);
  const [isSaving, setIsSaving] = useState(false);

  const getFieldProps = (name) => ({
    id: `ticket-${name}`,
    value: ticket[name],
    onChange: (e) => setTicket((prev) => ({ ...prev, [name]: e.target.value })),
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    const saved = await saveTicket(() => createTicketApi(ticket), 'created');
    if (!saved) setIsSaving(false); // when saved, the ticket itself is shown instead of this form
  };

  return (
    <form className={styles.section} onSubmit={handleSubmit}>
      <div className={styles.formGroup}>
        <label htmlFor="ticket-subject">Subject *</label>
        <input {...getFieldProps('subject')} type="text" className={styles.input} maxLength={255} placeholder="Enter ticket subject" />
      </div>
      <div className={styles.row}>
        <div className={styles.formGroup}>
          <label>Priority</label>
          <SelectComponent {...getFieldProps('priority')} options={TICKET_PRIORITY_OPTIONS} isClearable={false} />
        </div>
        <div className={styles.formGroup}>
          <label>Assignee</label>
          <SelectComponent
            {...getFieldProps('assignee')}
            options={assignees.map((name) => ({ value: name, label: name }))}
            placeholder="Unassigned"
          />
        </div>
      </div>
      <div className={styles.row}>
        <div className={styles.formGroup}>
          <label htmlFor="ticket-device_name">Device Name</label>
          <input {...getFieldProps('device_name')} type="text" className={styles.input} maxLength={255} placeholder="Optional" />
        </div>
        <div className={styles.formGroup}>
          <label htmlFor="ticket-device_ip">IP Address</label>
          <input {...getFieldProps('device_ip')} type="text" className={styles.input} maxLength={64} placeholder="Optional" />
        </div>
      </div>
      <div className={styles.formGroup}>
        <label htmlFor="ticket-description">Description</label>
        <textarea {...getFieldProps('description')} className={styles.textarea} rows={5} placeholder="Describe the issue..." />
      </div>
      <div className={styles.actions}>
        <button type="submit" className={styles.primaryBtn} disabled={isSaving || !ticket.subject.trim()}>
          {isSaving ? 'Creating...' : 'Create Ticket'}
        </button>
        <button type="button" className={styles.secondaryBtn} onClick={handleCloseSidebar}>
          Cancel
        </button>
      </div>
    </form>
  );
};
