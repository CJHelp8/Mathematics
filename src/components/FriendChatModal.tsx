import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import {
  ArrowDown,
  Check,
  Clock,
  Loader2,
  MessageCircle,
  RotateCcw,
  Send,
  User,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type { FriendChatMessage, FriendshipRecord, PublicProfile } from '../types/game';
import { getRankFromElo } from '../lib/progression';
import {
  CHAT_MESSAGE_MAX_LEN,
  createChatMessageId,
  getCachedChatMessages,
  loadOlderFriendChatMessages,
  markChatAsRead,
  sendFriendChatMessage,
  subscribeFriendChatMessages,
} from '../services/friendsService';
import { RankBadge } from './RankBadge';

interface FriendChatModalProps {
  currentUid: string;
  friendship: FriendshipRecord;
  friend: PublicProfile;
  onClose: () => void;
  onOpenProfile: (friend: PublicProfile) => void;
  onChallenge: (friend: PublicProfile) => void;
}

interface PendingChatMessage {
  messageId: string;
  friendshipId: string;
  senderId: string;
  text: string;
  createdAtMs: number;
  status: 'sending' | 'failed';
}

interface RenderChatItem {
  messageId: string;
  senderId: string;
  text: string;
  createdAtMs: number;
  status?: 'sending' | 'failed' | 'sent';
  groupedWithPrev: boolean;
  dayDividerLabel: string | null;
}

function getTimestampMillis(ts: unknown, fallbackMs = 0): number {
  const millis = (ts as { toMillis?: () => number } | undefined)?.toMillis?.();
  return typeof millis === 'number' && Number.isFinite(millis) ? millis : fallbackMs;
}

function formatMessageTime(ms: number): string {
  if (!ms) return 'Agora';
  return new Date(ms).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getDayKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function formatDayDivider(ms: number): string {
  const target = new Date(ms);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(
    target.getFullYear(),
    target.getMonth(),
    target.getDate()
  ).getTime();
  const diffDays = Math.round((startOfToday - startOfTarget) / 86400000);

  if (diffDays === 0) return 'Hoje';
  if (diffDays === 1) return 'Ontem';
  return target.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: target.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  });
}

const ChatMessageRow = memo<{
  item: RenderChatItem;
  isMine: boolean;
  reduceMotion: boolean;
  onRetry: (messageId: string, text: string) => void;
}>(({ item, isMine, reduceMotion, onRetry }) => {
  return (
    <>
      {item.dayDividerLabel && (
        <div className="flex items-center justify-center py-2">
          <span className="px-2.5 py-0.5 rounded-lg bg-slate-200/75 dark:bg-slate-800/90 text-[10px] font-mono font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            {item.dayDividerLabel}
          </span>
        </div>
      )}

      <motion.div
        layout={false}
        initial={
          reduceMotion
            ? { opacity: 0 }
            : { opacity: 0, y: 8, scale: 0.985 }
        }
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className={`flex ${isMine ? 'justify-end' : 'justify-start'} ${
          item.groupedWithPrev ? 'mt-1' : 'mt-2.5 first:mt-0'
        }`}
      >
        <div
          className={`max-w-[82%] px-3.5 py-2 rounded-2xl text-xs sm:text-sm leading-relaxed break-words shadow-xs ${
            isMine
              ? item.status === 'failed'
                ? 'bg-rose-600 text-white rounded-br-xs'
                : 'bg-blue-600 text-white rounded-br-xs'
              : 'bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 text-slate-900 dark:text-slate-100 rounded-bl-xs'
          }`}
        >
          <p className="whitespace-pre-wrap">{item.text}</p>

          <div
            className={`mt-1 flex items-center justify-end gap-1.5 text-[10px] font-mono tabular-nums ${
              isMine ? 'text-blue-100/85' : 'text-slate-400 dark:text-slate-500'
            }`}
          >
            {item.status === 'failed' ? (
              <button
                type="button"
                onClick={() => onRetry(item.messageId, item.text)}
                className="inline-flex items-center gap-1 text-white underline font-semibold cursor-pointer"
              >
                <RotateCcw className="w-2.5 h-2.5" />
                <span>Falha · Reenviar</span>
              </button>
            ) : (
              <>
                <span>{formatMessageTime(item.createdAtMs)}</span>
                {isMine &&
                  (item.status === 'sending' ? (
                    <Clock className="w-2.5 h-2.5 opacity-80" aria-label="Enviando" />
                  ) : (
                    <Check className="w-2.5 h-2.5 opacity-90" aria-label="Enviada" />
                  ))}
              </>
            )}
          </div>
        </div>
      </motion.div>
    </>
  );
});

