import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  clampElo,
  computeLevelState,
  computeMatchRewards,
  computePlayerMedals,
  computePlayerTitles,
  evaluateSingleMatchMedalIds,
  evaluateSingleMatchTitleIds,
  getRankFromElo,
} from '../lib/progression';
import type {
  MatchConfig,
  MatchRecord,
  MatchSummary,
  RankInfo,
  UserPreferences,
  UserProfile,
} from '../types/game';

export function resolveUserRank(elo: number): RankInfo {
  return getRankFromElo(clampElo(elo));
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'dark',
  soundEnabled: true,
  showTimerWarning: true,
  mentalDefaultDifficulty: 'normal',
};

function sanitizeDisplayName(name: string | null | undefined): string {
  const trimmed = (name || 'Jogador').trim().slice(0, 40);
  if (trimmed.length >= 2) return trimmed;
  return 'Jogador';
}

const FRIEND_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateCandidateFriendCode(): string {
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += FRIEND_CODE_ALPHABET[Math.floor(Math.random() * FRIEND_CODE_ALPHABET.length)];
  }
  return `AX-${suffix}`;
}

export async function ensureUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const pubRef = doc(db, 'publicProfiles', user.uid);
  try {
    await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      const pubSnap = await tx.get(pubRef);

      if (!userSnap.exists()) {
        let code = '';
        for (let attempt = 0; attempt < 6; attempt += 1) {
          const candidate = generateCandidateFriendCode();
          const codeSnap = await tx.get(doc(db, 'friendCodes', candidate));
          if (!codeSnap.exists()) {
            code = candidate;
            break;
          }
        }
        if (!code) {
          throw new Error('Não foi possível gerar um ID único. Tente novamente.');
        }

        const safeName = sanitizeDisplayName(user.displayName);
        tx.set(doc(db, 'friendCodes', code), {
          code,
          uid: user.uid,
          createdAt: serverTimestamp(),
        });

        tx.set(userRef, {
          uid: user.uid,
          friendCode: code,
          displayName: safeName,
          photoUrl: '',
          elo: 0,
          xp: 0,
          level: 0,
          totalCorrect: 0,
          totalWrong: 0,
          totalMatches: 0,
          totalTimeSeconds: 0,
          bestStreak: 0,
          preferences: DEFAULT_PREFERENCES,
          equippedTitleId: '',
          unlockedTitleIds: [],
          equippedMedalId: '',
          unlockedMedalIds: [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        tx.set(pubRef, {
          uid: user.uid,
          friendCode: code,
          displayName: safeName,
          photoUrl: '',
          elo: 0,
          level: 0,
          equippedTitleId: '',
          equippedMedalId: '',
          xp: 0,
          totalCorrect: 0,
          totalWrong: 0,
          totalMatches: 0,
          totalTimeSeconds: 0,
          bestStreak: 0,
          unlockedTitleIds: [],
          unlockedMedalIds: [],
          updatedAt: serverTimestamp(),
        });
        return;
      }

      const existing = userSnap.data() as UserProfile;
      let code = existing.friendCode || '';

      if (!code) {
        for (let attempt = 0; attempt < 6; attempt += 1) {
          const candidate = generateCandidateFriendCode();
          const codeSnap = await tx.get(doc(db, 'friendCodes', candidate));
          if (!codeSnap.exists()) {
            code = candidate;
            break;
          }
        }
        if (!code) {
          throw new Error('Não foi possível gerar um ID único. Tente novamente.');
        }

        tx.set(doc(db, 'friendCodes', code), {
          code,
          uid: user.uid,
          createdAt: serverTimestamp(),
        });
        tx.update(userRef, {
          friendCode: code,
          updatedAt: serverTimestamp(),
        });
      }

      const publicSpecsPayload = {
        uid: user.uid,
        friendCode: code,
        displayName: sanitizeDisplayName(existing.displayName),
        photoUrl: (existing.photoUrl || '').slice(0, 120000),
        elo: clampElo(existing.elo),
        level: Math.max(0, existing.level ?? 0),
        equippedTitleId: (existing.equippedTitleId || '').slice(0, 64),
        equippedMedalId: (existing.equippedMedalId || '').slice(0, 64),
        xp: Math.max(0, existing.xp ?? 0),
        totalCorrect: Math.max(0, existing.totalCorrect ?? 0),
        totalWrong: Math.max(0, existing.totalWrong ?? 0),
        totalMatches: Math.max(0, existing.totalMatches ?? 0),
        totalTimeSeconds: Math.max(0, existing.totalTimeSeconds ?? 0),
        bestStreak: Math.max(0, existing.bestStreak ?? 0),
        unlockedTitleIds: (existing.unlockedTitleIds ?? []).slice(0, 30),
        unlockedMedalIds: (existing.unlockedMedalIds ?? []).slice(0, 30),
        updatedAt: serverTimestamp(),
      };

      if (!pubSnap.exists()) {
        tx.set(pubRef, publicSpecsPayload);
      } else {
        const pubData = pubSnap.data() as { totalMatches?: number; xp?: number };
        if (pubData.totalMatches === undefined || pubData.xp === undefined) {
          tx.update(pubRef, {
            xp: publicSpecsPayload.xp,
            totalCorrect: publicSpecsPayload.totalCorrect,
            totalWrong: publicSpecsPayload.totalWrong,
            totalMatches: publicSpecsPayload.totalMatches,
            totalTimeSeconds: publicSpecsPayload.totalTimeSeconds,
            bestStreak: publicSpecsPayload.bestStreak,
            unlockedTitleIds: publicSpecsPayload.unlockedTitleIds,
            unlockedMedalIds: publicSpecsPayload.unlockedMedalIds,
            updatedAt: serverTimestamp(),
          });
        }
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  return onSnapshot(
    userRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null);
        return;
      }
      const raw = snapshot.data() as UserProfile;
      onData({
        ...raw,
        elo: clampElo(raw.elo),
      });
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export function subscribeMatchHistory(
  uid: string,
  onData: (matches: MatchRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/matches`;
  const matchesCol = collection(db, 'users', uid, 'matches');
  const q = query(matchesCol, where('userId', '==', uid), limit(200));

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => d.data() as MatchRecord);
      items.sort((a, b) => {
        const ta = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
        const tb = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
        return tb - ta;
      });
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function updateProfileIdentity(
  uid: string,
  displayName: string,
  photoUrl: string
): Promise<void> {
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  const pubRef = doc(db, 'publicProfiles', uid);
  const safeName = sanitizeDisplayName(displayName);
  const safePhoto = photoUrl.slice(0, 120000);

  try {
    await updateDoc(userRef, {
      displayName: safeName,
      photoUrl: safePhoto,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(pubRef, {
      displayName: safeName,
      photoUrl: safePhoto,
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserPreferences(
  uid: string,
  preferences: UserPreferences
): Promise<void> {
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  try {
    await updateDoc(userRef, {
      preferences,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateEquippedTitle(
  uid: string,
  equippedTitleId: string
): Promise<void> {
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  const pubRef = doc(db, 'publicProfiles', uid);
  const safeTitle = equippedTitleId.slice(0, 64);

  try {
    await updateDoc(userRef, {
      equippedTitleId: safeTitle,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(pubRef, {
      equippedTitleId: safeTitle,
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncUnlockedTitleIds(
  uid: string,
  unlockedTitleIds: string[]
): Promise<void> {
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  const pubRef = doc(db, 'publicProfiles', uid);
  const sanitized = Array.from(new Set(unlockedTitleIds)).slice(0, 30);

  try {
    await updateDoc(userRef, {
      unlockedTitleIds: sanitized,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(pubRef, {
      unlockedTitleIds: sanitized,
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateEquippedMedal(
  uid: string,
  equippedMedalId: string
): Promise<void> {
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  const pubRef = doc(db, 'publicProfiles', uid);
  const safeMedal = equippedMedalId.slice(0, 64);

  try {
    await updateDoc(userRef, {
      equippedMedalId: safeMedal,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(pubRef, {
      equippedMedalId: safeMedal,
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncUnlockedMedalIds(
  uid: string,
  unlockedMedalIds: string[]
): Promise<void> {
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  const pubRef = doc(db, 'publicProfiles', uid);
  const sanitized = Array.from(new Set(unlockedMedalIds)).slice(0, 30);

  try {
    await updateDoc(userRef, {
      unlockedMedalIds: sanitized,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(pubRef, {
      unlockedMedalIds: sanitized,
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function applyLiveEloStep(
  uid: string,
  eloStepDelta: number
): Promise<number> {
  if (eloStepDelta === 0) return 0;
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  const pubRef = doc(db, 'publicProfiles', uid);

  try {
    return await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      const pubSnap = await tx.get(pubRef);
      if (!userSnap.exists()) {
        throw new Error('Perfil de usuário não encontrado.');
      }

      const current = userSnap.data() as UserProfile;
      const currentElo = clampElo(current.elo);
      const nextElo = clampElo(currentElo + eloStepDelta);

      if (nextElo !== currentElo) {
        tx.update(userRef, {
          elo: nextElo,
          updatedAt: serverTimestamp(),
        });
        if (pubSnap.exists()) {
          tx.update(pubRef, {
            elo: nextElo,
            updatedAt: serverTimestamp(),
          });
        }
      }

      return nextElo;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export interface CommitMatchInput {
  uid: string;
  matchId: string;
  config: MatchConfig;
  correctCount: number;
  wrongCount: number;
  durationSeconds: number;
  bestStreak: number;
  mentalLiveEloDelta: number;
  eloBefore: number;
}

export async function commitMatchResult(input: CommitMatchInput): Promise<MatchSummary> {
  const {
    uid,
    matchId,
    config,
    correctCount,
    wrongCount,
    durationSeconds,
    bestStreak,
    mentalLiveEloDelta,
    eloBefore: initialMatchElo,
  } = input;

  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  const pubRef = doc(db, 'publicProfiles', uid);
  const matchRef = doc(db, 'users', uid, 'matches', matchId);

  try {
    return await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      const pubSnap = await tx.get(pubRef);
      if (!userSnap.exists()) {
        throw new Error('Perfil de usuário não encontrado.');
      }

      const existingMatch = await tx.get(matchRef);
      if (existingMatch.exists()) {
        throw new Error('Esta partida já foi registrada anteriormente.');
      }

      const current = userSnap.data() as UserProfile;
      const eloBefore = clampElo(initialMatchElo);
      const eloAfter = clampElo(current.elo);
      const rewards = computeMatchRewards({
        playMode: config.playMode,
        subMode: config.subMode,
        difficulty: config.difficulty,
        correctCount,
        wrongCount,
        bestStreak,
        mentalLiveEloDelta,
        currentElo: eloBefore,
      });

      const nextXp = current.xp + rewards.xpEarned;
      const levelBefore = computeLevelState(current.xp).level;
      const levelAfter = Math.max(current.level, computeLevelState(nextXp).level);
      const safeDuration = Math.max(1, Math.round(durationSeconds));
      const nextCorrectTotal = current.totalCorrect + correctCount;
      const nextWrongTotal = current.totalWrong + wrongCount;
      const nextMatchesTotal = current.totalMatches + 1;
      const nextBestStreak = Math.max(current.bestStreak, bestStreak);

      const prevUnlocked = current.unlockedTitleIds ?? [];
      const singleMatchEarned = evaluateSingleMatchTitleIds({
        playMode: config.playMode,
        subMode: config.subMode,
        difficulty: config.difficulty,
        correctCount,
        wrongCount,
      });

      const nextUnlockedTitleIds = computePlayerTitles({
        ...current,
        xp: nextXp,
        level: levelAfter,
        totalCorrect: nextCorrectTotal,
        totalWrong: nextWrongTotal,
        totalMatches: nextMatchesTotal,
        bestStreak: nextBestStreak,
        unlockedTitleIds: Array.from(new Set([...prevUnlocked, ...singleMatchEarned])),
      })
        .filter((t) => t.unlocked)
        .map((t) => t.id)
        .slice(0, 30);

      const newlyUnlockedTitleIds = nextUnlockedTitleIds.filter(
        (id) => !prevUnlocked.includes(id)
      );

      const prevUnlockedMedals = current.unlockedMedalIds ?? [];
      const singleMatchMedals = evaluateSingleMatchMedalIds({
        playMode: config.playMode,
        subMode: config.subMode,
        difficulty: config.difficulty,
        correctCount,
        wrongCount,
      });

      const nextUnlockedMedalIds = computePlayerMedals({
        ...current,
        xp: nextXp,
        level: levelAfter,
        totalCorrect: nextCorrectTotal,
        totalWrong: nextWrongTotal,
        totalMatches: nextMatchesTotal,
        bestStreak: nextBestStreak,
        unlockedMedalIds: Array.from(new Set([...prevUnlockedMedals, ...singleMatchMedals])),
      })
        .filter((m) => m.unlocked)
        .map((m) => m.id)
        .slice(0, 30);

      const newlyUnlockedMedalIds = nextUnlockedMedalIds.filter(
        (id) => !prevUnlockedMedals.includes(id)
      );

      // Elo was already persisted per answer during the match; finish only commits XP, stats, titles & medals
      tx.update(userRef, {
        xp: nextXp,
        level: levelAfter,
        totalCorrect: nextCorrectTotal,
        totalWrong: nextWrongTotal,
        totalMatches: nextMatchesTotal,
        totalTimeSeconds: current.totalTimeSeconds + safeDuration,
        bestStreak: nextBestStreak,
        unlockedTitleIds: nextUnlockedTitleIds,
        unlockedMedalIds: nextUnlockedMedalIds,
        updatedAt: serverTimestamp(),
      });

      if (pubSnap.exists()) {
        tx.update(pubRef, {
          level: levelAfter,
          xp: nextXp,
          totalCorrect: nextCorrectTotal,
          totalWrong: nextWrongTotal,
          totalMatches: nextMatchesTotal,
          totalTimeSeconds: current.totalTimeSeconds + safeDuration,
          bestStreak: nextBestStreak,
          unlockedTitleIds: nextUnlockedTitleIds,
          unlockedMedalIds: nextUnlockedMedalIds,
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(matchRef, {
        matchId,
        userId: uid,
        playMode: config.playMode,
        subMode: config.subMode,
        difficulty: config.difficulty,
        correctCount,
        wrongCount,
        durationSeconds: safeDuration,
        eloBefore,
        eloAfter,
        eloDelta: eloAfter - eloBefore,
        xpEarned: rewards.xpEarned,
        levelBefore,
        levelAfter,
        bestStreak,
        createdAt: serverTimestamp(),
      });

      return {
        matchId,
        config,
        correctCount,
        wrongCount,
        durationSeconds: safeDuration,
        eloBefore,
        eloAfter,
        eloDelta: eloAfter - eloBefore,
        xpEarned: rewards.xpEarned,
        levelBefore,
        levelAfter,
        bestStreak,
        newlyUnlockedTitleIds,
        newlyUnlockedMedalIds,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${userPath}/matches/${matchId}`);
  }
}
