"use client";

import { trackGameFinished, trackGameStarted } from "@/lib/analytics";
import { isPaywallError } from "@/lib/billing/products";
import { vkGoal } from "@/lib/analytics/vk-pixel";
import { displayPrompt } from "@/lib/game/prompt";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { armAudioUnlock } from "@/components/game/audio-unlock";
import { useBackgroundMusic } from "@/components/game/background-music";
import { Board, PlayerRail, type BoardCell } from "@/components/game/board";
import {
  SurpriseChooser,
  SurpriseRoulette,
  SurpriseStrip,
  badgesByPlayer,
  currentSurprise,
  isSurprisePhase,
} from "@/components/game/surprise";
import { CatBagStage, isCatBagPhase } from "@/components/game/cat-bag";
import {
  HoldToReveal,
  HostMoves,
  HostToggles,
  PendingAnswers,
  answererId,
  callHostAction,
  decisionsFrom,
  type HostSheet,
} from "@/components/game/host-controls";
import { HostPhonePair } from "@/components/game/host-phone-pair";
import { TvPairCard } from "@/components/game/tv-pair-card";
import { MediaPlayer, MediaWaiting } from "@/components/game/media-player";
import { PictureTask } from "@/components/game/picture-task";
import { MusicToggle } from "@/components/game/music-toggle";
import { PrivatePackLobby } from "@/components/private-pack-lobby";
import {
  TeamPlaque,
  TogetherAnswer,
  TogetherFinale,
  TogetherSeat,
} from "@/components/game/together";
import {
  armSpeechUnlock,
  prewarmSpeech,
  speakRussian,
  stopSpeech,
  type TtsAuth,
} from "@/components/game/speech";
import {
  requestMatchReload,
  secondsLeft,
  useMatch,
  useNow,
  type GameRow,
  type MatchState,
} from "@/components/game/use-match";
import { SyncBanner } from "@/components/game/sync-banner";
import { Logo } from "@/components/marks";
import { SeasonalLine } from "@/components/seasonal/seasonal-line";
import { Panel, Shell } from "@/components/shell";
import { FinaleLoop } from "@/components/game/finale-loop";
import {
  HeistHostBoard,
  HeistModePicker,
  isHeistMatch,
} from "@/components/game/heist";
import {
  effectiveHeistMode,
  isHeistFeatureEnabled,
  isHeistPhase,
  type HeistMode,
} from "@/lib/game/heist";
import { InviteShare } from "@/components/game/invite-share";
import { StyledQr } from "@/components/styled-qr";
import { isQuestionMusicPhase, mediaPlaysSound } from "@/lib/game/music-pause";
import {
  MEDIA_HOLD_SLACK_MS,
  questionReadMs,
  roomVoiceOn,
  shouldHoldMedia,
} from "@/lib/game/media-hold";
import { scoreboardPlayers } from "@/lib/game/scoreboard";
import { isTogether, minPlayers } from "@/lib/game/together";
import {
  ROULETTE_SPIN_MS,
  SURPRISE_META,
  isSurpriseEffect,
} from "@/lib/game/surprises";
import { verdictLine } from "@/lib/game/verdict-speech";
import { VillainBanner } from "@/components/game/villain";
import { normalizeRoomCode } from "@/lib/rooms/codes";
import { messageFor } from "@/lib/rooms/messages";
import {
  hashWithoutSecret,
  hostLink,
  secretFromHash,
} from "@/lib/rooms/host-link";
import { phonePath } from "@/lib/rooms/host-phone";
import { tvEntryLabel } from "@/lib/rooms/tv-code";
import { readPickedThemes, PICKED_THEMES_KEY } from "@/lib/rooms/picked-themes";
import {
  readHostSecret,
  readPhoneToken,
  saveHostSecret,
  useHasHostSecret,
  useStoredPlayer,
} from "@/lib/rooms/storage";
import type { PlayMode, PlayerRow } from "@/lib/supabase/types";

const noopSubscribe = () => () => undefined;

/** Метка чтения вопроса: его обрываем при уходе с вопроса, вердикты — нет. */
const QUESTION_SPEECH = "question";

// Голос Марины доступен только телевизору с ключом ведущего: /api/tts
// озвучивает фразы комнаты лишь для её хозяина.
function ttsAuth(code: string | null, ownsRoom: boolean): TtsAuth | null {
  if (!code || !ownsRoom) return null;
  const hostSecret = readHostSecret(code);
  return hostSecret ? { code, hostSecret } : null;
}

