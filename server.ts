import http from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import QRCode from 'qrcode';
import { WebSocket, WebSocketServer } from 'ws';
import { GameManager } from './server/gameEngine.ts';
import type { ClientWsMessage, ServerWsMessage } from './src/shared/types.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

interface SocketMeta {
  ws: WebSocket;
  role: 'HOST' | 'PLAYER';
  roomCode: string;
  hostToken?: string;
  playerId?: string;
  playerToken?: string;
  isAlive: boolean;
}

const roomHostSockets = new Map<string, Set<SocketMeta>>();
const roomPlayerSockets = new Map<string, Map<string, Set<SocketMeta>>>();

function addHostSocket(meta: SocketMeta) {
  let set = roomHostSockets.get(meta.roomCode);
  if (!set) {
    set = new Set();
    roomHostSockets.set(meta.roomCode, set);
  }
  set.add(meta);
}

function addPlayerSocket(meta: SocketMeta) {
  if (!meta.playerId) return;
  let roomMap = roomPlayerSockets.get(meta.roomCode);
  if (!roomMap) {
    roomMap = new Map();
    roomPlayerSockets.set(meta.roomCode, roomMap);
  }
  let set = roomMap.get(meta.playerId);
  if (!set) {
    set = new Set();
    roomMap.set(meta.playerId, set);
  }
  set.add(meta);
}

function removeSocketMeta(meta: SocketMeta | undefined) {
  if (!meta) return;
  if (meta.role === 'HOST') {
    const set = roomHostSockets.get(meta.roomCode);
    if (set) {
      set.delete(meta);
      if (set.size === 0) roomHostSockets.delete(meta.roomCode);
    }
  } else if (meta.role === 'PLAYER' && meta.playerId) {
    const roomMap = roomPlayerSockets.get(meta.roomCode);
    if (roomMap) {
      const set = roomMap.get(meta.playerId);
      if (set) {
        set.delete(meta);
        if (set.size === 0) {
          roomMap.delete(meta.playerId);
          gameManager.setPlayerConnected(meta.roomCode, meta.playerId, false);
        }
      }
      if (roomMap.size === 0) {
        roomPlayerSockets.delete(meta.roomCode);
      }
    }
  }
}

function sendJson(ws: WebSocket, payload: ServerWsMessage) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function resolveOrigin(req: express.Request): string {
  const configured = process.env.APP_URL?.trim() || process.env.RENDER_EXTERNAL_URL?.trim();
  if (configured && configured !== 'MY_APP_URL') {
    return configured.replace(/\/+$/, '');
  }
  const protoHeader = (req.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0]?.trim();
  const hostHeader = (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0]?.trim() || req.headers.host;
  const proto = protoHeader || req.protocol || 'http';
  return `${proto}://${hostHeader}`;
}

const roomOrigins = new Map<string, string>();

const gameManager = new GameManager({
  onRoomUpdated: (roomCode) => {
    broadcastRoomState(roomCode);
  },
  onRoomClosed: (roomCode, reason) => {
    const hosts = roomHostSockets.get(roomCode);
    if (hosts) {
      for (const meta of hosts) {
        sendJson(meta.ws, { type: 'ROOM_CLOSED', reason });
      }
      roomHostSockets.delete(roomCode);
    }
    const pMap = roomPlayerSockets.get(roomCode);
    if (pMap) {
      for (const set of pMap.values()) {
        for (const meta of set) {
          sendJson(meta.ws, { type: 'ROOM_CLOSED', reason });
        }
      }
      roomPlayerSockets.delete(roomCode);
    }
    roomOrigins.delete(roomCode);
  },
  onKickPlayer: (roomCode, playerId, reason) => {
    const pMap = roomPlayerSockets.get(roomCode);
    const set = pMap?.get(playerId);
    if (set) {
      for (const meta of set) {
        sendJson(meta.ws, { type: 'ROOM_CLOSED', reason });
      }
      pMap?.delete(playerId);
    }
  },
});

