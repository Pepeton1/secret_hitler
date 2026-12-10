import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  LogOut,
  RefreshCw,
  RotateCcw,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { ASSETS } from '../shared/assets.ts';
import { POWER_DETAILS, ROLE_DISTRIBUTIONS } from '../shared/gameContent.ts';
import type { ClientWsMessage, RoomPublicState } from '../shared/types.ts';
import { soundFX } from '../utils/sound.ts';
import { ConnectionIndicator } from './ConnectionIndicator.tsx';
import { FireworksCanvas } from './FireworksCanvas.tsx';
import { FullscreenButton } from './FullscreenButton.tsx';
import { RulesModal } from './RulesModal.tsx';
import { useFullscreen } from '../hooks/useFullscreen.ts';

interface SmartTVViewProps {
  publicState: RoomPublicState;
  joinUrl: string;
  initialQrDataUrl?: string | null;
  connected: boolean;
  reconnecting: boolean;
  send: (msg: ClientWsMessage) => boolean;
}

const LIBERAL_SLOT_POSITIONS = [0, 1, 2, 3, 4].map((i) => ({
  left: `${16.35 + i * 13.55}%`,
  top: '25.2%',
  width: '12.5%',
  height: '48.8%',
}));

const ELECTION_TRACKER_POSITIONS = [
  { left: '33.0%', top: '81.1%' },
  { left: '44.3%', top: '81.1%' },
  { left: '55.6%', top: '81.1%' },
  { left: '66.9%', top: '81.1%' },
];

const FASCIST_SLOT_POSITIONS = [0, 1, 2, 3, 4, 5].map((i) => ({
  left: `${9.45 + i * 13.58}%`,
  top: '24.6%',
  width: '12.5%',
  height: '50.8%',
}));

function getFascistBoardAsset(playerCount: number): string {
  if (playerCount <= 6) return ASSETS.boards.fascist56;
  if (playerCount <= 8) return ASSETS.boards.fascist78;
  return ASSETS.boards.fascist910;
}

function getExecutiveIcon(power: NonNullable<RoomPublicState['activePower']>): string {
  switch (power) {
    case 'POLICY_PEEK':
      return ASSETS.icons.policyPeek;
    case 'INVESTIGATE':
      return ASSETS.icons.investigate;
    case 'SPECIAL_ELECTION':
      return ASSETS.icons.specialElection;
    case 'EXECUTION':
      return ASSETS.icons.execution;
  }
}

