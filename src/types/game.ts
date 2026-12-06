export type PlayMode = 'ranked' | 'casual' | 'mental' | 'treino';
export type SubMode = 'basico' | 'mental' | 'equacao';
export type MentalDifficulty = 'facil' | 'normal' | 'dificil';
export type Difficulty = MentalDifficulty | 'impossivel';
export type ThemeMode = 'light' | 'dark';
export type ActivePage = 'home' | 'learn' | 'ranks' | 'friends' | 'profile' | 'settings';
export type TitleRarity = 'comum' | 'raro' | 'epico' | 'lendario' | 'mitico';

export interface PlayerTitleDef {
  id: string;
  label: string;
  description: string;
  rarity: TitleRarity;
}

export interface PlayerTitleState extends PlayerTitleDef {
  unlocked: boolean;
  current: number;
  target: number;
  progressLabel?: string;
}

export type MedalTier = 'bronze' | 'prata' | 'ouro' | 'platina';

export type MedalIconId =
  | 'flag'
  | 'check'
  | 'target'
  | 'zap'
  | 'flame'
  | 'sigma'
  | 'trophy'
  | 'shield';

export interface PlayerMedalDef {
  id: string;
  title: string;
  description: string;
  tier: MedalTier;
  icon: MedalIconId;
}

export interface PlayerMedalState extends PlayerMedalDef {
  unlocked: boolean;
  current: number;
  target: number;
}

export interface UserPreferences {
  theme: ThemeMode;
  soundEnabled: boolean;
  showTimerWarning: boolean;
  mentalDefaultDifficulty: MentalDifficulty;
}

export interface UserProfile {
  uid: string;
  friendCode?: string;
  displayName: string;
  photoUrl: string;
  elo: number;
  xp: number;
  level: number;
  totalCorrect: number;
  totalWrong: number;
  totalMatches: number;
  totalTimeSeconds: number;
  bestStreak: number;
  preferences: UserPreferences;
  equippedTitleId?: string;
  unlockedTitleIds?: string[];
  equippedMedalId?: string;
  unlockedMedalIds?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PublicProfile {
  uid: string;
  friendCode: string;
  displayName: string;
  photoUrl: string;
  elo: number;
  level: number;
  equippedTitleId: string;
  equippedMedalId: string;
  xp?: number;
  totalCorrect?: number;
  totalWrong?: number;
  totalMatches?: number;
  totalTimeSeconds?: number;
  bestStreak?: number;
  unlockedTitleIds?: string[];
  unlockedMedalIds?: string[];
  updatedAt?: unknown;
}

export type FriendshipStatus = 'pending' | 'accepted';

export interface FriendshipRecord {
  friendshipId: string;
  requesterId: string;
  recipientId: string;
  participants: [string, string];
  status: FriendshipStatus;
  lastMessageText?: string;
  lastMessageSenderId?: string;
  lastMessageAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FriendChatMessage {
  messageId: string;
  friendshipId: string;
  senderId: string;
  text: string;
  createdAt?: unknown;
}

export type ChallengeStatus =
  | 'pending'
  | 'in_progress'
  | 'completed'
  | 'declined'
  | 'cancelled';

export interface MentalChallenge {
  challengeId: string;
  challengerId: string;
  opponentId: string;
  participants: [string, string];
  subMode: 'mental';
  difficulty: MentalDifficulty;
  seed: number;
  questionCount: number;
  status: ChallengeStatus;
  winnerId: string;
  challengerProgress: number;
  challengerCorrect: number;
  challengerWrong: number;
  challengerStreak: number;
  challengerDurationMs: number;
  challengerFinished: boolean;
  opponentProgress: number;
  opponentCorrect: number;
  opponentWrong: number;
  opponentStreak: number;
  opponentDurationMs: number;
  opponentFinished: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MatchRecord {
  matchId: string;
  userId: string;
  playMode: PlayMode;
  subMode: SubMode;
  difficulty: Difficulty;
  correctCount: number;
  wrongCount: number;
  durationSeconds: number;
  eloBefore: number;
  eloAfter: number;
  eloDelta: number;
  xpEarned: number;
  levelBefore: number;
  levelAfter: number;
  bestStreak: number;
  createdAt?: unknown;
}

export interface RankInfo {
  name: string;
  division: string;
  fullName: string;
  minElo: number;
  maxElo: number;
  tierIndex: number;
  accentColor: string;
}

export type QuestionKind = 'single' | 'system_xy' | 'quadratic_roots';

export interface MathQuestion {
  id: string;
  prompt: string;
  secondaryPrompt?: string;
  helperLabel: string;
  kind: QuestionKind;
  expectedValues: number[]; // [ans] for single, [x, y] for system, [r1, r2] for quadratic
  formattedAnswer: string;
  eloPenaltyOnWrong: number; // used in Mental mode (-1 or -2)
  learningTip?: string;
  explanationSteps?: string[];
}

export interface MatchMistake {
  id: string;
  question: MathQuestion;
  userAnswer: string;
  timedOut: boolean;
}

export interface MatchConfig {
  playMode: PlayMode;
  subMode: SubMode;
  difficulty: Difficulty;
}

export interface MatchSummary {
  matchId: string;
  config: MatchConfig;
  correctCount: number;
  wrongCount: number;
  durationSeconds: number;
  eloBefore: number;
  eloAfter: number;
  eloDelta: number;
  xpEarned: number;
  levelBefore: number;
  levelAfter: number;
  bestStreak: number;
  newlyUnlockedTitleIds?: string[];
  newlyUnlockedMedalIds?: string[];
}
