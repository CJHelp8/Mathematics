import {
  Difficulty,
  MatchRecord,
  MedalTier,
  PlayMode,
  PlayerMedalDef,
  PlayerMedalState,
  PlayerTitleDef,
  PlayerTitleState,
  RankInfo,
  SubMode,
  TitleRarity,
  UserProfile,
} from '../types/game';

export interface RankTierDef {
  name: string;
  minElo: number;
  maxElo: number;
  accentColor: string;
  hasDivisions: boolean;
  summary: string;
}

export interface RankDivisionRange {
  division: 'III' | 'II' | 'I';
  minElo: number;
  maxElo: number;
}

export const MAX_ELO = 5000;

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  facil: 'Fácil',
  normal: 'Normal',
  dificil: 'Difícil',
  impossivel: 'Impossível',
};

const RANK_TIERS: RankTierDef[] = [
  {
    name: 'Bronze',
    minElo: 0,
    maxElo: 150,
    accentColor: '#B45309',
    hasDivisions: true,
    summary: 'Ponto de partida competitivo para construir ritmo e precisão.',
  },
  {
    name: 'Prata',
    minElo: 151,
    maxElo: 350,
    accentColor: '#64748B',
    hasDivisions: true,
    summary: 'Domínio consistente das operações fundamentais.',
  },
  {
    name: 'Ouro',
    minElo: 351,
    maxElo: 750,
    accentColor: '#D97706',
    hasDivisions: true,
    summary: 'Agilidade sólida em cálculo mental e equações.',
  },
  {
    name: 'Diamante',
    minElo: 751,
    maxElo: 1500,
    accentColor: '#0284C7',
    hasDivisions: true,
    summary: 'Alto índice de acertos sob pressão de tempo.',
  },
  {
    name: 'Axioma',
    minElo: 1501,
    maxElo: 2000,
    accentColor: '#4F46E5',
    hasDivisions: true,
    summary: 'Precisão analítica avançada em sistemas e desafios.',
  },
  {
    name: 'Supremo',
    minElo: 2001,
    maxElo: 2800,
    accentColor: '#1D4ED8',
    hasDivisions: true,
    summary: 'Elite competitiva com alto desempenho no modo Impossível.',
  },
  {
    name: 'Grão-Mestre',
    minElo: 2801,
    maxElo: 3600,
    accentColor: '#7C3AED',
    hasDivisions: true,
    summary: 'Controle absoluto de velocidade, foco e cálculo complexo.',
  },
  {
    name: 'Transcendente',
    minElo: 3601,
    maxElo: 4400,
    accentColor: '#E11D48',
    hasDivisions: true,
    summary: 'Maestria matemática acima do limite convencional.',
  },
  {
    name: 'Infinito',
    minElo: 4401,
    maxElo: MAX_ELO,
    accentColor: '#059669',
    hasDivisions: false,
    summary: 'O ápice absoluto de 5.000 Elo no Axioma.',
  },
];

export const ALL_RANK_TIERS = RANK_TIERS;

export function getTierDivisions(tier: RankTierDef): RankDivisionRange[] {
  if (!tier.hasDivisions) return [];
  const span = tier.maxElo - tier.minElo + 1;
  const maxSlot0Offset = Math.ceil(span / 3) - 1;
  const maxSlot1Offset = Math.ceil((2 * span) / 3) - 1;

  return [
    {
      division: 'III',
      minElo: tier.minElo,
      maxElo: Math.min(tier.maxElo, tier.minElo + maxSlot0Offset),
    },
    {
      division: 'II',
      minElo: Math.min(tier.maxElo, tier.minElo + maxSlot0Offset + 1),
      maxElo: Math.min(tier.maxElo, tier.minElo + maxSlot1Offset),
    },
    {
      division: 'I',
      minElo: Math.min(tier.maxElo, tier.minElo + maxSlot1Offset + 1),
      maxElo: tier.maxElo,
    },
  ];
}

export function clampElo(elo: number): number {
  return Math.max(0, Math.min(MAX_ELO, Math.round(elo)));
}

