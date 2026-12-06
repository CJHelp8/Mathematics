import {
  collection,
  deleteDoc,
  doc,
  endBefore,
  getDoc,
  getDocs,
  limit,
  limitToLast,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  FriendChatMessage,
  FriendshipRecord,
  MentalChallenge,
  MentalDifficulty,
  PublicProfile,
} from '../types/game';

export const CHALLENGE_QUESTION_COUNT = 10;
export const CHAT_MESSAGE_MAX_LEN = 500;
export const CHAT_PAGE_SIZE = 40;
const MAX_CACHED_CHATS = 20;

const chatMessagesCache = new Map<string, FriendChatMessage[]>();

function setCachedChatMessages(friendshipId: string, messages: FriendChatMessage[]): void {
  if (chatMessagesCache.has(friendshipId)) {
    chatMessagesCache.delete(friendshipId);
  } else if (chatMessagesCache.size >= MAX_CACHED_CHATS) {
    const oldestKey = chatMessagesCache.keys().next().value;
    if (oldestKey) chatMessagesCache.delete(oldestKey);
  }
  chatMessagesCache.set(friendshipId, messages);
}

export function getCachedChatMessages(friendshipId: string): FriendChatMessage[] {
  return chatMessagesCache.get(friendshipId) ?? [];
}

