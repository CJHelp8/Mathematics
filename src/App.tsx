import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { Swords, X, Zap } from 'lucide-react';
import { auth } from './lib/firebase';
import {
  ensureUserProfile,
  subscribeMatchHistory,
  subscribeUserProfile,
} from './services/userService';
import {
  acceptMentalChallenge,
  CHAT_READ_EVENT,
  createMentalChallenge,
  declineMentalChallenge,
  hasUnreadChatMessage,
  subscribeFriendships,
  subscribePublicProfile,
  subscribeUserChallenges,
} from './services/friendsService';
import type {
  ActivePage,
  FriendshipRecord,
  MatchConfig,
  MatchRecord,
  MentalChallenge,
  MentalDifficulty,
  PublicProfile,
  UserProfile,
} from './types/game';
import { DIFFICULTY_LABELS } from './lib/progression';
import { TopBar } from './components/TopBar';
import { HomeHub } from './components/HomeHub';
import { soundEngine } from './lib/sound';

const AuthGate = lazy(() =>
  import('./components/AuthGate').then((m) => ({ default: m.AuthGate }))
);
const MatchArena = lazy(() =>
  import('./components/MatchArena').then((m) => ({ default: m.MatchArena }))
);
const ChallengeArena = lazy(() =>
  import('./components/ChallengeArena').then((m) => ({ default: m.ChallengeArena }))
);
const LearnSection = lazy(() =>
  import('./components/LearnSection').then((m) => ({ default: m.LearnSection }))
);
const RanksPage = lazy(() =>
  import('./components/RanksPage').then((m) => ({ default: m.RanksPage }))
);
const FriendsPage = lazy(() =>
  import('./components/FriendsPage').then((m) => ({ default: m.FriendsPage }))
);
const PlayerProfile = lazy(() =>
  import('./components/PlayerProfile').then((m) => ({ default: m.PlayerProfile }))
);
const SettingsPage = lazy(() =>
  import('./components/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);

const NON_TEXT_INPUT_TYPES = new Set([
  'button',
  'submit',
  'reset',
  'checkbox',
  'radio',
  'file',
  'color',
  'range',
]);

const INTERACTIVE_SELECTOR =
  'button, a, [role="button"], [role="switch"], input[type="button"], input[type="submit"], input[type="checkbox"], input[type="radio"]';

const PageFallback: React.FC<{ label?: string }> = ({ label = 'Carregando...' }) => (
  <div className="min-h-[45vh] flex items-center justify-center px-4">
    <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{label}</p>
  </div>
);

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h1 className="text-lg font-bold">Algo deu errado</h1>
            <p className="text-xs text-slate-600 dark:text-slate-400 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold cursor-pointer"
            >
              Recarregar página
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [activePage, setActivePage] = useState<ActivePage>('home');
  const [activeMatch, setActiveMatch] = useState<{
    config: MatchConfig;
    nonce: number;
  } | null>(null);
  const [friendships, setFriendships] = useState<FriendshipRecord[]>([]);
  const [challenges, setChallenges] = useState<MentalChallenge[]>([]);
  const [publicProfiles, setPublicProfiles] = useState<Record<string, PublicProfile>>({});
  const [activeChallengeId, setActiveChallengeId] = useState<string | null>(null);
  const [inviteBusyId, setInviteBusyId] = useState<string | null>(null);
  const [chatReadTick, setChatReadTick] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const pubSubsRef = useRef<Map<string, () => void>>(new Map());

  useEffect(() => {
    const onChatRead = () => setChatReadTick((t) => t + 1);
    window.addEventListener(CHAT_READ_EVENT, onChatRead);
    return () => window.removeEventListener(CHAT_READ_EVENT, onChatRead);
  }, []);

  useEffect(() => {
    // Default dark class before profile loads to match body base cleanly
    document.documentElement.classList.add('dark');
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setProfile(null);
        setMatches([]);
        setFriendships([]);
        setChallenges([]);
        setPublicProfiles({});
        setActiveMatch(null);
        setActiveChallengeId(null);
        setActivePage('home');
        pubSubsRef.current.forEach((fn) => fn());
        pubSubsRef.current.clear();
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;

    let unsubProfile: (() => void) | undefined;
    let cancelled = false;

    const initUser = async () => {
      try {
        setLoadError(null);
        await ensureUserProfile(user);
        if (cancelled) return;

        unsubProfile = subscribeUserProfile(
          user.uid,
          (data) => {
            setProfile(data);
          },
          (err) => {
            setLoadError(err.message);
          }
        );
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Erro ao carregar perfil.');
        }
      }
    };

    void initUser();

    return () => {
      cancelled = true;
      if (unsubProfile) unsubProfile();
    };
  }, [authReady, user]);

  // Only read match history from Firestore when viewing Perfil (saves initial reads)
  useEffect(() => {
    if (!authReady || !user || activePage !== 'profile') return;

    const unsubMatches = subscribeMatchHistory(
      user.uid,
      (items) => {
        setMatches(items);
      },
      (err) => {
        setLoadError(err.message);
      }
    );

    return () => unsubMatches();
  }, [authReady, user, activePage]);

  const isAuthenticatedProfileReady = Boolean(user && profile);

  // Subscribe to friendships and Mental challenges in real time
  useEffect(() => {
    if (!isAuthenticatedProfileReady || !user) return;

    const unsubFriends = subscribeFriendships(user.uid, (records) => {
      setFriendships(records);
    });
    const unsubChallenges = subscribeUserChallenges(user.uid, (items) => {
      setChallenges(items);
    });

    return () => {
      unsubFriends();
      unsubChallenges();
    };
  }, [isAuthenticatedProfileReady, user]);

  // Keep publicProfiles subscribed cleanly for all known friend/challenge UIDs
  useEffect(() => {
    if (!isAuthenticatedProfileReady || !user) {
      pubSubsRef.current.forEach((fn) => fn());
      pubSubsRef.current.clear();
      return;
    }

    const neededUids = new Set<string>();
    for (const f of friendships) {
      const other = f.requesterId === user.uid ? f.recipientId : f.requesterId;
      if (other) neededUids.add(other);
    }
    for (const ch of challenges) {
      const other = ch.challengerId === user.uid ? ch.opponentId : ch.challengerId;
      if (other) neededUids.add(other);
    }

    // Remove subscriptions no longer needed
    for (const [uid, unsubFn] of pubSubsRef.current.entries()) {
      if (!neededUids.has(uid)) {
        unsubFn();
        pubSubsRef.current.delete(uid);
      }
    }

    // Add missing subscriptions
    for (const uid of neededUids) {
      if (!pubSubsRef.current.has(uid)) {
        const unsubFn = subscribePublicProfile(uid, (pub) => {
          if (pub) {
            setPublicProfiles((prev) => ({ ...prev, [uid]: pub }));
          }
        });
        pubSubsRef.current.set(uid, unsubFn);
      }
    }
  }, [isAuthenticatedProfileReady, user, friendships, challenges]);

  useEffect(() => {
    const subsMap = pubSubsRef.current;
    return () => {
      subsMap.forEach((fn) => fn());
      subsMap.clear();
    };
  }, []);

  // Quietly prefetch MatchArena once authenticated so match launch has zero delay
  useEffect(() => {
    if (!isAuthenticatedProfileReady) return;
    const timer = window.setTimeout(() => {
      void import('./components/MatchArena');
    }, 500);
    return () => window.clearTimeout(timer);
  }, [isAuthenticatedProfileReady]);

  const theme = profile?.preferences.theme;
  useEffect(() => {
    if (!theme) return;
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const soundEnabled = profile ? profile.preferences.soundEnabled : true;
  const isMatchActive = Boolean(activeMatch || activeChallengeId);

  const { incomingBadgeCount, pendingIncomingChallenge } = useMemo(() => {
    if (!profile) {
      return { incomingBadgeCount: 0, pendingIncomingChallenge: null as MentalChallenge | null };
    }
    const pendingFriends = friendships.filter(
      (f) => f.status === 'pending' && f.recipientId === profile.uid
    ).length;
    const unreadChats =
      chatReadTick >= 0
        ? friendships.filter((f) => hasUnreadChatMessage(profile.uid, f)).length
        : 0;
    const incomingChallenges = challenges.filter(
      (c) => c.status === 'pending' && c.opponentId === profile.uid
    );
    return {
      incomingBadgeCount: pendingFriends + unreadChats + incomingChallenges.length,
      pendingIncomingChallenge: incomingChallenges[0] ?? null,
    };
  }, [challenges, chatReadTick, friendships, profile]);

  useEffect(() => {
    if (!isAuthenticatedProfileReady || isMatchActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;

      if (e.key === 'F1') {
        e.preventDefault();
        soundEngine.playClick(soundEnabled);
        setActivePage('home');
      } else if (e.key === 'F2') {
        e.preventDefault();
        soundEngine.playClick(soundEnabled);
        setActivePage('learn');
      } else if (e.key === 'F3') {
        e.preventDefault();
        soundEngine.playClick(soundEnabled);
        setActivePage('profile');
      } else if (e.key === 'F4') {
        e.preventDefault();
        soundEngine.playClick(soundEnabled);
        setActivePage('settings');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isAuthenticatedProfileReady, isMatchActive, soundEnabled]);

  // Global UI click and typing sound feedback (respects soundEnabled preference)
  useEffect(() => {
    if (!soundEnabled) return;

    let lastKeyHandledAt = 0;

    const isEditableField = (target: EventTarget | null): boolean => {
      if (target instanceof HTMLTextAreaElement) return !target.disabled && !target.readOnly;
      if (target instanceof HTMLInputElement) {
        return !NON_TEXT_INPUT_TYPES.has(target.type) && !target.disabled && !target.readOnly;
      }
      return false;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const target = e.target as HTMLElement | null;
      const interactive = target?.closest(INTERACTIVE_SELECTOR);
      if (!interactive) return;
      if (
        (interactive as HTMLButtonElement).disabled ||
        interactive.getAttribute('aria-disabled') === 'true'
      ) {
        return;
      }
      soundEngine.playClick(true);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (!isEditableField(e.target)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 'Backspace' || e.key === 'Delete') {
        lastKeyHandledAt = performance.now();
        soundEngine.playKey(true, 'backspace');
      } else if (e.key === ' ') {
        lastKeyHandledAt = performance.now();
        soundEngine.playKey(true, 'space');
      } else if (e.key.length === 1) {
        lastKeyHandledAt = performance.now();
        soundEngine.playKey(true, 'char');
      }
    };

    // Fallback for mobile virtual keyboards where keydown may report "Unidentified"
    const onInput = (e: Event) => {
      if (!isEditableField(e.target)) return;
      if (performance.now() - lastKeyHandledAt < 45) return;

      const inputEvt = e as InputEvent;
      if (inputEvt.inputType?.startsWith('delete')) {
        soundEngine.playKey(true, 'backspace');
      } else if (inputEvt.data === ' ') {
        soundEngine.playKey(true, 'space');
      } else {
        soundEngine.playKey(true, 'char');
      }
    };

    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('input', onInput, true);

    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('input', onInput, true);
    };
  }, [soundEnabled]);

  const handleStartMatch = useCallback((config: MatchConfig) => {
    setActiveMatch({ config, nonce: Date.now() });
  }, []);

  const handlePlayAgain = useCallback(() => {
    setActiveMatch((prev) => (prev ? { config: prev.config, nonce: Date.now() } : null));
  }, []);

  const handleExitMatch = useCallback(() => {
    setActiveMatch(null);
    setActivePage('home');
  }, []);

  const handleNavigate = useCallback(
    (page: ActivePage) => {
      if (isMatchActive) return;
      setActivePage(page);
    },
    [isMatchActive]
  );

  const handleOpenChallenge = useCallback((challengeId: string) => {
    setActiveMatch(null);
    setActiveChallengeId(challengeId);
  }, []);

  const handleExitChallenge = useCallback(() => {
    setActiveChallengeId(null);
    setActivePage('friends');
  }, []);

  const handleChallengeRematch = useCallback(
    async (opponentId: string, difficulty: MentalDifficulty) => {
      if (!profile) return;
      const nextId = await createMentalChallenge(profile.uid, opponentId, difficulty);
      setActiveChallengeId(nextId);
    },
    [profile]
  );

  const activeChallengeOpponent = useMemo(() => {
    if (!activeChallengeId || !profile) return null;
    const found = challenges.find((c) => c.challengeId === activeChallengeId);
    if (!found) return null;
    const otherUid = found.challengerId === profile.uid ? found.opponentId : found.challengerId;
    return publicProfiles[otherUid] ?? null;
  }, [activeChallengeId, challenges, profile, publicProfiles]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
          Carregando Axioma...
        </p>
      </div>
    );
  }

  if (!user) {
    return (
      <AppErrorBoundary>
        <Suspense fallback={<PageFallback label="Carregando acesso..." />}>
          <AuthGate />
        </Suspense>
      </AppErrorBoundary>
    );
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <h1 className="text-lg font-bold">Erro de sincronização</h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 break-words">{loadError}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold cursor-pointer"
          >
            Tentar novamente
          </button>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
          Sincronizando perfil e progresso...
        </p>
      </div>
    );
  }

  const incomingChallengerPub = pendingIncomingChallenge
    ? publicProfiles[pendingIncomingChallenge.challengerId]
    : undefined;

  return (
    <AppErrorBoundary>
      <MotionConfig reducedMotion="user" transition={{ ease: [0.16, 1, 0.3, 1] }}>
        <div className="relative min-h-screen w-full overflow-x-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-200">
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_at_top,rgba(37,99,235,0.06),transparent_65%)] dark:bg-[radial-gradient(ellipse_at_top,rgba(59,130,246,0.10),transparent_62%)]"
          />
          <TopBar
            profile={profile}
            activePage={activePage}
            onNavigate={handleNavigate}
            isMatchActive={isMatchActive}
            friendsBadgeCount={incomingBadgeCount}
          />

          {/* Real-time incoming Mental Challenge banner */}
          <AnimatePresence>
            {pendingIncomingChallenge && !activeMatch && !activeChallengeId && (
              <motion.div
                key={pendingIncomingChallenge.challengeId}
                initial={{ opacity: 0, y: -14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -14 }}
                transition={{ duration: 0.2 }}
                className="relative z-20 max-w-6xl mx-auto px-3 sm:px-6 pt-3"
              >
                <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 dark:bg-emerald-950/50 backdrop-blur-md p-3 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                      <Swords className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                        {incomingChallengerPub?.displayName ?? 'Um amigo'} desafiou você no Modo Mental!
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                        <Zap className="w-3 h-3 text-emerald-500 shrink-0" />
                        <span>
                          Dificuldade {DIFFICULTY_LABELS[pendingIncomingChallenge.difficulty]} ·{' '}
                          {pendingIncomingChallenge.questionCount} questões
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={inviteBusyId === pendingIncomingChallenge.challengeId}
                      onClick={async () => {
                        setInviteBusyId(pendingIncomingChallenge.challengeId);
                        try {
                          await acceptMentalChallenge(pendingIncomingChallenge.challengeId);
                          setActiveChallengeId(pendingIncomingChallenge.challengeId);
                        } finally {
                          setInviteBusyId(null);
                        }
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      Aceitar e Jogar
                    </button>
                    <button
                      type="button"
                      disabled={inviteBusyId === pendingIncomingChallenge.challengeId}
                      onClick={async () => {
                        setInviteBusyId(pendingIncomingChallenge.challengeId);
                        try {
                          await declineMentalChallenge(pendingIncomingChallenge.challengeId);
                        } finally {
                          setInviteBusyId(null);
                        }
                      }}
                      aria-label="Recusar desafio"
                      className="p-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <main className="relative z-10 w-full overflow-x-hidden">
            <AnimatePresence mode="wait">
              {activeMatch ? (
                <motion.div
                  key={`match-${activeMatch.nonce}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                >
                  <Suspense fallback={<PageFallback label="Preparando partida..." />}>
                    <MatchArena
                      profile={profile}
                      config={activeMatch.config}
                      onExitToHome={handleExitMatch}
                      onPlayAgain={handlePlayAgain}
                    />
                  </Suspense>
                </motion.div>
              ) : activeChallengeId ? (
                <motion.div
                  key={`challenge-${activeChallengeId}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                >
                  <Suspense fallback={<PageFallback label="Preparando desafio mental..." />}>
                    <ChallengeArena
                      profile={profile}
                      challengeId={activeChallengeId}
                      opponentFallback={activeChallengeOpponent}
                      onExitToFriends={handleExitChallenge}
                      onPlayRematch={handleChallengeRematch}
                    />
                  </Suspense>
                </motion.div>
              ) : (
                <motion.div
                  key={activePage}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                >
                  {activePage === 'home' && (
                    <HomeHub
                      profile={profile}
                      onStartMatch={handleStartMatch}
                    />
                  )}
                  {activePage === 'learn' && (
                    <Suspense fallback={<PageFallback label="Carregando lições..." />}>
                      <LearnSection />
                    </Suspense>
                  )}
                  {activePage === 'ranks' && (
                    <Suspense fallback={<PageFallback label="Carregando patentes..." />}>
                      <RanksPage profile={profile} />
                    </Suspense>
                  )}
                  {activePage === 'friends' && (
                    <Suspense fallback={<PageFallback label="Carregando amigos..." />}>
                      <FriendsPage
                        profile={profile}
                        friendships={friendships}
                        challenges={challenges}
                        publicProfiles={publicProfiles}
                        onOpenChallenge={handleOpenChallenge}
                      />
                    </Suspense>
                  )}
                  {activePage === 'profile' && (
                    <Suspense fallback={<PageFallback label="Carregando perfil..." />}>
                      <PlayerProfile
                        profile={profile}
                        matches={matches}
                      />
                    </Suspense>
                  )}
                  {activePage === 'settings' && (
                    <Suspense fallback={<PageFallback label="Carregando configurações..." />}>
                      <SettingsPage profile={profile} />
                    </Suspense>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </main>
        </div>
      </MotionConfig>
    </AppErrorBoundary>
  );
}
