import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Brain,
  Calculator,
  Compass,
  FileText,
  Flame,
  Play,
  Shield,
  Target,
  Timer,
  Trophy,
  User,
} from 'lucide-react';
import type { Difficulty, MatchConfig, PlayMode, SubMode, UserProfile } from '../types/game';
import {
  getMatchDurationSeconds,
  getPerQuestionXp,
  getPlayerProgressSnapshot,
  MAX_ELO,
  MEDAL_TIER_META,
  resolveEquippedMedal,
  resolveEquippedTitle,
} from '../lib/progression';
import { MedalMedallion } from './MedalBadge';
import { RankBadge } from './RankBadge';
import { TitleBadge } from './TitleBadge';

interface HomeHubProps {
  profile: UserProfile;
  onStartMatch: (config: MatchConfig) => void;
}

const PLAY_MODES: {
  id: PlayMode;
  title: string;
  description: string;
  meta: string;
  icon: React.FC<{ className?: string }>;
  accentClass: string;
}[] = [
  {
    id: 'ranked',
    title: 'RANKED',
    description: 'Desafios competitivos com ajuste oficial de Elo, XP e subida de patente.',
    meta: 'Valendo Elo e Rank',
    icon: Trophy,
    accentClass: 'text-blue-600 dark:text-blue-400',
  },
  {
    id: 'casual',
    title: 'CASUAL',
    description: 'Partidas cronometradas para ganhar XP e estatísticas sem arriscar seu Elo.',
    meta: 'Sem impacto no Elo',
    icon: Compass,
    accentClass: 'text-teal-600 dark:text-teal-400',
  },
  {
    id: 'mental',
    title: 'MENTAL',
    description: 'Cálculo rápido infinito começando com 10s, +1s por acerto e ajuste direto de Elo.',
    meta: 'Início rápido · +1s/acerto',
    icon: Brain,
    accentClass: 'text-amber-600 dark:text-amber-400',
  },
  {
    id: 'treino',
    title: 'TREINO',
    description: 'Sessões livres para desenvolver precisão e velocidade no seu ritmo.',
    meta: 'Foco em prática',
    icon: Target,
    accentClass: 'text-slate-700 dark:text-slate-300',
  },
];

const SUB_MODES: {
  id: SubMode;
  title: string;
  description: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  {
    id: 'basico',
    title: 'BÁSICO',
    description: 'Adição, subtração, multiplicação e divisão com resposta digitada.',
    icon: Calculator,
  },
  {
    id: 'mental',
    title: 'MENTAL',
    description: 'Questões infinitas de cálculo rápido começando com 10s e +1s por acerto.',
    icon: Flame,
  },
  {
    id: 'equacao',
    title: 'EQUAÇÃO',
    description: 'Equações de 1º e 2º grau e sistemas matematicamente válidos.',
    icon: Shield,
  },
];

const BASE_DIFFICULTIES: { id: Difficulty; label: string }[] = [
  { id: 'facil', label: 'Fácil' },
  { id: 'normal', label: 'Normal' },
  { id: 'dificil', label: 'Difícil' },
];

const IMPOSSIVEL_DIFFICULTY: { id: Difficulty; label: string } = {
  id: 'impossivel',
  label: 'Impossível',
};

