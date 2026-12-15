import React, { useEffect, useState } from 'react';
import { Coffee, Cookie, CupSoda, Flame, Package, UtensilsCrossed } from 'lucide-react';

interface Props {
  src?: string;
  alt: string;
  categoryName?: string;
  className?: string;
}

export const ProductArtwork: React.FC<Props> = ({
  src,
  alt,
  categoryName = '',
  className = 'w-full h-full',
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${className} object-cover`}
      />
    );
  }

  const lower = categoryName.toLowerCase();
  let Icon = UtensilsCrossed;
  let bgClass = 'from-orange-50 to-amber-50 text-[#EE4D2D]';
  if (lower.includes('coffee') && !lower.includes('non')) {
    Icon = Coffee;
    bgClass = 'from-amber-50 to-orange-100 text-[#EE4D2D]';
  } else if (lower.includes('non') || lower.includes('tea') || lower.includes('minum')) {
    Icon = CupSoda;
    bgClass = 'from-emerald-50 to-teal-50 text-emerald-600';
  } else if (lower.includes('usus') || lower.includes('pedas')) {
    Icon = Flame;
    bgClass = 'from-red-50 to-orange-100 text-[#EE4D2D]';
  } else if (lower.includes('dessert') || lower.includes('snack') || lower.includes('jajan') || lower.includes('gen z')) {
    Icon = Cookie;
    bgClass = 'from-rose-50 to-orange-50 text-[#FF7337]';
  } else if (lower.includes('paket') || lower.includes('bundl')) {
    Icon = Package;
    bgClass = 'from-orange-50 to-red-50 text-[#EE4D2D]';
  }

  return (
    <div
      className={`${className} bg-gradient-to-br ${bgClass} flex flex-col items-center justify-center p-3 select-none`}
      aria-label={alt}
    >
      <Icon className="w-8 h-8 opacity-85" />
      <span className="mt-1.5 text-[11px] font-semibold text-neutral-600 text-center line-clamp-1 px-1">
        {categoryName || 'Menu F&B'}
      </span>
    </div>
  );
};
