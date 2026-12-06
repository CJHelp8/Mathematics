import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Award,
  Brain,
  Check,
  Clock,
  Copy,
  Crown,
  Medal,
  MessageCircle,
  Shield,
  Target,
  User,
  X,
  Zap,
} from 'lucide-react';
import type { PublicProfile, UserProfile } from '../types/game';
import {
  computeRecreationalIqEstimate,
  formatDurationCompact,
  getMedalById,
  getPlayerProgressSnapshot,
  getTitleById,
  MAX_ELO,
  MEDAL_TIER_META,
} from '../lib/progression';
import { MedalMedallion } from './MedalBadge';
import { RankBadge } from './RankBadge';
import { TitleBadge } from './TitleBadge';

interface FriendProfileModalProps {
  friend: PublicProfile;
  onClose: () => void;
  onOpenChat: (friend: PublicProfile) => void;
  onChallenge: (friend: PublicProfile) => void;
}

export const FriendProfileModal: React.FC<FriendProfileModalProps> = ({
  friend,
  onClose,
  onOpenChat,
  onChallenge,
}) => {
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const specs = useMemo(() => {
    const normalizedProfile: UserProfile = {
      uid: friend.uid,
      friendCode: friend.friendCode,
      displayName: friend.displayName,
      photoUrl: friend.photoUrl,
      elo: friend.elo,
      xp: friend.xp ?? 0,
      level: friend.level,
      totalCorrect: friend.totalCorrect ?? 0,
      totalWrong: friend.totalWrong ?? 0,
      totalMatches: friend.totalMatches ?? 0,
      totalTimeSeconds: friend.totalTimeSeconds ?? 0,
      bestStreak: friend.bestStreak ?? 0,
      preferences: {
        theme: 'dark',
        soundEnabled: true,
        showTimerWarning: true,
        mentalDefaultDifficulty: 'normal',
      },
      equippedTitleId: friend.equippedTitleId,
      unlockedTitleIds: friend.unlockedTitleIds ?? [],
      equippedMedalId: friend.equippedMedalId,
      unlockedMedalIds: friend.unlockedMedalIds ?? [],
    };

    const snap = getPlayerProgressSnapshot(normalizedProfile);
    const hasSyncedSpecs = friend.totalMatches !== undefined;
    const hasXp = friend.xp !== undefined;
    const iqEstimate = computeRecreationalIqEstimate(normalizedProfile);

    const equippedTitle = getTitleById(friend.equippedTitleId);
    const equippedMedal = getMedalById(friend.equippedMedalId);

    const unlockedMedals = (friend.unlockedMedalIds ?? [])
      .map((id) => getMedalById(id))
      .filter((m): m is NonNullable<typeof m> => Boolean(m));

    const unlockedTitles = (friend.unlockedTitleIds ?? [])
      .map((id) => getTitleById(id))
      .filter((t): t is NonNullable<typeof t> => Boolean(t));

    return {
      elo: snap.elo,
      rank: snap.rank,
      nextRankTier: snap.nextRankTier,
      eloProgressPct: snap.eloProgressPct,
      eloToNextTier: snap.eloToNextTier,
      totalCorrect: snap.totalCorrect,
      totalWrong: snap.totalWrong,
      totalMatches: snap.totalMatches,
      totalTimeSeconds: snap.totalTimeSeconds,
      bestStreak: snap.bestStreak,
      accuracyPct: snap.accuracyPct,
      hasSyncedSpecs,
      levelState: hasXp ? snap.levelState : null,
      iqEstimate,
      equippedTitle,
      equippedMedal,
      unlockedMedals,
      unlockedTitles,
    };
  }, [friend]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(friend.friendCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore clipboard fallback
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
    >
      <motion.div
        initial={{ scale: 0.96, opacity: 0, y: 8 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.96, opacity: 0, y: 8 }}
        transition={{ duration: 0.16 }}
        className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col"
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            {friend.photoUrl ? (
              <img
                src={friend.photoUrl}
                alt={friend.displayName}
                referrerPolicy="no-referrer"
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 bg-slate-800 shrink-0"
              />
            ) : (
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center shrink-0">
                <User className="w-7 h-7" />
              </div>
            )}

            <div className="min-w-0">
              <p className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Perfil do Amigo
              </p>
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-slate-50 truncate">
                {friend.displayName}
              </h2>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <RankBadge rank={specs.rank} size="xs" />
                {specs.equippedTitle && <TitleBadge title={specs.equippedTitle} size="xs" />}
                {specs.equippedMedal && (
                  <span
                    title={`${specs.equippedMedal.title} (${MEDAL_TIER_META[specs.equippedMedal.tier].label})`}
                    className="inline-flex items-center gap-1"
                  >
                    <MedalMedallion medal={specs.equippedMedal} unlocked size="xs" />
                  </span>
                )}
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <code className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-mono font-bold tracking-wider text-slate-700 dark:text-slate-200">
                  {friend.friendCode}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopyCode()}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {copiedCode ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-500" />
                      <span className="text-emerald-600 dark:text-emerald-400">Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copiar ID</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar perfil"
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-6 space-y-4 overflow-y-auto">
          {/* Elo & Level Bars */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>{specs.rank.fullName}</span>
                </span>
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {specs.elo.toLocaleString('pt-BR')} /{' '}
                  {specs.nextRankTier
                    ? specs.nextRankTier.minElo.toLocaleString('pt-BR')
                    : MAX_ELO.toLocaleString('pt-BR')}
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.max(2, specs.eloProgressPct)}%`,
                    backgroundColor: specs.rank.accentColor,
                  }}
                />
              </div>
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                {specs.nextRankTier
                  ? `Faltam ${specs.eloToNextTier.toLocaleString('pt-BR')} Elo para ${specs.nextRankTier.name}`
                  : `Patente máxima (${MAX_ELO.toLocaleString('pt-BR')} Elo)`}
              </p>
            </div>

            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-900 dark:text-slate-100 font-mono">
                  Nível {specs.levelState ? specs.levelState.level : friend.level}
                </span>
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {specs.levelState
                    ? `${specs.levelState.xpIntoCurrentLevel.toLocaleString('pt-BR')} / ${specs.levelState.xpNeededForNext.toLocaleString('pt-BR')} XP`
                    : 'XP em sincronização'}
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-blue-600 dark:bg-blue-500 rounded-full transition-all duration-300"
                  style={{
                    width: `${specs.levelState ? Math.max(2, specs.levelState.progressPercent) : 10}%`,
                  }}
                />
              </div>
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                {specs.levelState
                  ? `Faltam ${specs.levelState.xpRemainingForNext.toLocaleString('pt-BR')} XP para o Nível ${specs.levelState.level + 1}`
                  : 'Atualiza na próxima atividade'}
              </p>
            </div>
          </div>

          {/* Competitive Specs Grid */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Especificações e Estatísticas</span>
              </h3>
              {!specs.hasSyncedSpecs && (
                <span className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                  Aguardando próxima partida do amigo
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Partidas</p>
                <p className="mt-0.5 text-lg font-extrabold font-mono tabular-nums text-slate-900 dark:text-slate-50">
                  {specs.totalMatches.toLocaleString('pt-BR')}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Tempo</p>
                <p className="mt-0.5 text-lg font-extrabold font-mono tabular-nums text-slate-900 dark:text-slate-50 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>{formatDurationCompact(specs.totalTimeSeconds)}</span>
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Acertos / Erros</p>
                <p className="mt-0.5 text-sm sm:text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
                  <span className="text-emerald-600 dark:text-emerald-400">
                    {specs.totalCorrect.toLocaleString('pt-BR')}
                  </span>
                  {' / '}
                  <span className="text-rose-600 dark:text-rose-400">
                    {specs.totalWrong.toLocaleString('pt-BR')}
                  </span>
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Precisão · Streak</p>
                <p className="mt-0.5 text-sm sm:text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
                  {specs.accuracyPct}% · {specs.bestStreak}x
                </p>
              </div>
            </div>
          </div>

          {/* Recreational Performance Indicator */}
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <Brain className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>Indicador de Desempenho Intelectual</span>
              </span>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                {specs.iqEstimate.bandLabel} · {specs.iqEstimate.confidenceLabel}
              </p>
            </div>
            <span className="text-2xl font-extrabold font-mono tabular-nums text-blue-600 dark:text-blue-400 shrink-0">
              {specs.iqEstimate.score}
            </span>
          </div>

          {/* Medals & Titles Showcase */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Medal className="w-3.5 h-3.5 text-amber-500" />
                  <span>Medalhas Conquistadas</span>
                </span>
                <span className="font-mono text-slate-500 dark:text-slate-400">
                  {specs.unlockedMedals.length}
                </span>
              </div>
              {specs.unlockedMedals.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  {specs.unlockedMedals.map((medal) => (
                    <span
                      key={medal.id}
                      title={`${medal.title} (${MEDAL_TIER_META[medal.tier].label})`}
                      className="inline-flex"
                    >
                      <MedalMedallion medal={medal} unlocked size="xs" />
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {specs.equippedMedal
                    ? `Medalha equipada: ${specs.equippedMedal.title}`
                    : 'Nenhuma medalha exibida ainda.'}
                </p>
              )}
            </div>

            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Crown className="w-3.5 h-3.5 text-purple-500" />
                  <span>Títulos Desbloqueados</span>
                </span>
                <span className="font-mono text-slate-500 dark:text-slate-400">
                  {specs.unlockedTitles.length}
                </span>
              </div>
              {specs.unlockedTitles.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {specs.unlockedTitles.slice(0, 6).map((title) => (
                    <TitleBadge key={title.id} title={title} size="xs" />
                  ))}
                  {specs.unlockedTitles.length > 6 && (
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 inline-flex items-center gap-0.5">
                      <Award className="w-3 h-3" />+{specs.unlockedTitles.length - 6}
                    </span>
                  )}
                </div>
              ) : (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {specs.equippedTitle
                    ? `Título equipado: ${specs.equippedTitle.label}`
                    : 'Nenhum título exibido ainda.'}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenChat(friend);
            }}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>Abrir Chat</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onChallenge(friend);
            }}
            className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Desafiar (Mental)</span>
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
};