function getDifficultyDetails(playMode: PlayMode, subMode: SubMode, difficulty: Difficulty) {
  const isEloMode = playMode === 'ranked' || playMode === 'mental';
  const duration = getMatchDurationSeconds(subMode, difficulty);
  const xpPerCorrect = getPerQuestionXp(playMode, subMode, difficulty);

  if (subMode === 'basico') {
    const perCorrectElo =
      difficulty === 'facil'
        ? '+5 Elo'
        : difficulty === 'normal'
        ? '+10 Elo'
        : difficulty === 'dificil'
        ? '+15 Elo'
        : '+25 Elo';
    return {
      timeLabel: `${duration}s por questão`,
      rewardLabel: isEloMode
        ? `${perCorrectElo} · +${xpPerCorrect} XP / acerto`
        : `+${xpPerCorrect} XP / acerto (sem Elo)`,
      detail:
        difficulty === 'facil'
          ? 'Operações diretas com números menores.'
          : difficulty === 'normal'
          ? 'Valores médios exigindo ritmo constante.'
          : difficulty === 'dificil'
          ? 'Contas maiores e resultados negativos possíveis.'
          : 'Raízes quadradas exatas, expressões mistas e contas extremas.',
    };
  }

  if (subMode === 'mental') {
    const penalty = difficulty === 'dificil' ? '-2 Elo' : '-1 ou -2 Elo';
    return {
      timeLabel: '10s iniciais · +1s por acerto',
      rewardLabel: isEloMode
        ? `+5 Elo acerto · ${penalty} erro · +${xpPerCorrect} XP`
        : `+${xpPerCorrect} XP / acerto (sem Elo)`,
      detail:
        difficulty === 'facil'
          ? 'Adição, subtração e tabuada básica.'
          : difficulty === 'normal'
          ? 'Contas intermediárias de agilidade mental.'
          : 'Multiplicações e somas rápidas desafiadoras.',
    };
  }

  // Equacao
  const eqElo =
    difficulty === 'facil'
      ? '+50 Elo'
      : difficulty === 'normal'
      ? '+75 Elo'
      : difficulty === 'dificil'
      ? '+100 Elo'
      : '+225 Elo';

  const mins = Math.floor(duration / 60);
  const secs = duration % 60;
  const formattedTime = secs > 0 ? `${mins}m ${secs}s` : `${mins} minutos`;

  return {
    timeLabel: `${formattedTime} por questão`,
    rewardLabel: isEloMode
      ? `${eqElo} · +${xpPerCorrect} XP / acerto`
      : `+${xpPerCorrect} XP / acerto (sem Elo)`,
    detail:
      difficulty === 'facil'
        ? 'Equações de 1º grau com uma incógnita.'
        : difficulty === 'normal'
        ? 'Sistemas lineares de 1º grau com duas incógnitas.'
        : difficulty === 'dificil'
        ? 'Equações de 1º e 2º grau com uma ou duas incógnitas.'
        : 'Equações irracionais (√), sistemas com raízes e 2º grau avançado.',
  };
}

