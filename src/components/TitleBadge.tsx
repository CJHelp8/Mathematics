import React from 'react';
import { Crown, Gem, Sparkles, Star } from 'lucide-react';
import type { PlayerTitleDef, TitleRarity } from '../types/game';
import { TITLE_RARITY_META } from '../lib/progression';

interface TitleBadgeProps {
  title: PlayerTitleDef;
  size?: 'xs' | 'sm';
  showRarityLabel?: boolean;
}

function RarityGlyph({ rarity, className }: { rarity: TitleRarity; className?: string }) {
  switch (rarity) {
    case 'mitico':
      return <Crown className={className} />;
    case 'lendario':
      return <Sparkles className={className} />;
    case 'epico':
      return <Gem className={className} />;
    case 'raro':
      return <Star className={className} />;
    case 'comum':
      return <span className={`inline-block rounded-full bg-current ${className}`} />;
  }
}

export const TitleBadge: React.FC<TitleBadgeProps> = React.memo(
  ({ title, size = 'xs', showRarityLabel = false }) => {
    const meta = TITLE_RARITY_META[title.rarity];
    const isSmall = size === 'sm';

    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-lg border font-semibold whitespace-nowrap shrink-0 ${meta.borderClass} ${meta.bgClass} ${meta.textClass} ${
          isSmall ? 'px-2.5 py-1 text-xs' : 'px-2 py-0.5 text-[11px]'
        }`}
        title={showRarityLabel ? `${title.label} · Raridade ${meta.label}` : title.label}
      >
        <RarityGlyph
          rarity={title.rarity}
          className={
            title.rarity === 'comum'
              ? isSmall
                ? 'w-1.5 h-1.5 shrink-0'
                : 'w-1.5 h-1.5 shrink-0'
              : isSmall
              ? 'w-3.5 h-3.5 shrink-0'
              : 'w-3 h-3 shrink-0'
          }
        />
        <span>{title.label}</span>
        {showRarityLabel && (
          <span className="opacity-70 font-mono text-[10px] uppercase tracking-wide">
            · {meta.label}
          </span>
        )}
      </span>
    );
  }
);