export function getRankFromElo(rawElo: number): RankInfo {
  const elo = clampElo(rawElo);
  const idx = RANK_TIERS.findIndex((t) => elo >= t.minElo && elo <= t.maxElo);
  const tier = RANK_TIERS[idx >= 0 ? idx : 0];
  const tierIndex = idx >= 0 ? idx : 0;

  if (!tier.hasDivisions) {
    return {
      name: tier.name,
      division: 'I',
      fullName: tier.name,
      minElo: tier.minElo,
      maxElo: tier.maxElo,
      tierIndex,
      accentColor: tier.accentColor,
    };
  }

  const span = tier.maxElo - tier.minElo + 1;
  const progressInTier = elo - tier.minElo;
  const divisionSlot = Math.min(2, Math.floor((progressInTier / span) * 3));
  const divisions = ['III', 'II', 'I'];
  const division = divisions[divisionSlot];

  return {
    name: tier.name,
    division,
    fullName: `${tier.name} ${division}`,
    minElo: tier.minElo,
    maxElo: tier.maxElo,
    tierIndex,
    accentColor: tier.accentColor,
  };
}

export function getXpRequiredForLevel(level: number): number {
  return 200 + level * 120;
}

export function computeLevelState(totalXp: number): {
  level: number;
  xpTotal: number;
  xpIntoCurrentLevel: number;
  xpNeededForNext: number;
  xpRemainingForNext: number;
  progressPercent: number;
} {
  const safeTotal = Math.max(0, Math.floor(totalXp));
  let remaining = safeTotal;
  let level = 0;

  while (true) {
    const req = getXpRequiredForLevel(level);
    if (remaining < req) {
      return {
        level,
        xpTotal: safeTotal,
        xpIntoCurrentLevel: remaining,
        xpNeededForNext: req,
        xpRemainingForNext: Math.max(0, req - remaining),
        progressPercent: Math.min(100, Math.round((remaining / req) * 100)),
      };
    }
    remaining -= req;
    level += 1;
  }
}

export interface PlayerProgressSnapshot {
  elo: number;
  rank: RankInfo;
  nextRankTier: RankTierDef | null;
  eloProgressPct: number;
  eloToNextTier: number;
  levelState: ReturnType<typeof computeLevelState>;
  totalCorrect: number;
  totalWrong: number;
  totalAttempts: number;
  accuracyPct: number;
  totalMatches: number;
  totalTimeSeconds: number;
  bestStreak: number;
}

export function getPlayerProgressSnapshot(profile: UserProfile): PlayerProgressSnapshot {
  const elo = clampElo(profile.elo);
  const rank = getRankFromElo(elo);
  const nextRankTier =
    rank.tierIndex < RANK_TIERS.length - 1 ? RANK_TIERS[rank.tierIndex + 1] : null;

  const eloProgressPct = nextRankTier
    ? Math.min(
        100,
        Math.max(
          0,
          Math.round(((elo - rank.minElo) / (nextRankTier.minElo - rank.minElo)) * 100)
        )
      )
    : Math.min(100, Math.round((elo / MAX_ELO) * 100));

  const eloToNextTier = nextRankTier ? Math.max(0, nextRankTier.minElo - elo) : 0;
  const levelState = computeLevelState(profile.xp);

  const totalCorrect = Math.max(0, Math.floor(profile.totalCorrect));
  const totalWrong = Math.max(0, Math.floor(profile.totalWrong));
  const totalAttempts = totalCorrect + totalWrong;
  const accuracyPct = totalAttempts > 0 ? Math.round((totalCorrect / totalAttempts) * 100) : 0;

  return {
    elo,
    rank,
    nextRankTier,
    eloProgressPct,
    eloToNextTier,
    levelState,
    totalCorrect,
    totalWrong,
    totalAttempts,
    accuracyPct,
    totalMatches: Math.max(0, Math.floor(profile.totalMatches)),
    totalTimeSeconds: Math.max(0, Math.floor(profile.totalTimeSeconds)),
    bestStreak: Math.max(0, Math.floor(profile.bestStreak)),
  };
}

export function getMatchDurationSeconds(subMode: SubMode, difficulty: Difficulty): number {
  if (subMode === 'basico') {
    if (difficulty === 'facil') return 80;
    if (difficulty === 'normal') return 60;
    if (difficulty === 'dificil') return 40;
    return 30;
  }
  if (subMode === 'equacao') {
    if (difficulty === 'facil') return 120;
    if (difficulty === 'normal') return 90;
    if (difficulty === 'dificil') return 80;
    return 70;
  }
  // Mental uses 10s per question
  return 10;
}

