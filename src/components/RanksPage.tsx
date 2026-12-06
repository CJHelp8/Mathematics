import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, Lock, Sparkles } from 'lucide-react';
import type { UserProfile } from '../types/game';
import {
  ALL_RANK_TIERS,
  getPlayerProgressSnapshot,
  getTierDivisions,
  MAX_ELO,
} from '../lib/progression';
import { RANK_STYLE_MAP, RankBadge, RankEmblem } from './RankBadge';

interface RanksPageProps {
  profile: UserProfile;
}

type TierFilter = 'all' | 'unlocked' | 'upcoming';

export const RanksPage: React.FC<RanksPageProps> = ({ profile }) => {
  const [filter, setFilter] = useState<TierFilter>('all');

  const snapshot = useMemo(() => getPlayerProgressSnapshot(profile), [profile]);
  const { elo, rank, nextRankTier: nextTier } = snapshot;

  const overallProgressPct = Math.min(100, Math.max(0, Math.round((elo / MAX_ELO) * 100)));

  const tierEntries = useMemo(
    () =>
      ALL_RANK_TIERS.map((tier, index) => {
        const isCurrent = index === rank.tierIndex;
        const isPassed = index < rank.tierIndex;
        const isUpcoming = index > rank.tierIndex;

        let pct = 0;
        if (isPassed) {
          pct = 100;
        } else if (isCurrent) {
          const span = Math.max(1, tier.maxElo - tier.minElo);
          pct =
            elo >= tier.maxElo
              ? 100
              : Math.min(100, Math.max(4, Math.round(((elo - tier.minElo) / span) * 100)));
        }

        return {
          tier,
          index,
          isCurrent,
          isPassed,
          isUpcoming,
          pct,
          divisions: getTierDivisions(tier),
          palette: RANK_STYLE_MAP[tier.name] || RANK_STYLE_MAP.Bronze,
        };
      }),
    [elo, rank.tierIndex]
  );

  const filteredTiers = useMemo(() => {
    if (filter === 'unlocked') {
      return tierEntries.filter((entry) => entry.isPassed || entry.isCurrent);
    }
    if (filter === 'upcoming') {
      return tierEntries.filter((entry) => entry.isUpcoming);
    }
    return tierEntries;
  }, [filter, tierEntries]);

  const unlockedTiersCount = rank.tierIndex + 1;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 sm:py-6 space-y-5">
      {/* Page Header */}
      <div>
        <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50">
          Sistema de Patentes
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          Escala competitiva de 0 a {MAX_ELO.toLocaleString('pt-BR')} Elo dividida em{' '}
          {ALL_RANK_TIERS.length} patentes progressivas.
        </p>
      </div>

      {/* Player Ladder Overview Card */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Sua posição atual</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {unlockedTiersCount} de {ALL_RANK_TIERS.length} patentes liberadas
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <RankBadge rank={rank} size="sm" />
              <span className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-slate-50">
                {elo.toLocaleString('pt-BR')} Elo
              </span>
            </div>
          </div>

          <div className="md:text-right space-y-1">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {nextTier
                ? `Próxima patente: ${nextTier.name}`
                : 'Patente máxima Infinito alcançada'}
            </p>
            <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {nextTier
                ? `Faltam ${(nextTier.minElo - elo).toLocaleString('pt-BR')} Elo para ${nextTier.minElo.toLocaleString('pt-BR')} Elo`
                : `Teto competitivo: ${MAX_ELO.toLocaleString('pt-BR')} Elo`}
            </p>
          </div>
        </div>

        {/* Full 0 -> 5.000 Elo Ladder Bar */}
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            <span>Jornada Geral (0 — {MAX_ELO.toLocaleString('pt-BR')} Elo)</span>
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {overallProgressPct}%
            </span>
          </div>

          <div
            aria-label="Progresso total na escala de 0 a 5000 Elo"
            className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
          >
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: Math.max(0.01, overallProgressPct / 100) }}
              transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
              className="h-full w-full rounded-full"
              style={{
                transformOrigin: 'left',
                backgroundColor: rank.accentColor,
              }}
            />
          </div>
        </div>
      </section>

      {/* Filter Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
          Todas as Patentes
        </h2>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 self-start sm:self-auto">
          {(
            [
              { id: 'all', label: `Todas (${ALL_RANK_TIERS.length})` },
              { id: 'unlocked', label: `Alcançadas (${unlockedTiersCount})` },
              {
                id: 'upcoming',
                label: `Próximas (${ALL_RANK_TIERS.length - unlockedTiersCount})`,
              },
            ] as { id: TierFilter; label: string }[]
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`relative px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'text-slate-900 dark:text-slate-50'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="ranks-filter-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-0 rounded-lg bg-white dark:bg-slate-800 shadow-sm"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Organized 9-Tier Rank Grid */}
      {filteredTiers.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
            Você já alcançou a patente máxima do Axioma.
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Continue competindo para manter ou alcançar o teto de {MAX_ELO.toLocaleString('pt-BR')} Elo.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredTiers.map(
            ({ tier, index, isCurrent, isPassed, pct, divisions, palette }, loopIdx) => {
              const missingElo = Math.max(0, tier.minElo - elo);
              const stepNumber = String(index + 1).padStart(2, '0');

              return (
                <motion.article
                  key={tier.name}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: loopIdx * 0.03 }}
                  whileHover={{ y: -2 }}
                  className={`rounded-2xl border p-4 sm:p-5 flex flex-col justify-between gap-4 transition-colors ${
                    isCurrent
                      ? 'bg-white dark:bg-slate-900 ring-2'
                      : isPassed
                      ? 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                      : 'border-slate-200/90 dark:border-slate-800/80 bg-white/80 dark:bg-slate-900/75'
                  }`}
                  style={
                    isCurrent
                      ? {
                          borderColor: tier.accentColor,
                          boxShadow: `0 0 0 1px ${tier.accentColor}33`,
                        }
                      : undefined
                  }
                >
                  <div className="space-y-3">
                    {/* Top row: emblem + tier number/name + status */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${palette.container}`}
                        >
                          <RankEmblem
                            name={tier.name}
                            className={`w-5 h-5 ${palette.iconClass}`}
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                            {stepNumber}. {tier.minElo.toLocaleString('pt-BR')} –{' '}
                            {tier.maxElo.toLocaleString('pt-BR')} Elo
                          </p>
                          <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-50 truncate">
                            {tier.name}
                          </h3>
                        </div>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                          isCurrent
                            ? 'text-blue-600 dark:text-blue-400'
                            : isPassed
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {isCurrent ? (
                          <>
                            <Sparkles className="w-3.5 h-3.5 shrink-0" />
                            <span>Atual</span>
                          </>
                        ) : isPassed ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Conquistada</span>
                          </>
                        ) : (
                          <>
                            <Lock className="w-3 h-3 shrink-0" />
                            <span className="font-mono tabular-nums">
                              +{missingElo.toLocaleString('pt-BR')}
                            </span>
                          </>
                        )}
                      </span>
                    </div>

                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      {tier.summary}
                    </p>

                    {/* Tier progress bar */}
                    <div className="space-y-1">
                      <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <motion.div
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: pct / 100 }}
                          transition={{ duration: 0.45, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
                          className="h-full w-full rounded-full"
                          style={{
                            transformOrigin: 'left',
                            backgroundColor: tier.accentColor,
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Divisions breakdown (hairline separated, no nested cards) */}
                  <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800">
                    {divisions.length > 0 ? (
                      <div className="grid grid-cols-3 gap-2 text-center">
                        {divisions.map((div) => {
                          const isCurrentDiv = isCurrent && rank.division === div.division;
                          return (
                            <div
                              key={div.division}
                              className={`py-1 px-1.5 rounded-lg ${
                                isCurrentDiv
                                  ? 'bg-slate-100 dark:bg-slate-800/90 text-slate-900 dark:text-slate-50 font-bold'
                                  : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              <p className="text-[11px] font-semibold">
                                Div. {div.division}
                              </p>
                              <p className="text-[10px] font-mono tabular-nums">
                                {div.minElo.toLocaleString('pt-BR')}–
                                {div.maxElo.toLocaleString('pt-BR')}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                        <span>Patente Máxima</span>
                        <span className="font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-300">
                          {tier.minElo.toLocaleString('pt-BR')} –{' '}
                          {tier.maxElo.toLocaleString('pt-BR')} Elo
                        </span>
                      </div>
                    )}
                  </div>
                </motion.article>
              );
            }
          )}
        </div>
      )}

      {/* How Elo Works Footer Section */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
        <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 mb-3">
          Como ganhar Elo até {MAX_ELO.toLocaleString('pt-BR')} pontos
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-200/80 dark:border-slate-800 text-xs">
          <div className="space-y-1">
            <p className="font-bold text-slate-900 dark:text-slate-100">
              Ranked Básico
            </p>
            <p className="font-mono tabular-nums text-blue-600 dark:text-blue-400 font-semibold">
              +5 · +10 · +15 · +25 Elo / acerto
            </p>
            <p className="text-slate-500 dark:text-slate-400 leading-snug">
              Ganhos imediatos por resposta correta nas dificuldades Fácil, Normal, Difícil e Impossível.
            </p>
          </div>

          <div className="space-y-1">
            <p className="font-bold text-slate-900 dark:text-slate-100">
              Ranked Equação
            </p>
            <p className="font-mono tabular-nums text-blue-600 dark:text-blue-400 font-semibold">
              +50 · +75 · +100 · +225 Elo / acerto
            </p>
            <p className="text-slate-500 dark:text-slate-400 leading-snug">
              Maior recompensa de Elo por questão, incluindo raízes e sistemas no modo Impossível.
            </p>
          </div>

          <div className="space-y-1">
            <p className="font-bold text-slate-900 dark:text-slate-100">
              Modo Mental
            </p>
            <p className="font-mono tabular-nums text-amber-600 dark:text-amber-400 font-semibold">
              +5 Elo / acerto · -1 ou -2 / erro
            </p>
            <p className="text-slate-500 dark:text-slate-400 leading-snug">
              Partida contínua com +1s de tempo por acerto e atualização de Elo em tempo real.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
