import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import type { MediaItem } from '../types/media';
import { formatRank, formatYearSpan } from '../utils/trackerLogic';
import { getMediaImages, getResizedImdbImageUrl } from '../utils/imageTable';

interface PosterThumbProps {
  item: MediaItem;
  size?: 'sm' | 'md' | 'lg' | 'spotlight';
  watched?: boolean;
}

const POSTER_WIDTH_BY_SIZE: Record<NonNullable<PosterThumbProps['size']>, number> = {
  sm: 160,
  md: 420,
  lg: 260,
  spotlight: 260,
};

// Curated fallback palettes used only if an external poster URL fails to load
const GENRE_PALETTES: Record<string, { bg: string; accent: string; line: string }> = {
  Drama: { bg: 'from-[#221D1A] via-[#171514] to-[#0F0F12]', accent: '#D6A962', line: '#3A312A' },
  Crime: { bg: 'from-[#23191B] via-[#161316] to-[#0E0E12]', accent: '#D98C6C', line: '#3C2A2D' },
  Action: { bg: 'from-[#1A2029] via-[#13171F] to-[#0E1015]', accent: '#7CA4CE', line: '#2C3747' },
  'Sci-Fi': { bg: 'from-[#162226] via-[#12191D] to-[#0D1114]', accent: '#6DB6B0', line: '#263B42' },
  Animation: { bg: 'from-[#231E29] via-[#17151D] to-[#100F14]', accent: '#C69CD9', line: '#393044' },
  Comedy: { bg: 'from-[#252117] via-[#191712] to-[#100F0D]', accent: '#E5BD67', line: '#3E3724' },
  Documentary: { bg: 'from-[#17231D] via-[#121A16] to-[#0D110F]', accent: '#76B593', line: '#263A30' },
  Adventure: { bg: 'from-[#231F18] via-[#171612] to-[#0F0F0E]', accent: '#D4A56A', line: '#3B3427' },
  Horror: { bg: 'from-[#241616] via-[#161112] to-[#0E0C0D]', accent: '#C97A7A', line: '#3E2526' },
  Mystery: { bg: 'from-[#1B1D26] via-[#14151C] to-[#0E0F14]', accent: '#99A5CC', line: '#2E3242' },
  Biography: { bg: 'from-[#221E1A] via-[#171513] to-[#0F0F10]', accent: '#C9AE82', line: '#39332B' },
  Western: { bg: 'from-[#281E17] via-[#1A1511] to-[#100E0C]', accent: '#D99B66', line: '#423124' },
};

