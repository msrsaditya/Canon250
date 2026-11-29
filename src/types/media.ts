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

export type ViewMode = 'table' | 'grid';

export interface MediaItem {
  id: string;
  type: MediaType;
  rank: number;
  title: string;
  year: number;
  endYear?: number;
  imdbRating: number;
  creator: string; // Director for movies, Creator/Network for TV
  runtimeMins: number; // Film runtime or average episode runtime
  episodes?: number; // TV shows only
  genres: string[];
  decade: number;
  synopsis: string;
}

export interface UserEntry {
  watched: boolean;
  watchlist: boolean;
  personalRating: number | null; // 1 to 10
  watchedDate: string | null; // YYYY-MM-DD
  rewatchCount: number;
  episodesWatched: number; // For TV shows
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
  totalMinutesWatched: number;
  ratedCount: number;
  personalAvgRating: number | null;
  imdbAvgOfRated: number | null;
  ratingDelta: number | null;
}

export interface InsightsSummary {
  movies: ListSummary;
  shows: ListSummary;
  combined: ListSummary;
  decades: BucketStat[];
  genres: BucketStat[];
  ratingDistribution: { score: number; count: number }[];
  topFavorites: Array<{ item: MediaItem; entry: UserEntry }>;
}

export interface PickNextCriteria {
  type: 'either' | 'movie' | 'tv';
  genre: string;
  decade: string;
  maxRuntimeMins: number | null;
}