export function getQuestionEloDelta(
  playMode: PlayMode,
  subMode: SubMode,
  difficulty: Difficulty,
  isCorrect: boolean,
  wrongPenalty = 1
): number {
  if (playMode !== 'ranked' && playMode !== 'mental') return 0;

  if (subMode === 'mental') {
    return isCorrect ? 5 : -Math.max(1, Math.abs(wrongPenalty));
  }

  if (!isCorrect) return 0;

  if (subMode === 'equacao') {
    if (difficulty === 'facil') return 50;
    if (difficulty === 'normal') return 75;
    if (difficulty === 'dificil') return 100;
    return 225;
  }

  // Basico Ranked: per correct answer
  if (difficulty === 'facil') return 5;
  if (difficulty === 'normal') return 10;
  if (difficulty === 'dificil') return 15;
  return 25;
}

export interface RewardComputationInput {
  playMode: PlayMode;
  subMode: SubMode;
  difficulty: Difficulty;
  correctCount: number;
  wrongCount: number;
  bestStreak: number;
  mentalLiveEloDelta: number;
  currentElo: number;
}

export function getPlayModeXpMultiplier(playMode: PlayMode): number {
  if (playMode === 'casual') return 0.5;
  if (playMode === 'treino') return 0.25;
  return 1;
}

export function getPerQuestionXp(
  playMode: PlayMode,
  subMode: SubMode,
  difficulty: Difficulty
): number {
  let base = 0;
  if (subMode === 'equacao') {
    base =
      difficulty === 'facil'
        ? 14
        : difficulty === 'normal'
        ? 32
        : difficulty === 'dificil'
        ? 58
        : 110;
  } else if (subMode === 'mental') {
    base = difficulty === 'facil' ? 3 : difficulty === 'normal' ? 8 : 15;
  } else {
    // Basico
    base =
      difficulty === 'facil'
        ? 3
        : difficulty === 'normal'
        ? 8
        : difficulty === 'dificil'
        ? 15
        : 28;
  }

  const mult = getPlayModeXpMultiplier(playMode);
  return Math.max(1, Math.round(base * mult));
}

export function computeMatchRewards(input: RewardComputationInput): {
  eloDelta: number;
  xpEarned: number;
} {
  const {
    playMode,
    subMode,
    difficulty,
    correctCount,
    wrongCount,
    bestStreak,
    mentalLiveEloDelta,
    currentElo,
  } = input;

  const totalAttempts = correctCount + wrongCount;
  const accuracy = totalAttempts > 0 ? correctCount / totalAttempts : 0;
  const isEloActive = playMode === 'ranked' || playMode === 'mental';
  const modeMultiplier = getPlayModeXpMultiplier(playMode);

  let rawXp = 0;

  if (subMode === 'equacao') {
    const basePerCorrect =
      difficulty === 'facil'
        ? 14
        : difficulty === 'normal'
        ? 32
        : difficulty === 'dificil'
        ? 58
        : 110;
    rawXp = correctCount * basePerCorrect;
  } else if (subMode === 'mental') {
    const basePerCorrect = difficulty === 'facil' ? 3 : difficulty === 'normal' ? 8 : 15;
    const streakBonus =
      bestStreak >= 10 ? Math.min(25, Math.floor(bestStreak / 5) * 3) : 0;
    rawXp = correctCount * basePerCorrect + streakBonus;
  } else {
    // Basico
    const basePerCorrect =
      difficulty === 'facil'
        ? 3
        : difficulty === 'normal'
        ? 8
        : difficulty === 'dificil'
        ? 15
        : 28;
    const accuracyBonus =
      difficulty !== 'facil' && correctCount >= 5 && accuracy >= 0.8
        ? difficulty === 'normal'
          ? 8
          : difficulty === 'dificil'
          ? 15
          : 30
        : 0;
    rawXp = correctCount * basePerCorrect + accuracyBonus;
  }

  let xpEarned = Math.round(rawXp * modeMultiplier);

  // Prevent rapid XP farming by quitting short/simple Fácil sessions early
  if (difficulty === 'facil' && correctCount < 3) {
    xpEarned = Math.min(xpEarned, correctCount * 2);
  }

  xpEarned = Math.max(0, Math.min(25000, xpEarned));

  if (!isEloActive) {
    return { eloDelta: 0, xpEarned };
  }

  let rawEloDelta = 0;

  if (subMode === 'mental') {
    rawEloDelta = mentalLiveEloDelta;
  } else if (subMode === 'equacao') {
    const perCorrectElo =
      difficulty === 'facil'
        ? 50
        : difficulty === 'normal'
        ? 75
        : difficulty === 'dificil'
        ? 100
        : 225;
    rawEloDelta = correctCount * perCorrectElo;
  } else {
    // Basico Ranked: per correct answer (+5 / +10 / +15 / +25)
    const perCorrectElo =
      difficulty === 'facil'
        ? 5
        : difficulty === 'normal'
        ? 10
        : difficulty === 'dificil'
        ? 15
        : 25;
    rawEloDelta = correctCount * perCorrectElo;
  }

  const nextElo = clampElo(currentElo + rawEloDelta);
  const actualDelta = nextElo - currentElo;

  return {
    eloDelta: actualDelta,
    xpEarned,
  };
}

