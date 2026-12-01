import { useCallback, useEffect, useState } from 'react';
import { apiRequest, ApiError } from '../api/client';
import type { PermissionTemplate, SessionUser, TeamMember } from '../types';
import { Alert, EmptyState, PageHeading, Panel, Spinner } from '../components/ui';

export function TeamPage({ token, user }: { token: string; user: SessionUser }) {
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [templates, setTemplates] = useState<PermissionTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [team, permissionTemplates] = await Promise.all([
        apiRequest<TeamMember[]>(token, '/memberships'),
        apiRequest<PermissionTemplate[]>(token, '/permission-templates'),
      ]);
      setMembers(team);
      setTemplates(permissionTemplates);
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
        description={`Assign permission templates to members in ${user.organization.name}. Changes apply on the member’s next request.`}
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
                  <th>Added</th>
                </tr>
              </thead>
              <tbody>
                {members.map((member) => (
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
                    <td>{new Date(member.createdAt).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}

function humanize(value: string) {
  return value[0] + value.slice(1).toLowerCase();
}
