import { useCallback, useEffect, useState } from 'react';
import { apiRequest, ApiError } from '../api/client';
import type { PermissionConfiguration, PermissionTemplate, RbacAuditLog, SessionUser, TeamMember } from '../types';
import { Alert, Button, EmptyState, Modal, PageHeading, Panel, Spinner } from '../components/ui';

const permissionLabels: Array<{ key: Exclude<keyof PermissionConfiguration['leads'], 'visibility'>; label: string }> = [
  { key: 'view', label: 'View leads' },
  { key: 'create', label: 'Create leads' },
  { key: 'edit', label: 'Edit leads' },
  { key: 'delete', label: 'Delete leads' },
  { key: 'assign', label: 'Assign leads' },
  { key: 'export', label: 'Export leads' },
];

export function TeamPage({ token, user }: { token: string; user: SessionUser }) {
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [templates, setTemplates] = useState<PermissionTemplate[]>([]);
  const [auditLogs, setAuditLogs] = useState<RbacAuditLog[]>([]);
  const [previewMember, setPreviewMember] = useState<TeamMember | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [team, permissionTemplates, logs] = await Promise.all([
        apiRequest<TeamMember[]>(token, '/memberships'),
        apiRequest<PermissionTemplate[]>(token, '/permission-templates'),
        apiRequest<RbacAuditLog[]>(token, '/rbac-audit-logs'),
      ]);
      setMembers(team);
      setTemplates(permissionTemplates);
      setAuditLogs(logs);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load team members.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function changeTemplate(member: TeamMember, permissionTemplateId: string) {
    if (!permissionTemplateId || permissionTemplateId === member.permissionTemplateId) return;
    setSaving(member.id);
    setError('');
    setSuccess('');
    try {
      await apiRequest<{ assigned: boolean }>(token, `/memberships/${member.id}/permission-template`, {
        method: 'PATCH',
        body: JSON.stringify({ permissionTemplateId }),
      });
      setSuccess(`Updated permission template for ${member.name}.`);
      await load();
    } catch (cause) {
      setError(
        cause instanceof ApiError && cause.status === 403
          ? 'Only organisation owners can change a member’s permissions.'
          : cause instanceof Error
            ? cause.message
            : 'Could not update this member.'
      );
    } finally {
      setSaving('');
    }
  }

  return (
    <>
      <PageHeading
        title="Team"
        description={`Assign permission templates to members in ${user.organization.name} and review recent access changes.`}
      />

      {error && <Alert onDismiss={() => setError('')}>{error}</Alert>}
      {success && (
        <Alert tone="success" onDismiss={() => setSuccess('')}>
          {success}
        </Alert>
      )}

      <Panel className="team-panel">
        <div className="panel-heading team-panel-heading">
          <div>
            <h2>Members</h2>
            <p>
              {members.length} {members.length === 1 ? 'member' : 'members'}
            </p>
          </div>
        </div>

        {loading ? (
          <Spinner label="Loading team" />
        ) : members.length === 0 ? (
          <EmptyState title="No team members yet" detail="Team members will appear here when added to your organisation." />
        ) : (
          <div className="table-scroll">
            <table className="data-table team-table">
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Status</th>
                  <th>Permission template</th>
                  <th>Effective access</th>
                  <th>Added</th>
                </tr>
              </thead>
              <tbody>
                {members.map((member) => {
                  const enabledCount = member.permissions
                    ? permissionLabels.filter((item) => member.permissions?.leads[item.key]).length
                    : 0;
                  const visibilityLabel = member.permissions
                    ? member.permissions.leads.visibility === 'ALL'
                      ? 'All leads'
                      : 'Assigned'
                    : 'None';

                  return (
                    <tr key={member.id}>
                      <td>
                        <div className="table-person">
                          <span className="lead-avatar">{member.name.slice(0, 1).toUpperCase()}</span>
                          <span>
                            <strong>{member.name}</strong>
                            <small>{member.email}</small>
                          </span>
                        </div>
                      </td>
                      <td>
                        <span className={`member-status ${member.status.toLowerCase()}`}>
                          <i />
                          {humanize(member.status)}
                        </span>
                      </td>
                      <td>
                        <div className="template-select-wrap">
                          <select
                            aria-label={`Permission template for ${member.name}`}
                            value={member.permissionTemplateId ?? ''}
                            disabled={saving === member.id || templates.length === 0}
                            onChange={(event) => void changeTemplate(member, event.target.value)}
                          >
                            <option value="" disabled>
                              {member.permissionTemplateName ?? 'Select a template'}
                            </option>
                            {templates.map((template) => (
                              <option key={template.id} value={template.id}>
                                {template.name}
                              </option>
                            ))}
                          </select>
                          {saving === member.id && <span className="inline-saving">Saving…</span>}
                        </div>
                      </td>
                      <td>
                        <div className="access-preview-cell">
                          <span className="muted">
                            {member.permissions ? `${visibilityLabel} · ${enabledCount}/6` : 'No template'}
                          </span>
                          <Button variant="ghost" size="sm" onClick={() => setPreviewMember(member)}>
                            Preview
                          </Button>
                        </div>
                      </td>
                      <td>{new Date(member.createdAt).toLocaleDateString()}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel className="audit-panel">
        <div className="panel-heading">
          <div>
            <h2>RBAC audit log</h2>
            <p>Recent permission template and member assignment changes</p>
          </div>
        </div>
        {loading ? (
          <Spinner label="Loading audit log" />
        ) : auditLogs.length === 0 ? (
          <EmptyState
            title="No audit events yet"
            detail="Template creations, edits, deletions, and member assignments will be recorded here."
          />
        ) : (
          <ul className="timeline-list">
            {auditLogs.map((entry) => (
              <li className="timeline-item" key={entry.id}>
                <div className="timeline-dot" />
                <div className="timeline-body">
                  <div className="timeline-top">
                    <strong>{entry.summary}</strong>
                    <span className="timeline-time">{formatDateTime(entry.createdAt)}</span>
                  </div>
                  <small className="timeline-meta">
                    By {entry.actorName} ({entry.actorEmail}) · {formatAuditAction(entry.action)}
                  </small>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {previewMember && (
        <Modal title={`Access preview · ${previewMember.name}`} onClose={() => setPreviewMember(null)}>
          <div className="detail-content">
            <p className="modal-description" style={{ marginBottom: 14 }}>
              Effective permissions resolved from{' '}
              <strong>{previewMember.permissionTemplateName ?? 'No assigned template'}</strong>.
            </p>
            {!previewMember.permissions ? (
              <Alert tone="info">This member has no permission template assigned and cannot perform lead actions.</Alert>
            ) : (
              <>
                <div className="preview-visibility">
                  <span>Lead visibility</span>
                  <span className={`visibility-label ${previewMember.permissions.leads.visibility.toLowerCase()}`}>
                    {previewMember.permissions.leads.visibility === 'ALL' ? 'All organisation leads' : 'Assigned leads only'}
                  </span>
                </div>
                <div className="preview-grid">
                  {permissionLabels.map((item) => {
                    const allowed = previewMember.permissions?.leads[item.key] === true;
                    return (
                      <div className="preview-row" key={item.key}>
                        <span>{item.label}</span>
                        <span className={`preview-badge ${allowed ? 'allowed' : 'denied'}`}>
                          {allowed ? 'Allowed' : 'Restricted'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
            <div className="modal-actions" style={{ marginTop: 18 }}>
              <Button variant="secondary" onClick={() => setPreviewMember(null)}>
                Close
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

function humanize(value: string) {
  return value[0] + value.slice(1).toLowerCase();
}

function formatAuditAction(action: RbacAuditLog['action']) {
  const labels: Record<RbacAuditLog['action'], string> = {
    TEMPLATE_CREATED: 'Template created',
    TEMPLATE_UPDATED: 'Template updated',
    TEMPLATE_DELETED: 'Template deleted',
    TEMPLATE_ASSIGNED: 'Template assigned',
  };
  return labels[action];
}

function formatDateTime(value: string) {
  return new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}
