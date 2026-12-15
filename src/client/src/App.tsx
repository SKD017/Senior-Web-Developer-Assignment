import { useEffect, useState } from 'react';
import { BookOpen, LogOut, School } from 'lucide-react';
import { api } from './api.ts';
import { LoginView } from './components/LoginView.tsx';
import { PrincipalQueue } from './components/PrincipalQueue.tsx';
import { TeacherDashboard } from './components/TeacherDashboard.tsx';
import type { AuthenticatedUser } from './types.ts';

export function App() {
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [bootstrapping, setBootstrapping] = useState(true);

  useEffect(() => {
    api
      .me()
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => setBootstrapping(false));
  }, []);

  async function handleLogout() {
    await api.logout().catch(() => {});
    setUser(null);
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <div className="brand-icon" aria-hidden="true">
              <School size={20} />
            </div>
            <div>
              <p className="brand-title">School ERP</p>
              <p className="brand-sub">
                {user ? `${user.schoolName} (${user.schoolCode})` : 'Attendance Correction Workflow'}
              </p>
            </div>
          </div>

          <div className="topbar-actions">
            <a
              href="/api-docs"
              target="_blank"
              rel="noreferrer"
              className="btn btn-sm btn-secondary"
            >
              <BookOpen size={15} aria-hidden="true" />
              Swagger API
            </a>

            {user && (
              <>
                <div className="user-pill">
                  <span>{user.name}</span>
                  <span className="role-tag">{user.role}</span>
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-secondary"
                  onClick={() => void handleLogout()}
                >
                  <LogOut size={15} aria-hidden="true" />
                  Sign Out
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="main-content">
        {bootstrapping ? (
          <div className="card">Loading session...</div>
        ) : !user ? (
          <LoginView onLoggedIn={setUser} />
        ) : user.role === 'TEACHER' ? (
          <TeacherDashboard user={user} />
        ) : (
          <PrincipalQueue user={user} />
        )}
      </main>
    </div>
  );
}
