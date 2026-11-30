export type MediaType = 'movie' | 'tv';

export type ActiveTab = 'movies' | 'shows' | 'watchlist' | 'insights';

export type StatusFilter = 'all' | 'unwatched' | 'watched' | 'watchlist';

export type SortOption =
  | 'rank-asc'
  | 'rating-desc'
  | 'year-desc'
  | 'year-asc'
  | 'my-rating-desc'
  | 'title-asc'
  | 'runtime-asc';

export type PickNextSortOption =
  | 'random'
  | 'rank-asc'
  | 'rating-desc'
  | 'my-rating-desc'
  | 'year-desc'
  | 'year-asc'
  | 'runtime-asc';

export type ViewMode = 'table' | 'grid';

export type ShowType = 'TV Series' | 'TV Mini Series';

export interface MediaItem {
  id: string;
  type: MediaType;
  rank: number;
  title: string;
  originalTitle: string;
  year: number;
  years: string; // Exact year / year-span string from CSV (e.g. "1994", "2008–2013", "2018–")
  showType?: ShowType; // TV shows only: "TV Series" | "TV Mini Series"
  imdbRating: number;
  votes: number;
  imdbId: string;
  directors: string[]; // Directors (movies) or Episode Directors (TV)
  writers: string[];
  stars: string[];
  creator: string; // Display summary of directors joined by ", "
  runtimeMins: number | null; // Film runtime or episode runtime (null if unlisted in CSV)
  certificate: string | null;
  countries: string[];
  languages: string[];
  releaseDate: string | null;
  metascore: number | null; // Movies only (null if unlisted)
  awardsWins: number | null; // Prestigious awards wins
  awardsNominations: number | null; // Prestigious awards nominations
  genres: string[];
  decade: number;
  synopsis: string;
}

export interface UserEntry {
  watched: boolean;
  watchlist: boolean;
  personalRating: number | null; // 1.0 to 10.0 in 0.1 steps
  watchedDate: string | null; // Retained as null for backwards-compatible cloud/backup schema
  rewatchCount: number; // Retained as 0 for backwards-compatible cloud/backup schema
  episodesWatched: number; // Retained as 0 for backwards-compatible cloud/backup schema
  notes: string;
  updatedAt: string; // ISO string
}

export interface TrackerState {
  version: number;
  entries: Record<string, UserEntry>;
}

export interface FilterOptions {
  query: string;
  status: StatusFilter;
  genre: string;
  decade: string;
  sort: SortOption;
}

export interface BucketStat {
  label: string;
  watched: number;
  total: number;
  percentage: number;
}

export interface ListSummary {
  total: number;
  watched: number;
  watchlist: number;
  unwatched: number;
  percentage: number;
  totalMinutesWatched: number; // Movies only; 0 for TV shows
  totalCatalogMinutes: number; // Movies only; 0 for TV shows
  remainingMinutes: number; // Movies only; 0 for TV shows
  ratedCount: number;
  personalRatingTenthsSum: number;
  imdbRatingTenthsSum: number;
  absDiffTenthsSum: number;
  agreedCount: number; // Rated titles within ±0.5 of IMDb
  personalAvgRating: number | null;
  imdbAvgOfRated: number | null;
  ratingDelta: number | null;
  meanAbsDiff: number | null;
  agreementRate: number | null;
}

export interface RatingDistributionRow {
  score: number; // 1..10 band
  label: string;
  rangeLabel: string;
  count: number;
  percentage: number;
}

export interface DivergenceItem {
  item: MediaItem;
  entry: UserEntry;
  personalRating: number;
  imdbRating: number;
  diffTenths: number;
  delta: number;
}

export interface FormatInsights {
  mediaType: MediaType;
  summary: ListSummary;
  decades: BucketStat[];
  genres: BucketStat[];
  ratingDistribution: RatingDistributionRow[];
  topFavorites: DivergenceItem[];
  highestOverImdb: DivergenceItem[];
  lowestUnderImdb: DivergenceItem[];
  highestUnwatched: MediaItem | null;
  topGapGenre: BucketStat | null;
  topGapDecade: BucketStat | null;
}

export interface InsightsSummary {
  movies: FormatInsights;
  shows: FormatInsights;
}

export interface PickNextCriteria {
  type: 'either' | 'movie' | 'tv';
  status: StatusFilter;
  sort: PickNextSortOption;
  genre: string;
  decade: string;
  maxRuntimeMins: number | null;
}

export interface CloudMutationResult {
  ok: boolean;
  partial?: boolean;
  activeCount?: number;
  message?: string;
}
