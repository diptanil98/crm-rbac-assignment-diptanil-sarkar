import { useCallback, useEffect, useState } from 'react';
import { apiRequest, ApiError } from '../api/client';
import type { PermissionTemplate } from '../types';
import { Alert, Button, ConfirmModal, EmptyState, Icon, PageHeading, Panel, Spinner } from '../components/ui';

export function TemplatesPage({
  token,
  onCreate,
  onEdit,
}: {
  token: string;
  onCreate: () => void;
  onEdit: (template: PermissionTemplate) => void;
}) {
  const [templates, setTemplates] = useState<PermissionTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<PermissionTemplate | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setTemplates(await apiRequest<PermissionTemplate[]>(token, '/permission-templates'));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load permission templates.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function remove() {
    if (!confirmDelete) return;
    setDeleting(true);
    setError('');
    setSuccess('');
    try {
      await apiRequest<{ deleted: boolean }>(token, `/permission-templates/${confirmDelete.id}`, { method: 'DELETE' });
      setSuccess(`Deleted “${confirmDelete.name}”.`);
      setConfirmDelete(null);
      await load();
    } catch (cause) {
      setConfirmDelete(null);
      setError(
        cause instanceof ApiError && cause.status === 409
          ? cause.message
          : cause instanceof Error
            ? cause.message
            : 'Could not delete this template.'
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <PageHeading
        title="Permission templates"
        description="Define reusable access rules for your team. Updates apply to assigned members on their next request."
        action={
          <Button onClick={onCreate}>
            <Icon name="plus" /> New template
          </Button>
        }
      />

      {error && <Alert onDismiss={() => setError('')}>{error}</Alert>}
      {success && (
        <Alert tone="success" onDismiss={() => setSuccess('')}>
          {success}
        </Alert>
      )}

      <Panel className="template-list-panel">
        {loading ? (
          <Spinner label="Loading templates" />
        ) : templates.length === 0 ? (
          <EmptyState
            title="No permission templates"
            detail="Create a template to define what actions your team members can take."
            action={
              <Button onClick={onCreate}>
                <Icon name="plus" /> Create template
              </Button>
            }
          />
        ) : (
          <div className="template-grid">
            {templates.map((template) => (
              <TemplateCard
                key={template.id}
                template={template}
                onEdit={() => onEdit(template)}
                onDelete={() => setConfirmDelete(template)}
              />
            ))}
          </div>
        )}
      </Panel>

      {confirmDelete && (
        <ConfirmModal
          title="Delete template"
          message={`Delete “${confirmDelete.name}”? Templates currently assigned to a team member must be reassigned before they can be deleted.`}
          busy={deleting}
          onConfirm={() => void remove()}
          onClose={() => setConfirmDelete(null)}
        />
      )}
    </>
  );
}

function TemplateCard({
  template,
  onEdit,
  onDelete,
}: {
  template: PermissionTemplate;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { leads } = template.permissions;
  const actions = [
    ['View', leads.view],
    ['Create', leads.create],
    ['Edit', leads.edit],
    ['Delete', leads.delete],
    ['Assign', leads.assign],
    ['Export', leads.export],
  ]
    .filter(([, enabled]) => enabled)
    .map(([label]) => label as string);

  return (
    <article className="template-card">
      <div className="template-card-top">
        <h3>{template.name}</h3>
        <span className={`visibility-label ${leads.visibility.toLowerCase()}`}>
          {leads.visibility === 'ALL' ? 'All leads' : 'Assigned only'}
        </span>
      </div>
      <p className="template-description">{template.description || 'No description provided.'}</p>
      <div className="template-actions-list">
        {actions.length === 0 ? (
          <span className="muted">No lead actions enabled</span>
        ) : (
          <div className="permission-tags">
            {actions.map((action) => (
              <span className="permission-tag" key={action}>
                {action}
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="template-card-footer">
        <span className="template-date">
          Updated {template.updatedAt ? new Date(template.updatedAt).toLocaleDateString() : 'recently'}
        </span>
        <div className="row-actions">
          <Button variant="ghost" size="sm" onClick={onEdit}>
            Edit
          </Button>
          <button
            type="button"
            className="icon-button icon-button-danger"
            aria-label={`Delete ${template.name}`}
            title="Delete template"
            onClick={onDelete}
          >
            <Icon name="trash" />
          </button>
        </div>
      </div>
    </article>
  );
}
