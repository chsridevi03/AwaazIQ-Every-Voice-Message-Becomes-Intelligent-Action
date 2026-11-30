import { Mic } from 'lucide-react';

export type ActiveTab = 'intake' | 'graph' | 'timeline' | 'expert' | 'privacy';

interface TopNavProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onQuickRecord: () => void;
}

const NAV_ITEMS: Array<{ id: ActiveTab; label: string }> = [
  { id: 'intake', label: 'Voice Intake' },
  { id: 'graph', label: 'Context Graph' },
  { id: 'timeline', label: 'Incident Timeline' },
  { id: 'expert', label: 'Expert Desk' },
  { id: 'privacy', label: 'Privacy & Pilot' },
];

export function TopNav({ activeTab, onSelectTab, onQuickRecord }: TopNavProps) {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-[#E2E7E0]">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('intake')}
          className="font-display text-xl font-bold tracking-tight text-[#141A15] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#166534] rounded-md px-1"
        >
          AwaazIQ
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav className="hidden md:flex items-center gap-6 overflow-x-auto" aria-label="Primary Navigation">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#166534] rounded-sm ${
                  isActive
                    ? 'text-[#166534]'
                    : 'text-[#525E54] hover:text-[#141A15]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 bottom-0 h-0.5 bg-[#166534] rounded-full"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action button */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onQuickRecord}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#166534] hover:bg-[#14532D] active:scale-[0.99] rounded-lg transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#166534] min-h-[40px]"
          >
            <Mic className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Record Voice</span>
          </button>
        </div>
      </div>

      {/* Mobile navigation strip */}
      <nav
        className="md:hidden flex items-center gap-4 px-4 pb-2.5 overflow-x-auto border-t border-[#F0F3EE]"
        aria-label="Mobile Navigation"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`py-1.5 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                isActive
                  ? 'border-[#166534] text-[#166534]'
                  : 'border-transparent text-[#525E54]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