export function computeRecreationalIqEstimate(profile: UserProfile): {
  score: number;
  bandLabel: string;
  confidenceLabel: string;
} {
  const totalAttempts = profile.totalCorrect + profile.totalWrong;
  if (totalAttempts === 0) {
    return {
      score: 100,
      bandLabel: 'Calibrando base inicial',
      confidenceLabel: 'Sem partidas registradas',
    };
  }

  const accuracy = profile.totalCorrect / totalAttempts;
  const eloComponent = (clampElo(profile.elo) / MAX_ELO) * 32;
  const accuracyComponent = (accuracy - 0.5) * 28;
  const streakComponent = Math.min(10, profile.bestStreak * 0.45);
  const experienceComponent = Math.min(8, Math.log10(profile.totalMatches + 1) * 4);

  const raw = Math.round(100 + eloComponent + accuracyComponent + streakComponent + experienceComponent);
  const score = Math.max(80, Math.min(160, raw));

  let bandLabel = 'Desempenho Sólido';
  if (score >= 140) bandLabel = 'Agilidade Analítica Excepcional';
  else if (score >= 125) bandLabel = 'Raciocínio Rápido Avançado';
  else if (score >= 112) bandLabel = 'Acima da Média nos Desafios';
  else if (score < 95) bandLabel = 'Em Construção de Base';

  const confidenceLabel =
    profile.totalMatches >= 15
      ? 'Base consistente'
      : profile.totalMatches >= 5
      ? 'Amostra moderada'
      : 'Amostra preliminar';

  return { score, bandLabel, confidenceLabel };
}

export function formatDurationCompact(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const seconds = s % 60;

  if (hours > 0) {
    return `${hours}h ${String(minutes).padStart(2, '0')}m`;
  }
  if (minutes > 0) {
    return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
  }
  return `${seconds}s`;
}

export function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const MEDAL_TIER_META: Record<
  MedalTier,
  {
    label: string;
    color: string;
    rimClass: string;
    bgClass: string;
    borderClass: string;
    textClass: string;
  }
> = {
  bronze: {
    label: 'Bronze',
    color: '#B45309',
    rimClass: 'from-amber-700 to-amber-900',
    bgClass: 'bg-amber-700/10 dark:bg-amber-600/12',
    borderClass: 'border-amber-700/35 dark:border-amber-500/35',
    textClass: 'text-amber-800 dark:text-amber-300',
  },
  prata: {
    label: 'Prata',
    color: '#64748B',
    rimClass: 'from-slate-400 to-slate-600',
    bgClass: 'bg-slate-500/10 dark:bg-slate-400/12',
    borderClass: 'border-slate-400/45 dark:border-slate-500/45',
    textClass: 'text-slate-700 dark:text-slate-200',
  },
  ouro: {
    label: 'Ouro',
    color: '#D97706',
    rimClass: 'from-amber-400 to-amber-600',
    bgClass: 'bg-amber-500/12 dark:bg-amber-400/12',
    borderClass: 'border-amber-500/45 dark:border-amber-400/45',
    textClass: 'text-amber-700 dark:text-amber-300',
  },
  platina: {
    label: 'Platina',
    color: '#0284C7',
    rimClass: 'from-sky-400 to-blue-600',
    bgClass: 'bg-sky-500/12 dark:bg-sky-400/12',
    borderClass: 'border-sky-500/45 dark:border-sky-400/45',
    textClass: 'text-sky-700 dark:text-sky-300',
  },
};

