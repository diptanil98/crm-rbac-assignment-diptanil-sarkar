import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiRequest, ApiError, downloadCsv, getPage } from '../api/client';
import type { Lead, LeadActivity, LeadStatus, SessionUser, TeamMember } from '../types';
import { Alert, Button, ConfirmModal, EmptyState, Icon, Modal, PageHeading, Panel, Spinner } from '../components/ui';

type Permission = keyof NonNullable<SessionUser['permissions']>['leads'];
type Dialog = 'create' | 'edit' | 'view' | 'assign' | 'delete' | null;
type LeadForm = { name: string; email: string; phone: string; company: string; status: LeadStatus };

const defaultForm: LeadForm = { name: '', email: '', phone: '', company: '', status: 'NEW' };
const leadStatuses: LeadStatus[] = ['NEW', 'CONTACTED', 'QUALIFIED', 'CONVERTED', 'LOST'];

export function LeadsPage({ token, user, can }: { token: string; user: SessionUser; can: (permission: Permission) => boolean }) {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState<Dialog>(null);
  const [selected, setSelected] = useState<Lead | null>(null);
  const [activities, setActivities] = useState<LeadActivity[]>([]);
  const [form, setForm] = useState<LeadForm>(defaultForm);
  const [assignee, setAssignee] = useState('');

  const canView = can('view');
  const query = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), limit: '10' });
    if (search) params.set('search', search);
    if (status) params.set('status', status);
    return params.toString();
  }, [page, search, status]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timeout);
  }, [searchInput]);

  const loadLeads = useCallback(async () => {
    if (!canView) {
      setLeads([]);
      setTotal(0);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const result = await getPage<Lead>(token, `/leads?${query}`);
      setLeads(result.data);
      setTotal(result.pagination?.total ?? 0);
      setPages(Math.max(1, result.pagination?.pages ?? 1));
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 403) {
        setLeads([]);
        setTotal(0);
      }
      setError(cause instanceof Error ? cause.message : 'Could not load leads.');
    } finally {
      setLoading(false);
    }
  }, [canView, token, query]);

  useEffect(() => {
    void loadLeads();
  }, [loadLeads]);

  useEffect(() => {
    if (!can('assign')) return;
    void apiRequest<TeamMember[]>(token, '/memberships')
      .then(setMembers)
      .catch((cause: unknown) => {
        setError(cause instanceof Error ? cause.message : 'Could not load team members.');
      });
  }, [can, token]);

  function openCreate() {
    setSelected(null);
    setForm(defaultForm);
    setError('');
    setDialog('create');
  }

  async function openView(lead: Lead) {
    setError('');
    setDialog('view');
    setSelected(null);
    setActivities([]);
    try {
      const [detail, timeline] = await Promise.all([
        apiRequest<Lead>(token, `/leads/${lead.id}`),
        apiRequest<LeadActivity[]>(token, `/leads/${lead.id}/activities`),
      ]);
      setSelected(detail);
      setActivities(timeline);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load this lead.');
      setDialog(null);
    }
  }

  function openEdit(lead: Lead) {
    setSelected(lead);
    setForm({ name: lead.name, email: lead.email, phone: lead.phone, company: lead.company, status: lead.status });
    setError('');
    setDialog('edit');
  }

  async function saveLead(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const editing = dialog === 'edit' && selected;
      await apiRequest<Lead>(token, editing ? `/leads/${selected.id}` : '/leads', {
        method: editing ? 'PATCH' : 'POST',
        body: JSON.stringify(form),
      });
      setDialog(null);
      await loadLeads();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the lead.');
    } finally {
      setBusy(false);
    }
  }

  async function confirmRemoveLead() {
    if (!selected) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest<{ deleted: boolean }>(token, `/leads/${selected.id}`, { method: 'DELETE' });
      setDialog(null);
      await loadLeads();
    } catch (cause) {
      setDialog(null);
      setError(cause instanceof Error ? cause.message : 'Could not delete the lead.');
    } finally {
      setBusy(false);
    }
  }

  async function assignLead(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !assignee) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest<{ assigned: boolean }>(token, `/leads/${selected.id}/assign`, {
        method: 'PATCH',
        body: JSON.stringify({ assignedToMembershipId: assignee }),
      });
      setDialog(null);
      await loadLeads();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not assign this lead.');
    } finally {
      setBusy(false);
    }
  }

  async function exportLeads() {
    setError('');
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (status) params.set('status', status);
    try {
      await downloadCsv(token, `/leads/export${params.size ? `?${params}` : ''}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not export leads.');
    }
  }

  const activeMembers = members.filter((member) => member.status === 'ACTIVE');
  const assigneeName = (membershipId: string | null) => {
    if (!membershipId) return 'Unassigned';
    if (membershipId === user.membership.id) return 'You';
    return members.find((member) => member.id === membershipId)?.name ?? 'Team member';
  };

  return (
    <>
      <PageHeading
        title="Leads"
        description={
          user.membership.membershipType === 'OWNER' || user.permissions?.leads.visibility === 'ALL'
            ? `Showing all leads in ${user.organization.name}.`
            : 'Showing leads assigned to you.'
        }
        action={
          <div className="heading-actions">
            {can('export') && (
              <Button variant="secondary" onClick={() => void exportLeads()}>
                <Icon name="download" /> Export CSV
              </Button>
            )}
            {can('create') && (
              <Button onClick={openCreate}>
                <Icon name="plus" /> New lead
              </Button>
            )}
          </div>
        }
      />

      {error && <Alert onDismiss={() => setError('')}>{error}</Alert>}

      <Panel className="leads-panel">
        <div className="table-toolbar">
          <div className="search-wrap">
            <Icon name="search" />
            <input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search by name, email or company"
              aria-label="Search leads"
            />
          </div>
          <label className="select-filter">
            <Icon name="filter" />
            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
              aria-label="Filter by status"
            >
              <option value="">All statuses</option>
              {leadStatuses.map((value) => (
                <option value={value} key={value}>
                  {humanStatus(value)}
                </option>
              ))}
            </select>
          </label>
          <span className="result-count">{loading ? 'Loading…' : `${total} ${total === 1 ? 'lead' : 'leads'}`}</span>
        </div>

        {!canView ? (
          <EmptyState
            title="Lead access is restricted"
            detail="Your permission template does not include leads.view. Ask an organisation owner to update your access."
          />
        ) : loading ? (
          <Spinner label="Loading leads" />
        ) : leads.length === 0 ? (
          <EmptyState
            title={search || status ? 'No matching leads' : 'No leads yet'}
            detail={search || status ? 'Try adjusting your search or status filter.' : 'Create your first lead to get started.'}
            action={
              can('create') && !search && !status ? (
                <Button onClick={openCreate}>
                  <Icon name="plus" /> New lead
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="table-scroll">
              <table className="data-table leads-table">
                <thead>
                  <tr>
                    <th>Lead</th>
                    <th>Company</th>
                    <th>Status</th>
                    <th>Assigned to</th>
                    <th className="table-actions-heading">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {leads.map((lead) => (
                    <tr key={lead.id}>
                      <td>
                        <button type="button" className="lead-name-button" onClick={() => void openView(lead)}>
                          <span className="lead-avatar">{lead.name.slice(0, 1).toUpperCase()}</span>
                          <span>
                            <strong>{lead.name}</strong>
                            <small>{lead.email || lead.phone || 'No contact details'}</small>
                          </span>
                        </button>
                      </td>
                      <td>
                        <span className="company-cell">{lead.company || '—'}</span>
                      </td>
                      <td>
                        <span className={`status-pill ${lead.status.toLowerCase()}`}>{humanStatus(lead.status)}</span>
                      </td>
                      <td>
                        <span className="assigned-cell">
                          <span className="mini-avatar">{assigneeName(lead.assignedToMembershipId).slice(0, 1).toUpperCase()}</span>
                          {assigneeName(lead.assignedToMembershipId)}
                        </span>
                      </td>
                      <td>
                        <div className="row-actions">
                          {can('assign') && (
                            <button
                              type="button"
                              className="icon-button"
                              aria-label={`Assign ${lead.name}`}
                              title="Assign lead"
                              onClick={() => {
                                setSelected(lead);
                                setAssignee(lead.assignedToMembershipId ?? '');
                                setDialog('assign');
                                setError('');
                              }}
                            >
                              <Icon name="team" />
                            </button>
                          )}
                          {can('edit') && (
                            <button
                              type="button"
                              className="icon-button"
                              aria-label={`Edit ${lead.name}`}
                              title="Edit lead"
                              onClick={() => openEdit(lead)}
                            >
                              <Icon name="edit" />
                            </button>
                          )}
                          {can('delete') && (
                            <button
                              type="button"
                              className="icon-button icon-button-danger"
                              aria-label={`Delete ${lead.name}`}
                              title="Delete lead"
                              onClick={() => {
                                setSelected(lead);
                                setDialog('delete');
                                setError('');
                              }}
                            >
                              <Icon name="trash" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="table-footer">
              <span>
                Showing {(page - 1) * 10 + 1}–{Math.min(page * 10, total)} of {total}
              </span>
              <div className="pagination-controls">
                <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>
                  Previous
                </Button>
                <span>
                  Page {page} of {pages}
                </span>
                <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => setPage((current) => current + 1)}>
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </Panel>

      {(dialog === 'create' || dialog === 'edit') && (
        <Modal title={dialog === 'create' ? 'New lead' : 'Edit lead'} onClose={() => setDialog(null)}>
          {error && <Alert>{error}</Alert>}
          <form className="form-stack modal-form" onSubmit={(event) => void saveLead(event)}>
            <label className="field">
              <span>
                Name <b>*</b>
              </span>
              <input autoFocus value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required maxLength={160} />
            </label>
            <div className="form-row">
              <label className="field">
                <span>Email</span>
                <input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} maxLength={254} />
              </label>
              <label className="field">
                <span>Phone</span>
                <input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} maxLength={40} />
              </label>
            </div>
            <label className="field">
              <span>Company</span>
              <input value={form.company} onChange={(event) => setForm({ ...form, company: event.target.value })} maxLength={160} />
            </label>
            <label className="field">
              <span>Status</span>
              <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as LeadStatus })}>
                {leadStatuses.map((value) => (
                  <option key={value} value={value}>
                    {humanStatus(value)}
                  </option>
                ))}
              </select>
            </label>
            {dialog === 'create' && <p className="form-hint">New leads are assigned to you by default.</p>}
            <div className="modal-actions">
              <Button type="button" variant="secondary" onClick={() => setDialog(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? 'Saving…' : dialog === 'create' ? 'Create lead' : 'Save changes'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {dialog === 'view' && (
        <Modal title="Lead details" onClose={() => setDialog(null)}>
          {!selected ? (
            <Spinner label="Loading lead details" />
          ) : (
            <div className="detail-content">
              <div className="detail-intro">
                <span className="lead-avatar lead-avatar-large">{selected.name.slice(0, 1).toUpperCase()}</span>
                <div>
                  <h3>{selected.name}</h3>
                  <span className={`status-pill ${selected.status.toLowerCase()}`}>{humanStatus(selected.status)}</span>
                </div>
              </div>
              <div className="detail-grid">
                <Detail label="Email" value={selected.email || '—'} />
                <Detail label="Phone" value={selected.phone || '—'} />
                <Detail label="Company" value={selected.company || '—'} />
                <Detail label="Assigned to" value={assigneeName(selected.assignedToMembershipId)} />
                <Detail label="Created" value={new Date(selected.createdAt).toLocaleDateString()} />
              </div>
              <div className="lead-timeline-section">
                <h4>Activity timeline</h4>
                {activities.length === 0 ? (
                  <p className="muted">No activity recorded yet.</p>
                ) : (
                  <ul className="timeline-list">
                    {activities.map((activity) => (
                      <li className="timeline-item" key={activity.id}>
                        <div className="timeline-dot" />
                        <div className="timeline-body">
                          <div className="timeline-top">
                            <strong>{activity.summary}</strong>
                            <span className="timeline-time">
                              {new Date(activity.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
                            </span>
                          </div>
                          <small className="timeline-meta">By {activity.actorName}</small>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="modal-actions">
                {can('delete') && (
                  <Button variant="danger" onClick={() => setDialog('delete')}>
                    Delete
                  </Button>
                )}
                <span className="actions-spacer" />
                {can('assign') && (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setAssignee(selected.assignedToMembershipId ?? '');
                      setDialog('assign');
                    }}
                  >
                    Assign
                  </Button>
                )}
                {can('edit') && <Button onClick={() => openEdit(selected)}>Edit</Button>}
              </div>
            </div>
          )}
        </Modal>
      )}

      {dialog === 'assign' && selected && (
        <Modal title="Assign lead" onClose={() => setDialog(null)}>
          {error && <Alert>{error}</Alert>}
          <form className="form-stack modal-form" onSubmit={(event) => void assignLead(event)}>
            <p className="modal-description">
              Select an active member of {user.organization.name} to own <strong>{selected.name}</strong>.
            </p>
            <label className="field">
              <span>Team member</span>
              <select value={assignee} onChange={(event) => setAssignee(event.target.value)} required>
                <option value="" disabled>
                  Select a member
                </option>
                {activeMembers.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name} · {member.email}
                  </option>
                ))}
              </select>
            </label>
            {activeMembers.length === 0 && <Alert tone="info">No active team members are available to assign.</Alert>}
            <div className="modal-actions">
              <Button type="button" variant="secondary" onClick={() => setDialog(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy || activeMembers.length === 0}>
                {busy ? 'Assigning…' : 'Assign lead'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {dialog === 'delete' && selected && (
        <ConfirmModal
          title="Delete lead"
          message={`Permanently delete “${selected.name}”? This action cannot be undone.`}
          busy={busy}
          onConfirm={() => void confirmRemoveLead()}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  );
}

function humanStatus(status: LeadStatus) {
  return status[0] + status.slice(1).toLowerCase();
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="detail-row">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
