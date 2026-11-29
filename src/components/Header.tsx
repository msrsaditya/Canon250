import { Shuffle } from 'lucide-react';
import type { ActiveTab } from '../types/media';

interface HeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenPickNext: () => void;
  onOpenAccount: () => void;
  isAuthenticated: boolean;
}

const NAV_ITEMS: Array<{ id: ActiveTab; label: string }> = [
  { id: 'movies', label: 'Movies' },
  { id: 'shows', label: 'TV Shows' },
  { id: 'watchlist', label: 'Watchlist' },
  { id: 'insights', label: 'Insights' },
];

export function Header({
  activeTab,
  onSelectTab,
  onOpenPickNext,
  onOpenAccount,
  isAuthenticated,
}: HeaderProps) {
  const accountLabel = isAuthenticated ? 'Account' : 'Sign In';

  return (
    <header className="md:sticky md:top-0 z-30 bg-[#0D0E11]/95 backdrop-blur-sm border-b border-[#23262F]">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element Brand Wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('movies')}
          className="font-serif text-xl font-semibold tracking-tight text-[#F3F2EE] hover:text-[#F5C518] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Canon 250
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onSelectTab(item.id)}
                className={`relative py-5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'text-[#F3F2EE]'
                    : 'text-[#9A9CA6] hover:text-[#F3F2EE]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-[#EAB308]"
                  />
                )}
              </button>
            );
          })}
          <button
            type="button"
            onClick={onOpenAccount}
            className={`relative py-5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isAuthenticated
                ? 'text-[#F5C518] hover:text-[#F3F2EE]'
                : 'text-[#9A9CA6] hover:text-[#F3F2EE]'
            }`}
          >
            {accountLabel}
          </button>
        </nav>

        {/* Zone 3: Single primary action button */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onOpenPickNext}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#0D0E11] bg-[#EAB308] hover:bg-[#F5C518] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Shuffle className="w-4 h-4" aria-hidden="true" />
            <span>Pick Next</span>
          </button>
        </div>
      </div>

      {/* Mobile navigation strip (non-sticky on mobile so viewport stays unobstructed) */}
      <nav
        aria-label="Mobile navigation"
        className="flex md:hidden items-center justify-between border-t border-[#1D2028] px-4 overflow-x-auto gap-1"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onSelectTab(item.id)}
              className={`relative py-3 px-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 min-h-[44px] cursor-pointer ${
                isActive ? 'text-[#F5C518]' : 'text-[#9A9CA6]'
              }`}
            >
              {item.label}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-2 bottom-0 h-[2px] bg-[#EAB308]"
                />
              )}
            </button>
          );
        })}
        <button
          type="button"
          onClick={onOpenAccount}
          className={`relative py-3 px-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 min-h-[44px] cursor-pointer ${
            isAuthenticated ? 'text-[#F5C518]' : 'text-[#9A9CA6]'
          }`}
        >
          {accountLabel}
        </button>
      </nav>
    </header>
  );
}