export const PLAYER_MEDALS: PlayerMedalDef[] = [
  {
    id: 'medal_batismo',
    title: 'Medalha de Batismo',
    description: 'Conclua sua primeira partida no Axioma.',
    tier: 'bronze',
    icon: 'flag',
  },
  {
    id: 'medal_centuriao',
    title: 'Centurião Numérico',
    description: 'Acerte 100 questões matemáticas acumuladas.',
    tier: 'bronze',
    icon: 'check',
  },
  {
    id: 'medal_mira_precisa',
    title: 'Mira Precisa',
    description: 'Conclua uma partida com 10+ acertos e pelo menos 90% de precisão.',
    tier: 'prata',
    icon: 'target',
  },
  {
    id: 'medal_reflexo_mental',
    title: 'Reflexo Relâmpago',
    description: 'Conclua 10 partidas no modo Mental.',
    tier: 'prata',
    icon: 'zap',
  },
  {
    id: 'medal_ritmo_15',
    title: 'Ritmo Inabalável',
    description: 'Alcance uma sequência de 15 acertos seguidos em uma partida.',
    tier: 'ouro',
    icon: 'flame',
  },
  {
    id: 'medal_algebrista',
    title: 'Algebrista Consagrado',
    description: 'Conclua 15 partidas no submodo Equação.',
    tier: 'ouro',
    icon: 'sigma',
  },
  {
    id: 'medal_veterano',
    title: 'Veterano da Arena',
    description: 'Complete 50 partidas em qualquer modo de jogo.',
    tier: 'ouro',
    icon: 'trophy',
  },
  {
    id: 'medal_vontade_ferro',
    title: 'Vontade de Ferro',
    description: 'Conclua 5 partidas Ranked na dificuldade Impossível.',
    tier: 'platina',
    icon: 'shield',
  },
];

const MEDAL_MAP = new Map<string, PlayerMedalDef>(PLAYER_MEDALS.map((m) => [m.id, m]));

export function getMedalById(medalId?: string): PlayerMedalDef | null {
  if (!medalId) return null;
  return MEDAL_MAP.get(medalId) ?? null;
}

export function evaluateSingleMatchMedalIds(input: {
  playMode: PlayMode;
  subMode: SubMode;
  difficulty: Difficulty;
  correctCount: number;
  wrongCount: number;
}): string[] {
  const earned: string[] = [];
  const total = input.correctCount + input.wrongCount;
  const accuracy = total > 0 ? input.correctCount / total : 0;
  if (input.correctCount >= 10 && accuracy >= 0.9) {
    earned.push('medal_mira_precisa');
  }
  return earned;
}

