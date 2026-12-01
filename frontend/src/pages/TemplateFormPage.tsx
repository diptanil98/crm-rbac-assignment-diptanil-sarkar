import { useState } from 'react';
import { apiRequest } from '../api/client';
import type { PermissionConfiguration, PermissionTemplate } from '../types';
import { Alert, Button, PageHeading, Panel } from '../components/ui';

const permissionItems: Array<{ key: Exclude<keyof PermissionConfiguration['leads'], 'visibility'>; label: string; description: string }> = [
  { key: 'view', label: 'View leads', description: 'Read lead records and search within the allowed visibility scope.' },
  { key: 'create', label: 'Create leads', description: 'Add new leads to the organisation.' },
  { key: 'edit', label: 'Edit leads', description: 'Update lead contact details and pipeline status.' },
  { key: 'delete', label: 'Delete leads', description: 'Permanently remove visible leads.' },
  { key: 'assign', label: 'Assign leads', description: 'Reassign visible leads to active team members.' },
  { key: 'export', label: 'Export leads', description: 'Download visible leads as a CSV file.' },
];

function blankPermissions(): PermissionConfiguration {
  return { leads: { view: true, create: false, edit: false, delete: false, assign: false, export: false, visibility: 'ASSIGNED' } };
}

export function TemplateFormPage({
  token,
  template,
  onCancel,
  onSaved,
}: {
  token: string;
  template: PermissionTemplate | null;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(template?.name ?? '');
  const [description, setDescription] = useState(template?.description ?? '');
  const [permissions, setPermissions] = useState<PermissionConfiguration>(template?.permissions ?? blankPermissions());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  function togglePermission(key: Exclude<keyof PermissionConfiguration['leads'], 'visibility'>) {
    setPermissions((current) => ({ ...current, leads: { ...current.leads, [key]: !current.leads[key] } }));
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError('');
    const payload = { name: name.trim(), description: description.trim(), permissions };
    try {
      await apiRequest<PermissionTemplate>(token, template ? `/permission-templates/${template.id}` : '/permission-templates', {
        method: template ? 'PATCH' : 'POST',
        body: JSON.stringify(payload),
      });
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save this permission template.');
    } finally {
      setLoading(false);
    }
  }

  const enabledPermissions = permissionItems.filter((item) => permissions.leads[item.key]);

  return (
    <>
      <PageHeading
        title={template ? `Edit “${template.name}”` : 'New permission template'}
        description="Configure which lead actions and records this template grants."
        action={
          <Button variant="secondary" onClick={onCancel}>
            Back to templates
          </Button>
        }
      />

      {error && <Alert>{error}</Alert>}

      <form onSubmit={(event) => void save(event)} className="template-editor-layout">
        <div className="template-editor-main">
          <Panel className="editor-panel">
            <div className="editor-section-heading">
              <h2>Template details</h2>
              <p>Give this permission set a clear name for your team.</p>
            </div>
            <div className="form-stack">
              <label className="field">
                <span>
                  Template name <b>*</b>
                </span>
                <input
                  autoFocus
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                  maxLength={100}
                  placeholder="e.g. Junior Caller"
                />
              </label>
              <label className="field">
                <span>Description</span>
                <textarea
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  rows={3}
                  maxLength={500}
                  placeholder="Optional notes on who should use this template."
                />
              </label>
            </div>
          </Panel>

          <Panel className="editor-panel">
            <div className="editor-section-heading">
              <h2>Lead permissions</h2>
              <p>Select the actions members using this template can perform.</p>
            </div>
            <div className="permission-options">
              {permissionItems.map((item) => (
                <label className="permission-option" key={item.key}>
                  <span className="permission-copy">
                    <strong>{item.label}</strong>
                    <small>{item.description}</small>
                  </span>
                  <input
                    type="checkbox"
                    checked={permissions.leads[item.key]}
                    onChange={() => togglePermission(item.key)}
                    aria-label={item.label}
                  />
                  <span className="custom-checkbox" aria-hidden="true">
                    <svg viewBox="0 0 16 16">
                      <path d="m3 8 3.1 3.1L13 4.5" />
                    </svg>
                  </span>
                </label>
              ))}
            </div>
          </Panel>

          <Panel className="editor-panel">
            <div className="editor-section-heading">
              <h2>Record visibility</h2>
              <p>Controls which leads are visible across listing, search, details, edits, deletion, and CSV export.</p>
            </div>
            <div className="visibility-options">
              <label className={`visibility-option ${permissions.leads.visibility === 'ASSIGNED' ? 'selected' : ''}`}>
                <input
                  type="radio"
                  name="visibility"
                  checked={permissions.leads.visibility === 'ASSIGNED'}
                  onChange={() => setPermissions((current) => ({ ...current, leads: { ...current.leads, visibility: 'ASSIGNED' } }))}
                />
                <span className="radio-mark" />
                <span>
                  <strong>Assigned leads only</strong>
                  <small>Members can only access leads assigned to them.</small>
                </span>
              </label>
              <label className={`visibility-option ${permissions.leads.visibility === 'ALL' ? 'selected' : ''}`}>
                <input
                  type="radio"
                  name="visibility"
                  checked={permissions.leads.visibility === 'ALL'}
                  onChange={() => setPermissions((current) => ({ ...current, leads: { ...current.leads, visibility: 'ALL' } }))}
                />
                <span className="radio-mark" />
                <span>
                  <strong>All organisation leads</strong>
                  <small>Members can access every lead in this organisation.</small>
                </span>
              </label>
            </div>
          </Panel>
        </div>

        <aside className="editor-sidebar">
          <Panel className="editor-summary">
            <h3>Summary</h3>
            <span className={`visibility-label ${permissions.leads.visibility.toLowerCase()}`}>
              {permissions.leads.visibility === 'ALL' ? 'All organisation leads' : 'Assigned leads only'}
            </span>
            <p>
              {enabledPermissions.length} of {permissionItems.length} lead actions enabled.
            </p>
            <div className="summary-permissions">
              {enabledPermissions.length === 0 ? (
                <span className="muted">No actions enabled</span>
              ) : (
                enabledPermissions.map((item) => (
                  <span className="summary-permission" key={item.key}>
                    ✓ {item.label}
                  </span>
                ))
              )}
            </div>
            <p className="summary-note">Changes apply to assigned members on their next request.</p>
          </Panel>
          <div className="editor-actions">
            <Button type="button" variant="secondary" onClick={onCancel}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading || !name.trim()}>
              {loading ? 'Saving…' : template ? 'Save changes' : 'Create template'}
            </Button>
          </div>
        </aside>
      </form>
    </>
  );
}
