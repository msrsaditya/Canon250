import { useState } from 'react';
import { LayoutGrid, List, Search, SlidersHorizontal, X } from 'lucide-react';
import type { FilterOptions, SortOption, StatusFilter, ViewMode } from '../types/media';

interface FilterToolbarProps {
  filters: FilterOptions;
  genres: string[];
  decades: number[];
  viewMode: ViewMode;
  resultCount: number;
  totalCount: number;
  onChangeFilters: (next: Partial<FilterOptions>) => void;
  onResetFilters: () => void;
  onChangeViewMode: (mode: ViewMode) => void;
}

const STATUS_TABS: Array<{ id: StatusFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'unwatched', label: 'Unwatched' },
  { id: 'watched', label: 'Watched' },
  { id: 'watchlist', label: 'Watchlist' },
];

export function FilterToolbar({
  filters,
  genres,
  decades,
  viewMode,
  resultCount,
  totalCount,
  onChangeFilters,
  onResetFilters,
  onChangeViewMode,
}: FilterToolbarProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const secondaryFilterCount =
    (filters.genre !== 'all' ? 1 : 0) +
    (filters.decade !== 'all' ? 1 : 0) +
    (filters.sort !== 'rank-asc' ? 1 : 0);

  const hasActiveFilters =
    filters.query.trim() !== '' ||
    filters.status !== 'all' ||
    secondaryFilterCount > 0;

  const isExpanded = drawerOpen || secondaryFilterCount > 0;

  return (
    <section
      aria-label="Catalog filters and search"
      className="space-y-3"
    >
      {/* Primary control row: compact 2-row rhythm on mobile, single unified toolbar on desktop */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3 flex-1 min-w-0">
          {/* Mobile row 1: Search + Filters + View Mode on one tight horizontal line */}
          <div className="flex items-center gap-2 flex-1 sm:max-w-sm">
            <div className="relative flex-1 min-w-0">
              <label htmlFor="catalog-search" className="sr-only">
                Search titles, directors, cast, years, or genres
              </label>
              <Search
                className="w-4 h-4 text-[#737682] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="catalog-search"
                type="search"
                value={filters.query}
                onChange={(e) => onChangeFilters({ query: e.target.value })}
                placeholder="Search titles, cast, or #rank..."
                className="w-full min-h-[44px] sm:min-h-[38px] pl-9 pr-8 py-2 text-base sm:text-sm bg-[#12141A] text-[#F3F2EE] placeholder:text-[#6B6E7B] border border-[#22252F] rounded-md focus:border-[#EAB308] focus:outline-none transition-colors"
              />
              {filters.query && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => onChangeFilters({ query: '' })}
                  className="absolute right-1 top-1/2 -translate-y-1/2 p-2 text-[#80838F] hover:text-[#F3F2EE] cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Compact mobile-only Filters & Layout triggers right beside Search */}
            <button
              type="button"
              onClick={() => setDrawerOpen((prev) => !prev)}
              aria-expanded={isExpanded}
              aria-controls="secondary-filters-tray"
              aria-label={
                secondaryFilterCount > 0
                  ? `Toggle filters (${secondaryFilterCount} active)`
                  : 'Toggle filters'
              }
              className={`sm:hidden inline-flex items-center justify-center gap-1 min-w-[44px] min-h-[44px] px-2.5 text-xs font-medium rounded-md border transition-colors shrink-0 cursor-pointer ${
                isExpanded || secondaryFilterCount > 0
                  ? 'bg-[#1A1D26] text-[#F5C518] border-[#343948]'
                  : 'bg-[#12141A] text-[#B7B9C2] border-[#22252F]'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
              {secondaryFilterCount > 0 && (
                <span className="font-mono text-[11px] tabular-nums">{secondaryFilterCount}</span>
              )}
            </button>

            <div
              role="group"
              aria-label="Layout view mode"
              className="sm:hidden inline-flex items-center p-0.5 bg-[#12141A] border border-[#22252F] rounded-md shrink-0"
            >
              <button
                type="button"
                aria-label="Table view"
                aria-pressed={viewMode === 'table'}
                onClick={() => onChangeViewMode('table')}
                className={`w-9 h-10 flex items-center justify-center rounded-[4px] transition-colors cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-[#222631] text-[#F3F2EE]'
                    : 'text-[#7C808E] hover:text-[#F3F2EE]'
                }`}
              >
                <List className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Poster grid view"
                aria-pressed={viewMode === 'grid'}
                onClick={() => onChangeViewMode('grid')}
                className={`w-9 h-10 flex items-center justify-center rounded-[4px] transition-colors cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-[#222631] text-[#F3F2EE]'
                    : 'text-[#7C808E] hover:text-[#F3F2EE]'
                }`}
              >
                <LayoutGrid className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div
            role="group"
            aria-label="Filter by watch status"
            className="grid grid-cols-4 sm:inline-flex items-center p-1 sm:p-0.5 bg-[#12141A] border border-[#22252F] rounded-md w-full sm:w-auto"
          >
            {STATUS_TABS.map((tab) => {
              const active = filters.status === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangeFilters({ status: tab.id })}
                  className={`min-h-[36px] sm:min-h-0 px-2 sm:px-3 py-1.5 text-xs font-medium rounded-[4px] transition-colors whitespace-nowrap text-center cursor-pointer ${
                    active
                      ? 'bg-[#222631] text-[#F3F2EE]'
                      : 'text-[#8E919E] hover:text-[#F3F2EE]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Mobile quiet result count line (preserves count & quick reset in minimal height) */}
        <div className="flex sm:hidden items-center justify-between text-xs">
          <span className="font-mono text-[#7C808E] tabular-nums">
            {resultCount === totalCount
              ? `${totalCount} titles`
              : `${resultCount} of ${totalCount} titles`}
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="font-medium text-[#F5C518] py-0.5 cursor-pointer"
            >
              Reset filters
            </button>
          )}
        </div>

        {/* Tablet & Desktop right cluster: count + progressive Filters toggle + Layout toggle */}
        <div className="hidden sm:flex items-center justify-between lg:justify-end gap-2.5 shrink-0">
          <span className="font-mono text-xs text-[#7C808E] tabular-nums">
            {resultCount === totalCount
              ? `${totalCount} titles`
              : `${resultCount} of ${totalCount}`}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDrawerOpen((prev) => !prev)}
              aria-expanded={isExpanded}
              aria-controls="secondary-filters-tray"
              className={`inline-flex items-center gap-2 min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                isExpanded || secondaryFilterCount > 0
                  ? 'bg-[#1A1D26] text-[#F3F2EE] border-[#343948]'
                  : 'bg-[#12141A] text-[#B7B9C2] border-[#22252F] hover:border-[#343948] hover:text-[#F3F2EE]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {secondaryFilterCount > 0 ? `Filters · ${secondaryFilterCount}` : 'Filters'}
              </span>
            </button>

            <div
              role="group"
              aria-label="Layout view mode"
              className="inline-flex items-center p-0.5 bg-[#12141A] border border-[#22252F] rounded-md"
            >
              <button
                type="button"
                aria-label="Table view"
                aria-pressed={viewMode === 'table'}
                onClick={() => onChangeViewMode('table')}
                className={`flex items-center justify-center p-1.5 rounded-[4px] transition-colors cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-[#222631] text-[#F3F2EE]'
                    : 'text-[#7C808E] hover:text-[#F3F2EE]'
                }`}
              >
                <List className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Poster grid view"
                aria-pressed={viewMode === 'grid'}
                onClick={() => onChangeViewMode('grid')}
                className={`flex items-center justify-center p-1.5 rounded-[4px] transition-colors cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-[#222631] text-[#F3F2EE]'
                    : 'text-[#7C808E] hover:text-[#F3F2EE]'
                }`}
              >
                <LayoutGrid className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Expandable secondary filters tray (Genre, Decade, Sort, Reset) */}
      {isExpanded && (
        <div
          id="secondary-filters-tray"
          className="pt-3 pb-1 border-t border-[#1A1D26] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5">
            <div>
              <label htmlFor="genre-filter" className="sr-only">
                Filter by genre
              </label>
              <select
                id="genre-filter"
                value={filters.genre}
                onChange={(e) => onChangeFilters({ genre: e.target.value })}
                className="w-full sm:w-auto min-h-[42px] sm:min-h-0 px-3 py-2 sm:py-1.5 text-sm sm:text-xs font-medium bg-[#12141A] text-[#E5E5E0] border border-[#22252F] rounded-md cursor-pointer"
              >
                <option value="all">All genres</option>
                {genres.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="decade-filter" className="sr-only">
                Filter by decade
              </label>
              <select
                id="decade-filter"
                value={filters.decade}
                onChange={(e) => onChangeFilters({ decade: e.target.value })}
                className="w-full sm:w-auto min-h-[42px] sm:min-h-0 px-3 py-2 sm:py-1.5 text-sm sm:text-xs font-medium bg-[#12141A] text-[#E5E5E0] border border-[#22252F] rounded-md cursor-pointer"
              >
                <option value="all">All decades</option>
                {decades.map((d) => (
                  <option key={d} value={String(d)}>
                    {d}s
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <label htmlFor="sort-select" className="sr-only">
                Sort entries
              </label>
              <select
                id="sort-select"
                value={filters.sort}
                onChange={(e) => onChangeFilters({ sort: e.target.value as SortOption })}
                className="w-full sm:w-auto min-h-[42px] sm:min-h-0 px-3 py-2 sm:py-1.5 text-sm sm:text-xs font-medium bg-[#12141A] text-[#E5E5E0] border border-[#22252F] rounded-md cursor-pointer"
              >
                <option value="rank-asc">Sort: IMDb Rank</option>
                <option value="rating-desc">Sort: IMDb Rating</option>
                <option value="year-desc">Sort: Year (Newest)</option>
                <option value="year-asc">Sort: Year (Oldest)</option>
                <option value="my-rating-desc">Sort: My Rating</option>
                <option value="runtime-asc">Sort: Shortest</option>
                <option value="title-asc">Sort: Title A–Z</option>
              </select>
            </div>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="self-start sm:self-auto min-h-[36px] sm:min-h-0 text-xs font-medium text-[#F5C518] hover:underline cursor-pointer"
            >
              Reset all
            </button>
          )}
        </div>
      )}
    </section>
  );
}
