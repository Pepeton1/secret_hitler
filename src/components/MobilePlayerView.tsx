import { useEffect, useState } from 'react';
import { AlertTriangle, BookOpen, Eye, ShieldAlert, Skull } from 'lucide-react';
import { ASSETS } from '../shared/assets.ts';
import { POWER_DETAILS } from '../shared/gameContent.ts';
import type {
  ClientWsMessage,
  PlayerPrivateState,
  RoomPublicState,
} from '../shared/types.ts';
import { ConnectionIndicator } from './ConnectionIndicator.tsx';
import { FullscreenButton } from './FullscreenButton.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';
import { RulesModal } from './RulesModal.tsx';

interface MobilePlayerViewProps {
  publicState: RoomPublicState;
  privateState: PlayerPrivateState;
  connected: boolean;
  reconnecting: boolean;
  send: (msg: ClientWsMessage) => boolean;
}

export function MobilePlayerView({
  publicState,
  privateState,
  connected,
  reconnecting,
  send,
}: MobilePlayerViewProps) {
  const [holdingRole, setHoldingRole] = useState(false);
  const [hasPeekedOnce, setHasPeekedOnce] = useState(false);
  const [holdingPartyCard, setHoldingPartyCard] = useState(false);
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null);
  const [selectedPolicyIdx, setSelectedPolicyIdx] = useState<number | null>(null);
  const [quickRoleOverlay, setQuickRoleOverlay] = useState(false);
  const [confirmExecOpen, setConfirmExecOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);

  // Reset local selections whenever phase changes
  useEffect(() => {
    setSelectedTargetId(null);
    setSelectedPolicyIdx(null);
    setHoldingPartyCard(false);
    setConfirmExecOpen(false);
    if (publicState.phase === 'ROLE_REVEAL') {
      setHasPeekedOnce(false);
      setHoldingRole(false);
    }
  }, [publicState.phase, publicState.roundNumber]);

  const roleGoal =
    privateState.role === 'LIBERAL'
      ? {
          title: 'Objetivo Liberal',
          text: 'Promulguen 5 Leyes Liberales o ejecuten a Hitler. No sabes quién es aliado.',
          isLiberal: true,
        }
      : privateState.role === 'HITLER'
        ? {
            title: 'Tu objetivo como Hitler',
            text: 'Promulguen 6 Leyes Fascistas o sé elegido Canciller cuando ya haya 3+ leyes fascistas.',
            isLiberal: false,
          }
        : {
            title: 'Objetivo Fascista',
            text: 'Promulguen 6 Leyes Fascistas o elijan a Hitler como Canciller tras 3+ leyes fascistas.',
            isLiberal: false,
          };

  const startHoldRole = () => {
    setHoldingRole(true);
    setHasPeekedOnce(true);
  };
  const stopHoldRole = () => setHoldingRole(false);

  const mePublic = publicState.players.find((p) => p.id === privateState.playerId);
  const isPresidentialCandidate = Boolean(mePublic?.isPresidentialCandidate);
  const isCurrentPresident = Boolean(mePublic?.isCurrentPresident);
  const isCurrentChancellor = Boolean(mePublic?.isCurrentChancellor);
  const candidate = publicState.players.find((p) => p.isPresidentialCandidate);
  const nominatedChancellor = publicState.players.find((p) => p.isNominatedChancellor);
  const currentPresident = publicState.players.find((p) => p.isCurrentPresident);
  const currentChancellor = publicState.players.find((p) => p.isCurrentChancellor);

  // Compact mobile header shared across phases
  const MobileHeader = (
    <header className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-[#F4E9D7]/10 shrink-0 bg-[#1D1B19]/90">
      <div className="flex items-center gap-2.5 min-w-0">
        <img
          src={ASSETS.logo}
          alt="Secret Hitler"
          className="h-7 w-auto object-contain shrink-0"
          referrerPolicy="no-referrer"
        />
        <div className="text-xs text-[#B6AA99] truncate">
          <span className="font-semibold text-[#F4E9D7]">{privateState.name}</span>
          <span className="mx-1.5" aria-hidden="true">·</span>
          <span className="font-mono-tabular">Sala {publicState.roomCode}</span>
        </div>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <ConnectionIndicator connected={connected} reconnecting={reconnecting} />
        <FullscreenButton compact />
        <button
          type="button"
          onClick={() => setRulesOpen(true)}
          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#D6A84A] hover:bg-white/5 cursor-pointer"
          aria-label="Reglamento"
        >
          <BookOpen className="w-4 h-4" />
        </button>
      </div>
    </header>
  );

  // 1. LOBBY
  if (publicState.phase === 'LOBBY') {
    if (privateState.promptStayForNewGame) {
      return (
        <div className="h-dvh w-screen overflow-hidden bg-broadsheet flex flex-col justify-between">
          {MobileHeader}
          <main className="flex-1 min-h-0 flex flex-col items-center justify-center p-6 text-center gap-4">
            <h1 className="font-display text-3xl uppercase tracking-wide text-[#F4E9D7]">
              Nueva partida abierta
            </h1>
            <p className="text-sm text-[#E6DAC7] max-w-xs">
              El anfitrión inició una nueva sala con el código{' '}
              <strong className="font-mono-tabular text-[#D6A84A]">{publicState.roomCode}</strong>.
              ¿Deseas mantenerte conectado?
            </p>
          </main>
          <footer className="p-4 space-y-2.5 shrink-0">
            <button
              type="button"
              onClick={() => send({ type: 'PLAYER_NEW_GAME_RESPONSE', stay: true })}
              className="w-full min-h-[48px] rounded-xl bg-[#458997] hover:bg-[#3a7682] text-sm font-semibold text-[#F4E9D7] cursor-pointer"
            >
              Mantenerme en la partida
            </button>
            <button
              type="button"
              onClick={() => send({ type: 'PLAYER_NEW_GAME_RESPONSE', stay: false })}
              className="w-full min-h-[48px] rounded-xl bg-[#282522] border border-[#F4E9D7]/15 text-sm font-medium text-[#E6DAC7] cursor-pointer"
            >
              Desconectarme y salir
            </button>
          </footer>
          <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
        </div>
      );
    }

    return (
      <div className="h-dvh w-screen overflow-hidden bg-broadsheet flex flex-col justify-between">
        {MobileHeader}
        <main className="flex-1 min-h-0 flex flex-col items-center justify-center p-6 text-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-[#282522] border border-[#D6A84A]/40 flex items-center justify-center font-mono-tabular text-xl font-bold text-[#D6A84A]">
            {publicState.players.length}/10
          </div>
          <div className="space-y-2 max-w-xs">
            <h1 className="font-display text-3xl uppercase tracking-wide text-[#F4E9D7]">
              Estás en la sala
            </h1>
            <p className="text-sm text-[#E6DAC7]">
              Mira la pantalla de la Smart TV. La partida comenzará cuando el grupo de 5 a 10
              jugadores esté completo.
            </p>
          </div>
        </main>
        <footer className="p-4 flex flex-col items-center gap-2 text-center text-xs text-[#B6AA99] shrink-0">
          <PWAInstallButton compact />
          <span>Mantén esta pestaña abierta durante el juego.</span>
        </footer>
        <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
      </div>
    );
  }

  // 2. ROLE REVEAL
  if (publicState.phase === 'ROLE_REVEAL') {
    return (
      <div className="h-dvh w-screen overflow-hidden bg-broadsheet flex flex-col justify-between">
        {MobileHeader}
        <main className="flex-1 min-h-0 flex flex-col items-center justify-between p-4 gap-3 overflow-hidden">
          <div className="text-center space-y-0.5 shrink-0">
            <h1 className="font-display text-2xl uppercase tracking-wide text-[#F4E9D7]">
              Tu Identidad Secreta
            </h1>
            <p className="text-xs text-[#B6AA99]">
              Asegúrate de que nadie más vea tu pantalla
            </p>
          </div>

          {/* Hold-to-reveal Card Area */}
          <div
            onPointerDown={startHoldRole}
            onPointerUp={stopHoldRole}
            onPointerLeave={stopHoldRole}
            onPointerCancel={stopHoldRole}
            onContextMenu={(e) => e.preventDefault()}
            className="flex-1 min-h-0 w-full max-w-sm bg-[#262320] border border-[#F4E9D7]/15 rounded-2xl p-3 flex flex-col items-center justify-center gap-2.5 touch-none select-none cursor-pointer"
          >
            {!holdingRole ? (
              <>
                <img
                  src={ASSETS.cards.roleBack}
                  alt="Reverso de carta de rol"
                  className="max-h-[42dvh] w-auto rounded-xl shadow-xl object-contain pointer-events-none"
                  referrerPolicy="no-referrer"
                />
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#D6A84A]">
                  <Eye className="w-4 h-4" />
                  Mantén presionada la carta para revelar
                </div>
              </>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-2">
                <div className="flex items-center justify-center gap-3 min-h-0">
                  {privateState.roleCard && (
                    <img
                      src={privateState.roleCard}
                      alt={`Tu rol: ${privateState.role}`}
                      className="max-h-[22dvh] w-auto rounded-xl shadow-xl object-contain pointer-events-none"
                      referrerPolicy="no-referrer"
                    />
                  )}
                  {privateState.partyCard && (
                    <img
                      src={privateState.partyCard}
                      alt={`Partido: ${privateState.party}`}
                      className="max-h-[16dvh] w-auto rounded-lg shadow-lg object-contain pointer-events-none"
                      referrerPolicy="no-referrer"
                    />
                  )}
                </div>

                <div
                  className={`w-full rounded-xl px-3.5 py-2 text-center border ${
                    roleGoal.isLiberal
                      ? 'bg-[#458997]/15 border-[#458997]/40'
                      : 'bg-[#DF4A30]/12 border-[#DF4A30]/35'
                  }`}
                >
                  <div
                    className={`text-xs uppercase tracking-wider font-semibold mb-0.5 ${
                      roleGoal.isLiberal ? 'text-[#73C4D4]' : 'text-[#FF9985]'
                    }`}
                  >
                    {roleGoal.title}
                  </div>
                  <p className="text-[13px] leading-snug text-[#F4E9D7]">{roleGoal.text}</p>
                </div>

                {privateState.knownAllies.length > 0 ? (
                  <div className="w-full rounded-xl bg-[#DF4A30]/15 border border-[#DF4A30]/40 px-3.5 py-2 text-center">
                    <div className="text-xs uppercase tracking-wider font-semibold text-[#FF9985] mb-0.5">
                      Tus aliados secretos
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 text-[13px] text-[#F4E9D7]">
                      {privateState.knownAllies.map((ally) => (
                        <span key={ally.id}>
                          <strong>{ally.name}</strong> ({ally.role})
                        </span>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="w-full rounded-xl bg-[#1D1B19]/90 border border-[#F4E9D7]/10 px-3.5 py-2 text-center">
                    <div className="text-xs uppercase tracking-wider font-semibold text-[#D6A84A] mb-0.5">
                      Recomendación estratégica
                    </div>
                    <p className="text-[13px] leading-snug text-[#E6DAC7]">
                      {privateState.strategicTip}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Confirm CTA */}
          <div className="w-full max-w-sm shrink-0">
            {privateState.confirmedRoleReveal ? (
              <div className="w-full min-h-[48px] rounded-xl bg-[#458997]/25 border border-[#458997] flex items-center justify-center text-sm font-medium text-[#F4E9D7]">
                Confirmado — Esperando al resto del grupo
              </div>
            ) : (
              <button
                type="button"
                disabled={!hasPeekedOnce}
                onClick={() => send({ type: 'PLAYER_CONFIRM_ROLE' })}
                className={`w-full min-h-[48px] rounded-xl font-display text-lg tracking-wider uppercase transition-colors cursor-pointer ${
                  hasPeekedOnce
                    ? 'bg-[#DF4A30] hover:bg-[#c83f28] text-[#F4E9D7]'
                    : 'bg-[#35312D] text-[#8E8477] cursor-not-allowed'
                }`}
              >
                {hasPeekedOnce ? 'Listo, enterado' : 'Primero mantén la carta para ver tu rol'}
              </button>
            )}
          </div>
        </main>
        <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
      </div>
    );
  }

  // 3. GAME OVER
  if (publicState.phase === 'GAME_OVER') {
    const won = privateState.party === publicState.winner;

    return (
      <div className="h-dvh w-screen overflow-hidden bg-broadsheet flex flex-col justify-between">
        {MobileHeader}
        <main className="flex-1 min-h-0 flex flex-col items-center justify-center p-5 text-center gap-4">
          <div
            className={`font-display text-3xl uppercase tracking-wider ${
              won ? 'text-[#73C4D4]' : 'text-[#FF785F]'
            }`}
          >
            {won ? '¡Tu equipo ganó!' : 'Tu equipo fue derrotado'}
          </div>
          <p className="text-sm text-[#E6DAC7] max-w-xs">{publicState.subAnnouncement}</p>
          {privateState.roleCard && (
            <img
              src={privateState.roleCard}
              alt={privateState.role || ''}
              className="max-h-[38dvh] w-auto rounded-xl shadow-2xl object-contain"
              referrerPolicy="no-referrer"
            />
          )}
        </main>
        <footer className="p-4 text-center text-xs text-[#B6AA99] shrink-0">
          El anfitrión puede elegir Revancha, Nuevo juego o Salir desde la Smart TV.
        </footer>
        <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
      </div>
    );
  }

  // 4. EXECUTED PLAYER SPECTATOR SCREEN
  if (!privateState.alive) {
    return (
      <div className="h-dvh w-screen overflow-hidden bg-broadsheet flex flex-col justify-between">
        {MobileHeader}
        <main className="flex-1 min-h-0 flex flex-col items-center justify-center p-6 text-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-[#DF4A30]/15 border border-[#DF4A30]/40 flex items-center justify-center">
            <Skull className="w-8 h-8 text-[#DF4A30]" />
          </div>
          <h1 className="font-display text-3xl uppercase tracking-wide text-[#F4E9D7]">
            Has sido ejecutado
          </h1>
          <p className="text-sm text-[#E6DAC7] max-w-xs">
            Recuerda que los muertos no hablan. No puedes opinar, votar ni ser candidato durante el
            resto de la partida.
          </p>
          <div className="flex items-center gap-4 text-xs text-[#B6AA99] pt-2">
            <span>Liberales: {publicState.liberalPolicies}/5</span>
            <span aria-hidden="true">·</span>
            <span>Fascistas: {publicState.fascistPolicies}/6</span>
          </div>
        </main>
        <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
      </div>
    );
  }

  // Persistent bottom quick-role peek bar for active alive players
  const QuickRoleFooter = (
    <footer className="px-4 py-2.5 border-t border-[#F4E9D7]/10 bg-[#1D1B19]/95 flex items-center justify-between gap-3 shrink-0">
      <div className="flex items-center gap-3 text-xs font-mono-tabular">
        <span className="text-[#73C4D4]">Lib: {publicState.liberalPolicies}/5</span>
        <span className="text-[#FF785F]">Fas: {publicState.fascistPolicies}/6</span>
        <span className="text-[#B6AA99]">Elec: {publicState.electionTracker}/3</span>
      </div>
      <button
        type="button"
        onPointerDown={() => setQuickRoleOverlay(true)}
        onPointerUp={() => setQuickRoleOverlay(false)}
        onPointerLeave={() => setQuickRoleOverlay(false)}
        onPointerCancel={() => setQuickRoleOverlay(false)}
        onContextMenu={(e) => e.preventDefault()}
        className="min-h-[44px] px-4 rounded-xl bg-[#282522] border border-[#F4E9D7]/15 inline-flex items-center gap-2 text-xs font-semibold text-[#F4E9D7] touch-none select-none cursor-pointer whitespace-nowrap"
      >
        <Eye className="w-4 h-4 text-[#D6A84A]" />
        Mantén para ver rol
      </button>
    </footer>
  );

  // Quick role overlay modal when holding footer button
  const QuickRoleOverlay = quickRoleOverlay ? (
    <div className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-6 text-center gap-3 pointer-events-none">
      {privateState.roleCard && (
        <img
          src={privateState.roleCard}
          alt={privateState.role || ''}
          className="max-h-[44dvh] w-auto rounded-xl shadow-2xl object-contain"
          referrerPolicy="no-referrer"
        />
      )}
      <div className="max-w-xs text-[13px] leading-snug text-[#E6DAC7] bg-[#262320] border border-[#F4E9D7]/15 rounded-xl px-4 py-2">
        <strong className={roleGoal.isLiberal ? 'text-[#73C4D4]' : 'text-[#FF9985]'}>
          {roleGoal.title}:
        </strong>{' '}
        {roleGoal.text}
      </div>
      {privateState.knownAllies.length > 0 && (
        <div className="text-[13px] text-[#F4E9D7] bg-[#DF4A30]/20 border border-[#DF4A30]/40 rounded-xl px-4 py-2">
          Aliados:{' '}
          {privateState.knownAllies.map((a) => `${a.name} (${a.role})`).join(', ')}
        </div>
      )}
      <p className="text-xs text-[#B6AA99]">Suelta para ocultar</p>
    </div>
  ) : null;

  // 5. ELECTION NOMINATION
  if (publicState.phase === 'ELECTION_NOMINATION') {
    const eligiblePlayers = publicState.players.filter((p) =>
      privateState.eligibleChancellorIds.includes(p.id)
    );
    const blockedPlayers = publicState.players.filter(
      (p) =>
        p.alive &&
        p.id !== candidate?.id &&
        !privateState.eligibleChancellorIds.includes(p.id)
    );
    const aliveCount = publicState.players.filter((p) => p.alive).length;
    const chosen = eligiblePlayers.find((p) => p.id === selectedTargetId);

    return (
      <div className="h-dvh w-screen overflow-hidden bg-broadsheet flex flex-col justify-between">
        {MobileHeader}
        {isPresidentialCandidate ? (
          <main className="flex-1 min-h-0 flex flex-col justify-between p-4 gap-2.5">
            <div className="space-y-0.5 shrink-0">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#DF4A30]">
                Eres Candidato a Presidente
              </div>
              <h1 className="font-display text-2xl uppercase tracking-wide text-[#F4E9D7]">
                Nomina a tu Canciller
              </h1>
            </div>

            <div className="flex-1 min-h-0 grid grid-cols-2 gap-2.5 content-start">
              {eligiblePlayers.map((p) => {
                const selected = selectedTargetId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedTargetId(p.id)}
                    className={`min-h-[48px] px-3 py-2 rounded-xl border text-left font-medium text-sm transition-colors cursor-pointer truncate ${
                      selected
                        ? 'bg-[#458997] border-[#73C4D4] text-[#F4E9D7]'
                        : 'bg-[#262320] border-[#F4E9D7]/15 text-[#E6DAC7] hover:bg-[#312d29]'
                    }`}
                  >
                    {p.name}
                  </button>
                );
              })}
            </div>

            {blockedPlayers.length > 0 && (
              <div className="rounded-xl bg-[#262320]/90 border border-[#F4E9D7]/15 px-3.5 py-2.5 text-[13px] leading-snug text-[#E6DAC7] shrink-0">
                <span className="text-[#D6A84A] font-semibold">No elegibles esta ronda: </span>
                {blockedPlayers
                  .map(
                    (p) =>
                      `${p.name} (${p.isLastChancellor ? 'Últ. Canciller' : 'Últ. Presidente'})`
                  )
                  .join(', ')}
                {aliveCount === 5 && ' · Con 5 vivos, el último Presidente sí es elegible.'}
              </div>
            )}

            <button
              type="button"
              disabled={!chosen}
              onClick={() => {
                if (chosen) {
                  send({ type: 'PLAYER_NOMINATE_CHANCELLOR', chancellorId: chosen.id });
                }
              }}
              className={`w-full min-h-[48px] rounded-xl font-display text-lg tracking-wider uppercase cursor-pointer shrink-0 ${
                chosen
                  ? 'bg-[#DF4A30] hover:bg-[#c83f28] text-[#F4E9D7]'
                  : 'bg-[#35312D] text-[#8E8477] cursor-not-allowed'
              }`}
            >
              {chosen ? `Nominar a ${chosen.name}` : 'Selecciona un jugador'}
            </button>
          </main>
        ) : (
          <main className="flex-1 min-h-0 flex flex-col items-center justify-center p-6 text-center gap-3">
            <img
              src={ASSETS.markers.presidentSign}
              alt="Candidato Presidencial"
              className="h-12 w-auto rounded object-contain"
              referrerPolicy="no-referrer"
            />
            <h1 className="font-display text-2xl uppercase tracking-wide text-[#F4E9D7]">
              {candidate?.name} es Candidato
            </h1>
            <p className="text-sm text-[#E6DAC7] max-w-xs">
              Está eligiendo a un candidato a Canciller desde su teléfono.
            </p>
          </main>
        )}
        {QuickRoleFooter}
        {QuickRoleOverlay}
        <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
      </div>
    );
  }

  // 6. ELECTION VOTING & VOTE RESULT
  if (publicState.phase === 'ELECTION_VOTING' || publicState.phase === 'VOTE_RESULT') {
    const isResult = publicState.phase === 'VOTE_RESULT';
    const alivePlayers = publicState.players.filter((p) => p.alive);
    const votedCount = alivePlayers.filter((p) => p.hasVoted).length;
    const hitlerDanger = publicState.fascistPolicies >= 3;
    const chaosDanger = publicState.electionTracker === 2;

    return (
      <div className="h-dvh w-screen overflow-hidden bg-broadsheet flex flex-col justify-between">
        {MobileHeader}
        <main className="flex-1 min-h-0 flex flex-col justify-between p-4 gap-2.5">
          <div className="space-y-2 shrink-0">
            <div className="bg-[#262320] border border-[#F4E9D7]/12 rounded-xl p-2.5 text-center space-y-0.5">
              <div className="text-[11px] uppercase tracking-wider text-[#D6A84A]">
                Fórmula propuesta
              </div>
              <div className="text-sm text-[#F4E9D7]">
                Pres: <strong>{candidate?.name}</strong> <span className="mx-1">·</span> Canc:{' '}
                <strong>{nominatedChancellor?.name}</strong>
              </div>
            </div>

            {!isResult && (hitlerDanger || chaosDanger) && (
              <div className="rounded-xl bg-[#DF4A30]/15 border border-[#DF4A30]/45 px-3 py-1.5 text-center text-[11px] leading-snug text-[#FFB3A6] space-y-0.5">
                {hitlerDanger && (
                  <div>
                    <strong>¡Alerta (3+ fascistas)!</strong> Si{' '}
                    <strong>{nominatedChancellor?.name}</strong> es Hitler y gana, pierden los
                    Liberales.
                  </div>
                )}
                {chaosDanger && (
                  <div className="text-[#F4E9D7]">
                    <strong>Marcador 2/3:</strong> otro rechazo promulgará la primera carta del mazo
                    al azar.
                  </div>
                )}
              </div>
            )}
          </div>

          {isResult ? (
            <div className="flex-1 min-h-0 flex flex-col items-center justify-center text-center gap-3">
              <h1
                className={`font-display text-3xl uppercase tracking-wider ${
                  publicState.votePassed ? 'text-[#73C4D4]' : 'text-[#FF785F]'
                }`}
              >
                {publicState.announcement}
              </h1>
              <p className="text-sm text-[#E6DAC7]">{publicState.subAnnouncement}</p>
              <div className="text-xs text-[#B6AA99]">
                Tu voto fue: <strong className="text-[#F4E9D7]">{privateState.myVote}</strong>
              </div>
            </div>
          ) : (
            <div className="flex-1 min-h-0 flex flex-col justify-center gap-2.5">
              <div className="text-center space-y-0.5">
                <h1 className="font-display text-2xl uppercase tracking-wide text-[#F4E9D7]">
                  Emite tu voto secreto
                </h1>
                <p className="text-[11px] text-[#B6AA99]">
                  Empate o mayoría Nein rechaza · Votos: {votedCount}/{alivePlayers.length} (puedes
                  cambiar hasta que voten todos)
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => send({ type: 'PLAYER_CAST_VOTE', vote: 'JA' })}
                  className={`rounded-2xl p-2 border-2 transition-transform active:scale-[0.98] flex flex-col items-center gap-2 cursor-pointer ${
                    privateState.myVote === 'JA'
                      ? 'border-[#73C4D4] bg-[#458997]/25 shadow-lg'
                      : 'border-[#F4E9D7]/15 bg-[#262320]'
                  }`}
                >
                  <img
                    src={ASSETS.cards.voteJa}
                    alt="Votar Ja! (Sí)"
                    className="w-full max-h-[24dvh] object-contain rounded-lg"
                    referrerPolicy="no-referrer"
                  />
                  <span className="text-xs font-semibold text-[#F4E9D7]">
                    {privateState.myVote === 'JA' ? 'Seleccionado: Ja!' : 'Votar Ja! (Sí)'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => send({ type: 'PLAYER_CAST_VOTE', vote: 'NEIN' })}
                  className={`rounded-2xl p-2 border-2 transition-transform active:scale-[0.98] flex flex-col items-center gap-2 cursor-pointer ${
                    privateState.myVote === 'NEIN'
                      ? 'border-[#DF4A30] bg-[#DF4A30]/25 shadow-lg'
                      : 'border-[#F4E9D7]/15 bg-[#262320]'
                  }`}
                >
                  <img
                    src={ASSETS.cards.voteNein}
                    alt="Votar Nein (No)"
                    className="w-full max-h-[24dvh] object-contain rounded-lg"
                    referrerPolicy="no-referrer"
                  />
                  <span className="text-xs font-semibold text-[#F4E9D7]">
                    {privateState.myVote === 'NEIN' ? 'Seleccionado: Nein' : 'Votar Nein (No)'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </main>
        {QuickRoleFooter}
        {QuickRoleOverlay}
        <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
      </div>
    );
  }

  // 7. LEGISLATIVE SESSION (PRESIDENT / CHANCELLOR / VETO)
  if (
    publicState.phase === 'LEGISLATIVE_PRESIDENT' ||
    publicState.phase === 'LEGISLATIVE_CHANCELLOR' ||
    publicState.phase === 'VETO_CONFIRMATION'
  ) {
    const showPresidentHand =
      publicState.phase === 'LEGISLATIVE_PRESIDENT' && isCurrentPresident;
    const showChancellorHand =
      publicState.phase === 'LEGISLATIVE_CHANCELLOR' && isCurrentChancellor;
    const showVetoConfirm =
      publicState.phase === 'VETO_CONFIRMATION' && isCurrentPresident;

    return (
      <div className="h-dvh w-screen overflow-hidden bg-broadsheet flex flex-col justify-between">
        {MobileHeader}

        {showPresidentHand && (
          <main className="flex-1 min-h-0 flex flex-col justify-between p-4 gap-3">
            <div className="text-center space-y-1 shrink-0">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#FF8C75]">
                Sesión Legislativa — Guarda silencio
              </div>
              <h1 className="font-display text-2xl uppercase text-[#F4E9D7]">
                Elige 1 ley para DESCARTAR
              </h1>
              <p className="text-xs text-[#B6AA99]">
                Pasarás las otras 2 leyes en secreto al Canciller
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5 flex-1 min-h-0 items-center">
              {privateState.legislativeHand.map((pol, idx) => {
                const selected = selectedPolicyIdx === idx;
                return (
                  <button
                    key={`${pol}-${idx}`}
                    type="button"
                    onClick={() => setSelectedPolicyIdx(idx)}
                    className={`rounded-xl p-1.5 border-2 flex flex-col items-center gap-1.5 transition-all cursor-pointer ${
                      selected
                        ? 'border-[#DF4A30] bg-[#DF4A30]/25 scale-[1.03]'
                        : 'border-[#F4E9D7]/15 bg-[#262320]'
                    }`}
                  >
                    <img
                      src={
                        pol === 'LIBERAL'
                          ? ASSETS.cards.policyLiberal
                          : ASSETS.cards.policyFascist
                      }
                      alt={pol}
                      className="w-full max-h-[30dvh] object-contain rounded-lg"
                      referrerPolicy="no-referrer"
                    />
                    <span className="text-[11px] font-semibold text-[#F4E9D7]">
                      {selected ? 'Descartar' : pol === 'LIBERAL' ? 'Liberal' : 'Fascista'}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={selectedPolicyIdx === null}
              onClick={() => {
                if (selectedPolicyIdx !== null) {
                  send({ type: 'PLAYER_PRESIDENT_DISCARD', index: selectedPolicyIdx });
                }
              }}
              className={`w-full min-h-[48px] rounded-xl font-display text-lg uppercase tracking-wider cursor-pointer shrink-0 ${
                selectedPolicyIdx !== null
                  ? 'bg-[#DF4A30] hover:bg-[#c83f28] text-[#F4E9D7]'
                  : 'bg-[#35312D] text-[#8E8477] cursor-not-allowed'
              }`}
            >
              {selectedPolicyIdx !== null
                ? 'Descartar y pasar 2 al Canciller'
                : 'Toca la carta a descartar'}
            </button>
          </main>
        )}

        {showChancellorHand && (
          <main className="flex-1 min-h-0 flex flex-col justify-between p-4 gap-3">
            <div className="text-center space-y-1 shrink-0">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#FF8C75]">
                Sesión Legislativa — Guarda silencio
              </div>
              <h1 className="font-display text-2xl uppercase text-[#F4E9D7]">
                Elige 1 ley para PROMULGAR
              </h1>
              <p className="text-xs text-[#B6AA99]">La otra ley será descartada en secreto</p>
            </div>

            <div className="grid grid-cols-2 gap-3 flex-1 min-h-0 items-center max-w-xs mx-auto w-full">
              {privateState.legislativeHand.map((pol, idx) => {
                const selected = selectedPolicyIdx === idx;
                return (
                  <button
                    key={`${pol}-${idx}`}
                    type="button"
                    onClick={() => setSelectedPolicyIdx(idx)}
                    className={`rounded-xl p-2 border-2 flex flex-col items-center gap-1.5 transition-all cursor-pointer ${
                      selected
                        ? 'border-[#D6A84A] bg-[#D6A84A]/20 scale-[1.03]'
                        : 'border-[#F4E9D7]/15 bg-[#262320]'
                    }`}
                  >
                    <img
                      src={
                        pol === 'LIBERAL'
                          ? ASSETS.cards.policyLiberal
                          : ASSETS.cards.policyFascist
                      }
                      alt={pol}
                      className="w-full max-h-[30dvh] object-contain rounded-lg"
                      referrerPolicy="no-referrer"
                    />
                    <span className="text-xs font-semibold text-[#F4E9D7]">
                      {selected ? 'Promulgar' : pol === 'LIBERAL' ? 'Liberal' : 'Fascista'}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2 shrink-0">
              <button
                type="button"
                disabled={selectedPolicyIdx === null}
                onClick={() => {
                  if (selectedPolicyIdx !== null) {
                    send({ type: 'PLAYER_CHANCELLOR_ENACT', index: selectedPolicyIdx });
                  }
                }}
                className={`w-full min-h-[48px] rounded-xl font-display text-lg uppercase tracking-wider cursor-pointer ${
                  selectedPolicyIdx !== null
                    ? 'bg-[#458997] hover:bg-[#3a7682] text-[#F4E9D7]'
                    : 'bg-[#35312D] text-[#8E8477] cursor-not-allowed'
                }`}
              >
                {selectedPolicyIdx !== null
                  ? 'Promulgar ley seleccionada'
                  : 'Toca la ley a promulgar'}
              </button>

              {publicState.vetoUnlocked && !publicState.vetoAttemptedThisSession && (
                <button
                  type="button"
                  onClick={() => send({ type: 'PLAYER_CHANCELLOR_PROPOSE_VETO' })}
                  className="w-full min-h-[44px] rounded-xl bg-[#262320] border border-[#DF4A30]/50 inline-flex items-center justify-center gap-2 text-xs font-semibold text-[#FF9985] cursor-pointer"
                >
                  <img
                    src={ASSETS.icons.veto}
                    alt="Veto"
                    className="w-4 h-4 invert"
                    referrerPolicy="no-referrer"
                  />
                  Proponer Veto (descartar ambas)
                </button>
              )}
            </div>
          </main>
        )}

        {showVetoConfirm && (
          <main className="flex-1 min-h-0 flex flex-col justify-between p-5 text-center">
            <div className="flex-1 flex flex-col items-center justify-center gap-3">
              <img
                src={ASSETS.icons.veto}
                alt="Poder de Veto"
                className="w-16 h-16 invert opacity-90"
                referrerPolicy="no-referrer"
              />
              <h1 className="font-display text-3xl uppercase text-[#F4E9D7]">
                Moción de Veto
              </h1>
              <p className="text-sm text-[#E6DAC7] max-w-xs">
                {currentChancellor?.name} propone vetar ambas leyes. Si aceptas, se descartan las
                dos y el Marcador de Elección avanza 1.
              </p>
            </div>
            <div className="space-y-2.5 shrink-0">
              <button
                type="button"
                onClick={() => send({ type: 'PLAYER_PRESIDENT_DECIDE_VETO', accept: true })}
                className="w-full min-h-[48px] rounded-xl bg-[#DF4A30] text-sm font-semibold text-[#F4E9D7] cursor-pointer"
              >
                Aceptar Veto (descartar ambas)
              </button>
              <button
                type="button"
                onClick={() => send({ type: 'PLAYER_PRESIDENT_DECIDE_VETO', accept: false })}
                className="w-full min-h-[48px] rounded-xl bg-[#262320] border border-[#F4E9D7]/20 text-sm font-semibold text-[#F4E9D7] cursor-pointer"
              >
                Rechazar Veto (obligar a promulgar)
              </button>
            </div>
          </main>
        )}

        {!showPresidentHand && !showChancellorHand && !showVetoConfirm && (
          <main className="flex-1 min-h-0 flex flex-col items-center justify-center p-6 text-center gap-3">
            <ShieldAlert className="w-12 h-12 text-[#FF8C75]" />
            <h1 className="font-display text-2xl uppercase tracking-wide text-[#FF8C75]">
              Favor de guardar silencio
            </h1>
            <p className="text-sm text-[#E6DAC7] max-w-xs">
              {publicState.phase === 'VETO_CONFIRMATION'
                ? `${currentChancellor?.name} propuso Veto. Esperando a ${currentPresident?.name}.`
                : `Gobierno en Sesión Legislativa (${currentPresident?.name} y ${currentChancellor?.name}).`}
            </p>
          </main>
        )}

        {QuickRoleFooter}
        {QuickRoleOverlay}
        <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
      </div>
    );
  }

  // 7B. DRAMATIC POLICY ENACTED PAUSE
  if (publicState.phase === 'POLICY_ENACTED' && publicState.lastEnactedPolicy) {
    const isLiberal = publicState.lastEnactedPolicy === 'LIBERAL';
    return (
      <div
        className={`h-dvh w-screen overflow-hidden flex flex-col justify-between ${
          isLiberal
            ? 'bg-gradient-to-b from-[#164956] via-[#1C3238] to-[#1D1B19]'
            : 'bg-gradient-to-b from-[#6B1D12] via-[#3B1712] to-[#1D1B19]'
        }`}
      >
        {MobileHeader}
        <main className="flex-1 min-h-0 flex flex-col items-center justify-center p-6 text-center gap-4">
          <img
            src={isLiberal ? ASSETS.cards.policyLiberal : ASSETS.cards.policyFascist}
            alt={publicState.announcement || ''}
            className="max-h-[34dvh] w-auto rounded-xl shadow-2xl border-2 border-[#F4E9D7]/60 object-contain"
            referrerPolicy="no-referrer"
          />
          <h1
            className={`font-display text-3xl uppercase tracking-wider ${
              isLiberal ? 'text-[#A2E5F2]' : 'text-[#FFB3A6]'
            }`}
          >
            {publicState.announcement}
          </h1>
          <p className="text-sm text-[#F4E9D7]/90 max-w-xs">{publicState.subAnnouncement}</p>
        </main>
        {QuickRoleFooter}
        {QuickRoleOverlay}
        <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
      </div>
    );
  }

  // 8. EXECUTIVE ACTION
  if (publicState.phase === 'EXECUTIVE_ACTION' && publicState.activePower) {
    const isActor = publicState.executiveActorId === privateState.playerId;
    const powerInfo = POWER_DETAILS[publicState.activePower];
    const targets = publicState.players.filter((p) =>
      privateState.eligibleExecutiveTargetIds.includes(p.id)
    );
    const chosenTarget = targets.find((p) => p.id === selectedTargetId);

    return (
      <div className="h-dvh w-screen overflow-hidden bg-broadsheet flex flex-col justify-between">
        {MobileHeader}

        {isActor ? (
          <main className="flex-1 min-h-0 flex flex-col justify-between p-4 gap-3">
            {/* POLICY PEEK */}
            {publicState.activePower === 'POLICY_PEEK' && (
              <>
                <div className="text-center space-y-1 shrink-0">
                  <div className="text-xs uppercase tracking-wider text-[#D6A84A] font-semibold">
                    {powerInfo.title}
                  </div>
                  <h1 className="font-display text-2xl uppercase text-[#F4E9D7]">
                    Próximas 3 leyes del mazo
                  </h1>
                  <p className="text-xs text-[#B6AA99]">En orden exacto de aparición</p>
                </div>

                <div className="grid grid-cols-3 gap-2.5 flex-1 min-h-0 items-center">
                  {privateState.peekPolicies.map((pol, idx) => (
                    <div key={`peek-${idx}`} className="flex flex-col items-center gap-1.5">
                      <img
                        src={
                          pol === 'LIBERAL'
                            ? ASSETS.cards.policyLiberal
                            : ASSETS.cards.policyFascist
                        }
                        alt={pol}
                        className="w-full max-h-[30dvh] object-contain rounded-lg shadow-lg"
                        referrerPolicy="no-referrer"
                      />
                      <span className="text-xs font-mono-tabular text-[#D6A84A]">
                        #{idx + 1} · {pol === 'LIBERAL' ? 'Liberal' : 'Fascista'}
                      </span>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => send({ type: 'PLAYER_EXEC_FINISH' })}
                  className="w-full min-h-[48px] rounded-xl bg-[#458997] font-display text-lg uppercase tracking-wider text-[#F4E9D7] cursor-pointer shrink-0"
                >
                  Listo, continuar ronda
                </button>
              </>
            )}

            {/* SELECT TARGET STAGE (INVESTIGATE / SPECIAL_ELECTION / EXECUTION) */}
            {publicState.executiveStage === 'SELECT_TARGET' && (
              <>
                <div className="space-y-1 shrink-0">
                  <div className="text-xs uppercase tracking-wider text-[#D6A84A] font-semibold">
                    {powerInfo.title}
                  </div>
                  <h1 className="font-display text-2xl uppercase text-[#F4E9D7]">
                    {publicState.activePower === 'EXECUTION'
                      ? 'Elige a quién ejecutar'
                      : publicState.activePower === 'INVESTIGATE'
                        ? 'Elige a quién investigar'
                        : 'Elige al próximo candidato'}
                  </h1>
                  <p className="text-xs text-[#B6AA99]">{powerInfo.description}</p>
                </div>

                <div className="flex-1 min-h-0 grid grid-cols-2 gap-2.5 content-start">
                  {targets.map((p) => {
                    const selected = selectedTargetId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedTargetId(p.id)}
                        className={`min-h-[48px] px-3 py-2 rounded-xl border text-left font-medium text-sm transition-colors cursor-pointer truncate ${
                          selected
                            ? 'bg-[#DF4A30] border-[#FF9985] text-[#F4E9D7]'
                            : 'bg-[#262320] border-[#F4E9D7]/15 text-[#E6DAC7]'
                        }`}
                      >
                        {p.name}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={!chosenTarget}
                  onClick={() => {
                    if (!chosenTarget) return;
                    if (publicState.activePower === 'EXECUTION') {
                      setConfirmExecOpen(true);
                    } else {
                      send({ type: 'PLAYER_EXEC_SELECT_TARGET', targetId: chosenTarget.id });
                    }
                  }}
                  className={`w-full min-h-[48px] rounded-xl font-display text-lg uppercase tracking-wider cursor-pointer shrink-0 ${
                    chosenTarget
                      ? 'bg-[#DF4A30] hover:bg-[#c83f28] text-[#F4E9D7]'
                      : 'bg-[#35312D] text-[#8E8477] cursor-not-allowed'
                  }`}
                >
                  {chosenTarget
                    ? publicState.activePower === 'EXECUTION'
                      ? `Ejecutar a ${chosenTarget.name}`
                      : publicState.activePower === 'INVESTIGATE'
                        ? `Investigar a ${chosenTarget.name}`
                        : `Elegir a ${chosenTarget.name}`
                    : 'Selecciona un jugador'}
                </button>

                {confirmExecOpen && chosenTarget && publicState.activePower === 'EXECUTION' && (
                  <div
                    role="dialog"
                    aria-modal="true"
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-5"
                  >
                    <div className="w-full max-w-sm rounded-2xl bg-[#262320] border border-[#DF4A30]/50 p-5 space-y-4 shadow-2xl">
                      <div className="flex items-start gap-3">
                        <div className="p-2 rounded-xl bg-[#DF4A30]/20 shrink-0">
                          <AlertTriangle className="w-5 h-5 text-[#DF4A30]" />
                        </div>
                        <div className="space-y-1">
                          <h2 className="font-display text-xl uppercase text-[#F4E9D7]">
                            ¿Ejecutar a {chosenTarget.name}?
                          </h2>
                          <p className="text-xs text-[#E6DAC7]/90 leading-relaxed">
                            Esta acción es irreversible. Si es Hitler ganan los Liberales; si no,
                            quedará fuera de la partida sin revelar su rol.
                          </p>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => setConfirmExecOpen(false)}
                          className="min-h-[44px] rounded-xl bg-[#35312D] text-xs font-semibold text-[#F4E9D7] cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmExecOpen(false);
                            send({ type: 'PLAYER_EXEC_SELECT_TARGET', targetId: chosenTarget.id });
                          }}
                          className="min-h-[44px] rounded-xl bg-[#DF4A30] text-xs font-semibold text-[#F4E9D7] cursor-pointer"
                        >
                          Sí, ejecutar
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* INVESTIGATE RESULT STAGE */}
            {publicState.activePower === 'INVESTIGATE' &&
              publicState.executiveStage === 'SHOW_RESULT' &&
              privateState.investigatedResult && (
                <>
                  <div className="text-center space-y-1 shrink-0">
                    <div className="text-xs uppercase tracking-wider text-[#D6A84A] font-semibold">
                      Investigación de Lealtad
                    </div>
                    <h1 className="font-display text-2xl uppercase text-[#F4E9D7]">
                      Afiliación de {privateState.investigatedResult.targetName}
                    </h1>
                  </div>

                  <div
                    onPointerDown={() => setHoldingPartyCard(true)}
                    onPointerUp={() => setHoldingPartyCard(false)}
                    onPointerLeave={() => setHoldingPartyCard(false)}
                    onPointerCancel={() => setHoldingPartyCard(false)}
                    onContextMenu={(e) => e.preventDefault()}
                    className="flex-1 min-h-0 flex flex-col items-center justify-center gap-2 touch-none select-none cursor-pointer"
                  >
                    <img
                      src={
                        holdingPartyCard
                          ? privateState.investigatedResult.partyCard
                          : ASSETS.cards.partyBack
                      }
                      alt="Tarjeta de afiliación partidaria"
                      className="max-h-[34dvh] w-auto rounded-xl shadow-2xl object-contain pointer-events-none"
                      referrerPolicy="no-referrer"
                    />
                    <span className="text-xs font-semibold text-[#D6A84A]">
                      {holdingPartyCard
                        ? `Partido: ${privateState.investigatedResult.party}`
                        : 'Mantén presionada la tarjeta para ver en secreto'}
                    </span>
                    <p className="text-[11px] text-[#B6AA99] text-center max-w-xs">
                      Nota: solo revela el Partido (Liberal o Fascista). Hitler también aparece como
                      Fascista.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => send({ type: 'PLAYER_EXEC_FINISH' })}
                    className="w-full min-h-[48px] rounded-xl bg-[#458997] font-display text-lg uppercase tracking-wider text-[#F4E9D7] cursor-pointer shrink-0"
                  >
                    Finalizar investigación
                  </button>
                </>
              )}

            {/* EXECUTION NON-HITLER RESULT STAGE */}
            {publicState.activePower === 'EXECUTION' &&
              publicState.executiveStage === 'SHOW_RESULT' && (
                <>
                  <div className="flex-1 flex flex-col items-center justify-center text-center gap-3">
                    <Skull className="w-14 h-14 text-[#DF4A30]" />
                    <h1 className="font-display text-2xl uppercase text-[#F4E9D7]">
                      {publicState.announcement}
                    </h1>
                    <p className="text-sm text-[#E6DAC7] max-w-xs">
                      El jugador eliminado NO era Hitler. Su rol permanece en secreto.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => send({ type: 'PLAYER_EXEC_FINISH' })}
                    className="w-full min-h-[48px] rounded-xl bg-[#DF4A30] font-display text-lg uppercase tracking-wider text-[#F4E9D7] cursor-pointer shrink-0"
                  >
                    Continuar partida
                  </button>
                </>
              )}
          </main>
        ) : (
          <main className="flex-1 min-h-0 flex flex-col items-center justify-center p-6 text-center gap-3">
            <h1 className="font-display text-2xl uppercase tracking-wide text-[#D6A84A]">
              {powerInfo.title}
            </h1>
            <p className="text-sm text-[#E6DAC7] max-w-xs">{publicState.subAnnouncement}</p>
          </main>
        )}

        {QuickRoleFooter}
        {QuickRoleOverlay}
        <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
      </div>
    );
  }

  return null;
}