export function HostScreen({ code, origin }: { code: string; origin: string }) {
  const normalized = normalizeRoomCode(code);
  const match = useMatch(code);
  const now = useNow();
  const playUrl = normalized && origin ? `${origin}/play/${normalized}` : "";
  const ownsRoom = useHasHostSecret(normalized);
  const [hostCopied, setHostCopied] = useState<"idle" | "copied" | "failed">(
    "idle",
  );
  const [villainVoice, setVillainVoice] = useState(true);
  const villainSeq =
    match.status === "ready" ? (match.villain?.lineSeq ?? 0) : 0;

  // Ссылка ведущего (#k=…): сохраняем ключ для этого адреса и сразу стираем
  // его из адресной строки и истории.
  useEffect(() => {
    if (!normalized) return;
    const secret = secretFromHash(window.location.hash);
    if (!secret) return;
    saveHostSecret(normalized, secret);
    const { pathname, search, hash } = window.location;
    window.history.replaceState(
      window.history.state,
      "",
      `${pathname}${search}${hashWithoutSecret(hash)}`,
    );
  }, [normalized]);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sheet, setSheet] = useState<HostSheet | null>(null);
  // Выбор «читать вслух» до ответа сервера: действует, пока в комнате
  // тот же host_voice, что был при нажатии (потом верх берёт общий флаг).
  const [voiceChoice, setVoiceChoice] = useState<{
    value: boolean;
    base: boolean | null;
  } | null>(null);
  const [finalPicks, setFinalPicks] = useState<Record<string, boolean>>({});
  const queryDesk = useSyncExternalStore(
    () => () => undefined,
    () => new URLSearchParams(window.location.search).has("host"),
    () => false,
  );
  const [deskChoice, setDeskChoice] = useState<boolean | null>(null);
  const desk = deskChoice ?? queryDesk;
  const spoken = useRef<string | null>(null);
  const togetherOpened = useRef<string | null>(null);
  // Трек/видео вопроса ждёт, пока голос дочитает вопрос: id вопроса, для
  // которого голос закончил (или вышел срок), и таймер-страховка.
  const [voiceDone, setVoiceDone] = useState<string | null>(null);
  const holdTimer = useRef(0);
  const holding = useRef<string | null>(null);

  const game = match.status === "ready" ? match.game : null;
  const roomVoice =
    match.status === "ready" ? (match.room.host_voice ?? null) : null;
  const voiceOn =
    voiceChoice && (!ownsRoom || voiceChoice.base === roomVoice)
      ? voiceChoice.value
      : (roomVoice ??
        (match.status === "ready" && match.room.host_mode === "bot"));
  // Ведущий подключил телефон: эталон и пульт только там.
  const phoneHost =
    match.status === "ready" &&
    match.room.host_mode === "human" &&
    match.room.host_phone === true;

  // На этом браузере уже привязан телефон ведущего (а ключа комнаты нет) —
  // сразу на пульт ведущего.
  useEffect(() => {
    if (!normalized || ownsRoom || readHostSecret(normalized)) return;
    if (readPhoneToken(normalized))
      window.location.replace(phonePath(normalized));
  }, [normalized, ownsRoom]);

  useEffect(() => {
    if (!normalized || !ownsRoom || !game || phoneHost) return;
    if (
      game.phase === "lobby" ||
      game.phase === "board" ||
      game.phase === "finished"
    )
      return;
    let cancelled = false;
    void callHost(normalized, "clue").then((payload) => {
      if (!cancelled) setSheet(payload as HostSheet);
    });
    return () => {
      cancelled = true;
    };
  }, [normalized, ownsRoom, game, phoneHost]);

  useEffect(() => {
    if (match.status !== "ready" || match.game.phase !== "finished") return;
    trackGameFinished({
      role: "host",
      host_type: match.room.host_mode,
      play_mode: match.room.play_mode,
      room_id: match.room.id,
      count: scoreboardPlayers(match.players).length,
    });
  }, [match]);

  const hostMode = match.status === "ready" ? match.room.host_mode : null;
  const together = match.status === "ready" && isTogether(match.room.play_mode);
  const seatedCount =
    match.status === "ready" ? scoreboardPlayers(match.players).length : 0;
  const openPhase = game?.phase ?? null;
  const openQuestion = game?.current_question_id ?? null;
  const questionPrompt =
    match.status === "ready"
      ? displayPrompt(
          match.board.find((cell) => cell.id === game?.current_question_id)
            ?.prompt,
        )
      : null;

  // Фоновая музыка: в лобби, на поле и в финале — обычная громкость;
  // на текстовом и картиночном вопросе — тише; на вопросе с видео или
  // треком — пауза до возврата на поле; под голосом ведущего ещё тише.
  const currentCell =
    match.status === "ready"
      ? match.board.find((cell) => cell.id === game?.current_question_id)
      : undefined;
  useBackgroundMusic({
    suppressed: Boolean(
      game && currentCell && mediaPlaysSound(currentCell, game.phase),
    ),
    duringQuestion: Boolean(game && isQuestionMusicPhase(game.phase)),
  });

  const hostStartsMediaNow =
    match.status === "ready" && match.room.host_starts_media;
  const mediaAutoplay = !(hostMode === "human" && hostStartsMediaNow);
  const mediaHold = shouldHoldMedia({
    voiceOn,
    autoplay: mediaAutoplay,
    phase: game?.phase,
    cell: currentCell,
    prompt: questionPrompt,
    releasedId: voiceDone,
  });
  useEffect(() => () => window.clearTimeout(holdTimer.current), []);

  // Отметка старта медиа для телефонов «не у экрана» (media_started_at).
  // В комнате с голосом сервер её при открытии не ставит — ставим, когда
  // экран ведущего реально включил трек (после чтения вопроса). Если трек
  // держали, переотмечаем в любом случае: телефоны стартуют с той же секунды.
  const heldFor = useRef<string | null>(null);
  const stampedFor = useRef<string | null>(null);
  const serverWaits =
    match.status === "ready" ? roomVoiceOn(match.room) : false;
  const mediaShown = Boolean(
    game &&
    currentCell &&
    mediaPlaysSound(currentCell, game.phase) &&
    !(currentCell.picture && currentCell.image_url),
  );
  const currentId = currentCell?.id ?? null;
  const alreadyStamped = Boolean(currentCell?.media_started_at);
  useEffect(() => {
    if (!currentId) return;
    if (mediaHold) {
      heldFor.current = currentId;
      return;
    }
    if (!mediaShown || !mediaAutoplay || !ownsRoom || !normalized) return;
    if (stampedFor.current === currentId) return;
    // Держали трек — переотмечаем. Не держали — отмечаем, только если
    // сервер сам не отметил (комната с голосом), и не повторно после
    // перезагрузки экрана, чтобы телефоны не начинали трек заново.
    if (heldFor.current !== currentId && (!serverWaits || alreadyStamped))
      return;
    stampedFor.current = currentId;
    void callHost(normalized, "media_start").then(() => requestMatchReload());
  }, [
    currentId,
    mediaHold,
    mediaShown,
    mediaAutoplay,
    ownsRoom,
    normalized,
    serverWaits,
    alreadyStamped,
  ]);

  // Голос ведущего разблокируется на первом клике/кнопке пульта: без этого
  // телевизоры (Android WebView) не пускают mp3 Марины без свежего жеста.
  // То же для «Звука наоборот»: общий AudioContext будится первым жестом
  // («Начать игру»), и перевёрнутые треки дальше играют без касаний.
  useEffect(() => {
    armSpeechUnlock();
    armAudioUnlock();
  }, []);

  useEffect(() => {
    if (!normalized || !ownsRoom || villainSeq < 1) return;
    const hostSecret = readHostSecret(normalized);
    if (!hostSecret) return;
    void fetch("/api/villain/nudge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: normalized, hostSecret }),
    }).then(() => requestMatchReload());
  }, [normalized, ownsRoom, villainSeq]);

  // Прогрев на раунд: пока игроки выбирают клетку, сервер заранее
  // синтезирует вопросы раунда, и на открытии звук уже в кэше.
  const warmedRound = useRef<number | null>(null);
  const roundForWarm = game?.round ?? null;
  const phaseForWarm = game?.phase ?? null;
  useEffect(() => {
    if (!voiceOn || roundForWarm === null) return;
    if (phaseForWarm !== "board" && phaseForWarm !== "question") return;
    if (warmedRound.current === roundForWarm) return;
    const auth = ttsAuth(normalized, ownsRoom);
    if (!auth) return;
    warmedRound.current = roundForWarm;
    prewarmSpeech(auth);
  }, [voiceOn, roundForWarm, phaseForWarm, normalized, ownsRoom]);

  useEffect(() => {
    if (game?.phase !== "question") {
      // Вопрос ушёл с экрана — обрываем только его чтение. Вердикт
      // («Неверно.», «Правильный ответ…») и объявление «Сюрприза» звучат
      // до конца: раньше их обрывал любой следующий переход фазы.
      if (!voiceOn) stopSpeech();
      else stopSpeech(QUESTION_SPEECH);
      return;
    }
    if (!questionPrompt || !normalized || !game.current_question_id) return;
    const questionId = game.current_question_id;
    const openBuzz = () =>
      void callHost(normalized, "open_buzz").then(() => requestMatchReload());
    // Голос дочитал вопрос (или вышел срок) — можно включать трек/видео.
    const release = () => {
      if (holding.current === questionId) holding.current = null;
      window.clearTimeout(holdTimer.current);
      setVoiceDone(questionId);
    };
    // Срок — примерно время чтения вслух (+ до 3 с на загрузку голоса Марины).
    const readMs = questionReadMs(questionPrompt);
    let started = false;
    if (voiceOn && spoken.current !== questionId) {
      spoken.current = questionId;
      window.clearTimeout(holdTimer.current);
      holding.current = questionId;
      // Новый вопрос — явная смена: обрывает всё, что ещё звучит.
      started = speakRussian(
        questionPrompt,
        () => {
          release();
          if (hostMode === "bot") openBuzz();
        },
        ttsAuth(normalized, ownsRoom),
        { interrupt: true, tag: QUESTION_SPEECH },
      );
      // Зависший голос не должен держать трек: включаем по сроку. Таймер
      // переживает перерисовки — его сбрасывает только новый вопрос.
      holdTimer.current = window.setTimeout(
        release,
        started ? readMs + MEDIA_HOLD_SLACK_MS : 0,
      );
    } else if (holding.current !== questionId) {
      // Вопрос уже прочитан раньше (голос включили посреди вопроса) — не ждём.
      holdTimer.current = window.setTimeout(release, 0);
    }
    if (hostMode !== "bot") return;
    // Бот открывает кнопку и без голоса: голос выключен, синтеза нет или
    // onend так и не пришёл.
    const timer = setTimeout(openBuzz, started ? readMs + 7000 : readMs);
    return () => clearTimeout(timer);
  }, [
    game?.phase,
    game?.current_question_id,
    questionPrompt,
    voiceOn,
    normalized,
    hostMode,
    ownsRoom,
  ]);

  // «Вместе»: соло открывает ответ само, кот и кнопка не разводят стол.
  useEffect(() => {
    if (!together || !ownsRoom || !normalized || !openPhase) return;
    const soloQuestion = openPhase === "question" && seatedCount <= 1;
    const reopen = openPhase === "buzzing" || openPhase === "cat_pick";
    if (!soloQuestion && !reopen) return;
    const key = `${openPhase}:${openQuestion ?? ""}`;
    if (togetherOpened.current === key) return;
    togetherOpened.current = key;
    void callHost(normalized, "open_buzz").then(() => requestMatchReload());
  }, [together, ownsRoom, normalized, openPhase, openQuestion, seatedCount]);

  // Бот-ведущий озвучивает вердикт. Очки и фаза приходят отдельными
  // событиями, поэтому сравниваем очки чуть позже перехода.
  const scores =
    match.status === "ready"
      ? Object.fromEntries(match.players.map((p) => [p.id, p.score]))
      : {};
  const scoresRef = useRef(scores);
  const verdictFrom = useRef<{ phase: string; scores: Record<string, number> }>(
    { phase: "", scores: {} },
  );
  const phaseNow = game?.phase ?? "";
  const answerRef = useRef<string | null>(null);
  const roundNow = game?.round ?? 0;
  useEffect(() => {
    const from = verdictFrom.current;
    verdictFrom.current = { phase: phaseNow, scores: scoresRef.current };
    if (!voiceOn || hostMode !== "bot" || roundNow === 3) return;
    if (from.phase === phaseNow) return;
    const timer = window.setTimeout(() => {
      const line = verdictLine({
        from: from.phase,
        to: phaseNow,
        before: from.scores,
        after: scoresRef.current,
        answer: answerRef.current,
      });
      if (line) speakRussian(line, undefined, ttsAuth(normalized, ownsRoom));
    }, 700);
    return () => window.clearTimeout(timer);
  }, [phaseNow, roundNow, voiceOn, hostMode, normalized, ownsRoom]);
  // «Сюрприз»: когда барабан остановился, ведущий (бот или голос экрана)
  // объявляет эффект — фиксированной фразой из кэша.
  const rolling =
    match.status === "ready" && game?.phase === "surprise"
      ? currentSurprise(match)
      : null;
  const rollingId = rolling?.id ?? null;
  const rollingEffect = rolling?.effect ?? null;
  const announced = useRef<string | null>(null);
  useEffect(() => {
    if (!voiceOn || !rollingId || !isSurpriseEffect(rollingEffect)) return;
    if (announced.current === rollingId) return;
    const timer = window.setTimeout(() => {
      announced.current = rollingId;
      speakRussian(
        SURPRISE_META[rollingEffect].speech,
        undefined,
        ttsAuth(normalized, ownsRoom),
      );
    }, ROULETTE_SPIN_MS + 300);
    return () => window.clearTimeout(timer);
  }, [voiceOn, rollingId, rollingEffect, normalized, ownsRoom]);

  // После эффекта вердикта: там scoresRef ещё хранит очки прошлого рендера.
  const revealedAnswer = game?.revealed_answer ?? null;
  useEffect(() => {
    scoresRef.current = scores;
    answerRef.current = revealedAnswer;
  });

  useEffect(() => {
    if (!normalized || !ownsRoom || !game || game.phase !== "judging") return;
    if (
      match.status !== "ready" ||
      match.room.host_mode !== "bot" ||
      game.round !== 3
    )
      return;
    void callHost(normalized, "finalize");
  }, [game, match, normalized, ownsRoom]);

  // Переход reveal → поле делают серверные часы (advance_clock в useMatch):
  // через 4 секунды после вскрытия ответа, даже если телевизор закрыт.

  function showToast(text: string) {
    setToast(text);
    window.setTimeout(() => {
      setToast((current) => (current === text ? null : current));
    }, 2400);
  }

  async function run(action: string, extra?: Record<string, unknown>) {
    if (!normalized) return;
    setPending(true);
    setError(null);
    try {
      const result = await callHost(normalized, action, extra);
      if (isPaywallError(result.error)) {
        // Партия не оплачена: уводим на оплату и возвращаем в эту комнату.
        window.location.assign(
          `/pay?need=${result.error}&next=${encodeURIComponent(window.location.pathname)}`,
        );
        return;
      }
      if (action === "start" && result.ok === true) {
        vkGoal("game_started");
        trackGameStarted(
          match.status === "ready"
            ? {
                role: "host",
                host_type: match.room.host_mode,
                play_mode: match.room.play_mode,
                room_id: match.room.id,
                count: scoreboardPlayers(match.players).length,
              }
            : { role: "host" },
        );
      }
      // Не ждём realtime: сразу перечитываем партию, иначе экран (и кнопки
      // ведущего) ещё секунды показывают старую фазу.
      requestMatchReload();
      // «Дальше» и «Никто не берёт» могли опередить серверные часы — это не ошибка.
      const raced =
        (action === "continue" || action === "pass") &&
        result.error === "bad_phase";
      if (result.ok !== true && !raced) {
        const text = messageFor(String(result.error ?? ""));
        setError(text);
        if (action === "pick") showToast(text);
      }
    } catch {
      const text = messageFor("network");
      setError(text);
      if (action === "pick") showToast(text);
    } finally {
      setPending(false);
    }
  }

  async function copyHostLink() {
    const secret = normalized ? readHostSecret(normalized) : null;
    if (!secret || !normalized) return;
    try {
      await navigator.clipboard.writeText(
        hostLink(window.location.origin, normalized, secret),
      );
      setHostCopied("copied");
    } catch {
      setHostCopied("failed");
    }
  }

  if (match.status !== "ready" || !normalized) {
    const text =
      match.status === "invalid"
        ? "Код комнаты — четыре латинские буквы."
        : match.status === "unconfigured"
          ? "В .env.local нет SUPABASE_URL и SUPABASE_ANON_KEY."
          : match.status === "missing"
            ? "Такой комнаты нет."
            : match.status === "error"
              ? match.message
              : "Собираем комнату…";
    return (
      <Shell>
        <p className="hand text-4xl">{text}</p>
      </Shell>
    );
  }

  if (match.game.phase === "lobby") {
    return (
      <>
        <SyncBanner on={match.reconnecting} />
        <MusicToggle credits />
        <Lobby
          code={normalized}
          players={match.players}
          playUrl={playUrl}
          ownsRoom={ownsRoom}
          pending={pending}
          error={error}
          hostCopied={hostCopied}
          onCopyHost={() => void copyHostLink()}
          onStart={() => void run("start")}
          origin={origin}
          hostMode={match.room.host_mode}
          playMode={isTogether(match.room.play_mode) ? "together" : "versus"}
          phoneHost={phoneHost}
          surprises={match.room.surprises === true}
          onSurprises={(on) => void run("surprises", { correct: on })}
          heistMode={effectiveHeistMode(match.room.heist_mode)}
          onHeistMode={(mode) => {
            const secret = readHostSecret(normalized);
            if (!secret) return;
            void fetch("/api/host/heist", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "mode",
                code: normalized,
                hostSecret: secret,
                mode,
              }),
            }).then(() => requestMatchReload());
          }}
          villain={match.room.villain === true}
          onVillain={(on) => void run("villain", { correct: on })}
          hostSecret={readHostSecret(normalized)}
        />
      </>
    );
  }

  return (
    <>
      <SyncBanner on={match.reconnecting} />
      {ownsRoom ? (
        <TvPairCard roomCode={normalized} origin={origin} variant="slim" />
      ) : null}
      <GameView
        match={match}
        phoneHost={phoneHost}
        onSurpriseChoose={(playerId) =>
          void run("surprise_choose", { playerId })
        }
        code={normalized}
        players={match.players}
        board={match.board}
        game={match.game}
        now={now}
        error={error}
        pending={pending}
        ownsRoom={ownsRoom}
        hostStartsMedia={match.room.host_starts_media}
        hostMode={match.room.host_mode}
        mediaHold={mediaHold}
        villainVoice={villainVoice}
        onVillainVoice={setVillainVoice}
        onHostPick={(questionId) => void run("pick", { questionId })}
        onBlockedPick={(nickname) =>
          showToast(`Выбирает ${nickname} с телефона`)
        }
      />
      {toast ? (
        <p className="toast hand" role="status">
          {toast}
        </p>
      ) : null}
      <MusicToggle raised />
      {phoneHost ? (
        <div className="host-phone-corner">
          {ownsRoom ? (
            <HostPhonePair
              key="on"
              code={normalized}
              origin={origin}
              connected
              compact
            />
          ) : (
            <span className="hand">Ведущий с телефона</span>
          )}
        </div>
      ) : (
        <HostDesk
          open={desk}
          onToggle={() => setDeskChoice((value) => !(value ?? queryDesk))}
          code={normalized}
          origin={origin}
          ownsRoom={ownsRoom}
          voiceOn={voiceOn}
          pending={pending}
          finalPicks={finalPicks}
          sheet={sheet}
          game={match.game}
          hostStartsMedia={match.room.host_starts_media}
          hostMode={match.room.host_mode}
          together={together}
          onVoice={(value) => {
            setVoiceChoice({ value, base: roomVoice });
            if (ownsRoom) void run("voice", { correct: value });
          }}
          onOpenBuzz={() => void run("open_buzz")}
          onPass={() => void run("pass")}
          onContinue={() => void run("continue")}
          onJudge={(correct) =>
            void run("judge", { correct, playerId: answererId(match) })
          }
          onFinalPick={(playerId, correct) =>
            setFinalPicks((current) => ({ ...current, [playerId]: correct }))
          }
          onFinalize={() =>
            void run("finalize", {
              decisions: decisionsFrom(sheet, finalPicks),
            })
          }
          onHostStarts={(value) => void run("media_cue", { correct: value })}
        />
      )}
    </>
  );
}

