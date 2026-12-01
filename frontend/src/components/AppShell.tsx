import type { ReactNode } from 'react';
import type { SessionUser } from '../types';
import { Button, Icon } from './ui';

export type AppPage = 'dashboard' | 'leads' | 'team' | 'templates' | 'template-form';

const pageNames: Record<AppPage, string> = {
  dashboard: 'Overview',
  leads: 'Leads',
  team: 'Team',
  templates: 'Permission templates',
  'template-form': 'Template editor',
};

export function AppShell({
  user,
  page,
  onNavigate,
  onLogout,
  children,
}: {
  user: SessionUser;
  page: AppPage;
  onNavigate: (page: AppPage) => void;
  onLogout: () => void;
  children: ReactNode;
}) {
  const isOwner = user.membership.membershipType === 'OWNER';
  const initials = user.user.name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();

  const accessBadge = isOwner
    ? 'Owner access'
    : user.permissions?.leads.visibility === 'ALL'
      ? 'All org leads'
      : 'Assigned leads only';

  const navItem = (id: AppPage, icon: 'overview' | 'leads' | 'team' | 'templates') => (
    <button
      key={id}
      type="button"
      className={`nav-link ${page === id || (page === 'template-form' && id === 'templates') ? 'active' : ''}`}
      onClick={() => onNavigate(id)}
    >
      <Icon name={icon} />
      <span>{pageNames[id]}</span>
    </button>
  );

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <span className="brand-mark">N</span>
          <span>Northstar</span>
        </div>

        <div className="workspace-card">
          <div className="workspace-monogram">{user.organization.name.slice(0, 1)}</div>
          <div className="workspace-label">
            <strong>{user.organization.name}</strong>
            <small>{isOwner ? 'Organisation owner' : 'Team member'}</small>
          </div>
        </div>

        <div className="nav-section-label">Workspace</div>
        <nav className="main-nav" aria-label="Main navigation">
          {navItem('dashboard', 'overview')}
          {navItem('leads', 'leads')}
        </nav>

        {isOwner && (
          <>
            <div className="nav-section-label nav-section-spaced">Administration</div>
            <nav className="main-nav" aria-label="Management navigation">
              {navItem('team', 'team')}
              {navItem('templates', 'templates')}
            </nav>
          </>
        )}

        <div className="sidebar-bottom">
          <div className="sidebar-user">
            <div className="avatar">{initials}</div>
            <div className="sidebar-user-info">
              <strong>{user.user.name}</strong>
              <small>{user.user.email}</small>
            </div>
            <button type="button" aria-label="Sign out" title="Sign out" className="icon-button logout-button" onClick={onLogout}>
              <Icon name="logout" />
            </button>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumbs">
            <span>{user.organization.name}</span>
            <span className="breadcrumb-slash">/</span>
            <strong>{pageNames[page]}</strong>
          </div>
          <div className="topbar-right">
            <span className={`access-chip ${isOwner ? 'owner' : 'member'}`}>{accessBadge}</span>
            <span className="topbar-divider" />
            <div className="topbar-user">
              <div className="avatar avatar-small">{initials}</div>
              <span>{user.user.name}</span>
            </div>
            <Button variant="ghost" size="sm" className="mobile-logout" onClick={onLogout}>
              Sign out
            </Button>
          </div>
        </header>
        <div className="page-container">{children}</div>
      </main>
    </div>
  );
}
