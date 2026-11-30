import { BarChart3, Bookmark, Film, Shuffle, Tv, User } from 'lucide-react';
import type { ActiveTab } from '../types/media';

export type AccountStatus = 'signed-out' | 'unverified' | 'verified';

interface HeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenPickNext: () => void;
  onOpenAccount: () => void;
  accountStatus: AccountStatus;
  chromeVisible: boolean;
  onRevealChrome: () => void;
  onScrollToTop: () => void;
}

const NAV_ITEMS: Array<{
  id: ActiveTab;
  label: string;
  mobileLabel: string;
  Icon: typeof Film;
}> = [
  { id: 'movies', label: 'Movies', mobileLabel: 'Movies', Icon: Film },
  { id: 'shows', label: 'TV Shows', mobileLabel: 'TV', Icon: Tv },
  { id: 'watchlist', label: 'Watchlist', mobileLabel: 'Watchlist', Icon: Bookmark },
  { id: 'insights', label: 'Insights', mobileLabel: 'Insights', Icon: BarChart3 },
];

export function Header({
  activeTab,
  onSelectTab,
  onOpenPickNext,
  onOpenAccount,
  accountStatus,
  chromeVisible,
  onRevealChrome,
  onScrollToTop,
}: HeaderProps) {
  const accountLabel =
    accountStatus === 'verified'
      ? 'Account'
      : accountStatus === 'unverified'
        ? 'Verify Email'
        : 'Sign In';

  const handleNavClick = (id: ActiveTab) => {
    if (activeTab === id) {
      onScrollToTop();
      return;
    }
    onSelectTab(id);
  };

  return (
    <>
      <header
        data-chrome-hidden={!chromeVisible ? 'true' : 'false'}
        onFocus={onRevealChrome}
        className={`sticky top-0 z-30 bg-[#0D0E11]/95 backdrop-blur-md border-b border-[#1E212B] transition-[transform,opacity] duration-200 ease-out will-change-transform md:translate-y-0 md:opacity-100 md:pointer-events-auto ${
          chromeVisible
            ? 'translate-y-0 opacity-100'
            : '-translate-y-full opacity-0 pointer-events-none'
        }`}
      >
        <div className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 h-12 md:h-16 flex items-center justify-between gap-3 md:gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleNavClick('movies')}
            className="font-serif text-lg md:text-xl font-semibold tracking-tight text-[#F3F2EE] hover:text-[#F5C518] transition-colors whitespace-nowrap shrink-0 min-h-[44px] md:min-h-0 inline-flex items-center cursor-pointer"
          >
            Canon 250
          </button>

          {/* Zone 2 (Desktop): Clean single-line text navigation links */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => handleNavClick(item.id)}
                  className={`relative py-5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'text-[#F3F2EE]'
                      : 'text-[#8E919E] hover:text-[#F3F2EE]'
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
                accountStatus === 'verified'
                  ? 'text-[#F5C518] hover:text-[#F3F2EE]'
                  : accountStatus === 'unverified'
                    ? 'text-[#FBBF24] hover:text-[#F3F2EE]'
                    : 'text-[#8E919E] hover:text-[#F3F2EE]'
              }`}
            >
              {accountLabel}
            </button>
          </nav>

          {/* Zone 3: Desktop primary CTA + Mobile compact utility & CTA */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenAccount}
              aria-label={accountLabel}
              className={`md:hidden inline-flex items-center justify-center gap-1.5 min-h-[36px] px-2.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                accountStatus === 'verified'
                  ? 'border-[#3B3318] text-[#F5C518] bg-[#161510]'
                  : accountStatus === 'unverified'
                    ? 'border-[#4A3818] text-[#FBBF24] bg-[#19150E]'
                    : 'border-[#252935] text-[#B7B9C2] hover:text-white'
              }`}
            >
              <User className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{accountLabel}</span>
            </button>

            <button
              type="button"
              onClick={onOpenPickNext}
              className="inline-flex items-center gap-1.5 md:gap-2 min-h-[36px] md:min-h-0 px-3 md:px-4 py-1.5 md:py-2 text-xs md:text-sm font-semibold text-[#0D0E11] bg-[#EAB308] hover:bg-[#F5C518] active:scale-[0.98] rounded-md transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5 md:w-4 md:h-4" aria-hidden="true" />
              <span>Pick Next</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile thumb-zone bottom navigation bar: auto-hides while scrolling down */}
      <nav
        aria-label="Mobile navigation"
        data-chrome-hidden={!chromeVisible ? 'true' : 'false'}
        onFocus={onRevealChrome}
        className={`md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#0D0E11]/95 backdrop-blur-md border-t border-[#1E212B] pb-safe transition-[transform,opacity] duration-200 ease-out will-change-transform ${
          chromeVisible
            ? 'translate-y-0 opacity-100'
            : 'translate-y-full opacity-0 pointer-events-none'
        }`}
      >
        <div className="grid grid-cols-4 h-14">
          {NAV_ITEMS.map(({ id, mobileLabel, Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => handleNavClick(id)}
                className={`relative flex flex-col items-center justify-center gap-1 min-h-[44px] transition-colors active:scale-95 cursor-pointer ${
                  isActive ? 'text-[#F5C518]' : 'text-[#858894] hover:text-[#D6D6D2]'
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 inset-x-5 h-[2px] bg-[#EAB308] rounded-b-full"
                  />
                )}
                <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
                <span className="text-[11px] font-medium leading-none tracking-tight">
                  {mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
