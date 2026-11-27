import { useState } from 'react';
import { BookOpen } from 'lucide-react';

interface EbookCoverProps {
  src?: string;
  title: string;
  className?: string;
}

export function EbookCover({ src, title, className = '' }: EbookCoverProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`w-full aspect-[2/3] bg-gradient-to-br from-[#EAF7FD] via-[#FFFFFF] to-[#D6E1E9] flex flex-col items-center justify-center p-5 text-center border-b border-[#D6E1E9] ${className}`}
      >
        <div className="w-12 h-12 rounded-xl bg-white border border-[#D6E1E9] flex items-center justify-center mb-3 shadow-xs">
          <BookOpen size={22} color="#25A7E0" />
        </div>
        <p className="text-sm font-semibold text-[#152635] line-clamp-3">
          {title}
        </p>
      </div>
    );
  }

  return (
    <div className={`w-full aspect-[2/3] bg-[#EAF7FD] overflow-hidden ${className}`}>
      <img
        src={src}
        alt={`Capa do e-book ${title}`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
      />
    </div>
  );
}
