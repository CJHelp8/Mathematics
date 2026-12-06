import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Brain,
  Check,
  Clock,
  Copy,
  Crown,
  Edit3,
  Lock,
  Medal,
  Shield,
  Target,
  User,
  X,
} from 'lucide-react';
import type { MatchRecord, TitleRarity, UserProfile } from '../types/game';
import {
  computePlayerMedals,
  computePlayerTitles,
  computeRecreationalIqEstimate,
  formatDurationCompact,
  getPlayerProgressSnapshot,
  MAX_ELO,
  MEDAL_TIER_META,
  resolveEquippedMedal,
  resolveEquippedTitle,
  TITLE_RARITY_META,
} from '../lib/progression';
import {
  syncUnlockedMedalIds,
  syncUnlockedTitleIds,
  updateEquippedMedal,
  updateEquippedTitle,
  updateProfileIdentity,
} from '../services/userService';
import { AvatarEditor } from './AvatarEditor';
import { MedalMedallion } from './MedalBadge';
import { RankBadge } from './RankBadge';
import { TitleBadge } from './TitleBadge';

type ProfileTab = 'overview' | 'titles' | 'medals';
type RarityFilter = 'all' | TitleRarity;
type MedalFilter = 'all' | 'unlocked' | 'locked';

interface PlayerProfileProps {
  profile: UserProfile;
  matches: MatchRecord[];
}