export function computePlayerMedals(
  profile: UserProfile,
  matches: MatchRecord[] = []
): PlayerMedalState[] {
  const storedUnlocked = new Set(profile.unlockedMedalIds ?? []);

  let mentalMatches = 0;
  let equacaoMatches = 0;
  let impossibleRankedMatches = 0;
  let hasHighAccuracyMatch = storedUnlocked.has('medal_mira_precisa');

  for (const m of matches) {
    if (m.playMode === 'mental' || m.subMode === 'mental') {
      mentalMatches += 1;
    }
    if (m.subMode === 'equacao') {
      equacaoMatches += 1;
    }
    if (m.playMode === 'ranked' && m.difficulty === 'impossivel') {
      impossibleRankedMatches += 1;
    }
    const attempts = m.correctCount + m.wrongCount;
    if (m.correctCount >= 10 && attempts > 0 && m.correctCount / attempts >= 0.9) {
      hasHighAccuracyMatch = true;
    }
  }

  const progressById: Record<string, { current: number; target: number }> = {
    medal_batismo: { current: Math.min(1, profile.totalMatches), target: 1 },
    medal_centuriao: { current: Math.min(100, profile.totalCorrect), target: 100 },
    medal_mira_precisa: { current: hasHighAccuracyMatch ? 1 : 0, target: 1 },
    medal_reflexo_mental: {
      current: storedUnlocked.has('medal_reflexo_mental') ? 10 : Math.min(10, mentalMatches),
      target: 10,
    },
    medal_ritmo_15: { current: Math.min(15, profile.bestStreak), target: 15 },
    medal_algebrista: {
      current: storedUnlocked.has('medal_algebrista') ? 15 : Math.min(15, equacaoMatches),
      target: 15,
    },
    medal_veterano: { current: Math.min(50, profile.totalMatches), target: 50 },
    medal_vontade_ferro: {
      current: storedUnlocked.has('medal_vontade_ferro')
        ? 5
        : Math.min(5, impossibleRankedMatches),
      target: 5,
    },
  };

  return PLAYER_MEDALS.map((def) => {
    const prog = progressById[def.id] ?? { current: 0, target: 1 };
    const unlocked = storedUnlocked.has(def.id) || prog.current >= prog.target;
    return {
      ...def,
      unlocked,
      current: unlocked ? prog.target : prog.current,
      target: prog.target,
    };
  });
}

export function resolveEquippedMedal(
  profile: UserProfile,
  matches: MatchRecord[] = []
): PlayerMedalDef | null {
  const def = getMedalById(profile.equippedMedalId);
  if (!def) return null;
  const states = computePlayerMedals(profile, matches);
  const match = states.find((m) => m.id === def.id);
  return match?.unlocked ? def : null;
}

export const TITLE_RARITY_META: Record<
  TitleRarity,
  {
    label: string;
    color: string;
    borderClass: string;
    bgClass: string;
    textClass: string;
  }
> = {
  comum: {
    label: 'Comum',
    color: '#64748B',
    borderClass: 'border-slate-300 dark:border-slate-700',
    bgClass: 'bg-slate-100/90 dark:bg-slate-800/80',
    textClass: 'text-slate-700 dark:text-slate-200',
  },
  raro: {
    label: 'Raro',
    color: '#0284C7',
    borderClass: 'border-sky-500/40',
    bgClass: 'bg-sky-500/10',
    textClass: 'text-sky-700 dark:text-sky-300',
  },
  epico: {
    label: 'Épico',
    color: '#7C3AED',
    borderClass: 'border-violet-500/45',
    bgClass: 'bg-violet-500/12',
    textClass: 'text-violet-700 dark:text-violet-300',
  },
  lendario: {
    label: 'Lendário',
    color: '#D97706',
    borderClass: 'border-amber-500/50',
    bgClass: 'bg-amber-500/12',
    textClass: 'text-amber-700 dark:text-amber-300',
  },
  mitico: {
    label: 'Mítico',
    color: '#E11D48',
    borderClass: 'border-rose-500/55',
    bgClass: 'bg-rose-500/12',
    textClass: 'text-rose-700 dark:text-rose-300',
  },
};

export const PLAYER_TITLES: PlayerTitleDef[] = [
  {
    id: 'mestre_calculos_1k',
    label: 'Mestre dos Cálculos',
    description: 'Acerte 1.000 questões matemáticas acumuladas.',
    rarity: 'raro',
  },
  {
    id: 'sequencia_30',
    label: 'Foco Impecável',
    description: 'Alcance uma sequência de 30 acertos seguidos sem errar.',
    rarity: 'epico',
  },
  {
    id: 'equacao_perfeita_10',
    label: 'Arquiteto das Equações',
    description: 'Termine uma partida de Equação com 100% de precisão (mín. 10 acertos).',
    rarity: 'epico',
  },
  {
    id: 'mental_35',
    label: 'Relâmpago Mental',
    description: 'Acerte 35+ questões em uma única partida do modo Mental.',
    rarity: 'epico',
  },
  {
    id: 'impossivel_15',
    label: 'Domador do Impossível',
    description: 'Acerte 15+ questões em uma partida Ranked Impossível.',
    rarity: 'lendario',
  },
  {
    id: 'patente_infinito',
    label: 'Axioma Infinito',
    description: 'Alcance a patente máxima Infinito (4.401+ Elo).',
    rarity: 'mitico',
  },
  {
    id: 'senhor_do_tempo',
    label: 'Senhor do Tempo',
    description: 'Acumule 24 horas de tempo total de jogo no Axioma.',
    rarity: 'mitico',
  },
];