export function createChatMessageId(): string {
  return `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function normalizeFriendCode(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('AX-')) return cleaned;
  if (/^[A-Z2-9]{6,10}$/.test(cleaned)) {
    return `AX-${cleaned}`;
  }
  return cleaned;
}

export function isValidFriendCodeFormat(code: string): boolean {
  return /^AX-[A-Z2-9]{6,10}$/.test(code);
}

export function makeFriendshipId(uidA: string, uidB: string): string {
  return uidA < uidB ? `${uidA}_${uidB}` : `${uidB}_${uidA}`;
}

export function sortPair(uidA: string, uidB: string): [string, string] {
  return uidA < uidB ? [uidA, uidB] : [uidB, uidA];
}

export async function sendFriendRequestByCode(
  currentUid: string,
  rawCode: string
): Promise<{
  targetProfile: PublicProfile;
  outcome: 'sent' | 'auto_accepted' | 'already_friends' | 'already_pending';
}> {
  const code = normalizeFriendCode(rawCode);
  if (!isValidFriendCodeFormat(code)) {
    throw new Error('ID inválido. Use o formato AX-XXXXXX (ex: AX-7K4M9P).');
  }

  let targetUid = '';
  const codePath = `friendCodes/${code}`;
  try {
    const codeSnap = await getDoc(doc(db, 'friendCodes', code));
    if (!codeSnap.exists()) {
      throw new Error('Nenhum jogador encontrado com este ID único.');
    }
    targetUid = (codeSnap.data() as { uid: string }).uid;
  } catch (error) {
    if (error instanceof Error && error.message.includes('Nenhum jogador encontrado')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.GET, codePath);
  }

  if (targetUid === currentUid) {
    throw new Error('Você não pode adicionar o seu próprio ID.');
  }

  const targetPubPath = `publicProfiles/${targetUid}`;
  let targetProfile: PublicProfile;
  try {
    const pubSnap = await getDoc(doc(db, 'publicProfiles', targetUid));
    if (!pubSnap.exists()) {
      throw new Error('Perfil público do jogador não encontrado.');
    }
    targetProfile = pubSnap.data() as PublicProfile;
  } catch (error) {
    if (error instanceof Error && error.message.includes('Perfil público')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.GET, targetPubPath);
  }

  const friendshipId = makeFriendshipId(currentUid, targetUid);
  const friendshipPath = `friendships/${friendshipId}`;
  const friendshipRef = doc(db, 'friendships', friendshipId);

  try {
    const existingSnap = await getDoc(friendshipRef);
    if (existingSnap.exists()) {
      const existing = existingSnap.data() as FriendshipRecord;
      if (existing.status === 'accepted') {
        return { targetProfile, outcome: 'already_friends' };
      }
      if (existing.status === 'pending' && existing.recipientId === currentUid) {
        await updateDoc(friendshipRef, {
          status: 'accepted',
          updatedAt: serverTimestamp(),
        });
        return { targetProfile, outcome: 'auto_accepted' };
      }
      return { targetProfile, outcome: 'already_pending' };
    }

    await setDoc(friendshipRef, {
      friendshipId,
      requesterId: currentUid,
      recipientId: targetUid,
      participants: sortPair(currentUid, targetUid),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return { targetProfile, outcome: 'sent' };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, friendshipPath);
  }
}

export async function acceptFriendRequest(friendshipId: string): Promise<void> {
  const path = `friendships/${friendshipId}`;
  try {
    await updateDoc(doc(db, 'friendships', friendshipId), {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeOrDeclineFriendship(friendshipId: string): Promise<void> {
  const path = `friendships/${friendshipId}`;
  try {
    await deleteDoc(doc(db, 'friendships', friendshipId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeFriendships(
  uid: string,
  onData: (records: FriendshipRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'friendships';
  const q = query(
    collection(db, 'friendships'),
    where('participants', 'array-contains', uid),
    limit(150)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => d.data() as FriendshipRecord);
      items.sort((a, b) => {
        const ta = (a.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
        const tb = (b.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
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

export function subscribePublicProfile(
  uid: string,
  onData: (profile: PublicProfile | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `publicProfiles/${uid}`;
  return onSnapshot(
    doc(db, 'publicProfiles', uid),
    (snapshot) => {
      onData(snapshot.exists() ? (snapshot.data() as PublicProfile) : null);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function createMentalChallenge(
  challengerId: string,
  opponentId: string,
  difficulty: MentalDifficulty
): Promise<string> {
  const challengeId = `ch_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `challenges/${challengeId}`;
  const seed = Math.floor(Math.random() * 2000000000) + 1;

  try {
    await setDoc(doc(db, 'challenges', challengeId), {
      challengeId,
      challengerId,
      opponentId,
      participants: sortPair(challengerId, opponentId),
      subMode: 'mental',
      difficulty,
      seed,
      questionCount: CHALLENGE_QUESTION_COUNT,
      status: 'pending',
      winnerId: '',
      challengerProgress: 0,
      challengerCorrect: 0,
      challengerWrong: 0,
      challengerStreak: 0,
      challengerDurationMs: 0,
      challengerFinished: false,
      opponentProgress: 0,
      opponentCorrect: 0,
      opponentWrong: 0,
      opponentStreak: 0,
      opponentDurationMs: 0,
      opponentFinished: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return challengeId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function acceptMentalChallenge(challengeId: string): Promise<void> {
  const path = `challenges/${challengeId}`;
  try {
    await updateDoc(doc(db, 'challenges', challengeId), {
      status: 'in_progress',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function declineMentalChallenge(challengeId: string): Promise<void> {
  const path = `challenges/${challengeId}`;
  try {
    await updateDoc(doc(db, 'challenges', challengeId), {
      status: 'declined',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelMentalChallenge(challengeId: string): Promise<void> {
  const path = `challenges/${challengeId}`;
  try {
    await updateDoc(doc(db, 'challenges', challengeId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateChallengeProgress(input: {
  challengeId: string;
  role: 'challenger' | 'opponent';
  progress: number;
  correct: number;
  wrong: number;
  streak: number;
  durationMs: number;
}): Promise<void> {
  const { challengeId, role, progress, correct, wrong, streak, durationMs } = input;
  const path = `challenges/${challengeId}`;
  const prefix = role === 'challenger' ? 'challenger' : 'opponent';

  try {
    await updateDoc(doc(db, 'challenges', challengeId), {
      [`${prefix}Progress`]: progress,
      [`${prefix}Correct`]: correct,
      [`${prefix}Wrong`]: wrong,
      [`${prefix}Streak`]: streak,
      [`${prefix}DurationMs`]: Math.max(0, Math.round(durationMs)),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ignore transient mid-match race if challenge already completed or cancelled
  }
}

function resolveChallengeWinnerId(challenge: {
  challengerId: string;
  opponentId: string;
  challengerCorrect: number;
  opponentCorrect: number;
  challengerWrong: number;
  opponentWrong: number;
  challengerDurationMs: number;
  opponentDurationMs: number;
}): string {
  if (challenge.challengerCorrect !== challenge.opponentCorrect) {
    return challenge.challengerCorrect > challenge.opponentCorrect
      ? challenge.challengerId
      : challenge.opponentId;
  }
  if (challenge.challengerWrong !== challenge.opponentWrong) {
    return challenge.challengerWrong < challenge.opponentWrong
      ? challenge.challengerId
      : challenge.opponentId;
  }
  if (challenge.challengerDurationMs !== challenge.opponentDurationMs) {
    return challenge.challengerDurationMs < challenge.opponentDurationMs
      ? challenge.challengerId
      : challenge.opponentId;
  }
  return 'draw';
}

export async function finishChallengeTurn(input: {
  challengeId: string;
  role: 'challenger' | 'opponent';
  progress: number;
  correct: number;
  wrong: number;
  streak: number;
  durationMs: number;
}): Promise<MentalChallenge> {
  const { challengeId, role, progress, correct, wrong, streak, durationMs } = input;
  const path = `challenges/${challengeId}`;
  const challengeRef = doc(db, 'challenges', challengeId);

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(challengeRef);
      if (!snap.exists()) {
        throw new Error('Desafio não encontrado.');
      }

      const current = snap.data() as MentalChallenge;
      const safeDuration = Math.max(100, Math.round(durationMs));
      const isChallenger = role === 'challenger';

      const merged: MentalChallenge = {
        ...current,
        challengerProgress: isChallenger ? progress : current.challengerProgress,
        challengerCorrect: isChallenger ? correct : current.challengerCorrect,
        challengerWrong: isChallenger ? wrong : current.challengerWrong,
        challengerStreak: isChallenger ? streak : current.challengerStreak,
        challengerDurationMs: isChallenger ? safeDuration : current.challengerDurationMs,
        challengerFinished: isChallenger ? true : current.challengerFinished,
        opponentProgress: !isChallenger ? progress : current.opponentProgress,
        opponentCorrect: !isChallenger ? correct : current.opponentCorrect,
        opponentWrong: !isChallenger ? wrong : current.opponentWrong,
        opponentStreak: !isChallenger ? streak : current.opponentStreak,
        opponentDurationMs: !isChallenger ? safeDuration : current.opponentDurationMs,
        opponentFinished: !isChallenger ? true : current.opponentFinished,
      };

      const bothDone = merged.challengerFinished && merged.opponentFinished;
      const nextStatus = bothDone ? 'completed' : current.status;
      const nextWinnerId = bothDone ? resolveChallengeWinnerId(merged) : '';

      const prefix = isChallenger ? 'challenger' : 'opponent';
      tx.update(challengeRef, {
        [`${prefix}Progress`]: progress,
        [`${prefix}Correct`]: correct,
        [`${prefix}Wrong`]: wrong,
        [`${prefix}Streak`]: streak,
        [`${prefix}DurationMs`]: safeDuration,
        [`${prefix}Finished`]: true,
        status: nextStatus,
        winnerId: nextWinnerId,
        updatedAt: serverTimestamp(),
      });

      return {
        ...merged,
        status: nextStatus,
        winnerId: nextWinnerId,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeUserChallenges(
  uid: string,
  onData: (challenges: MentalChallenge[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'challenges';
  const q = query(
    collection(db, 'challenges'),
    where('participants', 'array-contains', uid),
    limit(60)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => d.data() as MentalChallenge);
      items.sort((a, b) => {
        const ta = (a.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
        const tb = (b.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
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

export function subscribeChallengeById(
  challengeId: string,
  onData: (challenge: MentalChallenge | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `challenges/${challengeId}`;
  return onSnapshot(
    doc(db, 'challenges', challengeId),
    (snapshot) => {
      onData(snapshot.exists() ? (snapshot.data() as MentalChallenge) : null);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export interface ChatMessagesPage {
  messages: FriendChatMessage[];
  hasMoreOlder: boolean;
  oldestDoc: QueryDocumentSnapshot<DocumentData> | null;
}

export async function sendFriendChatMessage(
  friendshipId: string,
  senderId: string,
  rawText: string,
  customMessageId?: string
): Promise<string> {
  const text = rawText.trim().slice(0, CHAT_MESSAGE_MAX_LEN);
  if (!text) return '';

  const messageId =
    customMessageId && /^[a-zA-Z0-9_-]{1,128}$/.test(customMessageId)
      ? customMessageId
      : createChatMessageId();
  const path = `friendships/${friendshipId}/messages/${messageId}`;
  const msgRef = doc(db, 'friendships', friendshipId, 'messages', messageId);
  const friendshipRef = doc(db, 'friendships', friendshipId);

  try {
    const batch = writeBatch(db);
    batch.set(msgRef, {
      messageId,
      friendshipId,
      senderId,
      text,
      createdAt: serverTimestamp(),
    });
    batch.update(friendshipRef, {
      lastMessageText: text,
      lastMessageSenderId: senderId,
      lastMessageAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return messageId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeFriendChatMessages(
  friendshipId: string,
  onData: (page: ChatMessagesPage) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `friendships/${friendshipId}/messages`;
  const q = query(
    collection(db, 'friendships', friendshipId, 'messages'),
    orderBy('createdAt', 'asc'),
    limitToLast(CHAT_PAGE_SIZE + 1)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const hasMoreOlder = snapshot.docs.length > CHAT_PAGE_SIZE;
      const visibleDocs = hasMoreOlder ? snapshot.docs.slice(1) : snapshot.docs;
      const messages = visibleDocs.map((d) => d.data() as FriendChatMessage);
      setCachedChatMessages(friendshipId, messages);
      onData({
        messages,
        hasMoreOlder,
        oldestDoc: visibleDocs[0] ?? null,
      });
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function loadOlderFriendChatMessages(
  friendshipId: string,
  oldestDoc: QueryDocumentSnapshot<DocumentData>
): Promise<ChatMessagesPage> {
  const path = `friendships/${friendshipId}/messages`;
  try {
    const q = query(
      collection(db, 'friendships', friendshipId, 'messages'),
      orderBy('createdAt', 'asc'),
      endBefore(oldestDoc),
      limitToLast(CHAT_PAGE_SIZE + 1)
    );
    const snapshot = await getDocs(q);
    const hasMoreOlder = snapshot.docs.length > CHAT_PAGE_SIZE;
    const visibleDocs = hasMoreOlder ? snapshot.docs.slice(1) : snapshot.docs;
    return {
      messages: visibleDocs.map((d) => d.data() as FriendChatMessage),
      hasMoreOlder,
      oldestDoc: visibleDocs[0] ?? null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

const CHAT_READ_EVENT = 'axioma:chat-read';

function chatReadStorageKey(uid: string, friendshipId: string): string {
  return `axioma_chat_read_${uid}_${friendshipId}`;
}

export function getChatLastReadMs(uid: string, friendshipId: string): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(chatReadStorageKey(uid, friendshipId));
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

export function markChatAsRead(uid: string, friendshipId: string, atMs = Date.now()): void {
  if (typeof window === 'undefined') return;
  try {
    const prev = getChatLastReadMs(uid, friendshipId);
    if (atMs > prev) {
      window.localStorage.setItem(chatReadStorageKey(uid, friendshipId), String(atMs));
      window.dispatchEvent(new Event(CHAT_READ_EVENT));
    }
  } catch {
    // Ignore storage quota / private mode issues
  }
}

export function hasUnreadChatMessage(uid: string, record: FriendshipRecord): boolean {
  if (record.status !== 'accepted') return false;
  if (!record.lastMessageSenderId || record.lastMessageSenderId === uid) return false;
  const lastAtMs = (record.lastMessageAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
  if (!lastAtMs) return false;
  return lastAtMs > getChatLastReadMs(uid, record.friendshipId);
}

export { CHAT_READ_EVENT };
