import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from './api/client';
import { AppShell, type AppPage } from './components/AppShell';
import { LoginPage } from './components/LoginPage';
import { Alert, Spinner } from './components/ui';
import { DashboardPage } from './pages/DashboardPage';
import { LeadsPage } from './pages/LeadsPage';
import { TeamPage } from './pages/TeamPage';
import { TemplateFormPage } from './pages/TemplateFormPage';
import { TemplatesPage } from './pages/TemplatesPage';
import type { LoginData, PermissionTemplate, SessionUser } from './types';

export function App() {
  const [token, setToken] = useState<string | null>(null);
  const [sessionUser, setSessionUser] = useState<SessionUser | null>(null);
  const [page, setPage] = useState<AppPage>('dashboard');
  const [editingTemplate, setEditingTemplate] = useState<PermissionTemplate | null>(null);
  const [sessionNotice, setSessionNotice] = useState('');
  const [sessionLoading, setSessionLoading] = useState(false);
  const isOwner = sessionUser?.membership.membershipType === 'OWNER';

  useEffect(() => {
    const onSessionExpired = () => {
      setToken(null);
      setSessionUser(null);
      setSessionNotice('Your session has expired. Please sign in again.');
      setPage('dashboard');
    };
    const onPermissionsChanged = () => {
      if (!token) return;
      void apiRequest<SessionUser>(token, '/auth/me').then(setSessionUser).catch(() => undefined);
    };
    window.addEventListener('crm:session-expired', onSessionExpired);
    window.addEventListener('crm:permissions-changed', onPermissionsChanged);
    return () => {
      window.removeEventListener('crm:session-expired', onSessionExpired);
      window.removeEventListener('crm:permissions-changed', onPermissionsChanged);
    };
  }, [token]);

  useEffect(() => {
    if (!token || !sessionUser) return;
    let cancelled = false;
    void apiRequest<SessionUser>(token, '/auth/me').then((current) => {
      if (!cancelled) setSessionUser(current);
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [page, token]);

  async function login(email: string, password: string) {
    setSessionLoading(true);
    setSessionNotice('');
    try {
      const loginResult = await apiRequest<LoginData>(null, '/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      const current = await apiRequest<SessionUser>(loginResult.accessToken, '/auth/me');
      setToken(loginResult.accessToken);
      setSessionUser(current);
      setPage('dashboard');
    } finally {
      setSessionLoading(false);
    }
  }

  function logout() {
    setToken(null);
    setSessionUser(null);
    setPage('dashboard');
    setEditingTemplate(null);
    setSessionNotice('You have been signed out.');
  }

  const can = useCallback((permission: keyof NonNullable<SessionUser['permissions']>['leads']) => {
    if (!sessionUser) return false;
    if (sessionUser.membership.membershipType === 'OWNER') return true;
    return sessionUser.permissions?.leads[permission] === true;
  }, [sessionUser]);

  if (!token || !sessionUser) return <LoginPage onLogin={login} notice={sessionNotice} />;
  if (sessionLoading) return <main className="app-loading"><Spinner label="Opening your workspace" /></main>;

  const navigate = (nextPage: AppPage) => {
    if (!isOwner && (nextPage === 'team' || nextPage === 'templates' || nextPage === 'template-form')) return;
    setPage(nextPage);
  };

  return <AppShell user={sessionUser} page={page} onNavigate={navigate} onLogout={logout}>
    {page === 'dashboard' && <DashboardPage token={token} user={sessionUser} onNavigate={navigate} />}
    {page === 'leads' && <LeadsPage token={token} user={sessionUser} can={can} />}
    {page === 'team' && isOwner && <TeamPage token={token} user={sessionUser} />}
    {page === 'templates' && isOwner && <TemplatesPage token={token} onCreate={() => { setEditingTemplate(null); setPage('template-form'); }} onEdit={(template) => { setEditingTemplate(template); setPage('template-form'); }} />}
    {page === 'template-form' && isOwner && <TemplateFormPage token={token} template={editingTemplate} onCancel={() => setPage('templates')} onSaved={() => setPage('templates')} />}
    {page !== 'dashboard' && page !== 'leads' && !isOwner && <Alert>Your account does not have owner access.</Alert>}
  </AppShell>;
}
