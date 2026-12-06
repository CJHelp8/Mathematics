import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Check,
  Clock,
  Copy,
  MessageCircle,
  Play,
  Search,
  Swords,
  Trash2,
  User,
  UserCheck,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type {
  FriendshipRecord,
  MentalChallenge,
  MentalDifficulty,
  PublicProfile,
  UserProfile,
} from '../types/game';
import {
  DIFFICULTY_LABELS,
  getMedalById,
  getRankFromElo,
  getTitleById,
} from '../lib/progression';
import {
  acceptFriendRequest,
  acceptMentalChallenge,
  cancelMentalChallenge,
  CHAT_READ_EVENT,
  createMentalChallenge,
  declineMentalChallenge,
  hasUnreadChatMessage,
  removeOrDeclineFriendship,
  sendFriendRequestByCode,
} from '../services/friendsService';
import { FriendChatModal } from './FriendChatModal';
import { FriendProfileModal } from './FriendProfileModal';
import { MedalMedallion } from './MedalBadge';
import { RankBadge } from './RankBadge';
import { TitleBadge } from './TitleBadge';

interface FriendsPageProps {
  profile: UserProfile;
  friendships: FriendshipRecord[];
  challenges: MentalChallenge[];
  publicProfiles: Record<string, PublicProfile>;
  onOpenChallenge: (challengeId: string) => void;
}

const MENTAL_DIFFICULTIES: { id: MentalDifficulty; label: string; hint: string }[] = [
  { id: 'facil', label: 'Fácil', hint: 'Contas rápidas de aquecimento' },
  { id: 'normal', label: 'Normal', hint: 'Ritmo equilibrado · 10 questões' },
  { id: 'dificil', label: 'Difícil', hint: 'Operações maiores e negativos' },
];