ChatMessageRow.displayName = 'ChatMessageRow';

interface ChatComposerProps {
  friendName: string;
  onSend: (text: string) => void;
}

const ChatComposer = memo<ChatComposerProps>(({ friendName, onSend }) => {
  const [draft, setDraft] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    textareaRef.current?.focus({ preventScroll: true });
  }, []);

  const syncHeight = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  }, []);

  const submitCurrent = useCallback(() => {
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    onSend(text);
    textareaRef.current?.focus({ preventScroll: true });
  }, [draft, onSend]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitCurrent();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitCurrent();
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="p-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1.5 shrink-0"
    >
      <div className="flex items-end gap-2">
        <textarea
          ref={textareaRef}
          rows={1}
          maxLength={CHAT_MESSAGE_MAX_LEN}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            syncHeight();
          }}
          onKeyDown={handleKeyDown}
          placeholder={`Mensagem para ${friendName}...`}
          className="flex-1 resize-none px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm text-slate-900 dark:text-slate-100 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-600 max-h-28 overflow-y-auto"
        />
        <motion.button
          type="submit"
          whileTap={{ scale: 0.95 }}
          disabled={!draft.trim()}
          aria-label="Enviar mensagem"
          className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0 transition-colors"
        >
          <Send className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Enviar</span>
        </motion.button>
      </div>
      {draft.length > 380 && (
        <p className="text-[10px] font-mono text-right text-slate-400">
          {draft.length}/{CHAT_MESSAGE_MAX_LEN}
        </p>
      )}
    </form>
  );
});

ChatComposer.displayName = 'ChatComposer';

