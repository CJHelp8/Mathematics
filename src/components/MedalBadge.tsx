import React from 'react';
import {
  CheckCircle2,
  Flag,
  Flame,
  Lock,
  Shield,
  Sigma,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import type { MedalIconId, PlayerMedalDef } from '../types/game';
import { MEDAL_TIER_META } from '../lib/progression';

export function MedalGlyph({
  icon,
  className,
}: {
  icon: MedalIconId;
  className?: string;
}) {
  switch (icon) {
    case 'flag':
      return <Flag className={className} />;
    case 'check':
      return <CheckCircle2 className={className} />;
    case 'target':
      return <Target className={className} />;
    case 'zap':
      return <Zap className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'sigma':
      return <Sigma className={className} />;
    case 'trophy':
      return <Trophy className={className} />;
    case 'shield':
      return <Shield className={className} />;
  }
}

interface MedalMedallionProps {
  medal: PlayerMedalDef;
  unlocked?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

export const MedalMedallion: React.FC<MedalMedallionProps> = React.memo(
  ({ medal, unlocked = true, size = 'md' }) => {
    const meta = MEDAL_TIER_META[medal.tier];
    const dims =
      size === 'lg'
        ? 'w-12 h-12'
        : size === 'sm'
        ? 'w-9 h-9'
        : size === 'xs'
        ? 'w-6 h-6'
        : 'w-11 h-11';
    const iconDims =
      size === 'lg'
        ? 'w-5 h-5'
        : size === 'sm'
        ? 'w-4 h-4'
        : size === 'xs'
        ? 'w-3 h-3'
        : 'w-4.5 h-4.5';

    if (!unlocked) {
      return (
        <div
          className={`${dims} rounded-full border border-dashed border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/70 text-slate-400 dark:text-slate-500 flex items-center justify-center shrink-0`}
        >
          <Lock className="w-4 h-4" />
        </div>
      );
    }

    return (
      <div
        className={`${dims} relative rounded-full bg-gradient-to-br ${meta.rimClass} p-[2px] shadow-sm shrink-0`}
      >
        <div className="w-full h-full rounded-full bg-slate-950/15 dark:bg-slate-950/30 border border-white/30 flex items-center justify-center text-white">
          <MedalGlyph icon={medal.icon} className={iconDims} />
        </div>
      </div>
    );
  }
);