export const FriendsPage: React.FC<FriendsPageProps> = ({
  profile,
  friendships,
  challenges,
  publicProfiles,
  onOpenChallenge,
}) => {
  const [codeInput, setCodeInput] = useState('');
  const [adding, setAdding] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [busyFriendshipId, setBusyFriendshipId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [challengeTarget, setChallengeTarget] = useState<PublicProfile | null>(null);
  const [challengeDifficulty, setChallengeDifficulty] = useState<MentalDifficulty>(
    profile.preferences.mentalDefaultDifficulty || 'normal'
  );
  const [sendingChallenge, setSendingChallenge] = useState(false);
  const [busyChallengeId, setBusyChallengeId] = useState<string | null>(null);
  const [profileTarget, setProfileTarget] = useState<PublicProfile | null>(null);
  const [chatTarget, setChatTarget] = useState<{
    friendship: FriendshipRecord;
    friend: PublicProfile;
  } | null>(null);
  const [chatReadTick, setChatReadTick] = useState(0);

  useEffect(() => {
    const onRead = () => setChatReadTick((t) => t + 1);
    window.addEventListener(CHAT_READ_EVENT, onRead);
    return () => window.removeEventListener(CHAT_READ_EVENT, onRead);
  }, []);

  const myCode = profile.friendCode || '';

  const { acceptedFriends, incomingRequests, sentRequests } = useMemo(() => {
    const accepted: { record: FriendshipRecord; otherUid: string }[] = [];
    const incoming: { record: FriendshipRecord; otherUid: string }[] = [];
    const sent: { record: FriendshipRecord; otherUid: string }[] = [];

    for (const rec of friendships) {
      const otherUid =
        rec.requesterId === profile.uid ? rec.recipientId : rec.requesterId;
      if (rec.status === 'accepted') {
        accepted.push({ record: rec, otherUid });
      } else if (rec.recipientId === profile.uid) {
        incoming.push({ record: rec, otherUid });
      } else {
        sent.push({ record: rec, otherUid });
      }
    }

    accepted.sort((a, b) => {
      const unreadA = hasUnreadChatMessage(profile.uid, a.record) ? 1 : 0;
      const unreadB = hasUnreadChatMessage(profile.uid, b.record) ? 1 : 0;
      if (unreadA !== unreadB) return unreadB - unreadA;

      const msgA =
        (a.record.lastMessageAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
      const msgB =
        (b.record.lastMessageAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
      if (msgA !== msgB) return msgB - msgA;

      const updA =
        (a.record.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
      const updB =
        (b.record.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
      return updB - updA;
    });

    return {
      acceptedFriends: accepted,
      incomingRequests: incoming,
      sentRequests: sent,
    };
  }, [friendships, profile.uid, chatReadTick]);

  const filteredFriends = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return acceptedFriends;
    return acceptedFriends.filter(({ otherUid }) => {
      const pub = publicProfiles[otherUid];
      if (!pub) return false;
      return (
        pub.displayName.toLowerCase().includes(q) ||
        pub.friendCode.toLowerCase().includes(q)
      );
    });
  }, [acceptedFriends, publicProfiles, searchQuery]);

  const activeChatData = useMemo(() => {
    if (!chatTarget) return null;
    const latestFriendship =
      friendships.find((f) => f.friendshipId === chatTarget.friendship.friendshipId) ??
      chatTarget.friendship;
    const latestFriend =
      publicProfiles[chatTarget.friend.uid] ?? chatTarget.friend;
    return { friendship: latestFriendship, friend: latestFriend };
  }, [chatTarget, friendships, publicProfiles]);

  const formatPreviewTime = (ts: unknown): string => {
    const ms = (ts as { toMillis?: () => number } | undefined)?.toMillis?.();
    if (!ms) return '';
    const d = new Date(ms);
    const now = new Date();
    const sameDay =
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();
    if (sameDay) {
      return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    }
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  };

  const visibleChallenges = useMemo(() => challenges.slice(0, 8), [challenges]);

  const handleCopyCode = async () => {
    if (!myCode) return;
    try {
      await navigator.clipboard.writeText(myCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codeInput.trim() || adding) return;
    setAdding(true);
    setFeedbackMsg(null);
    try {
      const res = await sendFriendRequestByCode(profile.uid, codeInput);
      if (res.outcome === 'already_friends') {
        setFeedbackMsg({
          type: 'success',
          text: `${res.targetProfile.displayName} já está na sua lista de amigos.`,
        });
      } else if (res.outcome === 'auto_accepted') {
        setFeedbackMsg({
          type: 'success',
          text: `Solicitação aceita! ${res.targetProfile.displayName} agora é seu amigo.`,
        });
        setCodeInput('');
      } else if (res.outcome === 'already_pending') {
        setFeedbackMsg({
          type: 'success',
          text: `Você já enviou um pedido para ${res.targetProfile.displayName}.`,
        });
      } else {
        setFeedbackMsg({
          type: 'success',
          text: `Pedido enviado para ${res.targetProfile.displayName} (${res.targetProfile.friendCode}).`,
        });
        setCodeInput('');
      }
    } catch (err) {
      setFeedbackMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Não foi possível enviar o pedido.',
      });
    } finally {
      setAdding(false);
    }
  };

  const handleAcceptRequest = async (friendshipId: string) => {
    setBusyFriendshipId(friendshipId);
    try {
      await acceptFriendRequest(friendshipId);
    } finally {
      setBusyFriendshipId(null);
    }
  };

  const handleRemoveOrDecline = async (friendshipId: string) => {
    setBusyFriendshipId(friendshipId);
    try {
      await removeOrDeclineFriendship(friendshipId);
      setConfirmRemoveId(null);
    } finally {
      setBusyFriendshipId(null);
    }
  };

  const handleSendChallenge = async () => {
    if (!challengeTarget || sendingChallenge) return;
    setSendingChallenge(true);
    try {
      const challengeId = await createMentalChallenge(
        profile.uid,
        challengeTarget.uid,
        challengeDifficulty
      );
      setChallengeTarget(null);
      onOpenChallenge(challengeId);
    } catch (err) {
      setFeedbackMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao criar desafio.',
      });
    } finally {
      setSendingChallenge(false);
    }
  };

  const handleAcceptChallenge = async (challengeId: string) => {
    setBusyChallengeId(challengeId);
    try {
      await acceptMentalChallenge(challengeId);
      onOpenChallenge(challengeId);
    } finally {
      setBusyChallengeId(null);
    }
  };

  const handleDeclineChallenge = async (challengeId: string) => {
    setBusyChallengeId(challengeId);
    try {
      await declineMentalChallenge(challengeId);
    } finally {
      setBusyChallengeId(null);
    }
  };

  const handleCancelChallenge = async (challengeId: string) => {
    setBusyChallengeId(challengeId);
    try {
      await cancelMentalChallenge(challengeId);
    } finally {
      setBusyChallengeId(null);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 sm:py-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50">
            Amigos & Desafios Mentais
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Adicione jogadores pelo ID único de criação de conta e duele exclusivamente no Modo Mental.
          </p>
        </div>
      </div>

      {/* Top Row: My Unique ID + Add Friend by ID */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-col justify-between gap-3">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Seu ID Único de Conta
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Compartilhe este código permanente para que amigos encontrem você.
            </p>
          </div>

          <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <span className="text-lg sm:text-xl font-extrabold font-mono tracking-wider text-slate-900 dark:text-slate-50 select-all">
              {myCode || 'Gerando...'}
            </span>
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => void handleCopyCode()}
              disabled={!myCode}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0 transition-colors"
            >
              {copiedCode ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copiar ID</span>
                </>
              )}
            </motion.button>
          </div>
        </section>

        <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-col justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>Adicionar Amigo</span>
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Informe o ID único da conta do seu amigo (ex: <span className="font-mono">AX-7K4M9P</span>).
            </p>
          </div>

          <form onSubmit={handleAddFriend} className="space-y-2.5">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                maxLength={16}
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                placeholder="Ex: AX-7K4M9P"
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <motion.button
                type="submit"
                whileTap={{ scale: 0.98 }}
                disabled={adding || !codeInput.trim()}
                className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-colors shrink-0"
              >
                <UserPlus className="w-4 h-4" />
                <span>{adding ? 'Enviando...' : 'Enviar Pedido'}</span>
              </motion.button>
            </div>

            <AnimatePresence mode="wait">
              {feedbackMsg && (
                <motion.p
                  key={feedbackMsg.text}
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className={`text-xs font-medium ${
                    feedbackMsg.type === 'success'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {feedbackMsg.text}
                </motion.p>
              )}
            </AnimatePresence>
          </form>
        </section>
      </div>

      {/* Pending Friend Requests */}
      {(incomingRequests.length > 0 || sentRequests.length > 0) && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>
              Solicitações Pendentes ({incomingRequests.length + sentRequests.length})
            </span>
          </h2>

          <div className="divide-y divide-slate-200/80 dark:divide-slate-800">
            {incomingRequests.map(({ record, otherUid }) => {
              const pub = publicProfiles[otherUid];
              const rank = getRankFromElo(pub?.elo ?? 0);
              const busy = busyFriendshipId === record.friendshipId;
              return (
                <div
                  key={record.friendshipId}
                  className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {pub?.photoUrl ? (
                      <img
                        src={pub.photoUrl}
                        alt={pub.displayName}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 shrink-0">
                        <Users className="w-4 h-4" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-slate-900 dark:text-slate-50 truncate">
                          {pub?.displayName ?? 'Carregando...'}
                        </p>
                        <RankBadge rank={rank} size="xs" />
                      </div>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        Quer adicionar você · {pub?.friendCode ?? ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      disabled={busy}
                      onClick={() => void handleAcceptRequest(record.friendshipId)}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Aceitar</span>
                    </motion.button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRemoveOrDecline(record.friendshipId)}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                    >
                      Recusar
                    </button>
                  </div>
                </div>
              );
            })}

            {sentRequests.map(({ record, otherUid }) => {
              const pub = publicProfiles[otherUid];
              const busy = busyFriendshipId === record.friendshipId;
              return (
                <div
                  key={record.friendshipId}
                  className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {pub?.displayName ?? 'Jogador'}
                    </p>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      Pedido enviado · Aguardando confirmação ({pub?.friendCode ?? ''})
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRemoveOrDecline(record.friendshipId)}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    Cancelar
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Friends List */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>Lista de Amigos ({acceptedFriends.length})</span>
          </h2>

          {acceptedFriends.length > 3 && (
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por nome ou ID..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          )}
        </div>

        {acceptedFriends.length === 0 ? (
          <div className="py-10 text-center space-y-2 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
            <Users className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              Você ainda não adicionou amigos
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              Peça o ID único (<span className="font-mono">AX-XXXXXX</span>) de um amigo ou envie o seu para começarem a duelar no Modo Mental.
            </p>
          </div>
        ) : filteredFriends.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            Nenhum amigo encontrado para essa busca.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredFriends.map(({ record, otherUid }, idx) => {
              const pub = publicProfiles[otherUid];
              const rank = getRankFromElo(pub?.elo ?? 0);
              const friendTitle = getTitleById(pub?.equippedTitleId);
              const friendMedal = getMedalById(pub?.equippedMedalId);
              const isConfirmingRemove = confirmRemoveId === record.friendshipId;
              const busy = busyFriendshipId === record.friendshipId;
              const unreadChat = chatReadTick >= 0 && hasUnreadChatMessage(profile.uid, record);
              const lastMsgPreview = record.lastMessageText
                ? `${record.lastMessageSenderId === profile.uid ? 'Você: ' : ''}${record.lastMessageText}`
                : null;

              return (
                <motion.div
                  key={record.friendshipId}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, delay: idx * 0.03 }}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        disabled={!pub}
                        onClick={() => pub && setProfileTarget(pub)}
                        className="flex items-center gap-3 min-w-0 text-left group cursor-pointer disabled:cursor-default"
                      >
                        {pub?.photoUrl ? (
                          <img
                            src={pub.photoUrl}
                            alt={pub.displayName}
                            referrerPolicy="no-referrer"
                            className="w-12 h-12 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0 group-hover:ring-2 group-hover:ring-blue-500/50 transition-all"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 shrink-0">
                            <Users className="w-5 h-5" />
                          </div>
                        )}

                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="text-sm font-bold text-slate-900 dark:text-slate-50 truncate group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                              {pub?.displayName ?? 'Carregando...'}
                            </p>
                          </div>
                          <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                            {pub?.friendCode ?? '...'} · Nív. {pub?.level ?? 0} ·{' '}
                            {(pub?.elo ?? 0).toLocaleString('pt-BR')} Elo
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <RankBadge rank={rank} size="xs" />
                            {friendTitle && <TitleBadge title={friendTitle} size="xs" />}
                            {friendMedal && <MedalMedallion medal={friendMedal} unlocked size="xs" />}
                          </div>
                        </div>
                      </button>
                    </div>

                    {lastMsgPreview && (
                      <button
                        type="button"
                        disabled={!pub}
                        onClick={() => pub && setChatTarget({ friendship: record, friend: pub })}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg border text-[11px] flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                          unreadChat
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 font-semibold'
                            : 'border-slate-200/80 dark:border-slate-800 bg-white/70 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-900'
                        }`}
                      >
                        <span className="truncate flex items-center gap-1.5 min-w-0">
                          <MessageCircle className="w-3 h-3 shrink-0 opacity-75" />
                          <span className="truncate">{lastMsgPreview}</span>
                        </span>
                        <span className="text-[10px] font-mono tabular-nums opacity-75 shrink-0">
                          {formatPreviewTime(record.lastMessageAt)}
                        </span>
                      </button>
                    )}
                  </div>

                  <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-1 min-w-0">
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.97 }}
                        disabled={!pub}
                        onClick={() => pub && setChatTarget({ friendship: record, friend: pub })}
                        className="relative py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Chat</span>
                        {unreadChat && (
                          <span
                            aria-label="Mensagem não lida"
                            className="w-2 h-2 rounded-full bg-emerald-300 ring-2 ring-blue-600"
                          />
                        )}
                      </motion.button>

                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.97 }}
                        disabled={!pub}
                        onClick={() => pub && setProfileTarget(pub)}
                        className="py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
                      >
                        <User className="w-3.5 h-3.5" />
                        <span>Perfil</span>
                      </motion.button>

                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.97 }}
                        disabled={!pub}
                        onClick={() => pub && setChallengeTarget(pub)}
                        className="flex-1 py-2 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors whitespace-nowrap"
                      >
                        <Zap className="w-3.5 h-3.5" />
                        <span>Desafiar</span>
                      </motion.button>
                    </div>

                    {isConfirmingRemove ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRemoveOrDecline(record.friendshipId)}
                          className="px-2.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Remover
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveId(null)}
                          className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          aria-label="Cancelar remoção"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveId(record.friendshipId)}
                        title="Remover amigo"
                        aria-label="Remover amigo"
                        className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-rose-600 hover:border-rose-500/40 transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </section>

      {/* Active & Recent Mental Challenges */}
      {visibleChallenges.length > 0 && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Swords className="w-4 h-4 text-amber-500" />
            <span>Desafios Mentais Recentes</span>
          </h2>

          <div className="divide-y divide-slate-200/80 dark:divide-slate-800">
            {visibleChallenges.map((ch) => {
              const isChallenger = ch.challengerId === profile.uid;
              const otherUid = isChallenger ? ch.opponentId : ch.challengerId;
              const otherName = publicProfiles[otherUid]?.displayName ?? 'Amigo';
              const myScore = isChallenger ? ch.challengerCorrect : ch.opponentCorrect;
              const otherScore = isChallenger ? ch.opponentCorrect : ch.challengerCorrect;
              const busy = busyChallengeId === ch.challengeId;

              let statusBadge = 'Em andamento';
              let statusClass = 'text-blue-600 dark:text-blue-400';
              if (ch.status === 'pending') {
                statusBadge = isChallenger ? 'Aguardando resposta' : 'Convite recebido';
                statusClass = 'text-amber-600 dark:text-amber-400';
              } else if (ch.status === 'completed') {
                if (ch.winnerId === 'draw') {
                  statusBadge = `Empate (${myScore} × ${otherScore})`;
                  statusClass = 'text-slate-600 dark:text-slate-300';
                } else if (ch.winnerId === profile.uid) {
                  statusBadge = `Vitória (${myScore} × ${otherScore})`;
                  statusClass = 'text-emerald-600 dark:text-emerald-400';
                } else {
                  statusBadge = `Derrota (${myScore} × ${otherScore})`;
                  statusClass = 'text-rose-600 dark:text-rose-400';
                }
              } else if (ch.status === 'declined') {
                statusBadge = 'Recusado';
                statusClass = 'text-slate-400';
              } else if (ch.status === 'cancelled') {
                statusBadge = 'Cancelado';
                statusClass = 'text-slate-400';
              }

              return (
                <div
                  key={ch.challengeId}
                  className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        Mental ({DIFFICULTY_LABELS[ch.difficulty]}) vs {otherName}
                      </p>
                      <span className={`text-xs font-mono font-semibold ${statusClass}`}>
                        {statusBadge}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <Clock className="w-3 h-3" />
                      <span>10 questões idênticas · Modo Mental exclusivo</span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {ch.status === 'pending' && !isChallenger && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleAcceptChallenge(ch.challengeId)}
                          className="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Aceitar</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDeclineChallenge(ch.challengeId)}
                          className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                        >
                          Recusar
                        </button>
                      </>
                    )}

                    {ch.status === 'pending' && isChallenger && (
                      <>
                        <button
                          type="button"
                          onClick={() => onOpenChallenge(ch.challengeId)}
                          className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Abrir Sala
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleCancelChallenge(ch.challengeId)}
                          className="px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer disabled:opacity-50"
                        >
                          Cancelar
                        </button>
                      </>
                    )}

                    {(ch.status === 'in_progress' || ch.status === 'completed') && (
                      <button
                        type="button"
                        onClick={() => onOpenChallenge(ch.challengeId)}
                        className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {ch.status === 'in_progress' ? 'Entrar na Arena' : 'Ver Placar'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Mental Challenge Difficulty Modal */}
      <AnimatePresence>
        {challengeTarget && (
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
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5" />
                    <span>Desafio Exclusivo · Modo Mental</span>
                  </p>
                  <h2 className="mt-1 text-lg font-extrabold text-slate-900 dark:text-slate-50">
                    Desafiar {challengeTarget.displayName}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Ambos resolvem as mesmas 10 questões de cálculo mental (10s base +1s por acerto).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setChallengeTarget(null)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Escolha a dificuldade do Modo Mental
                </p>
                <div className="space-y-2">
                  {MENTAL_DIFFICULTIES.map((diff) => {
                    const active = challengeDifficulty === diff.id;
                    return (
                      <button
                        key={diff.id}
                        type="button"
                        onClick={() => setChallengeDifficulty(diff.id)}
                        className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                          active
                            ? 'border-amber-500 bg-amber-500/10 text-slate-900 dark:text-slate-50'
                            : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <div>
                          <p className="text-sm font-bold">{diff.label}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">{diff.hint}</p>
                        </div>
                        {active && <Check className="w-4 h-4 text-amber-500 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setChallengeTarget(null)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancelar
                </button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  disabled={sendingChallenge}
                  onClick={() => void handleSendChallenge()}
                  className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Swords className="w-4 h-4" />
                  <span>{sendingChallenge ? 'Enviando...' : 'Enviar Desafio'}</span>
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Friend Profile & Specs Modal */}
      <AnimatePresence>
        {profileTarget && (
          <FriendProfileModal
            friend={profileTarget}
            onClose={() => setProfileTarget(null)}
            onOpenChat={(friend) => {
              const found = acceptedFriends.find((item) => item.otherUid === friend.uid);
              if (found) {
                setChatTarget({ friendship: found.record, friend });
              }
            }}
            onChallenge={(friend) => setChallengeTarget(friend)}
          />
        )}
      </AnimatePresence>

      {/* Real-time Friend Chat Modal */}
      <AnimatePresence>
        {activeChatData && (
          <FriendChatModal
            currentUid={profile.uid}
            friendship={activeChatData.friendship}
            friend={activeChatData.friend}
            onClose={() => setChatTarget(null)}
            onOpenProfile={(friend) => setProfileTarget(friend)}
            onChallenge={(friend) => setChallengeTarget(friend)}
          />
        )}
      </AnimatePresence>
    </div>
  );
};
