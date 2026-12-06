import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Settings } from 'lucide-react';
import type { ActivePage, RankInfo, UserProfile } from '../types/game';
import { getRankFromElo } from '../lib/progression';

interface TopBarProps {
  profile: UserProfile;
  activePage: ActivePage;
  onNavigate: (page: ActivePage) => void;
  isMatchActive: boolean;
  friendsBadgeCount?: number;
}

const NAV_ITEMS: { id: ActivePage; label: string }[] = [
  { id: 'home', label: 'Jogar' },
  { id: 'learn', label: 'Aprender' },
  { id: 'ranks', label: 'Ranks' },
  { id: 'friends', label: 'Amigos' },
  { id: 'profile', label: 'Perfil' },
];

const DIVISION_ORDER: Record<string, number> = {
  III: 0,
  II: 1,
  I: 2,
};

function getRankOrdinal(rank: RankInfo): number {
  return rank.tierIndex * 3 + (DIVISION_ORDER[rank.division] ?? 2);
}

interface ConfettiParticleSpec {
  id: number;
  midX: number;
  endX: number;
  peakY: number;
  endY: number;
  midRotate: number;
  endRotate: number;
  delay: number;
  duration: number;
  shape: 'ribbon' | 'square' | 'diamond';
  color: string | 'rank';
}

const CONFETTI_COLORS: (string | 'rank')[] = [
  'rank',
  '#F59E0B',
  '#38BDF8',
  'rank',
  '#10B981',
  '#F43F5E',
  '#A855F7',
  '#FACC15',
];

// Deterministic confetti trajectories biased slightly inward from the right edge so all particles stay visible on mobile and desktop
const CONFETTI_PARTICLES: ConfettiParticleSpec[] = Array.from({ length: 26 }, (_, i) => {
  const t = i / 25;
  const xBase = -108 + t * 140 + ((i % 3) - 1) * 9;
  const peakY = -12 - (i % 5) * 6;
  const endY = 66 + (i % 6) * 14;
  const spinDir = i % 2 === 0 ? 1 : -1;
  const shapes: ('ribbon' | 'square' | 'diamond')[] = ['ribbon', 'square', 'diamond'];

  return {
    id: i,
    midX: Math.round(xBase * 0.62),
    endX: Math.round(xBase),
    peakY,
    endY,
    midRotate: spinDir * (120 + (i % 4) * 55),
    endRotate: spinDir * (280 + (i % 5) * 85),
    delay: (i % 5) * 0.028,
    duration: 1.05 + (i % 4) * 0.14,
    shape: shapes[i % shapes.length],
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
  };
});

