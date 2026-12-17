import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, Home, Smartphone, Tv } from 'lucide-react';
import { FullscreenButton } from './components/FullscreenButton.tsx';
import { MobilePlayerView } from './components/MobilePlayerView.tsx';
import { PWAInstallButton } from './components/PWAInstallButton.tsx';
import { RulesModal } from './components/RulesModal.tsx';
import { SmartTVView } from './components/SmartTVView.tsx';
import { useFullscreen } from './hooks/useFullscreen.ts';
import { useGameSocket } from './hooks/useGameSocket.ts';
import { useWakeLock } from './hooks/useWakeLock.ts';
import { ASSETS } from './shared/assets.ts';
import type {
  ClientWsMessage,
  PlayerPrivateState,
  RoomPublicState,
  ServerWsMessage,
} from './shared/types.ts';

type SavedSession =
  | { mode: 'HOST'; roomCode: string; hostToken: string; qrDataUrl?: string; joinUrl?: string }
  | { mode: 'PLAYER'; roomCode: string; playerId: string; playerToken: string };

const STORAGE_KEY = 'secret_hitler_session_v1';

function loadSavedSession(): SavedSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedSession;
    if (!parsed?.roomCode || !parsed?.mode) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveSession(session: SavedSession | null) {
  try {
    if (!session) {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export default function App() {
  const urlRoomParam = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room');
    return code ? code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) : '';
  }, []);

  const [session, setSession] = useState<SavedSession | null>(() => {
    const existing = loadSavedSession();
    if (urlRoomParam && existing?.roomCode !== urlRoomParam) {
      return null;
    }
    return existing;
  });

  const [viewMode, setViewMode] = useState<'HOME' | 'JOIN'>(() =>
    urlRoomParam ? 'JOIN' : 'HOME'
  );
  const [roomInput, setRoomInput] = useState(urlRoomParam);
  const [nameInput, setNameInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);

  const [publicState, setPublicState] = useState<RoomPublicState | null>(null);
  const [privateState, setPrivateState] = useState<PlayerPrivateState | null>(null);
  const [joinUrl, setJoinUrl] = useState<string>(session?.mode === 'HOST' ? session.joinUrl || '' : '');

  // Keep phone/TV screen awake while in an active room
  useWakeLock(Boolean(session));
  const { enterFullscreen } = useFullscreen();

  const attachMessage: ClientWsMessage | null = useMemo(() => {
    if (!session) return null;
    if (session.mode === 'HOST') {
      return {
        type: 'HOST_ATTACH',
        roomCode: session.roomCode,
        hostToken: session.hostToken,
      };
    }
    return {
      type: 'PLAYER_ATTACH',
      roomCode: session.roomCode,
      playerId: session.playerId,
      playerToken: session.playerToken,
    };
  }, [session]);

  const handleWsMessage = useCallback((msg: ServerWsMessage) => {
    if (msg.type === 'HOST_STATE') {
      setPublicState(msg.publicState);
      setJoinUrl(msg.joinUrl);
      setErrorMsg(null);
    } else if (msg.type === 'PLAYER_STATE') {
      setPublicState(msg.publicState);
      setPrivateState(msg.privateState);
      setErrorMsg(null);
    } else if (msg.type === 'ROOM_CLOSED') {
      saveSession(null);
      setSession(null);
      setPublicState(null);
      setPrivateState(null);
      setViewMode('HOME');
      setErrorMsg(msg.reason || 'La sala ha sido cerrada.');
      if (window.location.search) {
        window.history.replaceState({}, '', window.location.pathname);
      }
    } else if (msg.type === 'ERROR') {
      setErrorMsg(msg.message);
    }
  }, []);

  const { connected, reconnecting, send } = useGameSocket({
    attachMessage,
    onMessage: handleWsMessage,
  });

  // Sync URL cleanly when entering a room
  useEffect(() => {
    if (session && urlRoomParam) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [session, urlRoomParam]);

  const handleCreateRoom = async () => {
    void enterFullscreen();
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/rooms', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'No se pudo crear la partida.');
        return;
      }
      const next: SavedSession = {
        mode: 'HOST',
        roomCode: data.roomCode,
        hostToken: data.hostToken,
        qrDataUrl: data.qrDataUrl,
        joinUrl: data.joinUrl,
      };
      saveSession(next);
      setSession(next);
      setJoinUrl(data.joinUrl);
    } catch {
      setErrorMsg('Error de conexión al crear la partida.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = roomInput.toUpperCase().trim();
    const name = nameInput.trim();
    if (code.length !== 4) {
      setErrorMsg('Ingresa el código de sala de 4 caracteres.');
      return;
    }
    if (name.length < 2) {
      setErrorMsg('Escribe un nombre o alias de al menos 2 caracteres.');
      return;
    }

    void enterFullscreen();
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(code)}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'No fue posible unirse a la sala.');
        return;
      }
      const next: SavedSession = {
        mode: 'PLAYER',
        roomCode: data.roomCode,
        playerId: data.playerId,
        playerToken: data.playerToken,
      };
      saveSession(next);
      setSession(next);
    } catch {
      setErrorMsg('Error de conexión al unirse a la sala.');
    } finally {
      setBusy(false);
    }
  };

  // Active Host Smart TV View
  if (session?.mode === 'HOST' && publicState) {
    return (
      <SmartTVView
        publicState={publicState}
        joinUrl={joinUrl}
        initialQrDataUrl={session.qrDataUrl}
        connected={connected}
        reconnecting={reconnecting}
        send={send}
      />
    );
  }

  // Active Mobile Player View
  if (session?.mode === 'PLAYER' && publicState && privateState) {
    return (
      <MobilePlayerView
        publicState={publicState}
        privateState={privateState}
        connected={connected}
        reconnecting={reconnecting}
        send={send}
      />
    );
  }

  // Reconnecting loading state when session exists but first WS state hasn't arrived yet
  if (session && !publicState) {
    return (
      <div className="h-dvh w-screen overflow-hidden bg-broadsheet flex flex-col items-center justify-center p-6 text-center gap-4">
        <img
          src={ASSETS.logo}
          alt="Secret Hitler"
          className="h-16 w-auto object-contain"
          referrerPolicy="no-referrer"
        />
        <p className="text-sm text-[#E6DAC7]">
          Conectando con la sala <strong className="font-mono-tabular">{session.roomCode}</strong>...
        </p>
        <button
          type="button"
          onClick={() => {
            saveSession(null);
            setSession(null);
          }}
          className="px-4 py-2 rounded-lg bg-[#282522] text-xs text-[#B6AA99] hover:text-[#F4E9D7] cursor-pointer"
        >
          Cancelar y volver al inicio
        </button>
      </div>
    );
  }

  // Landing / Join Screen (Responsive for Smart TV & Mobile, zero scroll)
  return (
    <div className="h-dvh w-screen overflow-hidden bg-broadsheet flex flex-col justify-between p-5 md:p-8">
      <header className="flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <a
            href="https://pepeton1.github.io/ficha_tablero/"
            className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#262320] border border-[#F4E9D7]/12 hover:bg-[#312d29] text-xs font-medium text-[#F4E9D7] transition-colors whitespace-nowrap shrink-0"
            aria-label="Ir al menú principal"
            title="Ir al menú principal"
          >
            <Home className="w-4 h-4 text-[#D6A84A]" />
            <span>Inicio</span>
          </a>
          <div className="hidden md:block text-xs font-medium text-[#B6AA99] truncate">
            Mesa presencial · Smart TV y Celulares
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton />
          <FullscreenButton />
          <button
            type="button"
            onClick={() => setRulesOpen(true)}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#262320] border border-[#F4E9D7]/12 hover:bg-[#312d29] text-xs font-medium text-[#F4E9D7] transition-colors cursor-pointer whitespace-nowrap"
          >
            <BookOpen className="w-4 h-4 text-[#D6A84A]" />
            Reglamento
          </button>
        </div>
      </header>

      <main className="flex-1 min-h-0 flex items-center justify-center">
        {viewMode === 'HOME' ? (
          <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 gap-6 md:gap-10 items-center">
            <div className="md:col-span-7 flex flex-col items-center md:items-start text-center md:text-left gap-4">
              <img
                src={ASSETS.logo}
                alt="Secret Hitler"
                className="h-24 sm:h-32 w-auto object-contain drop-shadow-2xl"
                referrerPolicy="no-referrer"
              />
              <h1 className="font-display text-2xl sm:text-3xl tracking-wide text-[#F4E9D7] text-balance">
                Intriga política, engaño y deducción en tu propia sala
              </h1>
              <p className="text-sm sm:text-base text-[#E6DAC7]/90 leading-relaxed max-w-xl">
                Alemania, 1932. Un gobierno liberal frágil intenta contener la marea fascista,
                pero hay traidores sentados en tu misma mesa. Usa la Smart TV como tablero central
                y tu celular como sobre secreto.
              </p>
            </div>

            <div className="md:col-span-5 bg-[#262320] border border-[#F4E9D7]/12 rounded-2xl p-5 sm:p-6 flex flex-col gap-3.5 shadow-2xl">
              {errorMsg && (
                <div className="px-3.5 py-2.5 rounded-xl bg-[#DF4A30]/15 border border-[#DF4A30]/40 text-xs text-[#FF9985]">
                  {errorMsg}
                </div>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={handleCreateRoom}
                className="w-full min-h-[54px] px-5 py-3.5 rounded-xl bg-[#DF4A30] hover:bg-[#c83f28] transition-colors flex items-center justify-center gap-3 text-base font-semibold text-[#F4E9D7] shadow-lg cursor-pointer"
              >
                <Tv className="w-5 h-5 shrink-0" />
                <span>{busy ? 'Creando sala...' : 'Crear nueva partida (Smart TV)'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setViewMode('JOIN');
                }}
                className="w-full min-h-[54px] px-5 py-3.5 rounded-xl bg-[#1D1B19] hover:bg-[#312d29] border border-[#F4E9D7]/15 transition-colors flex items-center justify-center gap-3 text-base font-semibold text-[#F4E9D7] cursor-pointer"
              >
                <Smartphone className="w-5 h-5 text-[#458997] shrink-0" />
                <span>Unirse a una partida (Celular)</span>
              </button>

              <div className="pt-2 border-t border-[#F4E9D7]/10 text-center text-xs text-[#B6AA99]">
                De 5 a 10 jugadores · Sin cuentas ni contraseñas
              </div>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleJoinRoom}
            className="w-full max-w-md bg-[#262320] border border-[#F4E9D7]/15 rounded-2xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setViewMode('HOME');
                }}
                className="min-h-[40px] inline-flex items-center gap-1.5 text-xs text-[#B6AA99] hover:text-[#F4E9D7] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Volver
              </button>
              <span className="font-display text-lg uppercase tracking-wide text-[#D6A84A]">
                Unirse a partida
              </span>
            </div>

            {errorMsg && (
              <div className="px-3.5 py-2.5 rounded-xl bg-[#DF4A30]/15 border border-[#DF4A30]/40 text-xs text-[#FF9985]">
                {errorMsg}
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="room-code" className="block text-xs font-medium text-[#E6DAC7]">
                Código de sala (en la Smart TV)
              </label>
              <input
                id="room-code"
                type="text"
                inputMode="text"
                autoCapitalize="characters"
                maxLength={4}
                value={roomInput}
                onChange={(e) =>
                  setRoomInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4))
                }
                placeholder="Ej. K7M2"
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#1D1B19] border border-[#F4E9D7]/20 focus:border-[#458997] outline-none font-mono-tabular text-xl tracking-[0.25em] text-center text-[#F4E9D7]"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="player-name" className="block text-xs font-medium text-[#E6DAC7]">
                Tu nombre o alias
              </label>
              <input
                id="player-name"
                type="text"
                maxLength={18}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="Ej. Sofía"
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#1D1B19] border border-[#F4E9D7]/20 focus:border-[#458997] outline-none text-base text-[#F4E9D7]"
                required
                autoFocus={Boolean(urlRoomParam)}
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[50px] rounded-xl bg-[#458997] hover:bg-[#3a7682] font-display text-lg uppercase tracking-wider text-[#F4E9D7] transition-colors cursor-pointer"
            >
              {busy ? 'Entrando...' : 'Entrar a la mesa'}
            </button>
          </form>
        )}
      </main>

      <footer className="text-center text-xs text-[#8E8477] shrink-0">
        Secret Hitler está licenciado bajo CC BY-NC-SA 4.0 · Adaptación digital presencial
      </footer>

      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  );
}
