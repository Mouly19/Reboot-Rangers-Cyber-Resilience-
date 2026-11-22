import { useCallback, useEffect, useState } from 'react';
import { MotionConfig, motion } from 'motion/react';
import {
  Activity,
  FileText,
  FolderTree,
  HeartPulse,
  LayoutDashboard,
  Menu,
  RefreshCw,
  RotateCcw,
  Server,
  ShieldAlert,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { WorkspaceFilesModal } from './components/WorkspaceFilesModal';
import { AuditLogsPage } from './pages/AuditLogsPage';
import { InfrastructurePage } from './pages/InfrastructurePage';
import { OverviewPage } from './pages/OverviewPage';
import { RecoveryPage } from './pages/RecoveryPage';
import { SystemHealthPage } from './pages/SystemHealthPage';
import { ThreatDetectionPage } from './pages/ThreatDetectionPage';
import { UploadTestPage } from './pages/UploadTestPage';
import type { PageId, SystemState } from './types';

const NAV_ITEMS: Array<{ id: PageId; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview Dashboard', icon: LayoutDashboard },
  { id: 'infrastructure', label: 'Infrastructure Monitoring', icon: Server },
  { id: 'detection', label: 'Threat Detection', icon: ShieldAlert },
  { id: 'recovery', label: 'Automated Recovery', icon: Activity },
  { id: 'audit', label: 'Audit Logs', icon: FileText },
  { id: 'health', label: 'System Health', icon: HeartPulse },
  { id: 'sandbox', label: 'Upload & Self-Test', icon: Upload },
];

export default function App() {
  const [activePage, setActivePage] = useState<PageId>('overview');
  const [state, setState] = useState<SystemState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [filesModalOpen, setFilesModalOpen] = useState(false);

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch('/api/state');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as SystemState;
      setState(data);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);

  useEffect(() => {
    void fetchState();
  }, [fetchState]);

  useEffect(() => {
    const intervalMs = state?.autonomous_running ? 900 : 10000;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchState();
      }
    }, intervalMs);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void fetchState();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [fetchState, state?.autonomous_running]);

  const handleRunCycle = async () => {
    await fetch('/api/simulation/run-cycle', { method: 'POST' });
    await fetchState();
  };

  const handleResetReplay = async () => {
    await fetch('/api/simulation/reset', { method: 'POST' });
    await fetchState();
  };

  const handleInjectThreat = async (
    resourceId: string,
    scenario: 'compromise' | 'validation_failure'
  ) => {
    const res = await fetch('/api/simulation/inject', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resource_id: resourceId, scenario }),
    });
    if (!res.ok) {
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      setError(payload.error || `Request rejected (HTTP ${res.status})`);
      return;
    }
    await fetchState();
  };

  const activeNav = NAV_ITEMS.find((n) => n.id === activePage) ?? NAV_ITEMS[0];

  const selectPage = (page: PageId) => {
    setActivePage(page);
    setMobileMenuOpen(false);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-slate-50 text-slate-900 lg:grid lg:grid-cols-[260px_1fr]">
        {/* Desktop Sidebar */}
        <aside className="hidden bg-slate-950 text-slate-100 lg:flex lg:flex-col lg:justify-between border-r border-slate-900">
          <div>
            <div className="flex items-center gap-3 border-b border-slate-800/80 px-5 py-4">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-sm font-bold tracking-tight text-white truncate">
                  Reboot Rangers
                </div>
                <div className="text-xs text-slate-400 truncate">Self-Healing Control Plane</div>
              </div>
            </div>

            <nav className="space-y-1 p-3" aria-label="Primary Navigation">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectPage(item.id)}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="border-t border-slate-800/80 p-3 space-y-2">
            {state && (
              <div className="px-3 py-2 text-xs text-slate-400 space-y-1">
                <div className="flex items-center justify-between font-mono">
                  <span>Policy Lock</span>
                  <span className={state.security.policy_integrity.valid ? 'text-emerald-400' : 'text-red-400'}>
                    {state.security.policy_integrity.valid ? 'Verified' : 'Locked'}
                  </span>
                </div>
                <div className="flex items-center justify-between font-mono">
                  <span>Audit Chain</span>
                  <span className={state.security.audit_integrity.valid ? 'text-emerald-400' : 'text-red-400'}>
                    {state.security.audit_integrity.verified_entries} logs
                  </span>
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={() => setFilesModalOpen(true)}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-300 hover:bg-slate-900 hover:text-white transition-colors"
            >
              <FolderTree className="h-4 w-4 shrink-0" />
              <span>Inspect Project Files</span>
            </button>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-40 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-950/60"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative z-50 flex w-64 flex-col justify-between bg-slate-950 text-slate-100 border-r border-slate-800">
              <div>
                <div className="flex items-center justify-between border-b border-slate-800 px-4 py-4">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-7 w-7 items-center justify-center rounded-md bg-blue-600 text-white">
                      <ShieldCheck className="h-4 w-4" />
                    </div>
                    <span className="font-display text-sm font-bold text-white">
                      Reboot Rangers
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded p-1 text-slate-400 hover:bg-slate-900 hover:text-white"
                    aria-label="Close navigation menu"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <nav className="space-y-1 p-3">
                  {NAV_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const active = activePage === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => selectPage(item.id)}
                        className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-medium ${
                          active
                            ? 'bg-blue-600 text-white'
                            : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </nav>
              </div>
              <div className="border-t border-slate-800 p-3">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setFilesModalOpen(true);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-300 hover:bg-slate-900 hover:text-white"
                >
                  <FolderTree className="h-4 w-4 shrink-0" />
                  <span>Inspect Project Files</span>
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* Main Content Area */}
        <div className="flex min-w-0 flex-col">
          {/* Top Bar Contract: Breadcrumb on left, 1-2 primary actions on right */}
          <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-slate-200 bg-white/95 backdrop-blur-xs px-4 py-3 sm:px-8">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="flex items-center gap-2 text-xs text-slate-500 truncate">
                <span className="hidden sm:inline">Reboot Rangers</span>
                <span className="hidden sm:inline" aria-hidden="true">/</span>
                <span className="hidden md:inline">Customer-Order Portal</span>
                <span className="hidden md:inline" aria-hidden="true">/</span>
                <span className="font-semibold text-slate-900 truncate">{activeNav.label}</span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => void handleResetReplay()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset &amp; Replay</span>
              </button>
              <button
                type="button"
                onClick={() => void handleRunCycle()}
                disabled={state?.autonomous_running}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${state?.autonomous_running ? 'animate-spin' : ''}`}
                />
                <span>{state?.autonomous_running ? 'Healing Active' : 'Run Autonomous Cycle'}</span>
              </button>
            </div>
          </header>

          <main className="flex-1 px-4 py-6 sm:px-8 sm:py-8">
            <div className="mx-auto max-w-6xl">
              {error && (
                <div className="mb-6 flex items-center justify-between gap-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
                  <span>{error}</span>
                  <button
                    type="button"
                    onClick={() => setError(null)}
                    className="font-medium underline hover:no-underline shrink-0"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {!state ? (
                <div className="space-y-4">
                  <div className="h-8 w-64 animate-pulse rounded bg-slate-200" />
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                    {[0, 1, 2, 3].map((idx) => (
                      <div key={idx} className="h-28 animate-pulse rounded-lg border border-slate-200 bg-white" />
                    ))}
                  </div>
                </div>
              ) : (
                <motion.div
                  key={activePage}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                >
                  {activePage === 'overview' && (
                    <OverviewPage state={state} onNavigate={setActivePage} />
                  )}
                  {activePage === 'infrastructure' && (
                    <InfrastructurePage
                      state={state}
                      onInjectThreat={(id, scenario) => void handleInjectThreat(id, scenario)}
                    />
                  )}
                  {activePage === 'detection' && <ThreatDetectionPage state={state} />}
                  {activePage === 'recovery' && (
                    <RecoveryPage state={state} onRunCycle={() => void handleRunCycle()} />
                  )}
                  {activePage === 'audit' && <AuditLogsPage state={state} />}
                  {activePage === 'health' && <SystemHealthPage state={state} />}
                  {activePage === 'sandbox' && (
                    <UploadTestPage
                      state={state}
                      onStateUpdated={(next) => setState(next)}
                      onResetDefault={() => void handleResetReplay()}
                      onRunCycle={() => void handleRunCycle()}
                      onNavigate={setActivePage}
                    />
                  )}
                </motion.div>
              )}
            </div>
          </main>
        </div>

        <WorkspaceFilesModal
          open={filesModalOpen}
          onClose={() => setFilesModalOpen(false)}
        />
      </div>
    </MotionConfig>
  );
}
