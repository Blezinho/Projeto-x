import { Star } from 'lucide-react';
import { formatRating } from '../types';

interface StarRatingProps {
  rating: number;
  count?: number;
  size?: 'sm' | 'md';
  showEmptyLabel?: boolean;
  compact?: boolean;
}

export function StarRating({
  rating,
  count,
  size = 'sm',
  showEmptyLabel = false,
  compact = false,
}: StarRatingProps) {
  const iconSize = size === 'sm' ? 15 : 18;
  const rounded = Math.round(rating);

  if (count === 0 && showEmptyLabel) {
    return (
      <span className="text-sm text-[#526575] dark:text-[#94A3B8]">
        Sem avaliações ainda
      </span>
    );
  }

  if (compact) {
    const hasRatings = typeof count === 'number' && count > 0;
    return (
      <div
        className="inline-flex items-center gap-1 min-w-0"
        aria-label={
          hasRatings
            ? `Avaliação ${formatRating(rating)} de 5`
            : 'Sem avaliações ainda'
        }
      >
        <Star
          size={13}
          strokeWidth={1.75}
          color={hasRatings ? '#F29A0A' : '#798B99'}
          fill={hasRatings ? '#F29A0A' : 'transparent'}
          className="shrink-0"
        />
        <span className="text-xs font-semibold text-[#152635] dark:text-[#F1F5F9] tabular-nums whitespace-nowrap">
          {hasRatings ? formatRating(rating) : 'Novo'}
        </span>
        {hasRatings && (
          <span className="text-[11px] text-[#526575] dark:text-[#94A3B8] tabular-nums whitespace-nowrap">
            ({count})
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-1.5" aria-label={`Avaliação ${formatRating(rating)} de 5`}>
      <div className="inline-flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((star) => {
          const filled = star <= rounded;
          return (
            <Star
              key={star}
              size={iconSize}
              strokeWidth={1.75}
              color={filled ? '#F29A0A' : '#798B99'}
              fill={filled ? '#F29A0A' : 'transparent'}
              className="shrink-0"
            />
          );
        })}
      </div>
      <span className="text-sm font-semibold text-[#152635] dark:text-[#F1F5F9] tabular-nums whitespace-nowrap">
        {formatRating(rating)} de 5
      </span>
      {typeof count === 'number' && count > 0 && (
        <span className="text-sm text-[#526575] dark:text-[#94A3B8] tabular-nums whitespace-nowrap">
          ({count})
        </span>
      )}
    </div>
  );
}