export function SmartTVView({
  publicState,
  joinUrl,
  initialQrDataUrl,
  connected,
  reconnecting,
  send,
}: SmartTVViewProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(initialQrDataUrl || null);
  const [muted, setMuted] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);
  const { enterFullscreen } = useFullscreen();

  const prevLibRef = useRef(publicState.liberalPolicies);
  const prevFasRef = useRef(publicState.fascistPolicies);
  const prevPhaseRef = useRef(publicState.phase);

  useEffect(() => {
    if (publicState.phase === 'LOBBY') {
      fetch(`/api/qr?room=${encodeURIComponent(publicState.roomCode)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.qrDataUrl) setQrDataUrl(data.qrDataUrl);
        })
        .catch(() => {});
    }
  }, [publicState.phase, publicState.roomCode]);

  // Trigger audio cues on state transitions
  useEffect(() => {
    const libIncreased = publicState.liberalPolicies > prevLibRef.current;
    const fasIncreased = publicState.fascistPolicies > prevFasRef.current;
    prevLibRef.current = publicState.liberalPolicies;
    prevFasRef.current = publicState.fascistPolicies;

    if (publicState.phase !== prevPhaseRef.current) {
      if (publicState.phase === 'VOTE_RESULT') {
        soundFX.playFlip();
      } else if (publicState.phase === 'POLICY_ENACTED') {
        if (publicState.lastEnactedPolicy === 'LIBERAL') {
          soundFX.playLiberalCheers();
        } else {
          soundFX.playFascistMarch();
        }
      } else if (publicState.phase === 'EXECUTIVE_ACTION') {
        soundFX.playPowerAlert();
      } else if (publicState.phase === 'GAME_OVER' && publicState.winner) {
        soundFX.playVictory(publicState.winner === 'LIBERAL');
      } else if (libIncreased || fasIncreased) {
        soundFX.playStamp(fasIncreased);
      }
      prevPhaseRef.current = publicState.phase;
    }
  }, [
    publicState.liberalPolicies,
    publicState.fascistPolicies,
    publicState.phase,
    publicState.lastEnactedPolicy,
    publicState.winner,
  ]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundFX.setMuted(next);
  };

  useEffect(() => {
    if (publicState.phase === 'LOBBY' || publicState.phase === 'GAME_OVER') {
      setConfirmCloseOpen(false);
    }
  }, [publicState.phase]);

  useEffect(() => {
    if (!confirmCloseOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmCloseOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmCloseOpen]);

  const closeRoomConfirmModal = (
    <AnimatePresence>
      {confirmCloseOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setConfirmCloseOpen(false)}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="close-room-title"
            initial={{ opacity: 0, scale: 0.95, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[#262320] border border-[#F4E9D7]/20 p-6 shadow-2xl space-y-4 text-left"
          >
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-[#DF4A30]/20 border border-[#DF4A30]/40 shrink-0">
                <AlertTriangle className="w-5 h-5 text-[#DF4A30]" />
              </div>
              <div className="space-y-1">
                <h2
                  id="close-room-title"
                  className="font-display text-2xl tracking-wide uppercase text-[#F4E9D7]"
                >
                  ¿Cerrar la sala?
                </h2>
                <p className="text-sm text-[#E6DAC7]/90 leading-relaxed">
                  Si cierras la sala se terminará la partida en curso y todos los jugadores conectados
                  serán desconectados.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmCloseOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-[#35312D] hover:bg-[#433E39] text-sm font-medium text-[#F4E9D7] transition-colors cursor-pointer whitespace-nowrap"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmCloseOpen(false);
                  send({ type: 'HOST_CLOSE_GAME' });
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#DF4A30] hover:bg-[#c83f28] text-sm font-semibold text-[#F4E9D7] transition-colors cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-4 h-4" />
                Sí, cerrar sala
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  const disconnectedPlayers = publicState.players.filter((p) => !p.connected && p.alive);
  const playerCount = publicState.players.length;
  const dist = ROLE_DISTRIBUTIONS[playerCount];
  const canStart =
    playerCount >= 5 &&
    playerCount <= 10 &&
    !publicState.players.some((p) => p.promptStayForNewGame);

  // LOBBY SCREEN
  if (publicState.phase === 'LOBBY') {
    return (
      <div className="h-dvh w-screen overflow-hidden bg-broadsheet flex flex-col p-4 md:p-6 gap-4">
        <header className="flex items-center justify-between gap-6 shrink-0 border-b border-[#F4E9D7]/10 pb-3">
          <div className="flex items-center gap-4">
            <img
              src={ASSETS.logo}
              alt="Secret Hitler"
              className="h-11 w-auto object-contain"
              referrerPolicy="no-referrer"
            />
            <div className="hidden sm:flex items-center gap-2 text-xs text-[#B6AA99]">
              <span>Mesa Smart TV</span>
              <span aria-hidden="true">·</span>
              <span>Sala {publicState.roomCode}</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <ConnectionIndicator connected={connected} reconnecting={reconnecting} />
            <FullscreenButton />
            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#282522] hover:bg-[#34302c] text-xs font-medium text-[#F4E9D7] transition-colors cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4 text-[#D6A84A]" />
              Reglamento
            </button>
            <button
              type="button"
              onClick={() => send({ type: 'HOST_CLOSE_GAME' })}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#DF4A30]/15 hover:bg-[#DF4A30]/25 text-xs font-medium text-[#F4E9D7] transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-4 h-4 text-[#DF4A30]" />
              Cerrar sala
            </button>
          </div>
        </header>

        <main className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <section className="lg:col-span-5 bg-[#262320] border border-[#F4E9D7]/12 rounded-2xl p-5 flex flex-col justify-between">
            <div className="flex flex-col items-center text-center gap-3">
              <div className="text-xs font-medium tracking-wider uppercase text-[#D6A84A]">
                Escanea con tu celular para unirte
              </div>

              <div className="bg-[#F4E9D7] p-3 rounded-2xl shadow-lg">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`Código QR para unirse a la sala ${publicState.roomCode}`}
                    className="w-48 h-48 xl:w-56 xl:h-56 object-contain"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-48 h-48 flex items-center justify-center text-xs text-[#1D1B19]">
                    Generando QR...
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <div className="text-xs text-[#B6AA99]">Código de sala</div>
                <div className="font-mono-tabular text-4xl font-bold tracking-[0.25em] text-[#F4E9D7]">
                  {publicState.roomCode}
                </div>
                <p className="text-xs text-[#B6AA99] max-w-xs truncate" title={joinUrl}>
                  {joinUrl}
                </p>
              </div>
            </div>

            <div className="space-y-3 pt-3 border-t border-[#F4E9D7]/10">
              {dist ? (
                <div className="flex items-center justify-center gap-2 text-xs text-[#E6DAC7]">
                  <span className="font-semibold text-[#458997]">{dist.liberals} Liberales</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-[#DF4A30]">{dist.fascists} Fascistas</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-[#D6A84A]">1 Hitler</span>
                </div>
              ) : (
                <p className="text-center text-xs text-[#B6AA99]">
                  Se requieren entre{' '}
                  <span className="text-[#F4E9D7] font-semibold">5 y 10 jugadores</span> para
                  comenzar.
                </p>
              )}

              <button
                type="button"
                disabled={!canStart}
                onClick={() => {
                  void enterFullscreen();
                  send({ type: 'HOST_START_GAME' });
                }}
                className={`w-full py-3.5 px-6 rounded-xl font-display text-xl tracking-wider uppercase transition-all cursor-pointer ${
                  canStart
                    ? 'bg-[#DF4A30] hover:bg-[#c83f28] text-[#F4E9D7] shadow-lg'
                    : 'bg-[#35312D] text-[#8E8477] cursor-not-allowed'
                }`}
              >
                {canStart
                  ? `Iniciar Partida (${playerCount} jugadores)`
                  : `Esperando jugadores (${playerCount}/5 mínimo)`}
              </button>
            </div>
          </section>

          <section className="lg:col-span-7 bg-[#262320] border border-[#F4E9D7]/12 rounded-2xl p-5 flex flex-col min-h-0">
            <div className="flex items-center justify-between pb-3 border-b border-[#F4E9D7]/10 shrink-0">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-[#D6A84A]" />
                <h2 className="font-display text-xl tracking-wide uppercase text-[#F4E9D7]">
                  Jugadores conectados
                </h2>
              </div>
              <span className="font-mono-tabular text-sm font-semibold text-[#D6A84A]">
                {playerCount} / 10
              </span>
            </div>

            <div className="flex-1 min-h-0 grid grid-cols-2 gap-3 pt-4 content-start">
              {Array.from({ length: 10 }).map((_, idx) => {
                const player = publicState.players[idx];
                if (!player) {
                  return (
                    <div
                      key={`empty-${idx}`}
                      className="h-14 rounded-xl border border-dashed border-[#F4E9D7]/10 flex items-center px-4 text-xs text-[#8E8477]"
                    >
                      Asiento {idx + 1} disponible
                    </div>
                  );
                }
                return (
                  <motion.div
                    key={player.id}
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="h-14 rounded-xl bg-[#1D1B19] border border-[#F4E9D7]/12 px-4 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono-tabular text-xs font-bold text-[#D6A84A] w-5">
                        #{idx + 1}
                      </span>
                      <span className="font-medium text-base text-[#F4E9D7] truncate">
                        {player.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {!player.connected && (
                        <span className="text-[11px] text-amber-300">Desconectado</span>
                      )}
                      {player.promptStayForNewGame && (
                        <span className="text-[11px] text-[#B6AA99]">Confirmando...</span>
                      )}
                      <button
                        type="button"
                        onClick={() => send({ type: 'HOST_KICK_PLAYER', playerId: player.id })}
                        className="p-1.5 rounded-lg text-[#B6AA99] hover:text-[#DF4A30] hover:bg-white/5 transition-colors cursor-pointer"
                        title={`Retirar a ${player.name}`}
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </section>
        </main>

        <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
      </div>
    );
  }

  // ROLE REVEAL SCREEN
  if (publicState.phase === 'ROLE_REVEAL') {
    const confirmedCount = publicState.players.filter((p) => p.confirmedRoleReveal).length;

    return (
      <div className="h-dvh w-screen overflow-hidden bg-broadsheet flex flex-col justify-between p-6">
        <header className="flex items-center justify-between shrink-0">
          <img
            src={ASSETS.logo}
            alt="Secret Hitler"
            className="h-10 w-auto object-contain"
            referrerPolicy="no-referrer"
          />
          <div className="flex items-center gap-3">
            <ConnectionIndicator connected={connected} reconnecting={reconnecting} />
            <FullscreenButton />
            <button
              type="button"
              onClick={toggleMute}
              className="p-2 rounded-lg bg-[#282522] hover:bg-[#35312d] text-[#F4E9D7] cursor-pointer"
              aria-label={muted ? 'Activar sonido' : 'Silenciar'}
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setConfirmCloseOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#DF4A30]/15 hover:bg-[#DF4A30]/25 text-xs font-medium text-[#F4E9D7] transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-4 h-4 text-[#DF4A30]" />
              Cerrar sala
            </button>
          </div>
        </header>

        <main className="flex-1 min-h-0 flex flex-col items-center justify-center gap-6 text-center max-w-5xl mx-auto w-full">
          <div className="flex items-center gap-6">
            <motion.img
              src={ASSETS.cards.roleBack}
              alt="Reverso de carta de rol"
              initial={{ rotate: -4, opacity: 0 }}
              animate={{ rotate: 0, opacity: 1 }}
              className="h-44 w-auto rounded-xl shadow-2xl border border-[#F4E9D7]/20 hidden sm:block"
              referrerPolicy="no-referrer"
            />
            <div className="text-left space-y-2 max-w-xl">
              <h1 className="font-display text-4xl xl:text-5xl tracking-wide uppercase text-[#F4E9D7]">
                Revisen sus celulares en secreto
              </h1>
              <p className="text-base text-[#E6DAC7]">
                Mantén presionada tu tarjeta en el teléfono para revelar tu rol secreto, tu partido
                y tus recomendaciones. Confirma con{' '}
                <strong className="text-[#D6A84A]">«Listo, enterado»</strong>.
              </p>
              <div className="font-mono-tabular text-sm text-[#D6A84A] pt-1">
                {confirmedCount} de {playerCount} jugadores listos
              </div>
            </div>
          </div>

          <div className="w-full grid grid-cols-2 sm:grid-cols-5 gap-3">
            {publicState.players.map((p) => (
              <div
                key={p.id}
                className={`rounded-xl px-4 py-3 border transition-colors flex flex-col items-center justify-center gap-1 ${
                  p.confirmedRoleReveal
                    ? 'bg-[#458997]/20 border-[#458997] text-[#F4E9D7]'
                    : 'bg-[#262320] border-[#F4E9D7]/12 text-[#B6AA99]'
                }`}
              >
                <span className="font-semibold text-base truncate max-w-full">{p.name}</span>
                <span className="text-xs">
                  {p.confirmedRoleReveal ? 'Listo' : p.connected ? 'Leyendo...' : 'Desconectado'}
                </span>
              </div>
            ))}
          </div>
        </main>

        <footer className="text-center text-xs text-[#B6AA99] shrink-0">
          La partida comenzará automáticamente cuando todos los jugadores confirmen.
        </footer>

        {closeRoomConfirmModal}
      </div>
    );
  }

  // GAME OVER SCREEN (Winners on top, Losers below, Fireworks & Fanfare)
  if (publicState.phase === 'GAME_OVER') {
    const isLiberalWin = publicState.winner === 'LIBERAL';
    const winners = publicState.players.filter((p) => p.revealedParty === publicState.winner);
    const losers = publicState.players.filter((p) => p.revealedParty !== publicState.winner);

    return (
      <div
        className={`h-dvh w-screen overflow-hidden relative flex flex-col justify-between p-4 md:p-5 ${
          isLiberalWin
            ? 'bg-gradient-to-b from-[#17424C] via-[#1B2A2E] to-[#1D1B19]'
            : 'bg-gradient-to-b from-[#5B1A11] via-[#2C1816] to-[#1D1B19]'
        }`}
      >
        <FireworksCanvas winner={publicState.winner} />

        <header className="relative z-10 flex items-center justify-between shrink-0">
          <img
            src={ASSETS.logo}
            alt="Secret Hitler"
            className="h-9 w-auto object-contain"
            referrerPolicy="no-referrer"
          />
          <div className="text-center">
            <div
              className={`font-display text-3xl xl:text-4xl tracking-wider uppercase ${
                isLiberalWin ? 'text-[#73C4D4]' : 'text-[#FF785F]'
              }`}
            >
              {publicState.announcement}
            </div>
            <p className="text-xs sm:text-sm text-[#F4E9D7]/90">{publicState.subAnnouncement}</p>
          </div>
          <div className="flex items-center gap-3">
            <FullscreenButton />
            <button
              type="button"
              onClick={toggleMute}
              className="p-2 rounded-lg bg-[#282522]/80 text-[#F4E9D7] cursor-pointer"
              aria-label={muted ? 'Activar sonido' : 'Silenciar'}
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <ConnectionIndicator connected={connected} reconnecting={reconnecting} />
          </div>
        </header>

        <main className="relative z-10 flex-1 min-h-0 flex flex-col justify-evenly gap-3 max-w-6xl mx-auto w-full py-2">
          {/* WINNERS ROW (TOP) */}
          <section className="flex flex-col items-center gap-2 min-h-0">
            <div className="inline-flex items-center gap-2 px-4 py-1 rounded-lg bg-[#D6A84A]/20 border border-[#D6A84A]/60 text-xs sm:text-sm font-display tracking-widest uppercase text-[#F4E9D7]">
              <Trophy className="w-4 h-4 text-[#D6A84A]" />
              Triunfo de los {isLiberalWin ? 'Liberales' : 'Fascistas'} — Ganadores
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 w-full">
              {winners.map((p) => (
                <motion.div
                  key={p.id}
                  initial={{ scale: 0.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="flex flex-col items-center gap-1 bg-[#1D1B19]/85 border-2 border-[#D6A84A] rounded-xl p-2 shadow-xl w-28 sm:w-32 xl:w-36"
                >
                  {p.revealedRoleCard && (
                    <img
                      src={p.revealedRoleCard}
                      alt={`${p.name} - ${p.revealedRole}`}
                      className="h-24 sm:h-28 xl:h-32 w-auto rounded-lg object-contain"
                      referrerPolicy="no-referrer"
                    />
                  )}
                  <div className="text-center w-full min-w-0">
                    <div className="font-semibold text-sm text-[#F4E9D7] truncate">{p.name}</div>
                    <div className="text-[11px] font-semibold text-[#D6A84A]">
                      {p.revealedRole} {!p.alive ? '· Ejecutado' : ''}
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          </section>

          {/* LOSERS ROW (BOTTOM) */}
          <section className="flex flex-col items-center gap-1.5 min-h-0">
            <div className="text-[11px] font-medium uppercase tracking-widest text-[#B6AA99]">
              Equipo Derrotado
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 w-full">
              {losers.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-col items-center gap-1 bg-[#1D1B19]/70 border border-[#F4E9D7]/15 rounded-xl p-1.5 opacity-85 w-24 sm:w-28"
                >
                  {p.revealedRoleCard && (
                    <img
                      src={p.revealedRoleCard}
                      alt={`${p.name} - ${p.revealedRole}`}
                      className="h-16 sm:h-20 w-auto rounded object-contain"
                      referrerPolicy="no-referrer"
                    />
                  )}
                  <div className="text-center w-full min-w-0">
                    <div className="font-medium text-xs text-[#E6DAC7] truncate">{p.name}</div>
                    <div className="text-[10px] text-[#B6AA99]">
                      {p.revealedRole} {!p.alive ? '· Ejecutado' : ''}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </main>

        <footer className="relative z-10 flex flex-wrap items-center justify-center gap-4 shrink-0 pt-1">
          <button
            type="button"
            onClick={() => send({ type: 'HOST_REMATCH' })}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#458997] hover:bg-[#3a7682] text-sm font-semibold text-[#F4E9D7] transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            Revancha (mismos jugadores)
          </button>
          <button
            type="button"
            onClick={() => send({ type: 'HOST_NEW_GAME' })}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#D6A84A] hover:bg-[#c1963e] text-sm font-semibold text-[#1D1B19] transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-4 h-4" />
            Nuevo juego (abrir QR)
          </button>
          <button
            type="button"
            onClick={() => send({ type: 'HOST_CLOSE_GAME' })}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#DF4A30] hover:bg-[#c83f28] text-sm font-semibold text-[#F4E9D7] transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" />
            Salir del juego
          </button>
        </footer>
      </div>
    );
  }

  // ACTIVE GAME BOARD SCREEN
  const fascistBoardImg = getFascistBoardAsset(publicState.initialPlayerCount);
  const candidate = publicState.players.find((p) => p.isPresidentialCandidate);
  const nominatedChancellor = publicState.players.find((p) => p.isNominatedChancellor);
  const currentPresident = publicState.players.find((p) => p.isCurrentPresident);
  const currentChancellor = publicState.players.find((p) => p.isCurrentChancellor);

  const isLegislativePhase =
    publicState.phase === 'LEGISLATIVE_PRESIDENT' ||
    publicState.phase === 'LEGISLATIVE_CHANCELLOR' ||
    publicState.phase === 'VETO_CONFIRMATION';

  const isVotingPhase =
    publicState.phase === 'ELECTION_VOTING' || publicState.phase === 'VOTE_RESULT';

  const isPolicyEnactedPhase = publicState.phase === 'POLICY_ENACTED';
  const enactedLiberal = publicState.lastEnactedPolicy === 'LIBERAL';

  const screenBgClass = isPolicyEnactedPhase
    ? enactedLiberal
      ? 'bg-gradient-to-b from-[#164956] via-[#1C3238] to-[#1D1B19]'
      : 'bg-gradient-to-b from-[#6B1D12] via-[#3B1712] to-[#1D1B19]'
    : 'bg-broadsheet';

  return (
    <div
      className={`h-dvh w-screen overflow-hidden ${screenBgClass} transition-colors duration-500 flex flex-col px-4 py-3 gap-2.5 relative`}
    >
      {/* Dramatic Full-Screen Policy Enacted Overlay */}
      <AnimatePresence>
        {isPolicyEnactedPhase && publicState.lastEnactedPolicy && (
          <motion.div
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.35 }}
            className={`fixed inset-0 z-40 flex flex-col items-center justify-center p-6 text-center backdrop-blur-sm ${
              enactedLiberal ? 'bg-[#113D47]/90' : 'bg-[#56160D]/90'
            }`}
          >
            <motion.img
              src={enactedLiberal ? ASSETS.cards.policyLiberal : ASSETS.cards.policyFascist}
              alt={publicState.announcement || ''}
              initial={{ y: -28, scale: 0.85, rotate: -4 }}
              animate={{ y: 0, scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 220, damping: 18 }}
              className="h-52 xl:h-64 w-auto rounded-2xl shadow-2xl border-4 border-[#F4E9D7]/70 mb-5"
              referrerPolicy="no-referrer"
            />
            <h1
              className={`font-display text-5xl xl:text-6xl tracking-wider uppercase drop-shadow-lg ${
                enactedLiberal ? 'text-[#A2E5F2]' : 'text-[#FFB3A6]'
              }`}
            >
              {publicState.announcement}
            </h1>
            <p className="text-lg xl:text-xl text-[#F4E9D7] mt-2 max-w-2xl">
              {publicState.subAnnouncement}
            </p>
            <div className="mt-5 flex items-center gap-6 text-sm font-mono-tabular text-[#F4E9D7]/90">
              <span>Leyes Liberales: {publicState.liberalPolicies} / 5</span>
              <span aria-hidden="true">·</span>
              <span>Leyes Fascistas: {publicState.fascistPolicies} / 6</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Row 1: Compact HUD */}
      <header className="flex items-center justify-between gap-4 shrink-0 border-b border-[#F4E9D7]/10 pb-2">
        <div className="flex items-center gap-4 min-w-0">
          <img
            src={ASSETS.logo}
            alt="Secret Hitler"
            className="h-9 w-auto object-contain shrink-0"
            referrerPolicy="no-referrer"
          />
          <div className="flex items-center gap-2 text-xs text-[#B6AA99] whitespace-nowrap">
            <span className="font-mono-tabular text-[#F4E9D7] font-semibold">
              Ronda {publicState.roundNumber}
            </span>
            <span aria-hidden="true">·</span>
            <span>Sala {publicState.roomCode}</span>
            <span aria-hidden="true">·</span>
            <span>{publicState.players.filter((p) => p.alive).length} vivos</span>
          </div>
        </div>

        {disconnectedPlayers.length > 0 && (
          <div className="px-3 py-1 rounded-lg bg-amber-500/15 border border-amber-400/30 text-xs text-amber-200 truncate max-w-md">
            Esperando reconexión de {disconnectedPlayers.map((p) => p.name).join(', ')}
          </div>
        )}

        <div className="flex items-center gap-4 shrink-0">
          <div className="hidden md:flex items-center gap-3 text-xs text-[#E6DAC7]">
            <div className="flex items-center gap-1.5">
              <img
                src={ASSETS.cards.policyBack}
                alt="Mazo para robar"
                className="h-7 w-auto rounded border border-[#F4E9D7]/20"
                referrerPolicy="no-referrer"
              />
              <span className="font-mono-tabular">Mazo: {publicState.drawPileCount}</span>
            </div>
            <span className="text-[#B6AA99]">|</span>
            <span className="font-mono-tabular text-[#B6AA99]">
              Descarte: {publicState.discardPileCount}
            </span>
          </div>

          {publicState.vetoUnlocked && (
            <div
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#DF4A30]/20 border border-[#DF4A30]/40 text-xs font-medium text-[#FF9985]"
              title="Poder de Veto habilitado para el resto de la partida"
            >
              <img
                src={ASSETS.icons.veto}
                alt="Veto habilitado"
                className="w-4 h-4 invert opacity-90"
                referrerPolicy="no-referrer"
              />
              <span>Veto activo</span>
            </div>
          )}

          <ConnectionIndicator connected={connected} reconnecting={reconnecting} />

          <FullscreenButton />

          <button
            type="button"
            onClick={toggleMute}
            className="p-2 rounded-lg bg-[#282522] hover:bg-[#35312d] text-[#F4E9D7] cursor-pointer"
            aria-label={muted ? 'Activar sonido' : 'Silenciar'}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setRulesOpen(true)}
            className="p-2 rounded-lg bg-[#282522] hover:bg-[#35312d] text-[#F4E9D7] cursor-pointer"
            aria-label="Abrir reglamento"
          >
            <BookOpen className="w-4 h-4 text-[#D6A84A]" />
          </button>

          <button
            type="button"
            onClick={() => setConfirmCloseOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#DF4A30]/15 hover:bg-[#DF4A30]/25 text-xs font-medium text-[#F4E9D7] transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-4 h-4 text-[#DF4A30]" />
            Cerrar sala
          </button>
        </div>
      </header>

      {/* Row 2: Turn Order Strip */}
      <section aria-label="Orden de turnos" className="shrink-0">
        <div
          className="grid gap-2"
          style={{
            gridTemplateColumns: `repeat(${publicState.players.length}, minmax(0, 1fr))`,
          }}
        >
          {publicState.players.map((p) => {
            const isPres = p.isCurrentPresident || p.isPresidentialCandidate;
            const isChan = p.isCurrentChancellor || p.isNominatedChancellor;
            const aliveCount = publicState.players.filter((pl) => pl.alive).length;
            const isTermLimited =
              p.alive && (p.isLastChancellor || (aliveCount > 5 && p.isLastPresident));

            return (
              <div
                key={p.id}
                className={`rounded-xl px-2 py-1.5 border transition-all flex flex-col justify-between min-h-[60px] ${
                  !p.alive
                    ? 'bg-[#171513] border-[#F4E9D7]/5 opacity-55'
                    : isPres
                      ? 'bg-[#DF4A30]/18 border-[#DF4A30]'
                      : isChan
                        ? 'bg-[#458997]/20 border-[#458997]'
                        : 'bg-[#262320] border-[#F4E9D7]/10'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono-tabular text-[11px] text-[#B6AA99]">
                    #{p.turnOrder + 1}
                  </span>
                  <div className="flex items-center gap-1">
                    {p.investigated && (
                      <img
                        src={ASSETS.icons.investigate}
                        alt="Investigado"
                        title="Lealtad investigada"
                        className="w-3.5 h-3.5 invert opacity-80"
                        referrerPolicy="no-referrer"
                      />
                    )}
                    {!p.connected && p.alive && (
                      <span
                        className="w-2 h-2 rounded-full bg-amber-400 animate-pulse"
                        title="Desconectado"
                      />
                    )}
                  </div>
                </div>

                <div
                  className={`font-semibold text-sm truncate ${
                    !p.alive ? 'line-through text-[#8E8477]' : 'text-[#F4E9D7]'
                  }`}
                >
                  {p.name}
                </div>

                <div className="h-5 flex items-center gap-1 overflow-hidden">
                  {isPres && (
                    <img
                      src={ASSETS.markers.presidentSign}
                      alt="Presidente"
                      className="h-3.5 w-auto rounded-sm object-contain"
                      referrerPolicy="no-referrer"
                    />
                  )}
                  {isChan && (
                    <img
                      src={ASSETS.markers.chancellorSign}
                      alt="Canciller"
                      className="h-3.5 w-auto rounded-sm object-contain"
                      referrerPolicy="no-referrer"
                    />
                  )}
                  {!isPres && !isChan && !p.alive && (
                    <span className="text-xs font-medium text-[#DF4A30]">Ejecutado</span>
                  )}
                  {!isPres && !isChan && p.alive && isTermLimited && (
                    <span className="text-xs font-medium text-[#D6A84A] truncate">
                      {p.isLastChancellor ? 'Últ. Canciller' : 'Últ. Presidente'}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Row 3: Dual Game Boards */}
      <section className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 gap-4 items-center justify-items-center">
        {/* Liberal Board */}
        <div className="w-full h-full flex items-center justify-center min-h-0">
          <div className="relative w-full max-w-[720px] max-h-full aspect-[2005/743] rounded-xl overflow-hidden shadow-2xl border border-[#458997]/30">
            <img
              src={ASSETS.boards.liberal}
              alt="Tablero Liberal"
              className="w-full h-full object-fill block"
              referrerPolicy="no-referrer"
            />

            {Array.from({ length: publicState.liberalPolicies }).map((_, idx) => {
              const slot = LIBERAL_SLOT_POSITIONS[idx];
              if (!slot) return null;
              return (
                <motion.img
                  key={`lib-tile-${idx}`}
                  src={ASSETS.cards.policyLiberal}
                  alt={`Ley Liberal ${idx + 1}`}
                  initial={{ scale: 1.25, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.3 }}
                  style={{
                    position: 'absolute',
                    left: slot.left,
                    top: slot.top,
                    width: slot.width,
                    height: slot.height,
                  }}
                  className="rounded-md object-cover shadow-lg"
                  referrerPolicy="no-referrer"
                />
              );
            })}

            {/* High-Contrast Election Tracker Seal */}
            {ELECTION_TRACKER_POSITIONS[publicState.electionTracker] && (
              <motion.div
                aria-label={`Marcador de Elección: ${publicState.electionTracker} de 3`}
                animate={{
                  left: ELECTION_TRACKER_POSITIONS[publicState.electionTracker].left,
                  top: ELECTION_TRACKER_POSITIONS[publicState.electionTracker].top,
                }}
                transition={{ type: 'spring', stiffness: 260, damping: 22 }}
                style={{
                  position: 'absolute',
                  width: '5.2%',
                  transform: 'translate(-50%, -50%)',
                }}
                className="aspect-square rounded-full bg-[#DF4A30] border-[3px] border-[#F4E9D7] ring-2 ring-[#1D1B19] shadow-[0_0_16px_rgba(223,74,48,0.9)] flex items-center justify-center pointer-events-none"
              >
                <X className="w-[72%] h-[72%] text-[#F4E9D7]" strokeWidth={3.5} />
              </motion.div>
            )}
          </div>
        </div>

        {/* Fascist Board */}
        <div className="w-full h-full flex items-center justify-center min-h-0">
          <div className="relative w-full max-w-[720px] max-h-full aspect-[1988/726] rounded-xl overflow-hidden shadow-2xl border border-[#DF4A30]/30">
            <img
              src={fascistBoardImg}
              alt="Tablero Fascista"
              className="w-full h-full object-fill block"
              referrerPolicy="no-referrer"
            />

            {Array.from({ length: publicState.fascistPolicies }).map((_, idx) => {
              const slot = FASCIST_SLOT_POSITIONS[idx];
              if (!slot) return null;
              return (
                <motion.img
                  key={`fas-tile-${idx}`}
                  src={ASSETS.cards.policyFascist}
                  alt={`Ley Fascista ${idx + 1}`}
                  initial={{ scale: 1.25, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.3 }}
                  style={{
                    position: 'absolute',
                    left: slot.left,
                    top: slot.top,
                    width: slot.width,
                    height: slot.height,
                  }}
                  className="rounded-md object-cover shadow-lg"
                  referrerPolicy="no-referrer"
                />
              );
            })}
          </div>
        </div>
      </section>

      {/* Row 4: Dynamic Stage Banner */}
      <section className="shrink-0 bg-[#262320] border border-[#F4E9D7]/12 rounded-2xl px-5 py-3 min-h-[132px] flex items-center justify-between gap-5 relative overflow-hidden">
        {publicState.phase === 'VOTE_RESULT' && (
          <motion.div
            key={`vote-timer-${publicState.updatedAt}`}
            initial={{ scaleX: 1 }}
            animate={{ scaleX: 0 }}
            transition={{ duration: 10, ease: 'linear' }}
            style={{ transformOrigin: 'left' }}
            className="absolute bottom-0 left-0 right-0 h-1 bg-[#D6A84A]"
          />
        )}

        <AnimatePresence>
          {publicState.reshuffledNotice && (
            <motion.div
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="absolute top-2 right-4 flex items-center gap-2 px-3 py-1 rounded-lg bg-[#D6A84A] text-[#1D1B19] text-xs font-bold shadow"
            >
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              Mezclando el mazo de leyes...
            </motion.div>
          )}
        </AnimatePresence>

        {/* Left: Main Announcement */}
        <div className="flex items-center gap-4 min-w-0 flex-1">
          {publicState.phase === 'EXECUTIVE_ACTION' && publicState.activePower && (
            <div className="h-16 w-16 rounded-xl bg-[#DF4A30]/20 border border-[#DF4A30] flex items-center justify-center shrink-0">
              <img
                src={getExecutiveIcon(publicState.activePower)}
                alt={POWER_DETAILS[publicState.activePower].title}
                className="w-10 h-10 object-contain invert"
                referrerPolicy="no-referrer"
              />
            </div>
          )}

          {isLegislativePhase && (
            <div className="flex items-center gap-1.5 shrink-0">
              <motion.img
                src={ASSETS.cards.policyBack}
                alt="Política secreta"
                animate={{ y: [0, -4, 0] }}
                transition={{ repeat: Infinity, duration: 1.8 }}
                className="h-16 w-auto rounded border border-[#F4E9D7]/25"
                referrerPolicy="no-referrer"
              />
              <img
                src={ASSETS.cards.policyBack}
                alt="Política secreta"
                className="h-16 w-auto rounded border border-[#F4E9D7]/25 -ml-5"
                referrerPolicy="no-referrer"
              />
            </div>
          )}

          <div className="min-w-0 space-y-1">
            <h2
              className={`font-display text-2xl xl:text-3xl tracking-wide uppercase truncate ${
                isLegislativePhase
                  ? 'text-[#FF8C75]'
                  : publicState.phase === 'EXECUTIVE_ACTION'
                    ? 'text-[#D6A84A]'
                    : 'text-[#F4E9D7]'
              }`}
            >
              {publicState.announcement}
            </h2>
            {publicState.subAnnouncement && (
              <p className="text-sm text-[#E6DAC7]/90 line-clamp-2">
                {publicState.subAnnouncement}
              </p>
            )}
            {publicState.phase === 'ELECTION_VOTING' &&
              (publicState.fascistPolicies >= 3 || publicState.electionTracker === 2) && (
                <p className="text-xs font-semibold text-[#FFB3A6] truncate">
                  {publicState.fascistPolicies >= 3
                    ? `¡Alerta (3+ fascistas)! Si ${nominatedChancellor?.name} es Hitler y gana, pierden los Liberales.`
                    : ''}
                  {publicState.fascistPolicies >= 3 && publicState.electionTracker === 2 ? ' · ' : ''}
                  {publicState.electionTracker === 2
                    ? 'Marcador 2/3: otro rechazo activa Caos Electoral.'
                    : ''}
                </p>
              )}
          </div>
        </div>

        {/* Right: Contextual Formula / Voting Cards */}
        {isVotingPhase &&
          (() => {
            const aliveVoters = publicState.players.filter((p) => p.alive);
            const compactGrid = aliveVoters.length >= 8;

            return (
              <div className="flex items-center gap-4 shrink-0">
                <div className="hidden xl:flex flex-col text-right text-xs text-[#E6DAC7] pr-2 border-r border-[#F4E9D7]/10">
                  <span>
                    Pres: <strong className="text-[#F4E9D7]">{candidate?.name}</strong>
                  </span>
                  <span>
                    Canc: <strong className="text-[#F4E9D7]">{nominatedChancellor?.name}</strong>
                  </span>
                </div>

                <div
                  className={
                    compactGrid
                      ? 'grid grid-cols-5 gap-x-2 gap-y-1.5'
                      : 'flex items-center gap-2.5'
                  }
                >
                  {aliveVoters.map((p) => {
                    const revealed = publicState.phase === 'VOTE_RESULT' && p.revealedVote;
                    const voteImg =
                      p.revealedVote === 'JA'
                        ? ASSETS.cards.voteJa
                        : p.revealedVote === 'NEIN'
                          ? ASSETS.cards.voteNein
                          : ASSETS.cards.voteBack;
                    const cardSize = compactGrid ? 'w-14 h-9' : 'w-16 h-11';
                    const colWidth = compactGrid ? 'w-14' : 'w-16';

                    return (
                      <div key={p.id} className={`flex flex-col items-center gap-0.5 ${colWidth}`}>
                        <div className={`perspective-1000 ${cardSize}`}>
                          {p.hasVoted || revealed ? (
                            <motion.img
                              key={`${p.id}-${revealed ? p.revealedVote : 'back'}`}
                              src={revealed ? voteImg : ASSETS.cards.voteBack}
                              alt={`${p.name} voto`}
                              initial={{ rotateY: revealed ? 90 : 0, scale: 0.9 }}
                              animate={{ rotateY: 0, scale: 1 }}
                              transition={{ duration: 0.35 }}
                              className={`${cardSize} object-cover rounded shadow border-2 ${
                                revealed
                                  ? p.revealedVote === 'JA'
                                    ? 'border-[#73C4D4]'
                                    : 'border-[#DF4A30]'
                                  : 'border-[#F4E9D7]/20'
                              }`}
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div
                              className={`${cardSize} rounded border border-dashed border-[#F4E9D7]/20 flex items-center justify-center text-[10px] text-[#8E8477]`}
                            >
                              ...
                            </div>
                          )}
                        </div>
                        <span className="text-[10px] font-medium text-[#E6DAC7] truncate w-full text-center">
                          {p.name}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

        {isLegislativePhase && (
          <div className="hidden sm:flex items-center gap-4 shrink-0 text-xs text-[#E6DAC7] border-l border-[#F4E9D7]/10 pl-4">
            <div className="text-right">
              <div>
                Presidente: <strong className="text-[#F4E9D7]">{currentPresident?.name}</strong>
              </div>
              <div>
                Canciller: <strong className="text-[#F4E9D7]">{currentChancellor?.name}</strong>
              </div>
            </div>
          </div>
        )}
      </section>

      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
      {closeRoomConfirmModal}
    </div>
  );
}
