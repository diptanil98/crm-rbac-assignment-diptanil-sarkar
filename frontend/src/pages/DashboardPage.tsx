import { useEffect, useState } from 'react';
import { getPage, apiRequest, ApiError } from '../api/client';
import type { Lead, LeadStatus, SessionUser, TeamMember } from '../types';
import { Alert, Button, EmptyState, Icon, PageHeading, Panel, Spinner } from '../components/ui';
import type { AppPage } from '../components/AppShell';

const statuses: Array<{ key: LeadStatus; label: string; color: string }> = [
  { key: 'NEW', label: 'New', color: 'status-blue' },
  { key: 'CONTACTED', label: 'Contacted', color: 'status-violet' },
  { key: 'QUALIFIED', label: 'Qualified', color: 'status-amber' },
  { key: 'CONVERTED', label: 'Converted', color: 'status-green' },
  { key: 'LOST', label: 'Lost', color: 'status-gray' },
];

export function DashboardPage({ token, user, onNavigate }: { token: string; user: SessionUser; onNavigate: (page: AppPage) => void }) {
  const [counts, setCounts] = useState<Record<LeadStatus, number>>({ NEW: 0, CONTACTED: 0, QUALIFIED: 0, CONVERTED: 0, LOST: 0 });
  const [total, setTotal] = useState(0);
  const [teamTotal, setTeamTotal] = useState(0);
  const [recentLeads, setRecentLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const isOwner = user.membership.membershipType === 'OWNER';
  const canViewLeads = isOwner || user.permissions?.leads.view === true;

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const teamRequest = apiRequest<TeamMember[]>(token, '/memberships');
        const leadRequests = canViewLeads
          ? Promise.all([
              getPage<Lead>(token, '/leads?limit=5&page=1'),
              ...statuses.map((status) => getPage<Lead>(token, `/leads?limit=1&status=${status.key}`)),
            ])
          : Promise.resolve(null);
        const [team, leadResults] = await Promise.all([teamRequest, leadRequests]);
        if (cancelled) return;
        setTeamTotal(team.length);
        if (leadResults) {
          const [recent, ...statusResults] = leadResults;
          setRecentLeads(recent.data);
          setTotal(recent.pagination?.total ?? 0);
          setCounts(
            Object.fromEntries(
              statuses.map((status, index) => [status.key, statusResults[index]?.pagination?.total ?? 0])
            ) as Record<LeadStatus, number>
          );
        } else {
          setRecentLeads([]);
          setTotal(0);
          setCounts({ NEW: 0, CONTACTED: 0, QUALIFIED: 0, CONVERTED: 0, LOST: 0 });
        }
      } catch (cause) {
        if (!cancelled) {
          setError(
            cause instanceof ApiError && cause.status === 403
              ? 'Your current permissions do not allow viewing one of these summaries.'
              : cause instanceof Error
                ? cause.message
                : 'Could not load the overview.'
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [token, canViewLeads]);

  const openLeads = counts.NEW + counts.CONTACTED + counts.QUALIFIED;
  const conversion = total > 0 ? Math.round((counts.CONVERTED / total) * 100) : 0;

  return (
    <>
      <PageHeading
        title="Overview"
        description={`${user.organization.name} · ${isOwner ? 'Organisation owner' : user.permissions?.leads.visibility === 'ALL' ? 'All organisation leads' : 'Assigned leads only'}`}
        action={
          <div className="heading-actions">
            {isOwner && (
              <Button variant="secondary" onClick={() => onNavigate('templates')}>
                Manage templates
              </Button>
            )}
            <Button onClick={() => onNavigate('leads')}>
              Open leads <Icon name="arrow" />
            </Button>
          </div>
        }
      />

      {error && <Alert>{error}</Alert>}

      <div className="stat-grid">
        <StatCard
          label="Visible leads"
          value={loading ? '—' : String(total)}
          note={canViewLeads ? (isOwner || user.permissions?.leads.visibility === 'ALL' ? 'All in organisation' : 'Assigned to you') : 'Lead viewing disabled'}
        />
        <StatCard
          label="Open pipeline"
          value={loading ? '—' : String(openLeads)}
          note="New, contacted or qualified"
        />
        <StatCard
          label="Conversion rate"
          value={loading ? '—' : `${conversion}%`}
          note={`${counts.CONVERTED} converted`}
        />
        <StatCard
          label="Team members"
          value={loading ? '—' : String(teamTotal)}
          note="Active in organisation"
        />
      </div>

      <div className="dashboard-grid">
        <Panel className="pipeline-panel">
          <div className="panel-heading">
            <div>
              <h2>Lead pipeline</h2>
              <p>Breakdown across visible leads</p>
            </div>
            <button type="button" className="text-link" onClick={() => onNavigate('leads')}>
              View all <Icon name="arrow" />
            </button>
          </div>

          {loading ? (
            <Spinner label="Loading pipeline" />
          ) : canViewLeads ? (
            <div className="pipeline-list">
              {statuses.map((status) => (
                <div className="pipeline-row" key={status.key}>
                  <span className={`status-dot ${status.color}`} />
                  <span className="pipeline-label">{status.label}</span>
                  <div className="pipeline-track">
                    <span
                      style={{ width: `${total ? Math.max((counts[status.key] / total) * 100, counts[status.key] ? 4 : 0) : 0}%` }}
                      className={status.color}
                    />
                  </div>
                  <strong>{counts[status.key]}</strong>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No lead access"
              detail="Your permission template does not include leads.view. Ask an owner to update your access."
            />
          )}
        </Panel>

        <Panel className="recent-panel">
          <div className="panel-heading">
            <div>
              <h2>Recent leads</h2>
              <p>Latest records you can access</p>
            </div>
          </div>

          {loading ? (
            <Spinner label="Loading leads" />
          ) : !canViewLeads ? (
            <EmptyState title="Leads restricted" detail="Your current permission template does not allow viewing leads." />
          ) : recentLeads.length === 0 ? (
            <EmptyState
              title="No leads yet"
              detail="New leads will appear here once added."
              action={
                isOwner || user.permissions?.leads.create ? (
                  <Button variant="secondary" onClick={() => onNavigate('leads')}>
                    Go to leads
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="recent-list">
              {recentLeads.slice(0, 5).map((lead) => (
                <button type="button" className="recent-item" key={lead.id} onClick={() => onNavigate('leads')}>
                  <div className="recent-avatar">{lead.name.slice(0, 1).toUpperCase()}</div>
                  <div className="recent-info">
                    <strong>{lead.name}</strong>
                    <small>{lead.company || lead.email || 'No company details'}</small>
                  </div>
                  <span className={`status-pill ${lead.status.toLowerCase()}`}>{titleCase(lead.status)}</span>
                </button>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}

function StatCard({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <Panel className="stat-card">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      <div className="stat-note">{note}</div>
    </Panel>
  );
}

function titleCase(value: string) {
  return value[0] + value.slice(1).toLowerCase();
}