function broadcastRoomState(roomCode: string) {
  const room = gameManager.getRoom(roomCode);
  if (!room) return;
  const publicState = gameManager.buildPublicState(room);
  const baseOrigin =
    roomOrigins.get(roomCode) || process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || '';
  const cleanOrigin = baseOrigin && baseOrigin !== 'MY_APP_URL' ? baseOrigin.replace(/\/+$/, '') : '';
  const joinUrl = cleanOrigin ? `${cleanOrigin}/?room=${roomCode}` : `/?room=${roomCode}`;

  const hosts = roomHostSockets.get(roomCode);
  if (hosts) {
    for (const meta of hosts) {
      sendJson(meta.ws, { type: 'HOST_STATE', publicState, joinUrl });
    }
  }

  const pMap = roomPlayerSockets.get(roomCode);
  if (pMap) {
    for (const player of room.players) {
      const set = pMap.get(player.id);
      if (!set || set.size === 0) continue;
      const privateState = gameManager.buildPrivateState(room, player);
      for (const meta of set) {
        sendJson(meta.ws, { type: 'PLAYER_STATE', publicState, privateState });
      }
    }
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  app.post('/api/rooms', async (req, res) => {
    try {
      const { roomCode, hostToken } = gameManager.createRoom();
      const origin = resolveOrigin(req);
      roomOrigins.set(roomCode, origin);
      const joinUrl = `${origin}/?room=${roomCode}`;
      const qrDataUrl = await QRCode.toDataURL(joinUrl, {
        width: 360,
        margin: 2,
        color: { dark: '#1D1B19', light: '#F4E9D7' },
      });
      res.status(201).json({ roomCode, hostToken, joinUrl, qrDataUrl });
    } catch (err) {
      console.error('Error creando sala:', err);
      res.status(500).json({ error: 'No se pudo crear la sala.' });
    }
  });

  app.get('/api/rooms/:code', (req, res) => {
    const code = String(req.params.code || '').toUpperCase().trim();
    const room = gameManager.getRoom(code);
    if (!room) {
      res.status(404).json({ exists: false, error: 'No se encontró ninguna sala con ese código.' });
      return;
    }
    res.json({
      exists: true,
      roomCode: room.roomCode,
      phase: room.phase,
      playerCount: room.players.length,
    });
  });

  app.get('/api/qr', async (req, res) => {
    const roomCode = String(req.query.room || '').toUpperCase().trim();
    if (!roomCode || !gameManager.getRoom(roomCode)) {
      res.status(404).json({ error: 'Sala no encontrada' });
      return;
    }
    const origin = resolveOrigin(req);
    roomOrigins.set(roomCode, origin);
    const joinUrl = `${origin}/?room=${roomCode}`;
    const qrDataUrl = await QRCode.toDataURL(joinUrl, {
      width: 360,
      margin: 2,
      color: { dark: '#1D1B19', light: '#F4E9D7' },
    });
    res.json({ joinUrl, qrDataUrl });
  });

  app.post('/api/rooms/:code/join', (req, res) => {
    const code = String(req.params.code || '').toUpperCase().trim();
    const rawName = typeof req.body?.name === 'string' ? req.body.name : '';
    const result = gameManager.joinRoom(code, rawName);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json(result);
  });

  // Explicitly serve public assets before Vite/SPA fallback
  app.use('/assets', express.static(path.resolve(process.cwd(), 'public/assets')));

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });
  const socketToMeta = new Map<WebSocket, SocketMeta>();

  wss.on('connection', (ws) => {
    ws.on('pong', () => {
      const meta = socketToMeta.get(ws);
      if (meta) meta.isAlive = true;
    });

    ws.on('message', (raw) => {
      let msg: ClientWsMessage;
      try {
        msg = JSON.parse(raw.toString()) as ClientWsMessage;
      } catch {
        sendJson(ws, { type: 'ERROR', message: 'Mensaje inválido.' });
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'PING') {
        const meta = socketToMeta.get(ws);
        if (meta) meta.isAlive = true;
        sendJson(ws, { type: 'PONG' });
        return;
      }

      if (msg.type === 'HOST_ATTACH') {
        const code = String(msg.roomCode || '').toUpperCase().trim();
        const room = gameManager.verifyHost(code, String(msg.hostToken || ''));
        if (!room) {
          sendJson(ws, { type: 'ROOM_CLOSED', reason: 'La sala ya no existe o la sesión expiró.' });
          return;
        }
        removeSocketMeta(socketToMeta.get(ws));
        const meta: SocketMeta = {
          ws,
          role: 'HOST',
          roomCode: room.roomCode,
          hostToken: room.hostToken,
          isAlive: true,
        };
        socketToMeta.set(ws, meta);
        addHostSocket(meta);
        broadcastRoomState(room.roomCode);
        return;
      }

      if (msg.type === 'PLAYER_ATTACH') {
        const code = String(msg.roomCode || '').toUpperCase().trim();
        const playerId = String(msg.playerId || '');
        const playerToken = String(msg.playerToken || '');
        const verified = gameManager.verifyPlayer(code, playerId, playerToken);
        if (!verified) {
          sendJson(ws, {
            type: 'ROOM_CLOSED',
            reason: 'Tu sesión en esta sala ya no es válida o la partida fue cerrada.',
          });
          return;
        }
        removeSocketMeta(socketToMeta.get(ws));
        const meta: SocketMeta = {
          ws,
          role: 'PLAYER',
          roomCode: verified.room.roomCode,
          playerId: verified.player.id,
          playerToken: verified.player.token,
          isAlive: true,
        };
        socketToMeta.set(ws, meta);
        addPlayerSocket(meta);
        gameManager.setPlayerConnected(verified.room.roomCode, verified.player.id, true);
        broadcastRoomState(verified.room.roomCode);
        return;
      }

      const meta = socketToMeta.get(ws);
      if (!meta) {
        sendJson(ws, { type: 'ERROR', message: 'Conexión no asociada a ninguna sala.' });
        return;
      }

      if (meta.role === 'HOST' && meta.hostToken) {
        switch (msg.type) {
          case 'HOST_START_GAME': {
            const res = gameManager.startGame(meta.roomCode, meta.hostToken);
            if (!res.ok) sendJson(ws, { type: 'ERROR', message: res.error });
            break;
          }
          case 'HOST_KICK_PLAYER':
            gameManager.kickPlayer(meta.roomCode, meta.hostToken, String(msg.playerId || ''));
            break;
          case 'HOST_REMATCH':
            gameManager.rematch(meta.roomCode, meta.hostToken);
            break;
          case 'HOST_NEW_GAME':
            gameManager.newGameLobby(meta.roomCode, meta.hostToken);
            break;
          case 'HOST_CLOSE_GAME':
            gameManager.closeRoom(meta.roomCode, meta.hostToken);
            break;
        }
        return;
      }

      if (meta.role === 'PLAYER' && meta.playerId && meta.playerToken) {
        switch (msg.type) {
          case 'PLAYER_CONFIRM_ROLE':
            gameManager.confirmRoleReveal(meta.roomCode, meta.playerId, meta.playerToken);
            break;
          case 'PLAYER_NOMINATE_CHANCELLOR':
            gameManager.nominateChancellor(
              meta.roomCode,
              meta.playerId,
              meta.playerToken,
              String(msg.chancellorId || '')
            );
            break;
          case 'PLAYER_CAST_VOTE':
            gameManager.castVote(meta.roomCode, meta.playerId, meta.playerToken, msg.vote);
            break;
          case 'PLAYER_PRESIDENT_DISCARD':
            gameManager.presidentDiscardPolicy(
              meta.roomCode,
              meta.playerId,
              meta.playerToken,
              Number(msg.index)
            );
            break;
          case 'PLAYER_CHANCELLOR_ENACT':
            gameManager.chancellorEnactPolicy(
              meta.roomCode,
              meta.playerId,
              meta.playerToken,
              Number(msg.index)
            );
            break;
          case 'PLAYER_CHANCELLOR_PROPOSE_VETO':
            gameManager.chancellorProposeVeto(meta.roomCode, meta.playerId, meta.playerToken);
            break;
          case 'PLAYER_PRESIDENT_DECIDE_VETO':
            gameManager.presidentDecideVeto(
              meta.roomCode,
              meta.playerId,
              meta.playerToken,
              Boolean(msg.accept)
            );
            break;
          case 'PLAYER_EXEC_SELECT_TARGET':
            gameManager.selectExecutiveTarget(
              meta.roomCode,
              meta.playerId,
              meta.playerToken,
              String(msg.targetId || '')
            );
            break;
          case 'PLAYER_EXEC_FINISH':
            gameManager.finishExecutiveAction(meta.roomCode, meta.playerId, meta.playerToken);
            break;
          case 'PLAYER_NEW_GAME_RESPONSE':
            gameManager.handleNewGameResponse(
              meta.roomCode,
              meta.playerId,
              meta.playerToken,
              Boolean(msg.stay)
            );
            break;
        }
      }
    });

    ws.on('close', () => {
      const meta = socketToMeta.get(ws);
      socketToMeta.delete(ws);
      removeSocketMeta(meta);
    });
  });

  // Heartbeat interval to detect silently dropped mobile sockets
  const heartbeat = setInterval(() => {
    for (const [ws, meta] of socketToMeta.entries()) {
      if (!meta.isAlive) {
        ws.terminate();
        continue;
      }
      meta.isAlive = false;
      ws.ping();
    }
  }, 20000);

  const shutdown = () => {
    clearInterval(heartbeat);
    gameManager.saveNow();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Secret Hitler Mesa Digital escuchando en http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Error iniciando servidor:', err);
  process.exit(1);
});