function getMonogram(title: string): string {
  const cleaned = title.replace(/^(The|A|An)\s+/i, '').trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] ?? ''}${words[1][0] ?? ''}`.toUpperCase();
}

export function PosterThumb({ item, size = 'sm', watched = false }: PosterThumbProps) {
  const { posterUrl: rawPosterUrl } = getMediaImages(item.imdbId);
  const resizedPosterUrl = getResizedImdbImageUrl(
    rawPosterUrl,
    POSTER_WIDTH_BY_SIZE[size],
  );
  const [fallbackStage, setFallbackStage] = useState<'resized' | 'raw' | 'none'>('resized');

  useEffect(() => {
    setFallbackStage('resized');
  }, [item.imdbId, rawPosterUrl, size]);

  const posterUrl =
    fallbackStage === 'resized'
      ? resizedPosterUrl
      : fallbackStage === 'raw'
        ? rawPosterUrl
        : '';

  const handleImageError = () => {
    if (fallbackStage === 'resized' && resizedPosterUrl !== rawPosterUrl) {
      setFallbackStage('raw');
    } else {
      setFallbackStage('none');
    }
  };

  const primaryGenre = item.genres[0] ?? 'Drama';
  const palette = GENRE_PALETTES[primaryGenre] ?? GENRE_PALETTES.Drama;
  const monogram = getMonogram(item.title);
  const hasPoster = Boolean(posterUrl) && fallbackStage !== 'none';

  if (size === 'sm') {
    if (hasPoster) {
      return (
        <div className="relative w-11 h-16 sm:w-10 sm:h-14 rounded-[4px] bg-[#14161B] border border-[#262A35] shrink-0 overflow-hidden">
          <img
            src={posterUrl}
            alt={`${item.title} poster`}
            referrerPolicy="no-referrer"
            loading="lazy"
            decoding="async"
            onError={handleImageError}
            className="w-full h-full object-cover object-top"
          />
        </div>
      );
    }

    return (
      <div
        aria-hidden="true"
        className={`relative w-11 h-16 sm:w-10 sm:h-14 rounded-[4px] bg-gradient-to-br ${palette.bg} border border-[#262A35] flex flex-col justify-between p-1.5 shrink-0 overflow-hidden select-none`}
      >
        <span
          className="font-mono text-[9px] leading-none tracking-tight opacity-85 tabular-nums"
          style={{ color: palette.accent }}
        >
          {formatRank(item.rank)}
        </span>
        <span className="font-serif text-xs font-semibold leading-none text-[#F3F2EE]/90 tracking-tight">
          {monogram}
        </span>
        <span className="block h-[1px] w-full opacity-50" style={{ backgroundColor: palette.accent }} />
      </div>
    );
  }

  if (size === 'md') {
    if (hasPoster) {
      return (
        <div
          className={`relative w-full aspect-[2/3] rounded-md bg-[#111318] border overflow-hidden transition-colors ${
            watched
              ? 'border-[#2B593D] ring-1 ring-[#2B593D]/40'
              : 'border-[#232631] group-hover:border-[#3A3F50]'
          }`}
        >
          <img
            src={posterUrl}
            alt={`${item.title} poster`}
            referrerPolicy="no-referrer"
            loading="lazy"
            decoding="async"
            onError={handleImageError}
            className="w-full h-full object-cover object-top transition-transform duration-200 ease-out group-hover:scale-[1.025]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-[#0D0E11]/80 via-[#0D0E11]/30 to-transparent pointer-events-none"
          />
          <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-[#0D0E11]/85 border border-[#2A2E39]/90 font-mono text-[11px] font-semibold text-[#F5C518] tabular-nums">
            {formatRank(item.rank)}
          </span>
          {watched && (
            <span
              aria-label="Watched"
              className="absolute top-2 right-2 w-6 h-6 rounded-full bg-[#172E20]/95 border border-[#2F6143] text-[#86EFAC] flex items-center justify-center"
            >
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
          )}
        </div>
      );
    }

    return (
      <div
        aria-hidden="true"
        className={`relative w-full aspect-[2/3] rounded-md bg-gradient-to-br ${palette.bg} border border-[#262A34] flex flex-col justify-between p-4 overflow-hidden select-none`}
      >
        <div
          className="absolute -top-10 -right-10 w-36 h-36 rounded-full blur-2xl opacity-15 pointer-events-none"
          style={{ backgroundColor: palette.accent }}
        />
        <div
          className="absolute inset-2 border pointer-events-none opacity-45"
          style={{ borderColor: palette.line }}
        />
        <div className="relative flex items-center justify-between">
          <span
            className="font-mono text-xs font-semibold tracking-tight tabular-nums"
            style={{ color: palette.accent }}
          >
            {formatRank(item.rank)}
          </span>
          <span className="font-mono text-[11px] text-[#A4A7B3] tabular-nums">
            {formatYearSpan(item)}
          </span>
        </div>
        <div className="relative my-auto py-1">
          <p className="text-[11px] text-[#9A9CA6] mb-1 truncate">
            {item.showType ? `${item.showType} · ${primaryGenre}` : primaryGenre}
          </p>
          <p className="font-serif text-lg leading-snug font-medium text-[#F3F2EE] line-clamp-2">
            {item.title}
          </p>
        </div>
        <div className="relative flex items-center justify-between pt-2 border-t border-white/10">
          <span className="text-[11px] text-[#A4A7B3] truncate pr-2">
            {item.directors[0] ?? item.creator}
          </span>
          <span
            className="font-mono text-xs font-semibold tabular-nums shrink-0"
            style={{ color: palette.accent }}
          >
            {item.imdbRating.toFixed(1)}
          </span>
        </div>
      </div>
    );
  }

  const sizeClass =
    size === 'spotlight'
      ? 'w-16 h-24 sm:w-24 sm:h-36'
      : 'w-20 h-[120px] sm:w-24 sm:h-36';

  if (hasPoster) {
    return (
      <div
        className={`relative ${sizeClass} rounded-md bg-[#111318] border border-[#2C303D] shrink-0 overflow-hidden shadow-lg`}
      >
        <img
          src={posterUrl}
          alt={`${item.title} poster`}
          referrerPolicy="no-referrer"
          loading="eager"
          decoding="async"
          onError={handleImageError}
          className="w-full h-full object-cover object-top"
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`relative ${sizeClass} rounded-md bg-gradient-to-br ${palette.bg} border border-[#2C303D] flex flex-col justify-between p-2.5 sm:p-3 shrink-0 overflow-hidden select-none`}
    >
      <div className="flex items-center justify-between">
        <span
          className="font-mono text-[10px] font-medium tabular-nums"
          style={{ color: palette.accent }}
        >
          {formatRank(item.rank)}
        </span>
      </div>
      <div className="font-serif text-xl sm:text-2xl font-semibold text-[#F3F2EE]/90 tracking-tight">
        {monogram}
      </div>
      <div className="font-mono text-[10px] text-[#9A9CA6] tabular-nums">
        {formatYearSpan(item)}
      </div>
    </div>
  );
}
