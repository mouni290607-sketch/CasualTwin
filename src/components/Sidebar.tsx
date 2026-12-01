import {
  Activity,
  Box,
  ChevronLeft,
  ChevronRight,
  FileBarChart2,
  GitBranch,
  LayoutDashboard,
  Settings,
  Sliders,
  Sparkles,
  X,
} from 'lucide-react';
import type { ComponentType } from 'react';
import { NavSectionId } from '../types/telemetry';

interface NavItem {
  id: NavSectionId;
  label: string;
  icon: ComponentType<{ className?: string }>;
  phaseOneActive: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, phaseOneActive: true },
  { id: 'digital-twin', label: 'Digital Twin', icon: Box, phaseOneActive: true },
  { id: 'causal-explorer', label: 'Causal Explorer', icon: GitBranch, phaseOneActive: true },
  { id: 'what-if', label: 'What-If Simulator', icon: Sliders, phaseOneActive: true },
  { id: 'recommendations', label: 'AI Recommendations', icon: Sparkles, phaseOneActive: true },
  { id: 'data-monitor', label: 'Data Monitor', icon: Activity, phaseOneActive: true },
  { id: 'reports', label: 'Reports & Audit', icon: FileBarChart2, phaseOneActive: true },
  { id: 'settings', label: 'Settings', icon: Settings, phaseOneActive: true },
];

interface SidebarProps {
  activeSection: NavSectionId;
  onSelectSection: (section: NavSectionId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  activeSection,
  onSelectSection,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const handleSelect = (id: NavSectionId) => {
    onSelectSection(id);
    onCloseMobile();
  };

  return (
    <>
      {/* Mobile backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/75 backdrop-blur-xs lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Primary Navigation"
        className={`fixed inset-y-0 left-0 z-50 flex flex-col bg-[#080F20]/95 backdrop-blur-xl border-r border-slate-800/80 transition-all duration-200 ease-out lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        } ${collapsed ? 'lg:w-[76px]' : 'w-[256px]'}`}
      >
        {/* Sidebar Header */}
        <div className="flex items-center justify-between h-16 px-4 border-b border-slate-800/80 shrink-0">
          {!collapsed ? (
            <span className="text-xs font-medium tracking-wider text-slate-400 uppercase whitespace-nowrap">
              Workspace Modules
            </span>
          ) : (
            <span className="sr-only">Workspace Modules</span>
          )}

          <button
            type="button"
            onClick={onToggleCollapse}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden lg:inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-800 bg-slate-900/70 text-slate-300 hover:text-cyan-300 hover:border-cyan-500/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 mx-auto"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="inline-flex lg:hidden items-center justify-center w-9 h-9 rounded-lg border border-slate-800 bg-slate-900/70 text-slate-300 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                title={collapsed ? item.label : undefined}
                aria-current={isActive ? 'page' : undefined}
                className={`group w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                  isActive
                    ? 'bg-cyan-500/12 text-cyan-300 border border-cyan-500/30 shadow-[0_0_20px_rgba(6,182,212,0.08)]'
                    : 'text-slate-300 border border-transparent hover:bg-slate-800/60 hover:text-white'
                } ${collapsed ? 'justify-center px-0' : 'justify-between'}`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 transition-colors ${
                      isActive ? 'text-cyan-400' : 'text-slate-400 group-hover:text-cyan-300'
                    }`}
                  />
                  {!collapsed && <span className="truncate whitespace-nowrap">{item.label}</span>}
                </span>

                {!collapsed && !item.phaseOneActive && (
                  <span className="text-[11px] font-mono text-slate-500 whitespace-nowrap shrink-0">
                    Next
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Footer Info */}
        <div className="p-4 border-t border-slate-800/80 shrink-0">
          {!collapsed ? (
            <div className="rounded-lg bg-slate-900/70 border border-slate-800/90 p-3">
              <div className="text-xs font-medium text-slate-200">CausalTwin · Demo Mode</div>
              <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                All 8 causal digital twin modules active for Industrial Pump A-101.
              </p>
            </div>
          ) : (
            <div
              className="flex items-center justify-center text-[11px] font-mono text-slate-500"
              title="CausalTwin · Demo Mode"
            >
              CT
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
