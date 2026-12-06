import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Delete,
  Flame,
  Lightbulb,
  Play,
  RotateCcw,
  Sparkles,
  Swords,
  Trophy,
  Users,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import type {
  MatchMistake,
  MentalChallenge,
  MentalDifficulty,
  PublicProfile,
  UserProfile,
} from '../types/game';
import { generateSeededMentalSequence, validateMathAnswer } from '../lib/mathEngine';
import { DIFFICULTY_LABELS, getRankFromElo } from '../lib/progression';
import { soundEngine } from '../lib/sound';
import {
  acceptMentalChallenge,
  cancelMentalChallenge,
  declineMentalChallenge,
  finishChallengeTurn,
  subscribeChallengeById,
  subscribePublicProfile,
  updateChallengeProgress,
} from '../services/friendsService';
import { commitMatchResult } from '../services/userService';
import { RankBadge } from './RankBadge';

interface ChallengeArenaProps {
  profile: UserProfile;
  challengeId: string;
  opponentFallback?: PublicProfile | null;
  onExitToFriends: () => void;
  onPlayRematch: (opponentId: string, difficulty: MentalDifficulty) => Promise<void>;
}

const QUESTION_TIME_BASE_SEC = 10;

export const ChallengeArena: React.FC<ChallengeArenaProps> = ({
  profile,
  challengeId,
  opponentFallback = null,
  onExitToFriends,
  onPlayRematch,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const [challenge, setChallenge] = useState<MentalChallenge | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [opponentProfile, setOpponentProfile] = useState<PublicProfile | null>(opponentFallback);
  const [busyAction, setBusyAction] = useState(false);

  // Active 1v1 gameplay state
  const [currentIdx, setCurrentIdx] = useState(0);
  const [inputA, setInputA] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(QUESTION_TIME_BASE_SEC);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [mistakes, setMistakes] = useState<MatchMistake[]>([]);
  const [feedback, setFeedback] = useState<{
    id: string;
    correct: boolean;
    label: string;
  } | null>(null);
  const [localFinished, setLocalFinished] = useState(false);
  const [earnedXp, setEarnedXp] = useState<number | null>(null);
  const [showReview, setShowReview] = useState(false);
  const [reviewIndex, setReviewIndex] = useState(0);
  const [reviewAllMode, setReviewAllMode] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 639px)').matches : false
  );
  const [useMobileMathPad, setUseMobileMathPad] = useState(true);

  const isMathPadActive = isMobileViewport && useMobileMathPad;

  const inputRef = useRef<HTMLInputElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const startMsRef = useRef<number | null>(null);
  const deadlineMsRef = useRef<number>(Date.now() + QUESTION_TIME_BASE_SEC * 1000);
  const finishingRef = useRef(false);
  const statsRef = useRef({
    currentIdx: 0,
    correctCount: 0,
    wrongCount: 0,
    streak: 0,
    bestStreak: 0,
  });

  useEffect(() => {
    statsRef.current = { currentIdx, correctCount, wrongCount, streak, bestStreak };
  }, [currentIdx, correctCount, wrongCount, streak, bestStreak]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 639px)');
    const syncViewport = () => setIsMobileViewport(mq.matches);
    syncViewport();
    mq.addEventListener('change', syncViewport);
    return () => mq.removeEventListener('change', syncViewport);
  }, []);

  // Subscribe live to challenge document
  useEffect(() => {
    setLoaded(false);
    const unsub = subscribeChallengeById(
      challengeId,
      (data) => {
        setChallenge(data);
        setLoaded(true);
      },
      () => {
        setLoaded(true);
      }
    );
    return () => unsub();
  }, [challengeId]);

  const role: 'challenger' | 'opponent' =
    challenge?.challengerId === profile.uid ? 'challenger' : 'opponent';
  const otherUid =
    challenge == null
      ? null
      : role === 'challenger'
      ? challenge.opponentId
      : challenge.challengerId;

  useEffect(() => {
    if (!otherUid) return;
    const unsub = subscribePublicProfile(otherUid, (pub) => {
      if (pub) setOpponentProfile(pub);
    });
    return () => unsub();
  }, [otherUid]);

  const questions = useMemo(() => {
    if (!challenge) return [];
    return generateSeededMentalSequence(
      challenge.difficulty,
      challenge.seed,
      challenge.questionCount
    );
  }, [challenge?.difficulty, challenge?.seed, challenge?.questionCount]);

  const myRemoteFinished =
    challenge == null
      ? false
      : role === 'challenger'
      ? challenge.challengerFinished
      : challenge.opponentFinished;

  const isPlaying =
    challenge?.status === 'in_progress' && !localFinished && !myRemoteFinished;

  // Start clock when match enters in_progress
  useEffect(() => {
    if (isPlaying && startMsRef.current === null) {
      startMsRef.current = Date.now();
      deadlineMsRef.current = Date.now() + QUESTION_TIME_BASE_SEC * 1000;
      setSecondsLeft(QUESTION_TIME_BASE_SEC);
    }
  }, [isPlaying]);

  useEffect(() => {
    if (isPlaying && !isMathPadActive) {
      inputRef.current?.focus({ preventScroll: true });
    }
  }, [currentIdx, isPlaying, isMathPadActive]);

  const triggerCardMotion = useCallback(
    (isCorrect: boolean) => {
      if (shouldReduceMotion || !cardRef.current || typeof cardRef.current.animate !== 'function') {
        return;
      }
      cardRef.current.animate(
        isCorrect
          ? [{ transform: 'scale(1)' }, { transform: 'scale(1.012)' }, { transform: 'scale(1)' }]
          : [
              { transform: 'translateX(0px)' },
              { transform: 'translateX(-6px)' },
              { transform: 'translateX(6px)' },
              { transform: 'translateX(0px)' },
            ],
        { duration: 240, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
      );
    },
    [shouldReduceMotion]
  );

  const finalizePlayerTurn = useCallback(
    async (finalCorrect: number, finalWrong: number, finalBestStreak: number) => {
      if (!challenge || finishingRef.current) return;
      finishingRef.current = true;
      setLocalFinished(true);
      const durationMs = Math.max(500, Date.now() - (startMsRef.current ?? Date.now()));

      try {
        await finishChallengeTurn({
          challengeId: challenge.challengeId,
          role,
          progress: challenge.questionCount,
          correct: finalCorrect,
          wrong: finalWrong,
          streak: finalBestStreak,
          durationMs,
        });

        // Commit XP & stats as casual mental so Ranked Elo stays unaffected
        const summary = await commitMatchResult({
          uid: profile.uid,
          matchId: `ch_${challenge.challengeId}_${profile.uid.slice(0, 8)}`,
          config: {
            playMode: 'casual',
            subMode: 'mental',
            difficulty: challenge.difficulty,
          },
          correctCount: finalCorrect,
          wrongCount: finalWrong,
          durationSeconds: Math.max(1, Math.round(durationMs / 1000)),
          bestStreak: finalBestStreak,
          mentalLiveEloDelta: 0,
          eloBefore: profile.elo,
        });
        setEarnedXp(summary.xpEarned);
        soundEngine.playFinish(profile.preferences.soundEnabled);
      } catch {
        soundEngine.playFinish(profile.preferences.soundEnabled);
      }
    },
    [challenge, profile.elo, profile.preferences.soundEnabled, profile.uid, role]
  );

  const advanceOrFinish = useCallback(
    (
      nextCorrect: number,
      nextWrong: number,
      nextStreak: number,
      nextBestStreak: number,
      wasCorrect: boolean
    ) => {
      if (!challenge) return;
      const nextIndex = statsRef.current.currentIdx + 1;
      const elapsedMs = Date.now() - (startMsRef.current ?? Date.now());

      if (nextIndex >= challenge.questionCount) {
        void finalizePlayerTurn(nextCorrect, nextWrong, nextBestStreak);
        return;
      }

      statsRef.current.currentIdx = nextIndex;
      setCurrentIdx(nextIndex);
      setInputA('');
      const nextDurationSec = wasCorrect ? QUESTION_TIME_BASE_SEC + 1 : QUESTION_TIME_BASE_SEC;
      deadlineMsRef.current = Date.now() + nextDurationSec * 1000;
      setSecondsLeft(nextDurationSec);

      void updateChallengeProgress({
        challengeId: challenge.challengeId,
        role,
        progress: nextIndex,
        correct: nextCorrect,
        wrong: nextWrong,
        streak: nextBestStreak,
        durationMs: elapsedMs,
      });
    },
    [challenge, finalizePlayerTurn, role]
  );

  // Question countdown loop
  useEffect(() => {
    if (!isPlaying || !challenge) return;

    const interval = window.setInterval(() => {
      if (finishingRef.current) return;
      const remainingMs = deadlineMsRef.current - Date.now();
      const remainingSec = Math.max(0, Math.ceil(remainingMs / 1000));
      setSecondsLeft((prev) => (prev === remainingSec ? prev : remainingSec));

      if (remainingMs <= 0) {
        const q = questions[statsRef.current.currentIdx];
        if (!q) return;
        const nextWrong = statsRef.current.wrongCount + 1;
        statsRef.current.wrongCount = nextWrong;
        statsRef.current.streak = 0;

        setWrongCount(nextWrong);
        setStreak(0);
        setMistakes((prev) =>
          prev.some((m) => m.id === q.id)
            ? prev
            : [
                ...prev,
                {
                  id: q.id,
                  question: q,
                  userAnswer: 'Tempo esgotado',
                  timedOut: true,
                },
              ]
        );
        soundEngine.playWrong(profile.preferences.soundEnabled);
        triggerCardMotion(false);
        setFeedback({
          id: `timeout-${Date.now()}`,
          correct: false,
          label: `Tempo esgotado · Resposta: ${q.formattedAnswer}`,
        });
        advanceOrFinish(
          statsRef.current.correctCount,
          nextWrong,
          0,
          statsRef.current.bestStreak,
          false
        );
      }
    }, 100);

    return () => window.clearInterval(interval);
  }, [
    advanceOrFinish,
    challenge,
    isPlaying,
    profile.preferences.soundEnabled,
    questions,
    triggerCardMotion,
  ]);

  const submitAnswer = () => {
    if (!isPlaying || finishingRef.current) return;
    const q = questions[currentIdx];
    if (!q || !inputA.trim()) return;

    const isCorrect = validateMathAnswer(q, inputA, '');
    if (isCorrect) {
      const nextCorrect = correctCount + 1;
      const nextStreak = streak + 1;
      const nextBest = Math.max(bestStreak, nextStreak);
      statsRef.current.correctCount = nextCorrect;
      statsRef.current.streak = nextStreak;
      statsRef.current.bestStreak = nextBest;

      setCorrectCount(nextCorrect);
      setStreak(nextStreak);
      setBestStreak(nextBest);
      soundEngine.playCorrect(profile.preferences.soundEnabled);
      triggerCardMotion(true);
      setFeedback({
        id: `ok-${Date.now()}`,
        correct: true,
        label: 'Correto! (+1s bônus)',
      });
      advanceOrFinish(nextCorrect, wrongCount, nextStreak, nextBest, true);
    } else {
      const nextWrong = wrongCount + 1;
      statsRef.current.wrongCount = nextWrong;
      statsRef.current.streak = 0;

      setWrongCount(nextWrong);
      setStreak(0);
      setMistakes((prev) => [
        ...prev,
        {
          id: q.id,
          question: q,
          userAnswer: inputA.trim(),
          timedOut: false,
        },
      ]);
      soundEngine.playWrong(profile.preferences.soundEnabled);
      triggerCardMotion(false);
      setFeedback({
        id: `err-${Date.now()}`,
        correct: false,
        label: `Incorreto · Resposta: ${q.formattedAnswer}`,
      });
      advanceOrFinish(correctCount, nextWrong, 0, bestStreak, false);
    }

    if (!isMathPadActive) {
      inputRef.current?.focus({ preventScroll: true });
    }
  };

  if (!loaded) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
        Sincronizando desafio mental...
      </div>
    );
  }

  if (!challenge) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center space-y-4">
          <p className="text-base font-bold text-slate-900 dark:text-slate-50">
            Desafio não encontrado
          </p>
          <button
            type="button"
            onClick={onExitToFriends}
            className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold cursor-pointer"
          >
            Voltar para Amigos
          </button>
        </div>
      </div>
    );
  }

  const oppName = opponentProfile?.displayName ?? 'Amigo';
  const oppRank = getRankFromElo(opponentProfile?.elo ?? 0);
  const myRank = getRankFromElo(profile.elo);

  const oppProgress =
    role === 'challenger' ? challenge.opponentProgress : challenge.challengerProgress;
  const oppCorrect =
    role === 'challenger' ? challenge.opponentCorrect : challenge.challengerCorrect;
  const oppWrong =
    role === 'challenger' ? challenge.opponentWrong : challenge.challengerWrong;
  const oppStreak =
    role === 'challenger' ? challenge.opponentStreak : challenge.challengerStreak;
  const oppDurationMs =
    role === 'challenger' ? challenge.opponentDurationMs : challenge.challengerDurationMs;
  const oppFinished =
    role === 'challenger' ? challenge.opponentFinished : challenge.challengerFinished;

  const myRemoteCorrect =
    role === 'challenger' ? challenge.challengerCorrect : challenge.opponentCorrect;
  const myRemoteWrong =
    role === 'challenger' ? challenge.challengerWrong : challenge.opponentWrong;
  const myRemoteStreak =
    role === 'challenger' ? challenge.challengerStreak : challenge.opponentStreak;
  const myRemoteDurationMs =
    role === 'challenger' ? challenge.challengerDurationMs : challenge.opponentDurationMs;

  // Pending state (Waiting Lobby / Accept Screen)
  if (challenge.status === 'pending') {
    const isChallenger = role === 'challenger';
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6 text-center"
        >
          <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            <Zap className="w-4 h-4" />
            <span>Desafio 1v1 · Modo Mental ({DIFFICULTY_LABELS[challenge.difficulty]})</span>
          </div>

          <div className="flex items-center justify-center gap-5 sm:gap-8 py-2">
            <div className="space-y-1.5 text-center">
              <div className="w-14 h-14 mx-auto rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 overflow-hidden flex items-center justify-center">
                {profile.photoUrl ? (
                  <img
                    src={profile.photoUrl}
                    alt={profile.displayName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Users className="w-6 h-6 text-slate-400" />
                )}
              </div>
              <p className="text-sm font-bold text-slate-900 dark:text-slate-50 truncate max-w-[120px]">
                {profile.displayName}
              </p>
              <RankBadge rank={myRank} size="xs" />
            </div>

            <div className="w-10 h-10 rounded-full bg-amber-500/12 border border-amber-500/35 text-amber-500 flex items-center justify-center shrink-0">
              <Swords className="w-5 h-5" />
            </div>

            <div className="space-y-1.5 text-center">
              <div className="w-14 h-14 mx-auto rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 overflow-hidden flex items-center justify-center">
                {opponentProfile?.photoUrl ? (
                  <img
                    src={opponentProfile.photoUrl}
                    alt={oppName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Users className="w-6 h-6 text-slate-400" />
                )}
              </div>
              <p className="text-sm font-bold text-slate-900 dark:text-slate-50 truncate max-w-[120px]">
                {oppName}
              </p>
              <RankBadge rank={oppRank} size="xs" />
            </div>
          </div>

          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            {isChallenger
              ? `Convite enviado! A partida começará automaticamente assim que ${oppName} aceitar.`
              : `${oppName} te desafiou para uma bateria de ${challenge.questionCount} contas idênticas no Modo Mental.`}
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            {isChallenger ? (
              <>
                <button
                  type="button"
                  onClick={onExitToFriends}
                  className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Voltar aos Amigos</span>
                </button>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={async () => {
                    setBusyAction(true);
                    try {
                      await cancelMentalChallenge(challenge.challengeId);
                      onExitToFriends();
                    } finally {
                      setBusyAction(false);
                    }
                  }}
                  className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Cancelar Desafio</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={async () => {
                    setBusyAction(true);
                    try {
                      await declineMentalChallenge(challenge.challengeId);
                      onExitToFriends();
                    } finally {
                      setBusyAction(false);
                    }
                  }}
                  className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                >
                  Recusar
                </button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  disabled={busyAction}
                  onClick={async () => {
                    setBusyAction(true);
                    try {
                      await acceptMentalChallenge(challenge.challengeId);
                    } finally {
                      setBusyAction(false);
                    }
                  }}
                  className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Aceitar e Começar</span>
                </motion.button>
              </>
            )}
          </div>
        </motion.div>
      </div>
    );
  }

  // Declined / Cancelled state
  if (challenge.status === 'declined' || challenge.status === 'cancelled') {
    return (
      <div className="max-w-xl mx-auto px-4 py-12">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center space-y-4">
          <p className="text-lg font-bold text-slate-900 dark:text-slate-50">
            {challenge.status === 'declined' ? 'Desafio recusado' : 'Desafio cancelado'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Você pode enviar outro convite no Modo Mental a qualquer momento na sua lista de amigos.
          </p>
          <button
            type="button"
            onClick={onExitToFriends}
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
          >
            Voltar para Amigos
          </button>
        </div>
      </div>
    );
  }

  // Post-player-turn / Completed Summary
  if (localFinished || myRemoteFinished || challenge.status === 'completed') {
    const finalMyCorrect = myRemoteFinished ? myRemoteCorrect : correctCount;
    const finalMyWrong = myRemoteFinished ? myRemoteWrong : wrongCount;
    const finalMyStreak = myRemoteFinished ? myRemoteStreak : bestStreak;
    const finalMyDurationSec = Math.max(
      1,
      Math.round((myRemoteFinished ? myRemoteDurationMs : 1000) / 1000)
    );
    const finalOppDurationSec = Math.max(1, Math.round(oppDurationMs / 1000));

    const isCompleted = challenge.status === 'completed';
    const isWin = isCompleted && challenge.winnerId === profile.uid;
    const isDraw = isCompleted && challenge.winnerId === 'draw';

    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-8 space-y-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <p className="text-xs font-mono uppercase tracking-wider text-amber-600 dark:text-amber-400 font-semibold">
                Desafio 1v1 · Modo Mental · {DIFFICULTY_LABELS[challenge.difficulty]}
              </p>
              <h2 className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-slate-50 flex items-center gap-2">
                {isCompleted ? (
                  isWin ? (
                    <>
                      <Trophy className="w-6 h-6 text-amber-500" />
                      <span>Vitória no Desafio!</span>
                    </>
                  ) : isDraw ? (
                    <span>Empate Técnico!</span>
                  ) : (
                    <span>{oppName} venceu o duelo</span>
                  )
                ) : (
                  <span>Bateria Concluída!</span>
                )}
              </h2>
            </div>

            {earnedXp !== null && (
              <div className="text-left sm:text-right">
                <p className="text-xs text-slate-500 dark:text-slate-400">Recompensa</p>
                <p className="text-lg font-extrabold font-mono text-blue-600 dark:text-blue-400">
                  +{earnedXp} XP · 0 Elo Ranked
                </p>
              </div>
            )}
          </div>

          {!isCompleted && (
            <div className="p-4 rounded-xl border border-amber-500/35 bg-amber-500/8 flex items-center justify-between gap-4">
              <div className="space-y-0.5">
                <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
                  Aguardando {oppName} finalizar...
                </p>
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  Progresso ao vivo: {oppProgress}/{challenge.questionCount} questões ({oppCorrect} acertos)
                </p>
              </div>
              <div className="w-24 h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden shrink-0">
                <motion.div
                  animate={{ scaleX: Math.max(0.05, oppProgress / challenge.questionCount) }}
                  className="h-full w-full bg-amber-500 rounded-full"
                  style={{ transformOrigin: 'left' }}
                />
              </div>
            </div>
          )}

          {/* Head-to-Head Comparison */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div
              className={`p-4 rounded-xl border space-y-3 ${
                isWin
                  ? 'border-emerald-500/50 bg-emerald-500/5'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-slate-900 dark:text-slate-50 truncate">
                  {profile.displayName} (Você)
                </span>
                {isWin && (
                  <span className="text-[11px] font-mono font-bold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" />
                    Vencedor
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2 text-center font-mono">
                <div className="p-2 rounded-lg bg-white dark:bg-slate-900">
                  <p className="text-[10px] text-slate-500">Acertos</p>
                  <p className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                    {finalMyCorrect}
                  </p>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-slate-900">
                  <p className="text-[10px] text-slate-500">Erros</p>
                  <p className="text-lg font-extrabold text-rose-600 dark:text-rose-400">
                    {finalMyWrong}
                  </p>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-slate-900">
                  <p className="text-[10px] text-slate-500">Tempo</p>
                  <p className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
                    {finalMyDurationSec}s
                  </p>
                </div>
              </div>
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                Melhor sequência: {finalMyStreak}x
              </p>
            </div>

            <div
              className={`p-4 rounded-xl border space-y-3 ${
                isCompleted && challenge.winnerId === otherUid
                  ? 'border-amber-500/50 bg-amber-500/5'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-slate-900 dark:text-slate-50 truncate">
                  {oppName}
                </span>
                {isCompleted && challenge.winnerId === otherUid && (
                  <span className="text-[11px] font-mono font-bold text-amber-600 dark:text-amber-400 inline-flex items-center gap-1">
                    <Trophy className="w-3.5 h-3.5" />
                    Vencedor
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2 text-center font-mono">
                <div className="p-2 rounded-lg bg-white dark:bg-slate-900">
                  <p className="text-[10px] text-slate-500">Acertos</p>
                  <p className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                    {oppCorrect}
                  </p>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-slate-900">
                  <p className="text-[10px] text-slate-500">Erros</p>
                  <p className="text-lg font-extrabold text-rose-600 dark:text-rose-400">
                    {oppWrong}
                  </p>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-slate-900">
                  <p className="text-[10px] text-slate-500">Tempo</p>
                  <p className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
                    {oppFinished ? `${finalOppDurationSec}s` : '—'}
                  </p>
                </div>
              </div>
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                Melhor sequência: {oppStreak}x
              </p>
            </div>
          </div>

          {/* Optional Error Review */}
          {mistakes.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 overflow-hidden">
              <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/12 border border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <BookOpen className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Revisar erros e aprender ({mistakes.length})
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Veja o passo a passo de cada conta mental que você errou.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setReviewIndex(0);
                    setShowReview((p) => !p);
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <span>{showReview ? 'Fechar revisão' : 'Revisar erros'}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${showReview ? 'rotate-180' : ''}`}
                  />
                </button>
              </div>

              <AnimatePresence initial={false}>
                {showReview && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="border-t border-slate-200 dark:border-slate-800 p-4 space-y-4 bg-white dark:bg-slate-900/80"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => setReviewAllMode(false)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                            !reviewAllMode
                              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-sm'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          Passo a passo
                        </button>
                        <button
                          type="button"
                          onClick={() => setReviewAllMode(true)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                            reviewAllMode
                              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-sm'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          Ver todos ({mistakes.length})
                        </button>
                      </div>

                      {!reviewAllMode && mistakes.length > 1 && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setReviewIndex((i) => Math.max(0, i - 1))}
                            disabled={reviewIndex === 0}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <span className="text-xs font-mono tabular-nums px-1.5">
                            {reviewIndex + 1} / {mistakes.length}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setReviewIndex((i) => Math.min(mistakes.length - 1, i + 1))
                            }
                            disabled={reviewIndex >= mistakes.length - 1}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="space-y-3">
                      {(reviewAllMode
                        ? mistakes.map((m, idx) => ({ item: m, idx }))
                        : [
                            {
                              item: mistakes[Math.min(reviewIndex, mistakes.length - 1)],
                              idx: Math.min(reviewIndex, mistakes.length - 1),
                            },
                          ]
                      ).map(({ item: mistake, idx }) => (
                        <div
                          key={`${mistake.id}-${idx}`}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 p-4 space-y-3"
                        >
                          <p className="text-lg font-bold font-mono text-slate-900 dark:text-slate-50">
                            {mistake.question.prompt}
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                            <div className="p-2 rounded-lg bg-rose-500/8 border border-rose-500/25">
                              <span className="text-rose-600 dark:text-rose-400 font-mono font-bold">
                                Sua resposta: {mistake.userAnswer}
                              </span>
                            </div>
                            <div className="p-2 rounded-lg bg-emerald-500/8 border border-emerald-500/25">
                              <span className="text-emerald-600 dark:text-emerald-400 font-mono font-bold">
                                Correta: {mistake.question.formattedAnswer}
                              </span>
                            </div>
                          </div>
                          {mistake.question.learningTip && (
                            <div className="p-2.5 rounded-lg bg-blue-500/8 border border-blue-500/25 flex items-start gap-2 text-xs text-slate-700 dark:text-slate-200">
                              <Lightbulb className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                              <span>{mistake.question.learningTip}</span>
                            </div>
                          )}
                          {mistake.question.explanationSteps && (
                            <ol className="space-y-1 text-xs font-mono text-slate-700 dark:text-slate-200">
                              {mistake.question.explanationSteps.map((s, sIdx) => (
                                <li key={`${mistake.id}-s-${sIdx}`}>
                                  <span className="text-blue-600 dark:text-blue-400 font-bold mr-1.5">
                                    {sIdx + 1}.
                                  </span>
                                  {s}
                                </li>
                              ))}
                            </ol>
                          )}
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={onExitToFriends}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Voltar aos Amigos
            </button>
            {otherUid && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                disabled={busyAction}
                onClick={async () => {
                  setBusyAction(true);
                  try {
                    await onPlayRematch(otherUid, challenge.difficulty);
                  } finally {
                    setBusyAction(false);
                  }
                }}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Revanche (Mental)</span>
              </motion.button>
            )}
          </div>
        </motion.div>
      </div>
    );
  }

  // Active 1v1 Gameplay View
  const activeQuestion = questions[currentIdx];
  if (!activeQuestion) return null;

  return (
    <div className="max-w-3xl mx-auto px-3 sm:px-6 py-3 sm:py-6 space-y-3 sm:space-y-4">
      {/* Live 1v1 Scoreboard */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 sm:p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-mono font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 inline-flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5" />
            <span>Desafio Mental · {DIFFICULTY_LABELS[challenge.difficulty]}</span>
          </span>
          <span className="font-mono tabular-nums font-bold text-slate-700 dark:text-slate-200">
            Questão {currentIdx + 1} / {challenge.questionCount}
          </span>
          <div
            className={`px-2.5 py-1 rounded-lg border font-mono tabular-nums font-bold flex items-center gap-1.5 ${
              secondsLeft <= 4
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>{secondsLeft}s</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-1 border-t border-slate-200/80 dark:border-slate-800">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-900 dark:text-slate-100 truncate">
                {profile.displayName}
              </span>
              <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                {correctCount}/{challenge.questionCount}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <motion.div
                animate={{ scaleX: Math.max(0.03, currentIdx / challenge.questionCount) }}
                className="h-full w-full bg-blue-600 rounded-full"
                style={{ transformOrigin: 'left' }}
              />
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-700 dark:text-slate-300 truncate">
                {oppName} {oppFinished ? '(Finalizou)' : ''}
              </span>
              <span className="font-mono font-bold text-amber-600 dark:text-amber-400 shrink-0">
                {oppCorrect}/{challenge.questionCount}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <motion.div
                animate={{ scaleX: Math.max(0.03, oppProgress / challenge.questionCount) }}
                className="h-full w-full bg-amber-500 rounded-full"
                style={{ transformOrigin: 'left' }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Question Card */}
      <div
        ref={cardRef}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-7 space-y-4"
      >
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>{activeQuestion.helperLabel}</span>
          <span
            className={`font-mono tabular-nums inline-flex items-center gap-1 ${
              streak >= 3 ? 'text-amber-600 dark:text-amber-400 font-bold' : ''
            }`}
          >
            {streak >= 3 && <Flame className="w-3.5 h-3.5" />}
            <span>Sequência: {streak}</span>
          </span>
        </div>

        <motion.div
          key={activeQuestion.id}
          initial={shouldReduceMotion ? false : { opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          className="min-h-[82px] flex items-center justify-center text-center"
        >
          <p className="text-3xl sm:text-5xl font-bold font-mono tracking-tight text-slate-900 dark:text-slate-50">
            {activeQuestion.prompt}
          </p>
        </motion.div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitAnswer();
          }}
          className="max-w-md mx-auto space-y-2.5"
        >
          <input
            ref={inputRef}
            type="text"
            inputMode={isMathPadActive ? 'none' : 'text'}
            enterKeyHint="send"
            autoComplete="off"
            value={inputA}
            onChange={(e) => setInputA(e.target.value)}
            placeholder="Digite sua resposta..."
            className="w-full text-center text-2xl font-mono font-bold h-12 sm:h-14 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />

          {!isMathPadActive && (
            <button
              type="submit"
              className="w-full min-h-[46px] py-3 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
            >
              Responder e Avançar (Enter)
            </button>
          )}
        </form>

        <div className="min-h-[38px] flex items-center justify-center">
          <AnimatePresence mode="wait">
            {feedback && (
              <motion.div
                key={feedback.id}
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold ${
                  feedback.correct
                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35'
                    : 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/35'
                }`}
              >
                {feedback.correct ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{feedback.label}</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Mobile Math Keypad */}
        {isMathPadActive && (
          <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 space-y-2">
            <div className="grid grid-cols-4 gap-2">
              {['1', '2', '3'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setInputA((p) => (p.length < 12 ? `${p}${d}` : p))}
                  className="h-12 rounded-xl bg-slate-100 dark:bg-slate-800 font-mono text-xl font-bold cursor-pointer"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setInputA((p) => p.slice(0, -1))}
                className="h-12 rounded-xl bg-slate-200/80 dark:bg-slate-800/70 border border-slate-300/60 dark:border-slate-700 flex items-center justify-center cursor-pointer"
              >
                <Delete className="w-5 h-5" />
              </button>

              {['4', '5', '6'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setInputA((p) => (p.length < 12 ? `${p}${d}` : p))}
                  className="h-12 rounded-xl bg-slate-100 dark:bg-slate-800 font-mono text-xl font-bold cursor-pointer"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setInputA((p) => (p.startsWith('-') ? p.slice(1) : `-${p}`))}
                className="h-12 rounded-xl bg-slate-200/80 dark:bg-slate-800/70 border border-slate-300/60 dark:border-slate-700 font-mono text-xl font-bold cursor-pointer"
              >
                +/−
              </button>

              {['7', '8', '9'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setInputA((p) => (p.length < 12 ? `${p}${d}` : p))}
                  className="h-12 rounded-xl bg-slate-100 dark:bg-slate-800 font-mono text-xl font-bold cursor-pointer"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setInputA('')}
                className="h-12 rounded-xl bg-slate-200/80 dark:bg-slate-800/70 border border-slate-300/60 dark:border-slate-700 font-mono text-sm font-bold cursor-pointer"
              >
                C
              </button>

              <button
                type="button"
                onClick={() => setUseMobileMathPad(false)}
                className="h-12 rounded-xl bg-slate-200/80 dark:bg-slate-800/70 border border-slate-300/60 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Teclado
              </button>
              <button
                type="button"
                onClick={() => setInputA((p) => (p.length < 12 ? `${p}0` : p))}
                className="h-12 rounded-xl bg-slate-100 dark:bg-slate-800 font-mono text-xl font-bold cursor-pointer"
              >
                0
              </button>
              <button
                type="button"
                onClick={submitAnswer}
                className="col-span-2 h-12 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold cursor-pointer"
              >
                Responder
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
