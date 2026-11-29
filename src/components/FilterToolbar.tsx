import { LayoutGrid, List, Search, X } from 'lucide-react';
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
  const hasActiveFilters =
    filters.query.trim() !== '' ||
    filters.status !== 'all' ||
    filters.genre !== 'all' ||
    filters.decade !== 'all';

  return (
    <section
      aria-label="Catalog filters and search"
      className="flex flex-col gap-3 pb-4 border-b border-[#23262F]"
    >
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        {/* Search & Status segmented tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1 min-w-0">
          <div className="relative flex-1 max-w-md">
            <label htmlFor="catalog-search" className="sr-only">
              Search titles, directors, years, or genres
            </label>
            <Search
              className="w-4 h-4 text-[#80838F] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="catalog-search"
              type="search"
              value={filters.query}
              onChange={(e) => onChangeFilters({ query: e.target.value })}
              placeholder="Search title, director, year, or #rank..."
              className="w-full pl-9 pr-8 py-2 text-sm bg-[#14161B] text-[#F3F2EE] placeholder:text-[#737682] border border-[#262A34] rounded-md focus:border-[#EAB308] focus:outline-none"
            />
            {filters.query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => onChangeFilters({ query: '' })}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#80838F] hover:text-[#F3F2EE] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label="Filter by watch status"
            className="inline-flex items-center p-1 bg-[#14161B] border border-[#262A34] rounded-md self-start overflow-x-auto max-w-full"
          >
            {STATUS_TABS.map((tab) => {
              const active = filters.status === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangeFilters({ status: tab.id })}
                  className={`px-3 py-1.5 text-xs font-medium rounded-[4px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#262A34] text-[#F3F2EE]'
                      : 'text-[#9A9CA6] hover:text-[#F3F2EE]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Select controls & view switch */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div>
            <label htmlFor="genre-filter" className="sr-only">
              Filter by genre
            </label>
            <select
              id="genre-filter"
              value={filters.genre}
              onChange={(e) => onChangeFilters({ genre: e.target.value })}
              className="px-3 py-2 text-xs font-medium bg-[#14161B] text-[#E5E5E0] border border-[#262A34] rounded-md cursor-pointer"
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
              className="px-3 py-2 text-xs font-medium bg-[#14161B] text-[#E5E5E0] border border-[#262A34] rounded-md cursor-pointer"
            >
              <option value="all">All decades</option>
              {decades.map((d) => (
                <option key={d} value={String(d)}>
                  {d}s
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="sort-select" className="sr-only">
              Sort entries
            </label>
            <select
              id="sort-select"
              value={filters.sort}
              onChange={(e) => onChangeFilters({ sort: e.target.value as SortOption })}
              className="px-3 py-2 text-xs font-medium bg-[#14161B] text-[#E5E5E0] border border-[#262A34] rounded-md cursor-pointer"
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

          <div
            role="group"
            aria-label="Layout view mode"
            className="inline-flex items-center p-1 bg-[#14161B] border border-[#262A34] rounded-md"
          >
            <button
              type="button"
              aria-label="Table view"
              aria-pressed={viewMode === 'table'}
              onClick={() => onChangeViewMode('table')}
              className={`p-1.5 rounded-[4px] transition-colors cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-[#262A34] text-[#F3F2EE]'
                  : 'text-[#80838F] hover:text-[#F3F2EE]'
              }`}
            >
              <List className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Poster grid view"
              aria-pressed={viewMode === 'grid'}
              onClick={() => onChangeViewMode('grid')}
              className={`p-1.5 rounded-[4px] transition-colors cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-[#262A34] text-[#F3F2EE]'
                  : 'text-[#80838F] hover:text-[#F3F2EE]'
              }`}
            >
              <LayoutGrid className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-[#9A9CA6]">
        <p className="font-mono tabular-nums">
          Showing {resultCount} of {totalCount} titles
        </p>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="text-[#F5C518] hover:underline font-medium cursor-pointer"
          >
            Reset filters
          </button>
        )}
      </div>
    </section>
  );
}
