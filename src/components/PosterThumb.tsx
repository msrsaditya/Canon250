import type { MediaItem } from '../types/media';
import { formatRank } from '../utils/trackerLogic';

interface PosterThumbProps {
  item: MediaItem;
  size?: 'sm' | 'md' | 'lg';
}

// Curated Criterion-archive tonal palettes keyed by primary genre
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

export function PosterThumb({ item, size = 'sm' }: PosterThumbProps) {
  const primaryGenre = item.genres[0] ?? 'Drama';
  const palette = GENRE_PALETTES[primaryGenre] ?? GENRE_PALETTES.Drama;
  const monogram = getMonogram(item.title);

  if (size === 'sm') {
    return (
      <div
        aria-hidden="true"
        className={`relative w-10 h-14 rounded-[4px] bg-gradient-to-br ${palette.bg} border border-[#2A2E39] flex flex-col justify-between p-1.5 shrink-0 overflow-hidden select-none`}
      >
        <span
          className="font-mono text-[8px] leading-none tracking-tight opacity-85 tabular-nums"
          style={{ color: palette.accent }}
        >
          {String(item.rank).padStart(3, '0')}
        </span>
        <span className="font-serif text-xs font-semibold leading-none text-[#F3F2EE]/90 tracking-tight">
          {monogram}
        </span>
        <span className="block h-[1px] w-full opacity-50" style={{ backgroundColor: palette.accent }} />
      </div>
    );
  }

  if (size === 'md') {
    return (
      <div
        aria-hidden="true"
        className={`relative w-full aspect-[5/4] rounded-md bg-gradient-to-br ${palette.bg} border border-[#262A34] flex flex-col justify-between p-4 overflow-hidden select-none`}
      >
        {/* Subtle radial atmospheric studio highlight */}
        <div
          className="absolute -top-10 -right-10 w-36 h-36 rounded-full blur-2xl opacity-15 pointer-events-none"
          style={{ backgroundColor: palette.accent }}
        />

        {/* Subtle archival frame line */}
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
            {item.year}
          </span>
        </div>

        <div className="relative my-auto py-1">
          <p className="text-[11px] text-[#9A9CA6] mb-1 truncate">
            {primaryGenre}
          </p>
          <p className="font-serif text-lg leading-snug font-medium text-[#F3F2EE] line-clamp-2">
            {item.title}
          </p>
        </div>

        <div className="relative flex items-center justify-between pt-2 border-t border-white/10">
          <span className="text-[11px] text-[#A4A7B3] truncate pr-2">
            {item.creator.split('·')[0].trim()}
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

  return (
    <div
      aria-hidden="true"
      className={`relative w-24 h-36 rounded-md bg-gradient-to-br ${palette.bg} border border-[#2C303D] flex flex-col justify-between p-3 shrink-0 overflow-hidden select-none`}
    >
      <div className="flex items-center justify-between">
        <span
          className="font-mono text-[10px] font-medium tabular-nums"
          style={{ color: palette.accent }}
        >
          {formatRank(item.rank)}
        </span>
      </div>
      <div className="font-serif text-2xl font-semibold text-[#F3F2EE]/90 tracking-tight">
        {monogram}
      </div>
      <div className="font-mono text-[10px] text-[#9A9CA6] tabular-nums">
        {item.year}
      </div>
    </div>
  );
}
