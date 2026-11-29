import { IMAGE_URL_TABLE, type MediaImageUrls } from '../data/imageUrls';

const EMPTY_IMAGES: MediaImageUrls = {
  posterUrl: '',
  backdropUrl: '',
};

let cachedTable: ReadonlyMap<string, MediaImageUrls> | null = null;

/**
 * Returns the in-memory cached lookup map of imdb_id -> { posterUrl, backdropUrl }.
 * Populated once from the pre-fetched images.csv URL table (never queries IMDb per page).
 */
export function getImageUrlMap(): ReadonlyMap<string, MediaImageUrls> {
  if (!cachedTable) {
    cachedTable = new Map(Object.entries(IMAGE_URL_TABLE));
  }
  return cachedTable;
}

export function getMediaImages(imdbId: string): MediaImageUrls {
  return getImageUrlMap().get(imdbId) ?? EMPTY_IMAGES;
}

const IMDB_CDN_SUFFIX_REGEX = /\._V1_\.(jpe?g|png|webp)$/i;

/**
 * Rewrites full-resolution IMDb/Amazon CDN image URLs (`._V1_.jpg`) into
 * width-constrained variants (`._V1_UX{width}_.jpg`) to avoid downloading
 * multi-megabyte originals for small thumbnails. Non-matching URLs pass through unchanged.
 */
export function getResizedImdbImageUrl(url: string, maxWidth: number): string {
  if (!url) return '';
  const safeWidth = Math.max(60, Math.min(2000, Math.round(maxWidth)));
  if (!IMDB_CDN_SUFFIX_REGEX.test(url)) return url;
  return url.replace(IMDB_CDN_SUFFIX_REGEX, `._V1_UX${safeWidth}_.$1`);
}

/**
 * Parses an images.csv file (headers: imdb_id,poster_url,backdrop_url) into a lookup table.
 */
export function parseImagesCsv(csvText: string): Record<string, MediaImageUrls> {
  const lines = csvText.replace(/\r\n/g, '\n').split('\n').filter((l) => l.trim() !== '');
  if (lines.length === 0) return {};

  const result: Record<string, MediaImageUrls> = {};
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    const parts: string[] = [];
    let field = '';
    let inQuotes = false;
    for (let j = 0; j < line.length; j++) {
      const ch = line[j];
      if (inQuotes) {
        if (ch === '"') {
          if (line[j + 1] === '"') {
            field += '"';
            j += 1;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        parts.push(field);
        field = '';
      } else {
        field += ch;
      }
    }
    parts.push(field);

    const imdbId = (parts[0] ?? '').trim();
    if (!imdbId) continue;
    result[imdbId] = {
      posterUrl: (parts[1] ?? '').trim(),
      backdropUrl: (parts[2] ?? '').trim(),
    };
  }
  return result;
}