export const TopBar: React.FC<TopBarProps> = React.memo(({
  profile,
  activePage,
  onNavigate,
  isMatchActive,
  friendsBadgeCount = 0,
}) => {
  const shouldReduceMotion = useReducedMotion();

  const rank = useMemo(() => getRankFromElo(profile.elo), [profile.elo]);

  const prevRankRef = useRef<{ uid: string; ordinal: number }>({
    uid: profile.uid,
    ordinal: getRankOrdinal(rank),
  });
  const [confettiBurst, setConfettiBurst] = useState<{
    key: number;
    accentColor: string;
  } | null>(null);

  // Monitor live Elo changes to detect promotions to a higher division or tier
  useEffect(() => {
    const nextOrdinal = getRankOrdinal(rank);
    if (prevRankRef.current.uid !== profile.uid) {
      prevRankRef.current = { uid: profile.uid, ordinal: nextOrdinal };
      setConfettiBurst(null);
      return;
    }

    if (nextOrdinal > prevRankRef.current.ordinal) {
      prevRankRef.current = { uid: profile.uid, ordinal: nextOrdinal };
      setConfettiBurst({
        key: Date.now(),
        accentColor: rank.accentColor,
      });
    } else if (nextOrdinal !== prevRankRef.current.ordinal) {
      prevRankRef.current = { uid: profile.uid, ordinal: nextOrdinal };
    }
  }, [profile.uid, profile.elo, rank]);

  useEffect(() => {
    if (!confettiBurst) return;
    const timer = window.setTimeout(() => {
      setConfettiBurst(null);
    }, 1700);
    return () => window.clearTimeout(timer);
  }, [confettiBurst]);

  return (
    <header className="sticky top-0 z-30 w-full border-b border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md">
      <div className="max-w-6xl mx-auto px-3 md:px-6 flex flex-wrap md:flex-nowrap items-center justify-between md:h-16 md:gap-5 lg:gap-6">
        {/* Zone 1: Brand icon + wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          disabled={isMatchActive}
          className="order-1 py-2 md:py-1 flex items-center gap-2 text-base sm:text-lg md:text-xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-md"
        >
          <img
            src="/assets/aistudio/file_000000009194820ebfecf5aa31ce0c44_f2f94ca7.png"
            alt="Axioma"
            referrerPolicy="no-referrer"
            className="w-7 h-7 md:w-8 md:h-8 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0 bg-slate-950"
          />
          <span>Axioma</span>
        </button>

        {/* Zone 2: Clean single-line navigation links (own full-width row on mobile, centered row on md+) */}
        <nav
          aria-label="Navegação principal"
          className="order-3 md:order-2 w-full md:w-auto border-t border-slate-200/70 dark:border-slate-800/80 md:border-t-0 grid grid-cols-5 md:flex items-center md:gap-5 lg:gap-7 min-w-0"
        >
          {NAV_ITEMS.map((item) => {
            const active = activePage === item.id;
            const showFriendsBadge = item.id === 'friends' && friendsBadgeCount > 0;
            return (
              <motion.button
                key={item.id}
                type="button"
                whileTap={isMatchActive ? undefined : { scale: 0.96 }}
                onClick={() => onNavigate(item.id)}
                disabled={isMatchActive}
                className={`relative h-10 md:h-16 px-1 md:px-0.5 text-[11px] min-[390px]:text-xs md:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded md:rounded-none inline-flex items-center justify-center gap-1 ${
                  active
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <span>{item.label}</span>
                {showFriendsBadge && (
                  <span
                    aria-label={`${friendsBadgeCount} notificações de amigos`}
                    className="inline-flex items-center justify-center min-w-[14px] h-3.5 md:min-w-[16px] md:h-4 px-1 rounded-full bg-emerald-600 text-white text-[9px] md:text-[10px] font-mono font-bold leading-none"
                  >
                    {friendsBadgeCount > 9 ? '9+' : friendsBadgeCount}
                  </span>
                )}
                {active && (
                  <motion.span
                    layoutId="topbar-active-indicator"
                    transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                    className="absolute left-2 right-2 md:left-0 md:right-0 bottom-0 h-0.5 bg-blue-600 dark:bg-blue-400 rounded-full"
                  />
                )}
              </motion.button>
            );
          })}
        </nav>

        {/* Zone 3: Rank-up confetti anchor + Settings icon */}
        <div className="relative order-2 md:order-3 py-1.5 md:py-0 flex items-center shrink-0 overflow-visible">
          <AnimatePresence>
            {confettiBurst && !shouldReduceMotion && (
              <motion.div
                key={confettiBurst.key}
                aria-hidden="true"
                initial={{ opacity: 1 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="pointer-events-none absolute left-1/2 top-1/2 z-50 overflow-visible"
              >
                {/* Subtle accent ring burst */}
                <motion.span
                  initial={{ scale: 0.6, opacity: 0.8 }}
                  animate={{ scale: 1.75, opacity: 0 }}
                  transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute -left-5 -top-5 w-10 h-10 rounded-full border-2"
                  style={{ borderColor: confettiBurst.accentColor }}
                />

                {/* Virtual confetti particles */}
                {CONFETTI_PARTICLES.map((particle) => {
                  const color =
                    particle.color === 'rank'
                      ? confettiBurst.accentColor
                      : particle.color;
                  const sizeClass =
                    particle.shape === 'ribbon'
                      ? 'w-2 h-1 rounded-[1px]'
                      : particle.shape === 'diamond'
                      ? 'w-1.5 h-1.5 rounded-[1px]'
                      : 'w-1.5 h-1.5 rounded-xs';

                  return (
                    <motion.span
                      key={particle.id}
                      initial={{
                        x: 0,
                        y: 0,
                        scale: 0,
                        rotate: particle.shape === 'diamond' ? 45 : 0,
                        opacity: 0,
                      }}
                      animate={{
                        x: [0, particle.midX, Math.round(particle.endX * 0.92), particle.endX],
                        y: [0, particle.peakY, Math.round(particle.endY * 0.65), particle.endY],
                        scale: [0, 1.15, 1, 0.75],
                        rotate: [
                          particle.shape === 'diamond' ? 45 : 0,
                          Math.round(particle.midRotate * 0.65),
                          particle.midRotate,
                          particle.endRotate,
                        ],
                        opacity: [0, 1, 1, 0],
                      }}
                      transition={{
                        duration: particle.duration,
                        delay: particle.delay,
                        times: [0, 0.22, 0.68, 1],
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      className={`absolute left-0 top-0 ${sizeClass}`}
                      style={{ backgroundColor: color }}
                    />
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>

          <motion.button
            type="button"
            whileTap={isMatchActive ? undefined : { scale: 0.94 }}
            onClick={() => onNavigate('settings')}
            disabled={isMatchActive}
            aria-label="Configurações"
            title="Configurações"
            className={`w-8 h-8 md:w-10 md:h-10 flex items-center justify-center rounded-xl border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              activePage === 'settings'
                ? 'border-blue-600/40 bg-blue-600/10 text-blue-600 dark:text-blue-400'
                : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-900'
            }`}
          >
            <Settings className="w-4 h-4" />
          </motion.button>
        </div>
      </div>
    </header>
  );
});