export const HomeHub: React.FC<HomeHubProps> = React.memo(({
  profile,
  onStartMatch,
}) => {
  const [selectedPlayMode, setSelectedPlayMode] = useState<PlayMode | null>(null);
  const [selectedSubMode, setSelectedSubMode] = useState<SubMode | null>(null);
  const [selectedDifficulty, setSelectedDifficulty] = useState<Difficulty>(
    profile.preferences.mentalDefaultDifficulty || 'normal'
  );

  const { snapshot, equippedTitle, equippedMedal } = useMemo(
    () => ({
      snapshot: getPlayerProgressSnapshot(profile),
      equippedTitle: resolveEquippedTitle(profile),
      equippedMedal: resolveEquippedMedal(profile),
    }),
    [profile]
  );

  const { elo, rank, levelState, nextRankTier, eloProgressPct } = snapshot;

  const handleSelectPlayMode = (mode: PlayMode) => {
    setSelectedPlayMode(mode);
    if (mode === 'mental') {
      setSelectedSubMode('mental');
      setSelectedDifficulty(profile.preferences.mentalDefaultDifficulty || 'normal');
    } else {
      setSelectedSubMode(null);
      setSelectedDifficulty('normal');
    }
  };

  const isImpossivelAvailable =
    selectedPlayMode === 'ranked' &&
    (selectedSubMode === 'basico' || selectedSubMode === 'equacao');

  const availableDifficulties = useMemo(
    () => (isImpossivelAvailable ? [...BASE_DIFFICULTIES, IMPOSSIVEL_DIFFICULTY] : BASE_DIFFICULTIES),
    [isImpossivelAvailable]
  );

  useEffect(() => {
    if (!isImpossivelAvailable && selectedDifficulty === 'impossivel') {
      setSelectedDifficulty('normal');
    }
  }, [isImpossivelAvailable, selectedDifficulty]);

  const handleBack = useCallback(() => {
    if (selectedPlayMode === 'mental') {
      setSelectedPlayMode(null);
      setSelectedSubMode(null);
      return;
    }
    if (selectedSubMode) {
      setSelectedSubMode(null);
    } else {
      setSelectedPlayMode(null);
    }
  }, [selectedPlayMode, selectedSubMode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;

      if (e.key === 'Escape' && selectedPlayMode !== null) {
        e.preventDefault();
        handleBack();
        return;
      }

      if (selectedPlayMode === null) {
        if (e.key === '1') handleSelectPlayMode('ranked');
        else if (e.key === '2') handleSelectPlayMode('casual');
        else if (e.key === '3') handleSelectPlayMode('mental');
        else if (e.key === '4') handleSelectPlayMode('treino');
      } else if (selectedSubMode === null) {
        if (e.key === '1') setSelectedSubMode('basico');
        else if (e.key === '2') setSelectedSubMode('mental');
        else if (e.key === '3') setSelectedSubMode('equacao');
      } else {
        if (e.key === '1') setSelectedDifficulty('facil');
        else if (e.key === '2') setSelectedDifficulty('normal');
        else if (e.key === '3') setSelectedDifficulty('dificil');
        else if (e.key === '4' && isImpossivelAvailable) setSelectedDifficulty('impossivel');
        else if (e.key === 'Enter') {
          e.preventDefault();
          onStartMatch({
            playMode: selectedPlayMode,
            subMode: selectedSubMode,
            difficulty: selectedDifficulty,
          });
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleBack,
    isImpossivelAvailable,
    onStartMatch,
    selectedDifficulty,
    selectedPlayMode,
    selectedSubMode,
  ]);

  const activeDetails = useMemo(
    () =>
      selectedPlayMode && selectedSubMode
        ? getDifficultyDetails(selectedPlayMode, selectedSubMode, selectedDifficulty)
        : null,
    [selectedDifficulty, selectedPlayMode, selectedSubMode]
  );

  const needsPaperNote = selectedSubMode === 'basico' || selectedSubMode === 'equacao';

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-5 space-y-4">
      {/* Organized Player Status Header */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 sm:px-5 py-4">
        {selectedPlayMode === null ? (
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              {profile.photoUrl ? (
                <img
                  src={profile.photoUrl}
                  alt={profile.displayName}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-xl object-cover border border-slate-200 dark:border-slate-700 bg-slate-800 shrink-0"
                />
              ) : (
                <div className="w-12 h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center shrink-0">
                  <User className="w-5 h-5" />
                </div>
              )}

              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 dark:text-slate-50 truncate">
                  {profile.displayName}
                </h1>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <RankBadge rank={rank} size="xs" />
                  {equippedTitle && <TitleBadge title={equippedTitle} size="xs" />}
                  {equippedMedal && (
                    <span
                      title={`${equippedMedal.title} (${MEDAL_TIER_META[equippedMedal.tier].label})`}
                      aria-label={`${equippedMedal.title} (${MEDAL_TIER_META[equippedMedal.tier].label})`}
                      className="inline-flex items-center justify-center shrink-0"
                    >
                      <MedalMedallion medal={equippedMedal} unlocked size="xs" />
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 min-[460px]:grid-cols-2 gap-2.5 w-full md:w-[420px] lg:w-[460px] shrink-0">
              {/* Elo progress */}
              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 px-3 py-2">
                <div className="flex items-baseline justify-between gap-2 text-xs font-mono tabular-nums mb-1.5">
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {elo.toLocaleString('pt-BR')} Elo
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {nextRankTier
                      ? `→ ${nextRankTier.minElo.toLocaleString('pt-BR')} (${nextRankTier.name})`
                      : `Máx. ${MAX_ELO.toLocaleString('pt-BR')}`}
                  </span>
                </div>
                <div
                  aria-label="Progresso de Elo até a próxima patente"
                  className="h-2 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden"
                >
                  <motion.div
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: eloProgressPct / 100 }}
                    transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                    className="h-full w-full origin-left rounded-full"
                    style={{
                      backgroundColor: rank.accentColor,
                    }}
                  />
                </div>
              </div>

              {/* Level progress */}
              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 px-3 py-2">
                <div className="flex items-baseline justify-between gap-2 text-xs font-mono tabular-nums mb-1.5">
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    Nível {levelState.level}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {levelState.xpIntoCurrentLevel.toLocaleString('pt-BR')} /{' '}
                    {levelState.xpNeededForNext.toLocaleString('pt-BR')} XP
                  </span>
                </div>
                <div
                  aria-label="Progresso de XP para o próximo nível"
                  className="h-2 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden"
                >
                  <motion.div
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: levelState.progressPercent / 100 }}
                    transition={{ duration: 0.5, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
                    className="h-full w-full origin-left bg-blue-600 dark:bg-blue-500 rounded-full"
                  />
                </div>
              </div>
            </div>
          </div>
        ) : (
          <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            {selectedPlayMode === 'mental'
              ? 'Modo Mental · Cálculo Rápido'
              : selectedSubMode === null
              ? `Modo ${selectedPlayMode.toUpperCase()} · Escolha a modalidade`
              : `${selectedPlayMode.toUpperCase()} · ${selectedSubMode.toUpperCase()}`}
          </h1>
        )}
      </section>

      {/* Main animated mode selector flow */}
      <AnimatePresence mode="wait">
        {selectedPlayMode === null && (
          <motion.div
            key="step-playmode"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {PLAY_MODES.map((mode, idx) => {
                const Icon = mode.icon;
                return (
                  <motion.button
                    key={mode.id}
                    type="button"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22, delay: idx * 0.035 }}
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.985 }}
                    onClick={() => handleSelectPlayMode(mode.id)}
                    className="group relative overflow-hidden text-left p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-600/50 dark:hover:border-blue-500/50 hover:shadow-sm transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 flex flex-col justify-between min-h-[126px]"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          {mode.meta}
                        </p>
                        <h2 className="mt-0.5 text-xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50">
                          {mode.title}
                        </h2>
                      </div>
                      <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 group-hover:scale-105 transition-transform duration-150 flex items-center justify-center shrink-0">
                        <Icon className={`w-4 h-4 ${mode.accentClass}`} />
                      </div>
                    </div>

                    <div className="mt-3 flex items-end justify-between gap-4">
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-snug">
                        {mode.description}
                      </p>
                      <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 group-hover:translate-x-1 transition-all shrink-0" />
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </motion.div>
        )}

        {selectedPlayMode !== null && selectedSubMode === null && (
          <motion.div
            key="step-submode"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="space-y-5"
          >
            <button
              type="button"
              onClick={handleBack}
              className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar aos modos</span>
            </button>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {SUB_MODES.map((sub, idx) => {
                const Icon = sub.icon;
                return (
                  <motion.button
                    key={sub.id}
                    type="button"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, delay: idx * 0.04 }}
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.985 }}
                    onClick={() => setSelectedSubMode(sub.id)}
                    className="group text-left p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-600/50 dark:hover:border-blue-500/50 hover:shadow-sm transition-colors cursor-pointer flex flex-col justify-between min-h-[172px]"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-xl font-bold text-slate-900 dark:text-slate-50">
                        {sub.title}
                      </h3>
                      <Icon className="w-5 h-5 text-blue-600 dark:text-blue-400 group-hover:scale-110 transition-transform duration-150" />
                    </div>
                    <div className="mt-4 flex items-end justify-between gap-3">
                      <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        {sub.description}
                      </p>
                      <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 group-hover:translate-x-1 transition-all shrink-0" />
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </motion.div>
        )}

        {selectedPlayMode !== null && selectedSubMode !== null && activeDetails && (
          <motion.div
            key="step-difficulty"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="space-y-5"
          >
            <button
              type="button"
              onClick={handleBack}
              className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>
                {selectedPlayMode === 'mental' ? 'Voltar aos modos' : 'Trocar modalidade'} (Esc)
              </span>
            </button>

            <div className="p-4 sm:p-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5 sm:space-y-6">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Selecione a dificuldade
                  </p>
                  {isImpossivelAvailable && (
                    <span className="text-[11px] font-mono font-semibold text-rose-600 dark:text-rose-400">
                      Exclusivo Ranked: Impossível
                    </span>
                  )}
                </div>
                <div
                  className={`mt-3 grid gap-2 sm:gap-3 ${
                    isImpossivelAvailable ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'
                  }`}
                >
                  {availableDifficulties.map((diff) => {
                    const active = selectedDifficulty === diff.id;
                    const isImpossible = diff.id === 'impossivel';
                    return (
                      <motion.button
                        key={diff.id}
                        type="button"
                        whileTap={{ scale: 0.97 }}
                        transition={{ duration: 0.12 }}
                        onClick={() => setSelectedDifficulty(diff.id)}
                        className={`relative py-2.5 sm:py-3 px-2 sm:px-4 rounded-xl border text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap min-w-0 ${
                          active
                            ? isImpossible
                              ? 'border-rose-600 bg-rose-600 text-white shadow-sm'
                              : 'border-blue-600 bg-blue-600 text-white shadow-sm'
                            : isImpossible
                            ? 'border-rose-500/35 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {diff.label}
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              {/* Match rules summary */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Cronômetro</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 font-mono tabular-nums">
                    <Timer className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span>{activeDetails.timeLabel}</span>
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Recompensa</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                    {activeDetails.rewardLabel}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Escopo</p>
                  <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                    {activeDetails.detail}
                  </p>
                </div>
              </div>

              {needsPaperNote && (
                <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 flex items-center gap-3 text-sm text-amber-900 dark:text-amber-200">
                  <FileText className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>Recomendamos utilizar papel e caneta para resolver os exercícios.</span>
                </div>
              )}

              <div className="pt-2 flex items-center justify-end">
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  transition={{ duration: 0.14 }}
                  onClick={() =>
                    onStartMatch({
                      playMode: selectedPlayMode,
                      subMode: selectedSubMode,
                      difficulty: selectedDifficulty,
                    })
                  }
                  className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2.5 shadow-sm transition-colors cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>
                    {selectedPlayMode === 'mental'
                      ? 'Iniciar Partida Mental'
                      : 'Iniciar Partida'}
                  </span>
                </motion.button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});
