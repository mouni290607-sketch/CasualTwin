import {
  Bell,
  ChevronDown,
  Compass,
  HelpCircle,
  LogOut,
  Menu,
  Search,
  User,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MACHINE_NAME } from '../simulation/pumpEngine';
import { PRESET_SCENARIOS } from '../simulation/scenarios';
import {
  AuthUser,
  MachineCondition,
  NavSectionId,
  ScenarioId,
  SimulatedAlert,
} from '../types/telemetry';
import { NAV_ITEMS } from './Sidebar';
import { SeverityIndicator } from './StatusBadge';

interface TopNavProps {
  user: AuthUser;
  isRunning: boolean;
  condition: MachineCondition;
  alerts: SimulatedAlert[];
  onOpenMobileMenu: () => void;
  onNavigate: (section: NavSectionId) => void;
  onSelectScenario: (id: ScenarioId) => void;
  onStartDemo: () => void;
  onSignOut: () => void;
}

export function TopNav({
  user,
  isRunning,
  condition,
  alerts,
  onOpenMobileMenu,
  onNavigate,
  onSelectScenario,
  onStartDemo,
  onSignOut,
}: TopNavProps) {
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const helpRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setNotificationsOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setProfileOpen(false);
      }
      if (helpRef.current && !helpRef.current.contains(event.target as Node)) {
        setHelpOpen(false);
      }
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setSearchFocused(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const moduleHits = NAV_ITEMS.filter((m) => m.label.toLowerCase().includes(q)).map((m) => ({
      kind: 'Module' as const,
      label: m.label,
      action: () => onNavigate(m.id),
    }));
    const scenarioHits = PRESET_SCENARIOS.filter((s) => s.name.toLowerCase().includes(q)).map(
      (s) => ({
        kind: 'Scenario' as const,
        label: s.name,
        action: () => {
          onSelectScenario(s.id);
          onNavigate('overview');
        },
      })
    );
    return [...moduleHits, ...scenarioHits].slice(0, 6);
  }, [searchQuery, onNavigate, onSelectScenario]);

  const conditionColor =
    condition === 'Critical'
      ? 'text-rose-400'
      : condition === 'Warning'
        ? 'text-amber-400'
        : 'text-emerald-400';

  return (
    <header className="sticky top-0 z-30 h-16 bg-[#070D1D]/90 backdrop-blur-xl border-b border-slate-800/80 px-3 sm:px-6 flex items-center justify-between gap-3">
      {/* Left: Mobile toggle + Logo + Demo Indicator */}
      <div className="flex items-center gap-3 min-w-0 shrink-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="inline-flex lg:hidden items-center justify-center w-10 h-10 rounded-lg border border-slate-800 bg-slate-900/70 text-slate-300 hover:text-white"
        >
          <Menu className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('overview')}
          className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded-lg pr-1"
        >
          <svg
            width="30"
            height="30"
            viewBox="0 0 32 32"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect
              x="1.5"
              y="1.5"
              width="29"
              height="29"
              rx="7"
              fill="#0B162C"
              stroke="#06B6D4"
              strokeOpacity="0.45"
              strokeWidth="1.5"
            />
            <circle cx="10.5" cy="11" r="2.5" fill="#22D3EE" />
            <circle cx="21.5" cy="11" r="2.5" stroke="#22D3EE" strokeWidth="1.75" />
            <circle cx="16" cy="21.5" r="2.75" fill="#06B6D4" />
            <path
              d="M12.5 12.6L14.8 19.2M19.5 12.6L17.2 19.2M13 11H19"
              stroke="#38BDF8"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
          <span className="text-lg font-semibold tracking-tight text-white whitespace-nowrap shrink-0">
            Causal<span className="text-cyan-400">Twin</span>
          </span>
        </button>

        <span className="hidden xl:inline-flex items-center px-2 py-0.5 rounded bg-cyan-500/10 border border-cyan-500/25 font-mono text-[11px] text-cyan-300 whitespace-nowrap">
          DEMO MODE · SIMULATED DATA
        </span>
      </div>

      {/* Center: Search + System Status */}
      <div className="hidden md:flex items-center gap-3 flex-1 max-w-xl justify-center min-w-0">
        <div className="relative flex-1 max-w-xs" ref={searchRef}>
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onFocus={() => setSearchFocused(true)}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search modules or scenarios..."
            aria-label="Search CausalTwin modules or failure scenarios"
            className="w-full h-9 pl-8 pr-3 rounded-lg bg-slate-900/80 border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
          />
          {searchFocused && searchResults.length > 0 && (
            <div className="absolute left-0 right-0 mt-1.5 rounded-xl bg-[#0B1326]/95 backdrop-blur-xl border border-slate-800 shadow-2xl p-1.5 z-50">
              {searchResults.map((res) => (
                <button
                  key={`${res.kind}-${res.label}`}
                  type="button"
                  onClick={() => {
                    res.action();
                    setSearchQuery('');
                    setSearchFocused(false);
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-left text-xs text-slate-200 hover:bg-slate-800/80 transition-colors"
                >
                  <span>{res.label}</span>
                  <span className="font-mono text-[10px] text-cyan-400">{res.kind}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="hidden lg:flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-slate-900/70 border border-slate-800/90 text-xs shrink-0">
          <span className="font-medium text-slate-200 whitespace-nowrap">{MACHINE_NAME}</span>
          <span className="text-slate-600" aria-hidden="true">
            ·
          </span>
          <span className={`font-semibold whitespace-nowrap ${conditionColor}`}>{condition}</span>
          <span className="text-slate-600" aria-hidden="true">
            ·
          </span>
          <span className="font-mono text-[11px] text-slate-400 whitespace-nowrap">
            {isRunning ? 'Live' : 'Paused'}
          </span>
        </div>
      </div>

      {/* Right: Guided Demo, Help, Notifications, Profile */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onStartDemo}
          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-cyan-500/35 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20 hover:border-cyan-400/60 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
        >
          <Compass className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">Guided Demo</span>
          <span className="sm:hidden">Demo</span>
        </button>

        {/* Help Popover */}
        <div className="relative" ref={helpRef}>
          <button
            type="button"
            onClick={() => {
              setHelpOpen((prev) => !prev);
              setNotificationsOpen(false);
              setProfileOpen(false);
            }}
            aria-label="Help and system guide"
            aria-expanded={helpOpen}
            title="Help & Documentation"
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-800 bg-slate-900/70 text-slate-300 hover:text-cyan-300 hover:border-cyan-500/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          {helpOpen && (
            <div className="absolute right-0 mt-2 w-80 rounded-xl bg-[#0B1326]/95 backdrop-blur-xl border border-slate-800 shadow-2xl p-4 z-50 space-y-3 text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <h3 className="font-semibold text-white">CausalTwin Quick Help</h3>
                <button
                  type="button"
                  onClick={() => setHelpOpen(false)}
                  aria-label="Close help"
                  className="text-slate-400 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-slate-300 leading-relaxed">
                CausalTwin demonstrates structural causal diagnostics on a simulated industrial
                pump. Load failure scenarios on <strong>Overview</strong>, inspect pathways in{' '}
                <strong>Causal Explorer</strong>, and test interventions in{' '}
                <strong>What-If Simulator</strong>.
              </p>
              <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-2.5 text-[11px] text-slate-400">
                All telemetry and causal weights are illustrative simulated values — not connected
                to physical factory sensors.
              </div>
            </div>
          )}
        </div>

        {/* Notifications */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => {
              setNotificationsOpen((prev) => !prev);
              setProfileOpen(false);
              setHelpOpen(false);
            }}
            aria-label={`Notifications (${alerts.length} active alerts)`}
            aria-expanded={notificationsOpen}
            className="relative inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-800 bg-slate-900/70 text-slate-300 hover:text-cyan-300 hover:border-cyan-500/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            <Bell className="w-4 h-4" />
            <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-cyan-500 text-[#060B18] font-mono text-[10px] font-semibold flex items-center justify-center tabular-nums">
              {alerts.length}
            </span>
          </button>

          {notificationsOpen && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl bg-[#0B1326]/95 backdrop-blur-xl border border-slate-800 shadow-2xl shadow-black/60 p-4 z-50">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <div>
                  <h3 className="text-sm font-semibold text-white">Active System Alerts</h3>
                  <p className="text-xs text-slate-400 mt-0.5">{MACHINE_NAME}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setNotificationsOpen(false);
                    onNavigate('data-monitor');
                  }}
                  className="text-xs font-medium text-cyan-400 hover:text-cyan-300 whitespace-nowrap"
                >
                  Inspect Monitor
                </button>
              </div>

              <div className="mt-3 space-y-2.5 max-h-80 overflow-y-auto">
                {alerts.map((alert) => (
                  <div
                    key={alert.id}
                    className="rounded-lg bg-slate-900/75 border border-slate-800/80 p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <SeverityIndicator severity={alert.severity} />
                      <span className="font-mono tabular-nums text-[11px] text-slate-400">
                        {alert.timestampLabel}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-slate-100">{alert.title}</div>
                    <p className="text-xs text-slate-400 leading-relaxed">{alert.description}</p>
                    <div className="flex items-center justify-between pt-1 text-[11px] font-mono tabular-nums text-slate-400">
                      <span>{alert.sensorName}</span>
                      <span className="text-slate-200">{alert.currentReading}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* User Profile */}
        <div className="relative" ref={profileRef}>
          <button
            type="button"
            onClick={() => {
              setProfileOpen((prev) => !prev);
              setNotificationsOpen(false);
              setHelpOpen(false);
            }}
            aria-expanded={profileOpen}
            className="inline-flex items-center gap-2 h-9 px-2.5 rounded-lg border border-slate-800 bg-slate-900/70 text-slate-200 hover:border-cyan-500/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            <span className="w-6 h-6 rounded-md bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 flex items-center justify-center shrink-0">
              <User className="w-3.5 h-3.5" />
            </span>
            <span className="hidden sm:flex flex-col items-start text-left leading-tight max-w-[110px]">
              <span className="text-xs font-medium text-slate-100 truncate w-full">
                {user.name}
              </span>
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden sm:block shrink-0" />
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-64 rounded-xl bg-[#0B1326]/95 backdrop-blur-xl border border-slate-800 shadow-2xl shadow-black/60 p-4 z-50 space-y-3">
              <div className="pb-2.5 border-b border-slate-800">
                <div className="text-sm font-semibold text-white truncate">{user.name}</div>
                <div className="text-xs text-slate-400 truncate">{user.email}</div>
                <div className="text-[11px] text-cyan-400 mt-0.5">{user.role}</div>
              </div>

              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onNavigate('settings');
                  }}
                  className="w-full text-left px-3 py-1.5 rounded-lg text-xs text-slate-200 hover:bg-slate-800/80 transition-colors"
                >
                  Account &amp; Simulation Settings
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onSignOut();
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium text-rose-300 hover:bg-rose-500/10 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
