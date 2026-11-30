import { useState } from 'react';
import { BookOpen } from 'lucide-react';

interface EbookCoverProps {
  src?: string;
  title: string;
  className?: string;
  loading?: 'lazy' | 'eager';
}

export function EbookCover({
  src,
  title,
  className = '',
  loading = 'lazy',
}: EbookCoverProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`w-full aspect-[2/3] bg-gradient-to-br from-[#EAF7FD] via-[#FFFFFF] to-[#D6E1E9] dark:from-[#12202D] dark:via-[#16222E] dark:to-[#1E2E3E] flex flex-col items-center justify-center p-4 text-center border-b border-[#D6E1E9] dark:border-[#243444] ${className}`}
      >
        <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#0D1720] border border-[#D6E1E9] dark:border-[#243444] flex items-center justify-center mb-2.5 shadow-xs">
          <BookOpen size={20} color="#25A7E0" />
        </div>
        <p className="text-xs sm:text-sm font-semibold text-[#152635] dark:text-[#F1F5F9] line-clamp-3 leading-snug">
          {title}
        </p>
      </div>
    );
  }

  return (
    <div className={`w-full aspect-[2/3] bg-[#EAF7FD] dark:bg-[#1C2C3B] overflow-hidden ${className}`}>
      <img
        src={src}
        alt={`Capa do e-book ${title}`}
        loading={loading}
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
      />
    </div>
  );
}
