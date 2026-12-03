import React, { useState } from 'react';
import {
  BarChart3,
  Calendar,
  Compass,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Package,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';

export type NavTab =
  | 'overview'
  | 'studio'
  | 'calendar'
  | 'audience'
  | 'chatbot'
  | 'insights'
  | 'catalog'
  | 'settings';

interface LayoutProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  businessName: string;
  aiConfigured: boolean;
  pendingCount: number;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'studio', label: 'Content Studio', icon: Sparkles },
  { id: 'calendar', label: 'Content Calendar', icon: Calendar },
  { id: 'audience', label: 'Audience & Reach', icon: Compass },
  { id: 'chatbot', label: 'DM Chatbot & Leads', icon: MessageSquare },
  { id: 'insights', label: 'Insights & Analytics', icon: BarChart3 },
  { id: 'catalog', label: 'Product Catalog', icon: Package },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const Layout: React.FC<LayoutProps> = ({
  activeTab,
  onSelectTab,
  businessName,
  aiConfigured,
  pendingCount,
  children,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const activeLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Overview';

  const handleNavClick = (id: NavTab) => {
    onSelectTab(id);
    setMobileOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-zinc-800 bg-[#0d0d10]">
        <div className="px-6 py-5 border-b border-zinc-800">
          <button
            type="button"
            onClick={() => handleNavClick('overview')}
            className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white rounded-md"
          >
            <div className="font-display text-base font-semibold tracking-tight text-white truncate max-w-[200px]">
              {businessName}
            </div>
            <div className="text-xs text-zinc-400 mt-0.5 truncate max-w-[200px]">
              Growth Assistant
            </div>
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                  isActive
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'chatbot' && pendingCount > 0 && (
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      isActive ? 'text-zinc-950' : 'text-zinc-400'
                    }`}
                  >
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="px-5 py-4 border-t border-zinc-800 text-xs text-zinc-400">
          <div className="font-medium text-zinc-300">
            {aiConfigured ? 'Gemini AI Active' : 'Demo Mode'}
          </div>
          <div className="mt-0.5 text-zinc-500">
            {aiConfigured ? 'Server-side catalog & copy' : 'Set GEMINI_API_KEY in Secrets'}
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/75"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[82vw] bg-[#0d0d10] border-r border-zinc-800 flex flex-col z-10">
            <div className="px-5 py-4 border-b border-zinc-800 flex items-center justify-between">
              <span className="font-display text-base font-semibold text-white truncate">
                {businessName}
              </span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-2 text-zinc-400 hover:text-white rounded-lg min-h-[40px] min-w-[40px] flex items-center justify-center"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`w-full flex items-center justify-between px-3 py-3 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-zinc-100 text-zinc-950'
                        : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {item.id === 'chatbot' && pendingCount > 0 && (
                      <span className="font-mono text-xs tabular-nums">{pendingCount}</span>
                    )}
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-[#09090b]/95 backdrop-blur border-b border-zinc-800 px-4 sm:px-8 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 text-zinc-300 hover:text-white rounded-lg min-h-[40px] min-w-[40px] flex items-center justify-center"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-zinc-500 hidden sm:inline truncate max-w-[180px]">
                {businessName}
              </span>
              <span className="text-zinc-600 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-white truncate">{activeLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleNavClick('studio')}
              className="px-3.5 py-1.5 text-xs font-medium bg-white text-zinc-950 rounded-lg hover:bg-zinc-200 transition-colors whitespace-nowrap shrink-0"
            >
              Create Content
            </button>
          </div>
        </header>

        {!aiConfigured && (
          <div className="bg-zinc-900/90 border-b border-zinc-800 px-4 sm:px-8 py-2 text-xs text-zinc-300 flex flex-wrap items-center justify-between gap-2">
            <span>
              Demo Mode: AI features are running on catalog-grounded local previews. Configure{' '}
              <span className="font-mono text-white">GEMINI_API_KEY</span> in Secrets for live Gemini AI generation.
            </span>
            <button
              type="button"
              onClick={() => handleNavClick('settings')}
              className="text-white underline underline-offset-2 hover:text-zinc-200 whitespace-nowrap shrink-0"
            >
              View configuration
            </button>
          </div>
        )}

        <main className="flex-1 px-4 sm:px-8 py-6 max-w-[1360px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