function Lobby({
  code,
  players,
  playUrl,
  ownsRoom,
  pending,
  error,
  hostCopied,
  onCopyHost,
  onStart,
  origin,
  hostMode,
  playMode,
  phoneHost,
  surprises,
  onSurprises,
  heistMode,
  onHeistMode,
  villain,
  onVillain,
  hostSecret,
}: {
  code: string;
  players: PlayerRow[];
  playUrl: string;
  ownsRoom: boolean;
  pending: boolean;
  error: string | null;
  hostCopied: "idle" | "copied" | "failed";
  onCopyHost: () => void;
  onStart: () => void;
  origin: string;
  hostMode: "human" | "bot";
  playMode: PlayMode;
  phoneHost: boolean;
  surprises: boolean;
  onSurprises: (on: boolean) => void;
  heistMode: HeistMode;
  onHeistMode: (mode: HeistMode) => void;
  villain: boolean;
  onVillain: (on: boolean) => void;
  hostSecret: string | null;
}) {
  const seated = scoreboardPlayers(players);
  const need = minPlayers(playMode);
  const pickedRaw = useSyncExternalStore(
    noopSubscribe,
    () => {
      try {
        return window.sessionStorage.getItem(PICKED_THEMES_KEY) ?? "";
      } catch {
        return "";
      }
    },
    () => "",
  );
  const pickedThemes = pickedRaw
    ? readPickedThemes(
        {
          getItem: () => pickedRaw,
          setItem: () => undefined,
          removeItem: () => undefined,
        },
        code,
      )
    : null;
  // На сервере ключа не видно — табличку показываем только в браузере.
  const mounted = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  const watchers = players.filter((player) => player.role === "spectator");
  const tvEntry = tvEntryLabel(origin);
  return (
    <main className="lobby">
      {ownsRoom ? (
        <TvPairCard roomCode={code} origin={origin} variant="banner" />
      ) : null}
      <div>
        <header className="app-header">
          <Logo compact />
          <SeasonalLine className="seasonal-greet">С наступающим!</SeasonalLine>
        </header>
        {playUrl ? (
          <div className="qr-card">
            <span className="tape hand" style={{ transform: "rotate(-3deg)" }}>
              наведи камеру
            </span>
            <StyledQr value={playUrl} />
            <div className="qr-aside">
              <p className="hand qr-hand-code">{code}</p>
              <p className="hand qr-hand-hint">наведи камеру</p>
            </div>
          </div>
        ) : null}
        <InviteShare url={playUrl} code={code} />
        {ownsRoom ? (
          <div className="mt-2 max-w-xs text-sm text-muted">
            <p>
              Если код не сработал — запасная длинная ссылка. Игрокам её не
              отправляйте.
            </p>
            <button
              type="button"
              onClick={onCopyHost}
              className="mt-1 text-pen underline"
            >
              {hostCopied === "copied"
                ? "Ссылка ведущего скопирована"
                : "Скопировать ссылку ведущего"}
            </button>
            {hostCopied === "failed" ? (
              <p className="text-danger">Не удалось скопировать.</p>
            ) : null}
            {hostMode === "human" ? (
              <div className="mt-3">
                <p>
                  Эталон и пульт — на телефоне ведущего, чтобы игроки не видели
                  ответ на экране.
                </p>
                <HostPhonePair
                  key={phoneHost ? "on" : "off"}
                  code={code}
                  origin={origin}
                  connected={phoneHost}
                />
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
      <div>
        {seated.length === 0 ? (
          <p className="hand text-4xl">Покажите QR</p>
        ) : (
          <ul>
            {seated.map((player, index) => (
              <li
                key={player.id}
                className="player-sticker hand"
                style={{ transform: `rotate(${index % 2 ? 4 : -3}deg)` }}
              >
                {player.nickname}
                {player.remote ? (
                  <span className="remote-mark" title="Играет не у экрана">
                    {" "}
                    📱
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {watchers.length > 0 ? (
          <p className="mt-4 text-muted">
            Зрители: {watchers.map((player) => player.nickname).join(", ")}
          </p>
        ) : null}
        {error ? <p className="mt-3 text-danger">{error}</p> : null}
        {ownsRoom || !mounted ? null : (
          <div role="alert" className="not-host-plate mt-6 max-w-md">
            <p className="hand text-3xl">
              Этот браузер не ведущий этой комнаты
            </p>
            <p className="mt-2 text-sm">
              На телефоне, где создали комнату, показан код из шести цифр.
              Откройте {tvEntry} и введите его — вход на телевизоре не нужен.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href="/tv" className="action inline-block">
                Ввести код для телевизора
              </Link>
              <Link href="/" className="action is-ink inline-block">
                На главную
              </Link>
            </div>
          </div>
        )}
        {ownsRoom && playMode === "together" ? (
          <TogetherSeat code={code} />
        ) : null}
        {ownsRoom ? (
          <label className="surprise-toggle mt-6">
            <input
              type="checkbox"
              role="switch"
              className="remote-switch"
              checked={villain}
              disabled={pending}
              onChange={(event) => onVillain(event.target.checked)}
              name="villain"
            />
            <span>
              Ведущий-злодей
              <span className="block text-sm text-muted">
                Подколки по имени, условия на вопрос и редкая смена правил.
              </span>
            </span>
          </label>
        ) : null}
        {ownsRoom && playMode !== "together" && isHeistFeatureEnabled() ? (
          <HeistModePicker
            value={heistMode}
            disabled={pending}
            onChange={onHeistMode}
          />
        ) : null}
        {ownsRoom && playMode !== "together" ? (
          <label className="surprise-toggle mt-6">
            <input
              type="checkbox"
              role="switch"
              className="remote-switch"
              checked={surprises}
              disabled={pending}
              onChange={(event) => onSurprises(event.target.checked)}
              name="surprises"
            />
            <span>
              Сюрпризы
              <span className="block text-sm text-muted">
                2–3 клетки с баффами, дебаффами и хаосом. Не в финале.
              </span>
            </span>
          </label>
        ) : null}
        {ownsRoom ? (
          <PrivatePackLobby
            code={code}
            hostSecret={hostSecret}
            disabled={pending}
          />
        ) : null}
        {pickedThemes ? (
          <details className="lobby-themes">
            <summary>Темы выбраны заранее</summary>
            <p>Раунд 1. {pickedThemes.slice(0, 6).join(" · ")}</p>
            <p>Раунд 2. {pickedThemes.slice(6).join(" · ")}</p>
            <p className="lobby-themes-note">
              Порядок колонок внутри раунда на поле будет случайным.
            </p>
          </details>
        ) : null}
        <button
          type="button"
          disabled={
            !ownsRoom ||
            seated.length < (heistMode !== "off" ? 3 : need) ||
            pending
          }
          onClick={onStart}
          className="action mt-6"
        >
          {pending ? "Раздаём поле…" : "Начать игру"}
        </button>
        <p className="mt-2 text-sm text-muted">
          {seated.length < (heistMode !== "off" ? 3 : need)
            ? playMode === "together"
              ? "Нужен хотя бы один игрок. Можно сесть прямо здесь."
              : heistMode !== "off"
                ? "Для ограбления нужно минимум три игрока."
                : "Нужно минимум два игрока."
            : `${seated.length}/10`}
        </p>
      </div>
    </main>
  );
}

function GameView({
  match,
  phoneHost,
  onSurpriseChoose,
  code,
  players,
  board,
  game,
  now,
  error,
  pending,
  ownsRoom,
  hostStartsMedia,
  hostMode,
  mediaHold,
  villainVoice,
  onVillainVoice,
  onHostPick,
  onBlockedPick,
}: {
  match: Extract<MatchState, { status: "ready" }>;
  phoneHost: boolean;
  onSurpriseChoose: (playerId: string) => void;
  code: string;
  players: PlayerRow[];
  board: BoardCell[];
  game: GameRow;
  now: number;
  error: string | null;
  pending: boolean;
  ownsRoom: boolean;
  hostStartsMedia: boolean;
  hostMode: "human" | "bot";
  /** Ведущий ещё читает вопрос — трек/видео ждёт. */
  mediaHold: boolean;
  villainVoice: boolean;
  onVillainVoice: (on: boolean) => void;
  onHostPick: (questionId: string) => void;
  onBlockedPick: (nickname: string) => void;
}) {
  const current = board.find((cell) => cell.id === game.current_question_id);
  // Картинку задания начинаем грузить сразу, как только клетку выбрали
  // (ещё во время «кота в мешке» и озвучки вопроса), а не когда появится лист.
  const pictureUrl = current?.picture ? current.image_url : null;
  useEffect(() => {
    if (!pictureUrl) return;
    const preload = new Image();
    preload.decoding = "async";
    preload.src = pictureUrl;
  }, [pictureUrl]);
  const chooser = players.find(
    (player) => player.id === game.chooser_player_id,
  );
  const buzzWinner = players.find(
    (player) => player.id === game.buzz_winner_player_id,
  );
  const answering =
    current?.special === "cat"
      ? players.find((player) => player.id === current.assigned_player_id)
      : buzzWinner;
  const left = secondsLeft(game.deadline, now);
  const showSheet =
    Boolean(current?.prompt) &&
    !["board", "cat_pick", "cat_bag", "finished", "lobby"].includes(game.phase);
  // Видео и музыка остаются на месте и при ответе: снимаются только полоски.
  // Картиночные задания (ребус, фрагмент…) остаются и при ответе — целиком,
  // с подписью автора.
  const hasPicture = Boolean(current?.picture && current?.image_url);
  const hasMedia =
    Boolean(current) &&
    current?.kind !== "text" &&
    (current?.kind !== "image" || game.phase !== "reveal" || hasPicture);
  const hot = left !== null && left <= 5;
  const together = isTogether(match.room.play_mode);
  const localPlayer = useStoredPlayer(code);
  const chooserName = chooser?.nickname ?? "игрок";
  // В обоих режимах ведущий может выбрать клетку за игрока (телефон отвалился).
  const hostCanPick = ownsRoom && game.phase === "board" && !pending;
  const surprise = currentSurprise(match);
  const opener = players.find(
    (player) => player.id === surprise?.opener_player_id,
  );
  const badges = badgesByPlayer(
    match.effects,
    game.current_question_id,
    players,
  );

  return (
    <main className="stage">
      <header className="stage-head">
        <Logo compact />
        {together ? (
          <TeamPlaque
            room={match.room}
            players={players}
            activeId={game.chooser_player_id}
          />
        ) : (
          <PlayerRail
            players={players}
            activeId={game.chooser_player_id}
            note={game.phase === "board" ? "выбирает" : undefined}
            badges={badges}
          />
        )}
        <p className="enter-code mono">войти: {code}</p>
      </header>
      <div className="stage-body">
        {error ? (
          <p className="text-danger" role="alert">
            {error}
          </p>
        ) : null}
        {match.villain ? (
          <VillainBanner
            villain={match.villain}
            voiceOn={villainVoice}
            showVoiceToggle
            onVoice={onVillainVoice}
          />
        ) : null}
        {isHeistMatch(game.phase) ? (
          <HeistHostBoard code={code} heist={match.heist} now={now} />
        ) : null}
        {!isHeistFeatureEnabled() && isHeistPhase(game.phase) ? (
          <p className="pick-prompt hand">Партия завершается…</p>
        ) : null}
        {game.phase === "board" ? (
          <p className="pick-prompt hand">
            {together
              ? "Выберите клетку — отвечаете всей командой"
              : `Выбирает ${chooserName} с телефона${
                  hostCanPick && hostMode !== "bot"
                    ? " — или нажмите клетку за него"
                    : ""
                }`}
          </p>
        ) : null}
        {game.phase === "board" || game.phase === "cat_pick" ? (
          <Board
            cells={board}
            round={game.round}
            canPick={hostCanPick}
            activeId={game.current_question_id}
            onPick={(cell) => onHostPick(cell.id)}
            onRefuse={() => {
              if (!pending) onBlockedPick(chooserName);
            }}
          />
        ) : null}
        {game.phase === "cat_pick" ? (
          <p className="hand absolute text-4xl text-danger">
            Кот в мешке. {chooser?.nickname ?? "Игрок"} выбирает, кому отдать.
          </p>
        ) : null}
        {isCatBagPhase(game.phase) ? (
          <CatBagStage
            state={match.catBag}
            players={players}
            strokes={match.catBagStrokes}
            deadline={game.deadline}
            now={now}
            variant="tv"
          />
        ) : null}
        {isSurprisePhase(game.phase) && surprise ? (
          <SurpriseRoulette
            key={surprise.id}
            surprise={surprise}
            players={players}
            left={left}
            variant="tv"
          >
            {game.phase === "surprise_pick" ? (
              <>
                <p className="hand surprise-note">
                  {opener?.nickname ?? "Игрок"} выбирает с телефона, кто выберет
                  следующую клетку
                  {hostMode === "human" ? " — или ведущий" : ""}.
                </p>
                {ownsRoom && hostMode === "human" && !phoneHost ? (
                  <SurpriseChooser
                    players={players}
                    pending={pending}
                    onChoose={onSurpriseChoose}
                    title="Ведущий может выбрать сам:"
                  />
                ) : null}
              </>
            ) : null}
          </SurpriseRoulette>
        ) : null}
        {showSheet && current ? <SurpriseStrip match={match} /> : null}
        {showSheet && current ? (
          <article className={`question-sheet ${hasMedia ? "has-media" : ""}`}>
            <span className="corner-tape a" />
            <span className="corner-tape b" />
            <p className="tape tape-red poster">
              {current.category} · {current.value || "финал"}
              {current.special === "cat" ? " · кот" : ""}
            </p>
            <h2 className="question-copy mt-4">
              {game.phase === "reveal"
                ? game.revealed_answer
                : displayPrompt(current.prompt)}
            </h2>
            {hasMedia && hasPicture && current ? (
              <PictureTask
                key={current.id}
                cell={current}
                revealed={game.phase === "reveal"}
              />
            ) : hasMedia && mediaHold && current ? (
              <MediaWaiting cell={current} />
            ) : hasMedia ? (
              <MediaPlayer
                key={current.id}
                cell={current}
                autoplay={!(hostMode === "human" && hostStartsMedia)}
                revealed={game.phase === "reveal"}
                onStart={
                  ownsRoom
                    ? () => void callHost(code, "media_start")
                    : undefined
                }
              />
            ) : null}
            {answering &&
            (game.phase === "answering" || game.phase === "judging") ? (
              <p key={answering.id} className="name-sticker hand">
                {answering.nickname}
              </p>
            ) : null}
            {left === 0 &&
            (game.phase === "answering" || game.phase === "buzzing") ? (
              <p className="time-up hand" role="status">
                Время вышло
              </p>
            ) : null}
            {together &&
            localPlayer?.role === "player" &&
            (game.phase === "answering" || game.phase === "buzzing") ? (
              <TogetherAnswer
                key={game.current_question_id ?? "together"}
                code={code}
                token={localPlayer.token}
              />
            ) : null}
            {left !== null && game.phase !== "reveal" ? (
              <div className={`timer poster ${hot ? "is-hot" : ""}`}>
                <svg viewBox="0 0 120 120" aria-hidden>
                  <circle className="timer-ring" cx="60" cy="60" r="48" />
                </svg>
                <span>{left}</span>
              </div>
            ) : null}
          </article>
        ) : null}
        {game.phase === "wager" && !current?.prompt ? (
          <article className="question-sheet">
            <h2 className="question-copy">Тайные ставки</h2>
            {left !== null ? (
              <div className={`timer poster ${hot ? "is-hot" : ""}`}>
                <svg viewBox="0 0 120 120" aria-hidden>
                  <circle className="timer-ring" cx="60" cy="60" r="48" />
                </svg>
                <span>{left}</span>
              </div>
            ) : null}
          </article>
        ) : null}
        {game.phase === "finished" ? (
          <>
            {together ? (
              <TogetherFinale room={match.room} players={players} />
            ) : (
              <Results players={players} />
            )}
            <FinaleLoop
              code={code}
              roomId={match.room.id}
              hostLabel={match.room.host_label}
              variant="board"
            />
          </>
        ) : null}
      </div>
    </main>
  );
}

function HostDesk({
  open,
  onToggle,
  code,
  origin,
  ownsRoom,
  voiceOn,
  pending,
  sheet,
  game,
  finalPicks,
  hostStartsMedia,
  hostMode,
  together,
  onVoice,
  onOpenBuzz,
  onPass,
  onContinue,
  onJudge,
  onFinalPick,
  onFinalize,
  onHostStarts,
}: {
  open: boolean;
  onToggle: () => void;
  code: string;
  origin: string;
  ownsRoom: boolean;
  voiceOn: boolean;
  pending: boolean;
  sheet: HostSheet | null;
  game: GameRow;
  finalPicks: Record<string, boolean>;
  hostStartsMedia: boolean;
  hostMode: "human" | "bot";
  together: boolean;
  onVoice: (value: boolean) => void;
  onOpenBuzz: () => void;
  onPass: () => void;
  onContinue: () => void;
  onJudge: (correct: boolean) => void;
  onFinalPick: (playerId: string, correct: boolean) => void;
  onFinalize: () => void;
  onHostStarts: (value: boolean) => void;
}) {
  // Общий экран видят все: эталон только пока держат «Показать ответ».
  // На вскрытии ответ и так на экране.
  const answer =
    sheet?.expected && game.phase !== "reveal" ? sheet.expected : null;
  return (
    <aside className={`drawer ${open ? "is-open" : ""}`}>
      <button type="button" className="drawer-tab" onClick={onToggle}>
        <span>Ведущему</span>
        <span>{open ? "скрыть" : "открыть"}</span>
      </button>
      <div className="grid gap-3 px-4 pb-4">
        <HostToggles
          voiceOn={voiceOn}
          hostStartsMedia={hostStartsMedia}
          hostMode={hostMode}
          onVoice={onVoice}
          onHostStarts={onHostStarts}
        />
        {answer ? (
          <HoldToReveal key={game.current_question_id} answer={answer} />
        ) : null}
        <PendingAnswers sheet={sheet} />
        <HostMoves
          game={game}
          sheet={sheet}
          pending={pending}
          finalPicks={finalPicks}
          onOpenBuzz={onOpenBuzz}
          onPass={onPass}
          onContinue={onContinue}
          onJudge={onJudge}
          onFinalPick={onFinalPick}
          onFinalize={onFinalize}
          together={together}
        />
        {ownsRoom && hostMode === "human" ? (
          <div>
            <HostPhonePair
              key="off"
              code={code}
              origin={origin}
              connected={false}
              compact
            />
          </div>
        ) : null}
      </div>
    </aside>
  );
}

function Results({ players }: { players: PlayerRow[] }) {
  const table = scoreboardPlayers(players)
    .slice()
    .sort((left, right) => right.score - left.score);
  return (
    <Panel>
      <h2 className="text-3xl font-semibold">Итог</h2>
      <SeasonalLine className="seasonal-finale">С Новым годом!</SeasonalLine>
      <ol className="mt-4 grid gap-2">
        {table.map((player, index) => (
          <li
            key={player.id}
            className="flex items-center justify-between border border-line bg-white px-4 py-3"
          >
            <span>
              {index + 1}. {player.nickname}
            </span>
            <span
              className={`font-mono text-xl ${player.score < 0 ? "text-danger" : "text-gold"}`}
            >
              {player.score}
            </span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

async function callHost(
  code: string,
  action: string,
  extra?: Record<string, unknown>,
) {
  const hostSecret = readHostSecret(code);
  return callHostAction(
    code,
    action,
    hostSecret ? { hostSecret } : null,
    extra,
  );
}