const TITLE_MAP = new Map<string, PlayerTitleDef>(PLAYER_TITLES.map((t) => [t.id, t]));

export function getTitleById(titleId?: string): PlayerTitleDef | null {
  if (!titleId) return null;
  return TITLE_MAP.get(titleId) ?? null;
}

export function evaluateSingleMatchTitleIds(input: {
  playMode: PlayMode;
  subMode: SubMode;
  difficulty: Difficulty;
  correctCount: number;
  wrongCount: number;
}): string[] {
  const earned: string[] = [];
  if (input.subMode === 'mental' && input.correctCount >= 35) {
    earned.push('mental_35');
  }
  if (input.subMode === 'equacao' && input.correctCount >= 10 && input.wrongCount === 0) {
    earned.push('equacao_perfeita_10');
  }
  if (
    input.playMode === 'ranked' &&
    input.difficulty === 'impossivel' &&
    input.correctCount >= 15
  ) {
    earned.push('impossivel_15');
  }
  return earned;
}

export function computePlayerTitles(
  profile: UserProfile,
  matches: MatchRecord[] = []
): PlayerTitleState[] {
  const storedUnlocked = new Set(profile.unlockedTitleIds ?? []);

  let bestMentalCorrect = storedUnlocked.has('mental_35') ? 35 : 0;
  let hasPerfectEquacao = storedUnlocked.has('equacao_perfeita_10');
  let bestImpossibleCorrect = storedUnlocked.has('impossivel_15') ? 15 : 0;

  for (const m of matches) {
    if (m.subMode === 'mental' && m.correctCount > bestMentalCorrect) {
      bestMentalCorrect = m.correctCount;
    }
    if (m.subMode === 'equacao' && m.correctCount >= 10 && m.wrongCount === 0) {
      hasPerfectEquacao = true;
    }
    if (
      m.playMode === 'ranked' &&
      m.difficulty === 'impossivel' &&
      m.correctCount > bestImpossibleCorrect
    ) {
      bestImpossibleCorrect = m.correctCount;
    }
  }

  const elo = clampElo(profile.elo);
  const totalPlaySeconds = Math.max(0, Math.floor(profile.totalTimeSeconds));
  const twentyFourHoursSeconds = 24 * 3600;

  const progressById: Record<string, { current: number; target: number }> = {
    mestre_calculos_1k: { current: Math.min(1000, profile.totalCorrect), target: 1000 },
    sequencia_30: { current: Math.min(30, profile.bestStreak), target: 30 },
    equacao_perfeita_10: { current: hasPerfectEquacao ? 1 : 0, target: 1 },
    mental_35: { current: Math.min(35, bestMentalCorrect), target: 35 },
    impossivel_15: { current: Math.min(15, bestImpossibleCorrect), target: 15 },
    patente_infinito: { current: Math.min(4401, elo), target: 4401 },
    senhor_do_tempo: {
      current: Math.min(twentyFourHoursSeconds, totalPlaySeconds),
      target: twentyFourHoursSeconds,
    },
  };

  return PLAYER_TITLES.map((def) => {
    const prog = progressById[def.id] ?? { current: 0, target: 1 };
    const unlocked = storedUnlocked.has(def.id) || prog.current >= prog.target;
    return {
      ...def,
      unlocked,
      current: unlocked ? prog.target : prog.current,
      target: prog.target,
      progressLabel:
        def.id === 'senhor_do_tempo'
          ? `${formatDurationCompact(unlocked ? twentyFourHoursSeconds : totalPlaySeconds)} / 24h`
          : undefined,
    };
  });
}

export function resolveEquippedTitle(
  profile: UserProfile,
  matches: MatchRecord[] = []
): PlayerTitleDef | null {
  const def = getTitleById(profile.equippedTitleId);
  if (!def) return null;
  const states = computePlayerTitles(profile, matches);
  const match = states.find((t) => t.id === def.id);
  return match?.unlocked ? def : null;
}