export const FriendChatModal: React.FC<FriendChatModalProps> = ({
  currentUid,
  friendship,
  friend,
  onClose,
  onOpenProfile,
  onChallenge,
}) => {
  const shouldReduceMotion = Boolean(useReducedMotion());
  const cachedInitial = useMemo(
    () => getCachedChatMessages(friendship.friendshipId),
    [friendship.friendshipId]
  );

  const [olderMessages, setOlderMessages] = useState<FriendChatMessage[]>([]);
  const [liveMessages, setLiveMessages] = useState<FriendChatMessage[]>(cachedInitial);
  const [pendingMessages, setPendingMessages] = useState<PendingChatMessage[]>([]);
  const [oldestCursor, setOldestCursor] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMoreOlder, setHasMoreOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [loading, setLoading] = useState(cachedInitial.length === 0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hasNewBelow, setHasNewBelow] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef(true);
  const didInitialScrollRef = useRef(false);
  const prevTotalCountRef = useRef(cachedInitial.length);

  const rank = getRankFromElo(friend.elo);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
    isNearBottomRef.current = true;
    setHasNewBelow(false);
  }, []);

  useEffect(() => {
    didInitialScrollRef.current = false;
    setOlderMessages([]);
    setPendingMessages([]);
    setOldestCursor(null);
    setHasMoreOlder(false);
    setHasNewBelow(false);

    const cached = getCachedChatMessages(friendship.friendshipId);
    setLiveMessages(cached);
    setLoading(cached.length === 0);
    setErrorMsg(null);
    prevTotalCountRef.current = cached.length;

    const lastPreviewMs = getTimestampMillis(friendship.lastMessageAt, Date.now());
    markChatAsRead(currentUid, friendship.friendshipId, Math.max(Date.now(), lastPreviewMs + 1));

    const unsub = subscribeFriendChatMessages(
      friendship.friendshipId,
      (page) => {
        setLiveMessages(page.messages);
        setLoading(false);

        setOlderMessages((prevOlder) => {
          if (prevOlder.length === 0) {
            setHasMoreOlder(page.hasMoreOlder);
            setOldestCursor(page.oldestDoc);
            return prevOlder;
          }
          const liveIds = new Set(page.messages.map((m) => m.messageId));
          return prevOlder.filter((m) => !liveIds.has(m.messageId));
        });

        // Remove confirmed optimistic messages cleanly
        const confirmedIds = new Set(page.messages.map((m) => m.messageId));
        setPendingMessages((prev) =>
          prev.filter((p) => !confirmedIds.has(p.messageId))
        );

        const latestMsg = page.messages[page.messages.length - 1];
        const latestMs = getTimestampMillis(latestMsg?.createdAt, Date.now());
        markChatAsRead(
          currentUid,
          friendship.friendshipId,
          Math.max(Date.now(), latestMs + 1)
        );
      },
      (err) => {
        setLoading(false);
        setErrorMsg(err.message || 'Erro ao carregar mensagens.');
      }
    );

    return () => unsub();
  }, [currentUid, friendship.friendshipId, friendship.lastMessageAt]);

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

  const renderedItems = useMemo<RenderChatItem[]>(() => {
    const seen = new Set<string>();
    const combined: {
      messageId: string;
      senderId: string;
      text: string;
      createdAtMs: number;
      status: 'sending' | 'failed' | 'sent';
    }[] = [];

    const fallbackNow = Date.now();
    for (const msg of [...olderMessages, ...liveMessages]) {
      if (seen.has(msg.messageId)) continue;
      seen.add(msg.messageId);
      combined.push({
        messageId: msg.messageId,
        senderId: msg.senderId,
        text: msg.text,
        createdAtMs: getTimestampMillis(msg.createdAt, fallbackNow),
        status: 'sent',
      });
    }

    for (const pending of pendingMessages) {
      if (seen.has(pending.messageId)) continue;
      seen.add(pending.messageId);
      combined.push({
        messageId: pending.messageId,
        senderId: pending.senderId,
        text: pending.text,
        createdAtMs: pending.createdAtMs,
        status: pending.status,
      });
    }

    let prevDayKey = '';
    let prevSender = '';
    let prevTimeMs = 0;

    return combined.map((msg) => {
      const dayKey = getDayKey(msg.createdAtMs);
      const showDivider = dayKey !== prevDayKey;
      const groupedWithPrev =
        !showDivider &&
        msg.senderId === prevSender &&
        Math.abs(msg.createdAtMs - prevTimeMs) <= 3 * 60 * 1000;

      prevDayKey = dayKey;
      prevSender = msg.senderId;
      prevTimeMs = msg.createdAtMs;

      return {
        ...msg,
        groupedWithPrev,
        dayDividerLabel: showDivider ? formatDayDivider(msg.createdAtMs) : null,
      };
    });
  }, [olderMessages, liveMessages, pendingMessages]);

  // Smart scroll: instant on first open, smooth on new message if near bottom (or mine)
  useEffect(() => {
    if (loading || renderedItems.length === 0) return;

    if (!didInitialScrollRef.current) {
      didInitialScrollRef.current = true;
      prevTotalCountRef.current = renderedItems.length;
      requestAnimationFrame(() => scrollToBottom('auto'));
      return;
    }

    const addedCount = renderedItems.length - prevTotalCountRef.current;
    prevTotalCountRef.current = renderedItems.length;

    if (addedCount > 0) {
      const newest = renderedItems[renderedItems.length - 1];
      const sentByMe = newest?.senderId === currentUid;
      if (sentByMe || isNearBottomRef.current) {
        requestAnimationFrame(() => scrollToBottom('smooth'));
      } else {
        setHasNewBelow(true);
      }
    }
  }, [renderedItems, loading, currentUid, scrollToBottom]);

  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 96;
    isNearBottomRef.current = nearBottom;
    if (nearBottom) {
      setHasNewBelow(false);
    }
  }, []);

  const handleLoadOlder = useCallback(async () => {
    if (!oldestCursor || loadingOlder || !hasMoreOlder) return;
    const container = scrollContainerRef.current;
    const prevScrollHeight = container?.scrollHeight ?? 0;
    const prevScrollTop = container?.scrollTop ?? 0;

    setLoadingOlder(true);
    try {
      const page = await loadOlderFriendChatMessages(
        friendship.friendshipId,
        oldestCursor
      );
      if (page.messages.length > 0) {
        setOlderMessages((prev) => {
          const existingIds = new Set(prev.map((m) => m.messageId));
          const fresh = page.messages.filter((m) => !existingIds.has(m.messageId));
          return [...fresh, ...prev];
        });
        setOldestCursor(page.oldestDoc);
      }
      setHasMoreOlder(page.hasMoreOlder);

      requestAnimationFrame(() => {
        if (container) {
          const nextScrollHeight = container.scrollHeight;
          container.scrollTop = prevScrollTop + (nextScrollHeight - prevScrollHeight);
        }
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erro ao carregar mensagens anteriores.'
      );
    } finally {
      setLoadingOlder(false);
    }
  }, [friendship.friendshipId, hasMoreOlder, loadingOlder, oldestCursor]);

  const dispatchSend = useCallback(
    async (text: string, existingId?: string) => {
      const messageId = existingId || createChatMessageId();
      const nowMs = Date.now();
      setErrorMsg(null);

      setPendingMessages((prev) => {
        const filtered = prev.filter((p) => p.messageId !== messageId);
        return [
          ...filtered,
          {
            messageId,
            friendshipId: friendship.friendshipId,
            senderId: currentUid,
            text,
            createdAtMs: nowMs,
            status: 'sending',
          },
        ];
      });

      try {
        await sendFriendChatMessage(
          friendship.friendshipId,
          currentUid,
          text,
          messageId
        );
        markChatAsRead(currentUid, friendship.friendshipId, Date.now());
      } catch (err) {
        setPendingMessages((prev) =>
          prev.map((p) =>
            p.messageId === messageId ? { ...p, status: 'failed' } : p
          )
        );
        setErrorMsg(
          err instanceof Error ? err.message : 'Não foi possível enviar a mensagem.'
        );
      }
    },
    [currentUid, friendship.friendshipId]
  );

  const handleSendFromComposer = useCallback(
    (text: string) => {
      void dispatchSend(text);
    },
    [dispatchSend]
  );

  const handleRetryMessage = useCallback(
    (messageId: string, text: string) => {
      void dispatchSend(text, messageId);
    },
    [dispatchSend]
  );

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
    >
      <motion.div
        initial={{ scale: 0.96, opacity: 0, y: 8 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.96, opacity: 0, y: 8 }}
        transition={{ duration: 0.16 }}
        className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col h-[82vh] max-h-[640px]"
      >
        {/* Chat Header */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {friend.photoUrl ? (
              <img
                src={friend.photoUrl}
                alt={friend.displayName}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 shrink-0">
                <Users className="w-4 h-4" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 dark:text-slate-50 truncate">
                {friend.displayName}
              </p>
              <div className="flex items-center gap-1.5">
                <RankBadge rank={rank} size="xs" />
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  {friend.friendCode}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenProfile(friend);
              }}
              title="Ver perfil e especificações"
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
            >
              <User className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Perfil</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onChallenge(friend);
              }}
              title="Desafiar no Modo Mental"
              className="px-2.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Mental</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar chat"
              className="p-1.5 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Message List */}
        <div className="relative flex-1 min-h-0 bg-slate-50/60 dark:bg-slate-950/50">
          <div
            ref={scrollContainerRef}
            onScroll={handleScroll}
            className="h-full overflow-y-auto px-4 py-3.5"
          >
            {loading ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500 dark:text-slate-400 gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Carregando conversa...</span>
              </div>
            ) : renderedItems.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-4 space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                  <MessageCircle className="w-5 h-5" />
                </div>
                <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                  Inicie a conversa com {friend.displayName}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs">
                  Combine estratégias, comente recordes ou chame para um duelo no Modo Mental.
                </p>
              </div>
            ) : (
              <div>
                {hasMoreOlder && (
                  <div className="flex justify-center pb-3">
                    <button
                      type="button"
                      disabled={loadingOlder}
                      onClick={() => void handleLoadOlder()}
                      className="px-3 py-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-xs"
                    >
                      {loadingOlder && <Loader2 className="w-3 h-3 animate-spin" />}
                      <span>
                        {loadingOlder ? 'Carregando...' : 'Carregar mensagens anteriores'}
                      </span>
                    </button>
                  </div>
                )}

                <AnimatePresence initial={false}>
                  {renderedItems.map((item) => (
                    <ChatMessageRow
                      key={item.messageId}
                      item={item}
                      isMine={item.senderId === currentUid}
                      reduceMotion={shouldReduceMotion}
                      onRetry={handleRetryMessage}
                    />
                  ))}
                </AnimatePresence>
              </div>
            )}
          </div>

          <AnimatePresence>
            {hasNewBelow && (
              <motion.button
                type="button"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                onClick={() => scrollToBottom('smooth')}
                className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowDown className="w-3.5 h-3.5" />
                <span>Nova mensagem</span>
              </motion.button>
            )}
          </AnimatePresence>
        </div>

        {errorMsg && (
          <div className="px-4 py-1.5 bg-rose-500/10 border-t border-rose-500/20 text-[11px] font-medium text-rose-600 dark:text-rose-400">
            {errorMsg}
          </div>
        )}

        <ChatComposer
          friendName={friend.displayName}
          onSend={handleSendFromComposer}
        />
      </motion.div>
    </motion.div>
  );
};