export const PlayerProfile: React.FC<PlayerProfileProps> = ({
  profile,
  matches,
}) => {
  const [activeTab, setActiveTab] = useState<ProfileTab>('overview');
  const [rarityFilter, setRarityFilter] = useState<RarityFilter>('all');
  const [medalFilter, setMedalFilter] = useState<MedalFilter>('all');
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(profile.displayName);
  const [saving, setSaving] = useState(false);
  const [savingTitleId, setSavingTitleId] = useState<string | null>(null);
  const [savingMedalId, setSavingMedalId] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [copiedFriendCode, setCopiedFriendCode] = useState(false);

  const snapshot = useMemo(() => getPlayerProgressSnapshot(profile), [profile]);
  const {
    elo,
    rank,
    nextRankTier,
    eloProgressPct,
    eloToNextTier,
    levelState,
    totalCorrect,
    totalWrong,
    accuracyPct,
    totalMatches,
    totalTimeSeconds,
    bestStreak,
  } = snapshot;

  const iqEstimate = useMemo(() => computeRecreationalIqEstimate(profile), [profile]);
  const medals = useMemo(() => computePlayerMedals(profile, matches), [profile, matches]);
  const unlockedMedals = useMemo(() => medals.filter((m) => m.unlocked), [medals]);
  const unlockedMedalIds = useMemo(() => unlockedMedals.map((m) => m.id), [unlockedMedals]);
  const unlockedMedalCount = unlockedMedals.length;

  const equippedMedal = useMemo(
    () => resolveEquippedMedal(profile, matches),
    [profile, matches]
  );

  const titles = useMemo(() => computePlayerTitles(profile, matches), [profile, matches]);
  const unlockedTitles = useMemo(() => titles.filter((t) => t.unlocked), [titles]);
  const unlockedTitleIds = useMemo(() => unlockedTitles.map((t) => t.id), [unlockedTitles]);
  const equippedTitle = useMemo(
    () => resolveEquippedTitle(profile, matches),
    [profile, matches]
  );

  // Keep persisted unlockedTitleIds synchronized with current valid titles
  useEffect(() => {
    const stored = profile.unlockedTitleIds ?? [];
    const differs =
      stored.length !== unlockedTitleIds.length ||
      unlockedTitleIds.some((id) => !stored.includes(id));
    if (differs) {
      void syncUnlockedTitleIds(profile.uid, unlockedTitleIds);
    }
  }, [profile.uid, profile.unlockedTitleIds, unlockedTitleIds]);

  // Keep persisted unlockedMedalIds synchronized with current valid medals
  useEffect(() => {
    const stored = profile.unlockedMedalIds ?? [];
    const differs =
      stored.length !== unlockedMedalIds.length ||
      unlockedMedalIds.some((id) => !stored.includes(id));
    if (differs) {
      void syncUnlockedMedalIds(profile.uid, unlockedMedalIds);
    }
  }, [profile.uid, profile.unlockedMedalIds, unlockedMedalIds]);

  const filteredTitles = useMemo(
    () => (rarityFilter === 'all' ? titles : titles.filter((t) => t.rarity === rarityFilter)),
    [rarityFilter, titles]
  );

  const filteredMedals = useMemo(() => {
    if (medalFilter === 'unlocked') return medals.filter((m) => m.unlocked);
    if (medalFilter === 'locked') return medals.filter((m) => !m.unlocked);
    return medals;
  }, [medalFilter, medals]);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftName.trim();
    if (cleaned.length < 2) {
      setEditError('O nome deve ter pelo menos 2 caracteres.');
      return;
    }
    setSaving(true);
    setEditError(null);
    try {
      await updateProfileIdentity(profile.uid, cleaned, profile.photoUrl);
      setEditing(false);
    } catch {
      setEditError('Erro ao salvar alterações.');
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoChange = async (newUrl: string) => {
    setSaving(true);
    try {
      await updateProfileIdentity(profile.uid, profile.displayName, newUrl);
    } finally {
      setSaving(false);
    }
  };

  const handleEquipTitle = async (titleId: string) => {
    const nextId = profile.equippedTitleId === titleId ? '' : titleId;
    setSavingTitleId(titleId || '__clear__');
    try {
      await updateEquippedTitle(profile.uid, nextId);
    } finally {
      setSavingTitleId(null);
    }
  };

  const handleEquipMedal = async (medalId: string) => {
    const nextId = profile.equippedMedalId === medalId ? '' : medalId;
    setSavingMedalId(medalId || '__clear__');
    try {
      await updateEquippedMedal(profile.uid, nextId);
    } finally {
      setSavingMedalId(null);
    }
  };

  useEffect(() => {
    if (!editing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setEditing(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editing]);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 sm:py-5 space-y-4">
      {/* Compact Header + Tab Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50">
            Perfil do Jogador
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Acompanhe sua evolução competitiva, medalhas e títulos.
          </p>
        </div>

        <div className="w-full sm:w-auto grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
          {(
            [
              { id: 'overview', label: 'Visão Geral', count: null },
              { id: 'medals', label: 'Medalhas', count: `${unlockedMedalCount}/${medals.length}` },
              { id: 'titles', label: 'Títulos', count: `${unlockedTitles.length}/${titles.length}` },
            ] as { id: ProfileTab; label: string; count: string | null }[]
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                  active
                    ? 'text-slate-900 dark:text-slate-50'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="profile-active-tab"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-0 rounded-lg bg-white dark:bg-slate-800 shadow-sm"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
                {tab.count && (
                  <span className="relative z-10 font-mono tabular-nums opacity-75">
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <AnimatePresence mode="wait">
        {activeTab === 'overview' ? (
          <motion.div
            key="tab-overview"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.14 }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch"
          >
              {/* Column 1 (6 cols): Character Identity Card */}
              <section className="lg:col-span-6 min-w-0 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      {profile.photoUrl ? (
                        <img
                          src={profile.photoUrl}
                          alt={profile.displayName}
                          referrerPolicy="no-referrer"
                          className="w-16 h-16 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 bg-slate-800 shrink-0"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center shrink-0">
                          <User className="w-7 h-7" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Ficha do Competidor
                        </p>
                        <h2 className="mt-0.5 text-lg sm:text-xl font-extrabold text-slate-900 dark:text-slate-50 truncate">
                          {profile.displayName}
                        </h2>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <RankBadge rank={rank} size="xs" />
                          {equippedTitle && <TitleBadge title={equippedTitle} size="xs" />}
                          {equippedMedal && (
                            <button
                              type="button"
                              onClick={() => {
                                setMedalFilter('all');
                                setActiveTab('medals');
                              }}
                              title={`${equippedMedal.title} (${MEDAL_TIER_META[equippedMedal.tier].label})`}
                              aria-label={`${equippedMedal.title} (${MEDAL_TIER_META[equippedMedal.tier].label})`}
                              className="inline-flex items-center justify-center rounded-full cursor-pointer transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                            >
                              <MedalMedallion medal={equippedMedal} unlocked size="xs" />
                            </button>
                          )}
                        </div>
                        {profile.friendCode && (
                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                              ID Único
                            </span>
                            <code className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-mono font-bold tracking-wider text-slate-800 dark:text-slate-200">
                              {profile.friendCode}
                            </code>
                            <button
                              type="button"
                              onClick={async () => {
                                if (!profile.friendCode) return;
                                try {
                                  await navigator.clipboard.writeText(profile.friendCode);
                                  setCopiedFriendCode(true);
                                  window.setTimeout(() => setCopiedFriendCode(false), 1800);
                                } catch {
                                  // ignore clipboard fallback failure
                                }
                              }}
                              aria-label="Copiar ID único da conta"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                            >
                              {copiedFriendCode ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-500" />
                                  <span className="text-emerald-600 dark:text-emerald-400">Copiado</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>Copiar</span>
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setDraftName(profile.displayName);
                        setEditError(null);
                        setEditing(true);
                      }}
                      aria-label="Editar perfil"
                      className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Level & XP Bar */}
                <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                        Nível {levelState.level}
                      </span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {levelState.xpIntoCurrentLevel.toLocaleString('pt-BR')} /{' '}
                        {levelState.xpNeededForNext.toLocaleString('pt-BR')} XP
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <motion.div
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: Math.max(0.01, levelState.progressPercent / 100) }}
                        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                        className="h-full w-full bg-blue-600 dark:bg-blue-500 rounded-full"
                        style={{ transformOrigin: 'left' }}
                      />
                    </div>
                    <p className="mt-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      Faltam {levelState.xpRemainingForNext.toLocaleString('pt-BR')} XP para o Nível{' '}
                      {levelState.level + 1}
                    </p>
                  </div>

                  {/* Elo Ladder Bar */}
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                        <Shield className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        <span>{rank.fullName}</span>
                      </span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {elo.toLocaleString('pt-BR')} /{' '}
                        {nextRankTier
                          ? nextRankTier.minElo.toLocaleString('pt-BR')
                          : MAX_ELO.toLocaleString('pt-BR')}{' '}
                        Elo
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <motion.div
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: Math.max(0.01, eloProgressPct / 100) }}
                        transition={{ duration: 0.55, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
                        className="h-full w-full rounded-full"
                        style={{
                          transformOrigin: 'left',
                          backgroundColor: rank.accentColor,
                        }}
                      />
                    </div>
                    <p className="mt-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {nextRankTier
                        ? `Faltam ${eloToNextTier.toLocaleString('pt-BR')} Elo para ${nextRankTier.name}`
                        : `Patente máxima alcançada (${MAX_ELO.toLocaleString('pt-BR')} Elo)`}
                    </p>
                  </div>
                </div>
              </section>

              {/* Column 2 (6 cols): Combat Stats & Recreational Cognitive Indicator */}
              <section className="lg:col-span-6 min-w-0 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-col justify-between space-y-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <Target className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span>Atributos e Estatísticas</span>
                  </h2>

                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Partidas</p>
                      <p className="mt-0.5 text-xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-slate-50">
                        {totalMatches.toLocaleString('pt-BR')}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Tempo de Jogo</p>
                      <p className="mt-0.5 text-xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-slate-50 flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-slate-400" />
                        <span>{formatDurationCompact(totalTimeSeconds)}</span>
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Acertos / Erros</p>
                      <p className="mt-0.5 text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
                        <span className="text-emerald-600 dark:text-emerald-400">
                          {totalCorrect.toLocaleString('pt-BR')}
                        </span>
                        {' / '}
                        <span className="text-rose-600 dark:text-rose-400">
                          {totalWrong.toLocaleString('pt-BR')}
                        </span>
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Precisão · Streak
                      </p>
                      <p className="mt-0.5 text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
                        {accuracyPct}% · {bestStreak}x
                      </p>
                    </div>
                  </div>
                </div>

                {/* Recreational Intellectual Performance Indicator */}
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <Brain className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                      <span>Indicador de Desempenho Intelectual</span>
                    </span>
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400 shrink-0">
                      {iqEstimate.confidenceLabel}
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-3xl font-extrabold font-mono tabular-nums text-blue-600 dark:text-blue-400">
                      {iqEstimate.score}
                    </span>
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 text-right">
                      {iqEstimate.bandLabel}
                    </span>
                  </div>

                  <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                    Estimativa recreativa calculada apenas com base na sua velocidade, precisão e Elo nos desafios. Não constitui teste de QI científico nem diagnóstico clínico.
                  </p>
                </div>
              </section>
          </motion.div>
        ) : activeTab === 'medals' ? (
          <motion.section
            key="tab-medals"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.14 }}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-4"
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-slate-800">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Medal className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                    Sistema de Medalhas
                  </h2>
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {unlockedMedalCount} / {medals.length} conquistadas
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>Exibindo no perfil:</span>
                  {equippedMedal ? (
                    <>
                      <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
                        <MedalMedallion medal={equippedMedal} unlocked size="xs" />
                        <span>{equippedMedal.title}</span>
                      </span>
                      <button
                        type="button"
                        disabled={savingMedalId !== null}
                        onClick={() => void handleEquipMedal('')}
                        className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer disabled:opacity-50"
                      >
                        Remover medalha
                      </button>
                    </>
                  ) : (
                    <span className="font-medium text-slate-600 dark:text-slate-300">
                      Nenhuma medalha selecionada
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 self-start md:self-auto">
                {(
                  [
                    { id: 'all', label: 'Todas' },
                    { id: 'unlocked', label: 'Conquistadas' },
                    { id: 'locked', label: 'Em progresso' },
                  ] as { id: MedalFilter; label: string }[]
                ).map((opt) => {
                  const active = medalFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setMedalFilter(opt.id)}
                      className={`relative px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'text-slate-900 dark:text-slate-50'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="profile-medal-filter"
                          transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                          className="absolute inset-0 rounded-lg bg-white dark:bg-slate-800 shadow-sm"
                        />
                      )}
                      <span className="relative z-10">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredMedals.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {filteredMedals.map((medal, idx) => {
                  const tierMeta = MEDAL_TIER_META[medal.tier];
                  const isEquipped = profile.equippedMedalId === medal.id && medal.unlocked;
                  const pct = Math.min(100, Math.round((medal.current / medal.target) * 100));
                  const isSavingThis = savingMedalId === medal.id;

                  return (
                    <motion.div
                      key={medal.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.18, delay: idx * 0.025 }}
                      whileHover={{ y: -2 }}
                      className={`p-4 rounded-xl border flex flex-col justify-between gap-3 transition-colors min-w-0 ${
                        isEquipped
                          ? `${tierMeta.borderClass} ${tierMeta.bgClass} ring-1 ring-blue-600/35`
                          : medal.unlocked
                          ? `${tierMeta.borderClass} bg-white dark:bg-slate-900`
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 opacity-85'
                      }`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <MedalMedallion medal={medal} unlocked={medal.unlocked} size="md" />
                          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 flex items-center gap-1">
                            {!medal.unlocked && <Lock className="w-3 h-3 text-slate-400 shrink-0" />}
                            <span>
                              {medal.unlocked
                                ? 'Conquistada'
                                : `${medal.current}/${medal.target}`}
                            </span>
                          </span>
                        </div>

                        <div className="space-y-1">
                          <p className={`text-[11px] font-mono font-semibold ${tierMeta.textClass}`}>
                            Medalha {tierMeta.label}
                          </p>
                          <p className="text-xs sm:text-sm font-bold leading-tight text-slate-900 dark:text-slate-100">
                            {medal.title}
                          </p>
                          <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                            {medal.description}
                          </p>
                        </div>
                      </div>

                      <div className="space-y-2.5">
                        <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                          <motion.div
                            initial={{ scaleX: 0 }}
                            animate={{ scaleX: pct / 100 }}
                            transition={{ duration: 0.45, delay: 0.05 + idx * 0.02, ease: [0.16, 1, 0.3, 1] }}
                            className="h-full w-full rounded-full"
                            style={{
                              transformOrigin: 'left',
                              backgroundColor: medal.unlocked ? tierMeta.color : '#2563EB',
                            }}
                          />
                        </div>

                        {medal.unlocked ? (
                          <button
                            type="button"
                            disabled={savingMedalId !== null}
                            onClick={() => void handleEquipMedal(medal.id)}
                            className={`w-full py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                              isEquipped
                                ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                                : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            {isSavingThis
                              ? 'Salvando...'
                              : isEquipped
                              ? 'Equipada (Clique para remover)'
                              : 'Equipar Medalha'}
                          </button>
                        ) : (
                          <div className="w-full py-2 px-3 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 text-center text-[11px] font-medium text-slate-400 dark:text-slate-500">
                            Complete o objetivo para liberar
                          </div>
                        )}
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            ) : (
              <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                Nenhuma medalha encontrada neste filtro.
              </div>
            )}
          </motion.section>
        ) : (
          <motion.section
            key="tab-titles"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.14 }}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-4"
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-slate-800">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Crown className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                    Títulos Editáveis
                  </h2>
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {unlockedTitles.length} / {titles.length} desbloqueados
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>Em uso:</span>
                  {equippedTitle ? (
                    <>
                      <TitleBadge title={equippedTitle} size="xs" />
                      <button
                        type="button"
                        disabled={savingTitleId !== null}
                        onClick={() => void handleEquipTitle('')}
                        className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer disabled:opacity-50"
                      >
                        Remover título
                      </button>
                    </>
                  ) : (
                    <span className="font-medium text-slate-600 dark:text-slate-300">
                      Nenhum título selecionado
                    </span>
                  )}
                </div>
              </div>

              {/* Rarity filter */}
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800">
                {(
                  [
                    { id: 'all', label: 'Todos' },
                    { id: 'raro', label: 'Raro' },
                    { id: 'epico', label: 'Épico' },
                    { id: 'lendario', label: 'Lendário' },
                    { id: 'mitico', label: 'Mítico' },
                  ] as { id: RarityFilter; label: string }[]
                ).map((opt) => {
                  const active = rarityFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setRarityFilter(opt.id)}
                      className={`relative px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'text-slate-900 dark:text-slate-50'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="profile-title-filter"
                          transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                          className="absolute inset-0 rounded-lg bg-white dark:bg-slate-800 shadow-sm"
                        />
                      )}
                      <span className="relative z-10">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredTitles.map((item, idx) => {
                const rarityMeta = TITLE_RARITY_META[item.rarity];
                const isEquipped = profile.equippedTitleId === item.id && item.unlocked;
                const pct = Math.min(100, Math.round((item.current / item.target) * 100));
                const isSavingThis = savingTitleId === item.id;

                return (
                  <motion.div
                    key={item.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.18, delay: idx * 0.025 }}
                    whileHover={{ y: -2 }}
                    className={`p-4 rounded-xl border flex flex-col justify-between gap-3 transition-colors ${
                      isEquipped
                        ? `${rarityMeta.borderClass} ${rarityMeta.bgClass} ring-1 ring-blue-600/35`
                        : item.unlocked
                        ? `${rarityMeta.borderClass} bg-white dark:bg-slate-900`
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 opacity-85'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold uppercase tracking-wider ${rarityMeta.borderClass} ${rarityMeta.bgClass} ${rarityMeta.textClass}`}
                        >
                          {rarityMeta.label}
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 flex items-center gap-1">
                          {!item.unlocked && <Lock className="w-3 h-3 text-slate-400 shrink-0" />}
                          <span>
                            {item.unlocked
                              ? 'Conquistado'
                              : item.progressLabel ?? `${item.current}/${item.target}`}
                          </span>
                        </span>
                      </div>

                      <div>
                        <p className="text-sm font-extrabold text-slate-900 dark:text-slate-50 leading-snug">
                          {item.label}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                          {item.description}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                        <motion.div
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: pct / 100 }}
                          transition={{ duration: 0.45, delay: 0.05 + idx * 0.02, ease: [0.16, 1, 0.3, 1] }}
                          className="h-full w-full rounded-full"
                          style={{
                            transformOrigin: 'left',
                            backgroundColor: rarityMeta.color,
                          }}
                        />
                      </div>

                      {item.unlocked ? (
                        <button
                          type="button"
                          disabled={savingTitleId !== null}
                          onClick={() => void handleEquipTitle(item.id)}
                          className={`w-full py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                            isEquipped
                              ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                              : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          {isSavingThis
                            ? 'Salvando...'
                            : isEquipped
                            ? 'Equipado (Clique para remover)'
                            : 'Equipar Título'}
                        </button>
                      ) : (
                        <div className="w-full py-2 px-3 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 text-center text-[11px] font-medium text-slate-400 dark:text-slate-500">
                          Complete o objetivo para liberar
                        </div>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Edit Profile Modal */}
      <AnimatePresence>
        {editing && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 shadow-xl"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                  Editar Perfil
                </h2>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveName} className="space-y-2">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Nome de exibição
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={40}
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Salvar</span>
                  </button>
                </div>
                {editError && (
                  <p className="text-xs text-rose-600 dark:text-rose-400">{editError}</p>
                )}
              </form>

              <div>
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
                  Alterar foto de perfil
                </p>
                <AvatarEditor
                  currentPhotoUrl={profile.photoUrl}
                  onSelectPhoto={handlePhotoChange}
                />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
