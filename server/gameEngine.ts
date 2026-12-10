import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ASSETS } from '../src/shared/assets.ts';
import { ROLE_DISTRIBUTIONS, STRATEGIC_TIPS } from '../src/shared/gameContent.ts';
import type {
  ExecutivePower,
  GamePhase,
  Party,
  PlayerAllyInfo,
  PlayerPrivateState,
  PolicyType,
  PublicPlayer,
  Role,
  RoomPublicState,
  VoteChoice,
  WinReason,
} from '../src/shared/types.ts';

export interface InternalPlayer {
  id: string;
  token: string;
  name: string;
  turnOrder: number;
  alive: boolean;
  connected: boolean;
  investigated: boolean;
  confirmedRoleReveal: boolean;
  role: Role | null;
  roleCard: string | null;
  party: Party | null;
  partyCard: string | null;
  strategicTip: string | null;
  vote: VoteChoice | null;
  promptStayForNewGame: boolean;
}

export interface InternalRoom {
  roomCode: string;
  hostToken: string;
  phase: GamePhase;
  initialPlayerCount: number;
  players: InternalPlayer[];
  drawPile: PolicyType[];
  discardPile: PolicyType[];
  liberalPolicies: number;
  fascistPolicies: number;
  electionTracker: number;
  vetoUnlocked: boolean;
  vetoAttemptedThisSession: boolean;
  reshuffledNotice: boolean;
  presidentialCandidateIndex: number;
  returnTurnIndex: number | null;
  nominatedChancellorId: string | null;
  currentPresidentId: string | null;
  currentChancellorId: string | null;
  lastPresidentId: string | null;
  lastChancellorId: string | null;
  legislativeHand: PolicyType[];
  activePower: ExecutivePower | null;
  pendingPowerAfterEnact: ExecutivePower | null;
  executiveStage: 'SELECT_TARGET' | 'SHOW_RESULT' | null;
  executiveTargetId: string | null;
  executiveActorId: string | null;
  investigatedResult: {
    targetId: string;
    targetName: string;
    party: Party;
    partyCard: string;
  } | null;
  announcement: string | null;
  subAnnouncement: string | null;
  lastEnactedPolicy: PolicyType | null;
  lastEnactedSource: 'GOVERNMENT' | 'CHAOS' | null;
  votePassed: boolean | null;
  winner: Party | null;
  winReason: WinReason | null;
  roundNumber: number;
  awaitingNewGamePrompt: boolean;
  createdAt: number;
  updatedAt: number;
}

const CACHE_DIR = path.resolve(process.cwd(), '.tmp');
const CACHE_FILE = path.join(CACHE_DIR, 'rooms_cache.json');
const ROOM_TTL_MS = 12 * 60 * 60 * 1000;
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function randomToken(bytes = 24): string {
  return crypto.randomBytes(bytes).toString('hex');
}

function generateRoomCode(existing: Set<string>): string {
  for (let attempt = 0; attempt < 100; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += ROOM_CODE_ALPHABET[crypto.randomInt(0, ROOM_CODE_ALPHABET.length)];
    }
    if (!existing.has(code)) {
      return code;
    }
  }
  return randomToken(3).toUpperCase().slice(0, 4);
}

export function sanitizePlayerName(raw: string): string {
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 18);
}

function buildPolicyDeck(): PolicyType[] {
  const deck: PolicyType[] = [
    ...Array<PolicyType>(6).fill('LIBERAL'),
    ...Array<PolicyType>(11).fill('FASCISTA'),
  ];
  return shuffle(deck);
}

function getPowerForFascistSlot(
  initialPlayerCount: number,
  fascistCount: number
): ExecutivePower | null {
  if (initialPlayerCount <= 6) {
    if (fascistCount === 3) return 'POLICY_PEEK';
    if (fascistCount === 4 || fascistCount === 5) return 'EXECUTION';
    return null;
  }
  if (initialPlayerCount <= 8) {
    if (fascistCount === 2) return 'INVESTIGATE';
    if (fascistCount === 3) return 'SPECIAL_ELECTION';
    if (fascistCount === 4 || fascistCount === 5) return 'EXECUTION';
    return null;
  }
  // 9 or 10 players
  if (fascistCount === 1 || fascistCount === 2) return 'INVESTIGATE';
  if (fascistCount === 3) return 'SPECIAL_ELECTION';
  if (fascistCount === 4 || fascistCount === 5) return 'EXECUTION';
  return null;
}

export class GameManager {
  private rooms = new Map<string, InternalRoom>();
  private saveTimer: NodeJS.Timeout | null = null;
  private voteTimers = new Map<string, NodeJS.Timeout>();
  private policyTimers = new Map<string, NodeJS.Timeout>();
  private onRoomUpdated: (roomCode: string) => void;
  private onRoomClosed: (roomCode: string, reason: string) => void;
  private onKickPlayer: (roomCode: string, playerId: string, reason: string) => void;

  constructor(callbacks: {
    onRoomUpdated: (roomCode: string) => void;
    onRoomClosed: (roomCode: string, reason: string) => void;
    onKickPlayer: (roomCode: string, playerId: string, reason: string) => void;
  }) {
    this.onRoomUpdated = callbacks.onRoomUpdated;
    this.onRoomClosed = callbacks.onRoomClosed;
    this.onKickPlayer = callbacks.onKickPlayer;
    this.loadFromDisk();
  }

  private scheduleSave() {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
    }
    this.saveTimer = setTimeout(() => {
      this.saveNow();
    }, 120);
  }

  public saveNow() {
    try {
      if (!fs.existsSync(CACHE_DIR)) {
        fs.mkdirSync(CACHE_DIR, { recursive: true });
      }
      const now = Date.now();
      const entries: InternalRoom[] = [];
      for (const room of this.rooms.values()) {
        if (now - room.updatedAt < ROOM_TTL_MS) {
          entries.push(room);
        }
      }
      const tmpPath = `${CACHE_FILE}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(entries), 'utf8');
      fs.renameSync(tmpPath, CACHE_FILE);
    } catch (err) {
      console.error('Error guardando caché de partidas:', err);
    }
  }

  private loadFromDisk() {
    try {
      if (!fs.existsSync(CACHE_FILE)) return;
      const raw = fs.readFileSync(CACHE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as InternalRoom[];
      if (!Array.isArray(parsed)) return;
      const now = Date.now();
      for (const room of parsed) {
        if (!room?.roomCode || now - room.updatedAt >= ROOM_TTL_MS) continue;
        // Mark players disconnected until their WebSockets automatically reattach
        room.players = room.players.map((p) => ({ ...p, connected: false }));
        this.rooms.set(room.roomCode, room);
        if (room.phase === 'VOTE_RESULT') {
          this.scheduleVoteResultAdvance(room.roomCode, 4000);
        } else if (room.phase === 'POLICY_ENACTED') {
          this.schedulePolicyEnactedAdvance(room.roomCode, 2500);
        }
      }
    } catch (err) {
      console.error('Error recuperando caché de partidas:', err);
    }
  }

  public createRoom(): { roomCode: string; hostToken: string } {
    this.pruneExpiredRooms();
    const roomCode = generateRoomCode(new Set(this.rooms.keys()));
    const hostToken = randomToken();
    const now = Date.now();
    const room: InternalRoom = {
      roomCode,
      hostToken,
      phase: 'LOBBY',
      initialPlayerCount: 0,
      players: [],
      drawPile: [],
      discardPile: [],
      liberalPolicies: 0,
      fascistPolicies: 0,
      electionTracker: 0,
      vetoUnlocked: false,
      vetoAttemptedThisSession: false,
      reshuffledNotice: false,
      presidentialCandidateIndex: 0,
      returnTurnIndex: null,
      nominatedChancellorId: null,
      currentPresidentId: null,
      currentChancellorId: null,
      lastPresidentId: null,
      lastChancellorId: null,
      legislativeHand: [],
      activePower: null,
      pendingPowerAfterEnact: null,
      executiveStage: null,
      executiveTargetId: null,
      executiveActorId: null,
      investigatedResult: null,
      announcement: 'Escanea el código QR para unirte a la partida',
      subAnnouncement: null,
      lastEnactedPolicy: null,
      lastEnactedSource: null,
      votePassed: null,
      winner: null,
      winReason: null,
      roundNumber: 0,
      awaitingNewGamePrompt: false,
      createdAt: now,
      updatedAt: now,
    };
    this.rooms.set(roomCode, room);
    this.scheduleSave();
    return { roomCode, hostToken };
  }

  private pruneExpiredRooms() {
    const now = Date.now();
    for (const [code, room] of this.rooms.entries()) {
      if (now - room.updatedAt >= ROOM_TTL_MS) {
        this.rooms.delete(code);
      }
    }
  }

  public getRoom(roomCode: string): InternalRoom | undefined {
    return this.rooms.get(roomCode.toUpperCase());
  }

  public verifyHost(roomCode: string, hostToken: string): InternalRoom | null {
    const room = this.getRoom(roomCode);
    if (!room || room.hostToken !== hostToken) return null;
    return room;
  }

  public verifyPlayer(
    roomCode: string,
    playerId: string,
    playerToken: string
  ): { room: InternalRoom; player: InternalPlayer } | null {
    const room = this.getRoom(roomCode);
    if (!room) return null;
    const player = room.players.find((p) => p.id === playerId && p.token === playerToken);
    if (!player) return null;
    return { room, player };
  }

  public joinRoom(
    roomCode: string,
    rawName: string
  ): { ok: true; roomCode: string; playerId: string; playerToken: string } | { ok: false; error: string } {
    const room = this.getRoom(roomCode);
    if (!room) {
      return { ok: false, error: 'La sala no existe o ya fue cerrada.' };
    }
    if (room.phase !== 'LOBBY') {
      return { ok: false, error: 'La partida ya comenzó. No es posible unirse ahora.' };
    }
    if (room.players.length >= 10) {
      return { ok: false, error: 'La sala está llena (máximo 10 jugadores).' };
    }
    const name = sanitizePlayerName(rawName);
    if (name.length < 2) {
      return { ok: false, error: 'Escribe un nombre o alias de al menos 2 caracteres.' };
    }
    const duplicate = room.players.some(
      (p) => p.name.toLocaleLowerCase() === name.toLocaleLowerCase()
    );
    if (duplicate) {
      return { ok: false, error: 'Ya existe un jugador con ese alias en la sala.' };
    }

    const player: InternalPlayer = {
      id: randomToken(10),
      token: randomToken(20),
      name,
      turnOrder: room.players.length,
      alive: true,
      connected: true,
      investigated: false,
      confirmedRoleReveal: false,
      role: null,
      roleCard: null,
      party: null,
      partyCard: null,
      strategicTip: null,
      vote: null,
      promptStayForNewGame: false,
    };

    room.players.push(player);
    room.updatedAt = Date.now();
    this.scheduleSave();
    this.onRoomUpdated(room.roomCode);

    return {
      ok: true,
      roomCode: room.roomCode,
      playerId: player.id,
      playerToken: player.token,
    };
  }

  public setPlayerConnected(roomCode: string, playerId: string, connected: boolean) {
    const room = this.getRoom(roomCode);
    if (!room) return;
    const player = room.players.find((p) => p.id === playerId);
    if (!player || player.connected === connected) return;
    player.connected = connected;
    room.updatedAt = Date.now();
    this.scheduleSave();
    this.onRoomUpdated(room.roomCode);
  }

  public kickPlayer(roomCode: string, hostToken: string, playerId: string): boolean {
    const room = this.verifyHost(roomCode, hostToken);
    if (!room || room.phase !== 'LOBBY') return false;
    const idx = room.players.findIndex((p) => p.id === playerId);
    if (idx === -1) return false;
    room.players.splice(idx, 1);
    room.players.forEach((p, i) => {
      p.turnOrder = i;
    });
    room.updatedAt = Date.now();
    this.scheduleSave();
    this.onKickPlayer(room.roomCode, playerId, 'Fuiste retirado de la sala por el anfitrión.');
    this.onRoomUpdated(room.roomCode);
    return true;
  }

  public startGame(roomCode: string, hostToken: string): { ok: true } | { ok: false; error: string } {
    const room = this.verifyHost(roomCode, hostToken);
    if (!room) return { ok: false, error: 'Sesión de anfitrión inválida.' };
    if (room.phase !== 'LOBBY') return { ok: false, error: 'La partida ya está en curso.' };
    const count = room.players.length;
    if (count < 5 || count > 10) {
      return { ok: false, error: 'Se necesitan entre 5 y 10 jugadores para iniciar.' };
    }

    this.initializeMatch(room);
    this.scheduleSave();
    this.onRoomUpdated(room.roomCode);
    return { ok: true };
  }

  public rematch(roomCode: string, hostToken: string): boolean {
    const room = this.verifyHost(roomCode, hostToken);
    if (!room || room.phase !== 'GAME_OVER') return false;
    if (room.players.length < 5 || room.players.length > 10) return false;
    this.initializeMatch(room);
    this.scheduleSave();
    this.onRoomUpdated(room.roomCode);
    return true;
  }

  public newGameLobby(roomCode: string, hostToken: string): boolean {
    const room = this.verifyHost(roomCode, hostToken);
    if (!room || room.phase !== 'GAME_OVER') return false;

    this.clearVoteTimer(room.roomCode);
    room.phase = 'LOBBY';
    room.initialPlayerCount = 0;
    room.drawPile = [];
    room.discardPile = [];
    room.liberalPolicies = 0;
    room.fascistPolicies = 0;
    room.electionTracker = 0;
    room.vetoUnlocked = false;
    room.vetoAttemptedThisSession = false;
    room.reshuffledNotice = false;
    room.presidentialCandidateIndex = 0;
    room.returnTurnIndex = null;
    room.nominatedChancellorId = null;
    room.currentPresidentId = null;
    room.currentChancellorId = null;
    room.lastPresidentId = null;
    room.lastChancellorId = null;
    room.legislativeHand = [];
    room.activePower = null;
    room.pendingPowerAfterEnact = null;
    room.executiveStage = null;
    room.executiveTargetId = null;
    room.executiveActorId = null;
    room.investigatedResult = null;
    room.lastEnactedPolicy = null;
    room.lastEnactedSource = null;
    room.votePassed = null;
    room.winner = null;
    room.winReason = null;
    room.roundNumber = 0;
    room.awaitingNewGamePrompt = true;
    room.announcement = 'Nueva sala lista — Escanea el QR para unirte';
    room.subAnnouncement = null;

    room.players.forEach((p, idx) => {
      p.turnOrder = idx;
      p.alive = true;
      p.investigated = false;
      p.confirmedRoleReveal = false;
      p.role = null;
      p.roleCard = null;
      p.party = null;
      p.partyCard = null;
      p.strategicTip = null;
      p.vote = null;
      p.promptStayForNewGame = true;
    });

    room.updatedAt = Date.now();
    this.scheduleSave();
    this.onRoomUpdated(room.roomCode);
    return true;
  }

  public closeRoom(roomCode: string, hostToken: string): boolean {
    const room = this.verifyHost(roomCode, hostToken);
    if (!room) return false;
    this.clearVoteTimer(room.roomCode);
    this.rooms.delete(room.roomCode);
    this.scheduleSave();
    this.onRoomClosed(room.roomCode, 'El anfitrión cerró la sala.');
    return true;
  }

  public handleNewGameResponse(roomCode: string, playerId: string, playerToken: string, stay: boolean) {
    const verified = this.verifyPlayer(roomCode, playerId, playerToken);
    if (!verified) return;
    const { room, player } = verified;
    if (room.phase !== 'LOBBY') return;

    if (stay) {
      player.promptStayForNewGame = false;
    } else {
      room.players = room.players.filter((p) => p.id !== player.id);
      room.players.forEach((p, idx) => {
        p.turnOrder = idx;
      });
      this.onKickPlayer(room.roomCode, player.id, 'Saliste de la sala.');
    }
    room.awaitingNewGamePrompt = room.players.some((p) => p.promptStayForNewGame);
    room.updatedAt = Date.now();
    this.scheduleSave();
    this.onRoomUpdated(room.roomCode);
  }

  private initializeMatch(room: InternalRoom) {
    this.clearVoteTimer(room.roomCode);
    const count = room.players.length;
    const dist = ROLE_DISTRIBUTIONS[count];

    // 1. Randomize turn order
    const shuffledPlayers = shuffle(room.players);
    shuffledPlayers.forEach((p, idx) => {
      p.turnOrder = idx;
      p.alive = true;
      p.investigated = false;
      p.confirmedRoleReveal = false;
      p.vote = null;
      p.promptStayForNewGame = false;
    });
    room.players = shuffledPlayers;

    // 2. Build role pool & card images
    const roles: Role[] = [
      ...Array<Role>(dist.liberals).fill('LIBERAL'),
      ...Array<Role>(dist.fascists).fill('FASCISTA'),
      'HITLER',
    ];
    const shuffledRoles = shuffle(roles);
    const liberalCards = shuffle([...ASSETS.cards.liberals]);
    const fascistCards = shuffle([...ASSETS.cards.fascists]);
    const tips = shuffle([...STRATEGIC_TIPS]);
    let libIdx = 0;
    let fasIdx = 0;

    room.players.forEach((player, idx) => {
      const role = shuffledRoles[idx];
      player.role = role;
      if (role === 'LIBERAL') {
        player.party = 'LIBERAL';
        player.roleCard = liberalCards[libIdx++ % liberalCards.length];
        player.partyCard = ASSETS.cards.partyLiberal;
      } else if (role === 'FASCISTA') {
        player.party = 'FASCISTA';
        player.roleCard = fascistCards[fasIdx++ % fascistCards.length];
        player.partyCard = ASSETS.cards.partyFascist;
      } else {
        player.party = 'FASCISTA';
        player.roleCard = ASSETS.cards.hitler;
        player.partyCard = ASSETS.cards.partyFascist;
      }
      if (role === 'HITLER' && count >= 7) {
        player.strategicTip =
          'No conoces a tus compañeros fascistas, pero ellos sí saben quién eres. Juega como un liberal más para ganarte la confianza del grupo.';
      } else {
        player.strategicTip = tips[idx % tips.length];
      }
    });

    // 3. Initialize deck & board state
    room.phase = 'ROLE_REVEAL';
    room.initialPlayerCount = count;
    room.drawPile = buildPolicyDeck();
    room.discardPile = [];
    room.liberalPolicies = 0;
    room.fascistPolicies = 0;
    room.electionTracker = 0;
    room.vetoUnlocked = false;
    room.vetoAttemptedThisSession = false;
    room.reshuffledNotice = false;
    room.presidentialCandidateIndex = 0;
    room.returnTurnIndex = null;
    room.nominatedChancellorId = null;
    room.currentPresidentId = null;
    room.currentChancellorId = null;
    room.lastPresidentId = null;
    room.lastChancellorId = null;
    room.legislativeHand = [];
    room.activePower = null;
    room.pendingPowerAfterEnact = null;
    room.executiveStage = null;
    room.executiveTargetId = null;
    room.executiveActorId = null;
    room.investigatedResult = null;
    room.lastEnactedPolicy = null;
    room.lastEnactedSource = null;
    room.votePassed = null;
    room.winner = null;
    room.winReason = null;
    room.roundNumber = 1;
    room.awaitingNewGamePrompt = false;
    room.announcement = 'Revisen sus teléfonos en secreto';
    room.subAnnouncement = 'Mantén presionada tu carta para ver tu rol secreto y confirma cuando estés listo.';
    room.updatedAt = Date.now();
  }

  public confirmRoleReveal(roomCode: string, playerId: string, playerToken: string) {
    const verified = this.verifyPlayer(roomCode, playerId, playerToken);
    if (!verified) return;
    const { room, player } = verified;
    if (room.phase !== 'ROLE_REVEAL') return;
    if (player.confirmedRoleReveal) return;

    player.confirmedRoleReveal = true;
    if (room.players.every((p) => p.confirmedRoleReveal)) {
      room.phase = 'ELECTION_NOMINATION';
      const candidate = room.players[room.presidentialCandidateIndex];
      room.announcement = `${candidate.name} es el Candidato a Presidente`;
      room.subAnnouncement = 'Debe nominar a un Canciller elegible desde su teléfono.';
    }
    room.updatedAt = Date.now();
    this.scheduleSave();
    this.onRoomUpdated(room.roomCode);
  }

  private getEligibleChancellorIds(room: InternalRoom): string[] {
    const candidate = room.players[room.presidentialCandidateIndex];
    if (!candidate) return [];
    const alivePlayers = room.players.filter((p) => p.alive);
    const aliveCount = alivePlayers.length;

    return alivePlayers
      .filter((p) => {
        if (p.id === candidate.id) return false;
        if (p.id === room.lastChancellorId) return false;
        if (aliveCount > 5 && p.id === room.lastPresidentId) return false;
        return true;
      })
      .map((p) => p.id);
  }

  public nominateChancellor(
    roomCode: string,
    playerId: string,
    playerToken: string,
    chancellorId: string
  ) {
    const verified = this.verifyPlayer(roomCode, playerId, playerToken);
    if (!verified) return;
    const { room, player } = verified;
    if (room.phase !== 'ELECTION_NOMINATION') return;

    const candidate = room.players[room.presidentialCandidateIndex];
    if (!candidate || candidate.id !== player.id) return;

    const eligibleIds = this.getEligibleChancellorIds(room);
    if (!eligibleIds.includes(chancellorId)) return;

    const nominee = room.players.find((p) => p.id === chancellorId);
    if (!nominee) return;

    room.reshuffledNotice = false;
    room.lastEnactedPolicy = null;
    room.lastEnactedSource = null;
    room.nominatedChancellorId = chancellorId;
    room.votePassed = null;
    room.players.forEach((p) => {
      p.vote = null;
    });
    room.phase = 'ELECTION_VOTING';
    room.announcement = 'Votación de Gobierno';
    room.subAnnouncement = `${candidate.name} (Presidente) y ${nominee.name} (Canciller) — Debatan y emitan su voto en secreto.`;
    room.updatedAt = Date.now();
    this.scheduleSave();
    this.onRoomUpdated(room.roomCode);
  }

  public castVote(
    roomCode: string,
    playerId: string,
    playerToken: string,
    vote: VoteChoice
  ) {
    if (vote !== 'JA' && vote !== 'NEIN') return;
    const verified = this.verifyPlayer(roomCode, playerId, playerToken);
    if (!verified) return;
    const { room, player } = verified;
    if (room.phase !== 'ELECTION_VOTING') return;
    if (!player.alive) return;

    player.vote = vote;
    const alivePlayers = room.players.filter((p) => p.alive);
    const allVoted = alivePlayers.every((p) => p.vote !== null);

    if (allVoted) {
      const jaCount = alivePlayers.filter((p) => p.vote === 'JA').length;
      const neinCount = alivePlayers.length - jaCount;
      const passed = jaCount > neinCount;
      room.votePassed = passed;
      room.phase = 'VOTE_RESULT';
      room.announcement = passed ? '¡Gobierno Aprobado!' : 'Gobierno Rechazado';
      room.subAnnouncement = `${jaCount} Ja! · ${neinCount} Nein`;
      this.scheduleVoteResultAdvance(room.roomCode, 10000);
    }

    room.updatedAt = Date.now();
    this.scheduleSave();
    this.onRoomUpdated(room.roomCode);
  }

  private clearVoteTimer(roomCode: string) {
    const existing = this.voteTimers.get(roomCode);
    if (existing) {
      clearTimeout(existing);
      this.voteTimers.delete(roomCode);
    }
    const existingPolicy = this.policyTimers.get(roomCode);
    if (existingPolicy) {
      clearTimeout(existingPolicy);
      this.policyTimers.delete(roomCode);
    }
  }

  private scheduleVoteResultAdvance(roomCode: string, delayMs: number) {
    this.clearVoteTimer(roomCode);
    const timer = setTimeout(() => {
      this.voteTimers.delete(roomCode);
      this.finalizeVoteResult(roomCode);
    }, delayMs);
    this.voteTimers.set(roomCode, timer);
  }

  private schedulePolicyEnactedAdvance(roomCode: string, delayMs: number) {
    const existingPolicy = this.policyTimers.get(roomCode);
    if (existingPolicy) {
      clearTimeout(existingPolicy);
      this.policyTimers.delete(roomCode);
    }
    const timer = setTimeout(() => {
      this.policyTimers.delete(roomCode);
      this.finalizePolicyEnacted(roomCode);
    }, delayMs);
    this.policyTimers.set(roomCode, timer);
  }

  private finalizePolicyEnacted(roomCode: string) {
    const room = this.getRoom(roomCode);
    if (!room || room.phase !== 'POLICY_ENACTED') return;

    const pendingPower = room.pendingPowerAfterEnact;
    room.pendingPowerAfterEnact = null;

    if (pendingPower) {
      this.startExecutivePower(room, pendingPower);
      room.updatedAt = Date.now();
      this.scheduleSave();
      this.onRoomUpdated(room.roomCode);
      return;
    }

    const reason =
      room.lastEnactedSource === 'CHAOS'
        ? 'Promulgación forzosa por caos electoral · Ya pueden hablar y debatir'
        : `Ley ${room.lastEnactedPolicy === 'LIBERAL' ? 'Liberal' : 'Fascista'} promulgada · Ya pueden hablar y debatir`;
    this.finishRoundToNextNomination(room, reason);
  }

  private finalizeVoteResult(roomCode: string) {
    const room = this.getRoom(roomCode);
    if (!room || room.phase !== 'VOTE_RESULT') return;

    const candidate = room.players[room.presidentialCandidateIndex];
    const nominee = room.players.find((p) => p.id === room.nominatedChancellorId);

    if (room.votePassed && candidate && nominee) {
      // Check Hitler Chancellor win condition
      if (room.fascistPolicies >= 3 && nominee.role === 'HITLER') {
        room.phase = 'GAME_OVER';
        room.winner = 'FASCISTA';
        room.winReason = 'HITLER_CHANCELLOR';
        room.currentPresidentId = candidate.id;
        room.currentChancellorId = nominee.id;
        room.announcement = '¡Hitler ha sido elegido Canciller!';
        room.subAnnouncement = 'Con 3 o más leyes fascistas promulgadas, el Partido Fascista gana la partida.';
        room.updatedAt = Date.now();
        this.scheduleSave();
        this.onRoomUpdated(room.roomCode);
        return;
      }

      // Start Legislative Session
      room.currentPresidentId = candidate.id;
      room.currentChancellorId = nominee.id;
      room.vetoAttemptedThisSession = false;

      this.ensureDrawPileHasThree(room);
      room.legislativeHand = room.drawPile.splice(0, 3);
      room.phase = 'LEGISLATIVE_PRESIDENT';
      room.announcement = 'FAVOR DE GUARDAR SILENCIO';
      room.subAnnouncement = 'Gobierno en Sesión Legislativa. El Presidente descarta 1 de las 3 políticas.';
    } else {
      // Rejected election
      room.electionTracker += 1;
      room.nominatedChancellorId = null;

      if (room.electionTracker >= 3) {
        // Chaos enactment!
        this.triggerChaosPolicy(room);
      } else {
        this.advanceTurn(room);
        room.phase = 'ELECTION_NOMINATION';
        const nextCand = room.players[room.presidentialCandidateIndex];
        room.roundNumber += 1;
        room.announcement = `${nextCand.name} es el nuevo Candidato a Presidente`;
        room.subAnnouncement = 'El Marcador de Elecciones avanzó. Nomina un Canciller.';
      }
    }

    room.updatedAt = Date.now();
    this.scheduleSave();
    this.onRoomUpdated(room.roomCode);
  }

  private triggerChaosPolicy(room: InternalRoom) {
    if (room.drawPile.length === 0) {
      this.reshuffleDiscard(room);
    }
    const topPolicy = room.drawPile.shift()!;
    room.electionTracker = 0;
    // Official rule: Chaos resets term limits so everyone is eligible
    room.lastPresidentId = null;
    room.lastChancellorId = null;
    room.currentPresidentId = null;
    room.currentChancellorId = null;
    room.nominatedChancellorId = null;
    room.lastEnactedPolicy = topPolicy;
    room.lastEnactedSource = 'CHAOS';

    if (topPolicy === 'LIBERAL') {
      room.liberalPolicies += 1;
    } else {
      room.fascistPolicies += 1;
      if (room.fascistPolicies >= 5) {
        room.vetoUnlocked = true;
      }
    }

    if (this.checkPolicyWin(room)) {
      return;
    }

    this.ensureDrawPileHasThree(room);
    room.phase = 'POLICY_ENACTED';
    room.pendingPowerAfterEnact = null;
    room.announcement =
      topPolicy === 'LIBERAL'
        ? '¡CAOS ELECTORAL: LEY LIBERAL PROMULGADA!'
        : '¡CAOS ELECTORAL: LEY FASCISTA PROMULGADA!';
    room.subAnnouncement =
      'Se ignoran poderes presidenciales y todos vuelven a ser elegibles.';
    this.schedulePolicyEnactedAdvance(room.roomCode, 4800);
  }

  private ensureDrawPileHasThree(room: InternalRoom) {
    if (room.drawPile.length < 3 && room.discardPile.length > 0) {
      this.reshuffleDiscard(room);
    }
  }

  private reshuffleDiscard(room: InternalRoom) {
    room.drawPile = shuffle([...room.drawPile, ...room.discardPile]);
    room.discardPile = [];
    room.reshuffledNotice = true;
  }

  private checkPolicyWin(room: InternalRoom): boolean {
    if (room.liberalPolicies >= 5) {
      room.phase = 'GAME_OVER';
      room.winner = 'LIBERAL';
      room.winReason = 'LIBERAL_POLICIES';
      room.announcement = '¡Victoria del Partido Liberal!';
      room.subAnnouncement = 'Se han promulgado 5 Leyes Liberales.';
      return true;
    }
    if (room.fascistPolicies >= 6) {
      room.phase = 'GAME_OVER';
      room.winner = 'FASCISTA';
      room.winReason = 'FASCIST_POLICIES';
      room.announcement = '¡Victoria del Partido Fascista!';
      room.subAnnouncement = 'Se han promulgado 6 Leyes Fascistas.';
      return true;
    }
    return false;
  }

  private nextAliveIndex(room: InternalRoom, fromIndex: number): number {
    const total = room.players.length;
    for (let offset = 1; offset <= total; offset++) {
      const idx = (fromIndex + offset) % total;
      if (room.players[idx]?.alive) {
        return idx;
      }
    }
    return fromIndex;
  }

  private advanceTurn(room: InternalRoom) {
    if (room.returnTurnIndex !== null) {
      const target = room.players[room.returnTurnIndex];
      room.presidentialCandidateIndex =
        target && target.alive
          ? room.returnTurnIndex
          : this.nextAliveIndex(room, room.returnTurnIndex);
      room.returnTurnIndex = null;
    } else {
      room.presidentialCandidateIndex = this.nextAliveIndex(
        room,
        room.presidentialCandidateIndex
      );
    }
  }

  public presidentDiscardPolicy(
    roomCode: string,
    playerId: string,
    playerToken: string,
    discardIndex: number
  ) {
    const verified = this.verifyPlayer(roomCode, playerId, playerToken);
    if (!verified) return;
    const { room, player } = verified;
    if (room.phase !== 'LEGISLATIVE_PRESIDENT') return;
    if (room.currentPresidentId !== player.id) return;
    if (!Number.isInteger(discardIndex) || discardIndex < 0 || discardIndex >= room.legislativeHand.length) {
      return;
    }

    const [discarded] = room.legislativeHand.splice(discardIndex, 1);
    room.discardPile.push(discarded);
    room.phase = 'LEGISLATIVE_CHANCELLOR';
    room.subAnnouncement = 'Gobierno en Sesión Legislativa. El Canciller elige qué ley promulgar.';
    room.updatedAt = Date.now();
    this.scheduleSave();
    this.onRoomUpdated(room.roomCode);
  }

  public chancellorEnactPolicy(
    roomCode: string,
    playerId: string,
    playerToken: string,
    enactIndex: number
  ) {
    const verified = this.verifyPlayer(roomCode, playerId, playerToken);
    if (!verified) return;
    const { room, player } = verified;
    if (room.phase !== 'LEGISLATIVE_CHANCELLOR') return;
    if (room.currentChancellorId !== player.id) return;
    if (!Number.isInteger(enactIndex) || enactIndex < 0 || enactIndex >= room.legislativeHand.length) {
      return;
    }

    const enacted = room.legislativeHand[enactIndex];
    const discarded = room.legislativeHand[enactIndex === 0 ? 1 : 0];
    if (discarded) {
      room.discardPile.push(discarded);
    }
    room.legislativeHand = [];
    room.electionTracker = 0;
    room.lastPresidentId = room.currentPresidentId;
    room.lastChancellorId = room.currentChancellorId;
    room.lastEnactedPolicy = enacted;
    room.lastEnactedSource = 'GOVERNMENT';

    if (enacted === 'LIBERAL') {
      room.liberalPolicies += 1;
    } else {
      room.fascistPolicies += 1;
      if (room.fascistPolicies >= 5) {
        room.vetoUnlocked = true;
      }
    }

    if (this.checkPolicyWin(room)) {
      room.updatedAt = Date.now();
      this.scheduleSave();
      this.onRoomUpdated(room.roomCode);
      return;
    }

    this.ensureDrawPileHasThree(room);

    const power =
      enacted === 'FASCISTA'
        ? getPowerForFascistSlot(room.initialPlayerCount, room.fascistPolicies)
        : null;

    room.phase = 'POLICY_ENACTED';
    room.pendingPowerAfterEnact = power;
    room.announcement =
      enacted === 'LIBERAL' ? '¡LEY LIBERAL PROMULGADA!' : '¡LEY FASCISTA PROMULGADA!';
    room.subAnnouncement = power
      ? 'Se activa un Poder Ejecutivo Presidencial...'
      : 'Preparando la siguiente candidatura presidencial...';
    room.updatedAt = Date.now();
    this.scheduleSave();
    this.onRoomUpdated(room.roomCode);
    this.schedulePolicyEnactedAdvance(room.roomCode, 4800);
  }

  public chancellorProposeVeto(roomCode: string, playerId: string, playerToken: string) {
    const verified = this.verifyPlayer(roomCode, playerId, playerToken);
    if (!verified) return;
    const { room, player } = verified;
    if (room.phase !== 'LEGISLATIVE_CHANCELLOR') return;
    if (room.currentChancellorId !== player.id) return;
    if (!room.vetoUnlocked || room.vetoAttemptedThisSession) return;

    room.phase = 'VETO_CONFIRMATION';
    const pres = room.players.find((p) => p.id === room.currentPresidentId);
    room.announcement = 'Moción de VETO';
    room.subAnnouncement = `El Canciller propone vetar ambas leyes. ${pres?.name ?? 'El Presidente'} debe aprobar o rechazar el veto.`;
    room.updatedAt = Date.now();
    this.scheduleSave();
    this.onRoomUpdated(room.roomCode);
  }

  public presidentDecideVeto(
    roomCode: string,
    playerId: string,
    playerToken: string,
    accept: boolean
  ) {
    const verified = this.verifyPlayer(roomCode, playerId, playerToken);
    if (!verified) return;
    const { room, player } = verified;
    if (room.phase !== 'VETO_CONFIRMATION') return;
    if (room.currentPresidentId !== player.id) return;

    if (!accept) {
      room.vetoAttemptedThisSession = true;
      room.phase = 'LEGISLATIVE_CHANCELLOR';
      room.announcement = 'FAVOR DE GUARDAR SILENCIO';
      room.subAnnouncement = 'El Presidente rechazó el Veto. El Canciller debe promulgar una de las 2 políticas.';
      room.updatedAt = Date.now();
      this.scheduleSave();
      this.onRoomUpdated(room.roomCode);
      return;
    }

    // Veto accepted! Discard both policies, advance election tracker, update term limits
    room.discardPile.push(...room.legislativeHand);
    room.legislativeHand = [];
    room.lastPresidentId = room.currentPresidentId;
    room.lastChancellorId = room.currentChancellorId;
    room.electionTracker += 1;

    if (room.electionTracker >= 3) {
      this.triggerChaosPolicy(room);
    } else {
      this.ensureDrawPileHasThree(room);
      this.finishRoundToNextNomination(
        room,
        'Veto Aprobado — Ambas políticas descartadas (Marcador +1) · Ya pueden hablar'
      );
      return;
    }

    room.updatedAt = Date.now();
    this.scheduleSave();
    this.onRoomUpdated(room.roomCode);
  }

  private startExecutivePower(room: InternalRoom, power: ExecutivePower) {
    const pres = room.players.find((p) => p.id === room.currentPresidentId);
    room.phase = 'EXECUTIVE_ACTION';
    room.activePower = power;
    room.executiveActorId = room.currentPresidentId;
    room.executiveTargetId = null;
    room.investigatedResult = null;

    if (power === 'POLICY_PEEK') {
      room.executiveStage = 'SHOW_RESULT';
      room.announcement = 'Poder Ejecutivo: Ojeada de Políticas';
      room.subAnnouncement = `${pres?.name ?? 'El Presidente'} observa en secreto las próximas 3 cartas del mazo.`;
    } else if (power === 'INVESTIGATE') {
      // Edge case: if all alive other players were somehow already investigated, skip safely
      const targets = this.getEligibleExecutiveTargets(room, power);
      if (targets.length === 0) {
        this.finishRoundToNextNomination(room, 'No hay jugadores elegibles para investigar');
        return;
      }
      room.executiveStage = 'SELECT_TARGET';
      room.announcement = 'Poder Ejecutivo: Investigación de Lealtad';
      room.subAnnouncement = `${pres?.name ?? 'El Presidente'} debe elegir a un jugador para investigar su afiliación partidaria.`;
    } else if (power === 'SPECIAL_ELECTION') {
      room.executiveStage = 'SELECT_TARGET';
      room.announcement = 'Poder Ejecutivo: Elecciones Extraordinarias';
      room.subAnnouncement = `${pres?.name ?? 'El Presidente'} elige a cualquier jugador vivo para ser el próximo candidato presidencial.`;
    } else {
      room.executiveStage = 'SELECT_TARGET';
      room.announcement = 'Poder Ejecutivo: Ejecución';
      room.subAnnouncement = `${pres?.name ?? 'El Presidente'} debe elegir a un jugador para ejecutarlo formalmente.`;
    }
  }

  private getEligibleExecutiveTargets(room: InternalRoom, power: ExecutivePower): string[] {
    return room.players
      .filter((p) => {
        if (!p.alive) return false;
        if (p.id === room.executiveActorId) return false;
        if (power === 'INVESTIGATE' && p.investigated) return false;
        return true;
      })
      .map((p) => p.id);
  }

  public selectExecutiveTarget(
    roomCode: string,
    playerId: string,
    playerToken: string,
    targetId: string
  ) {
    const verified = this.verifyPlayer(roomCode, playerId, playerToken);
    if (!verified) return;
    const { room, player } = verified;
    if (room.phase !== 'EXECUTIVE_ACTION' || room.executiveStage !== 'SELECT_TARGET') return;
    if (room.executiveActorId !== player.id || !room.activePower) return;

    const eligible = this.getEligibleExecutiveTargets(room, room.activePower);
    if (!eligible.includes(targetId)) return;

    const target = room.players.find((p) => p.id === targetId);
    if (!target) return;

    room.executiveTargetId = target.id;

    if (room.activePower === 'INVESTIGATE') {
      target.investigated = true;
      room.executiveStage = 'SHOW_RESULT';
      room.investigatedResult = {
        targetId: target.id,
        targetName: target.name,
        party: target.party!,
        partyCard: target.partyCard!,
      };
      room.announcement = `${target.name} bajo investigación formal`;
      room.subAnnouncement = `${player.name} revisa en secreto la tarjeta de afiliación partidaria de ${target.name}.`;
    } else if (room.activePower === 'SPECIAL_ELECTION') {
      // Save normal return turn before changing presidentialCandidateIndex
      if (room.returnTurnIndex === null) {
        room.returnTurnIndex = this.nextAliveIndex(room, room.presidentialCandidateIndex);
      }
      const chosenIdx = room.players.findIndex((p) => p.id === target.id);
      room.presidentialCandidateIndex = chosenIdx;
      room.activePower = null;
      room.executiveStage = null;
      room.executiveTargetId = null;
      room.executiveActorId = null;
      room.currentPresidentId = null;
      room.currentChancellorId = null;
      room.nominatedChancellorId = null;
      room.phase = 'ELECTION_NOMINATION';
      room.roundNumber += 1;
      room.announcement = `Elección Extraordinaria: ${target.name} es Candidato a Presidente`;
      room.subAnnouncement = 'Después de esta elección, el turno regresará al orden original.';
    } else if (room.activePower === 'EXECUTION') {
      target.alive = false;
      room.announcement = `${player.name} ejecutó formalmente a ${target.name}. Vielen dank, guten tag.`;
      if (target.role === 'HITLER') {
        room.phase = 'GAME_OVER';
        room.winner = 'LIBERAL';
        room.winReason = 'HITLER_ASSASSINATED';
        room.subAnnouncement = `¡${target.name} era HITLER! Victoria inmediata del Partido Liberal.`;
      } else {
        room.executiveStage = 'SHOW_RESULT';
        room.subAnnouncement = 'Recuerden: los muertos no hablan. Su rol permanece en secreto.';
      }
    }

    room.updatedAt = Date.now();
    this.scheduleSave();
    this.onRoomUpdated(room.roomCode);
  }

  public finishExecutiveAction(roomCode: string, playerId: string, playerToken: string) {
    const verified = this.verifyPlayer(roomCode, playerId, playerToken);
    if (!verified) return;
    const { room, player } = verified;
    if (room.phase !== 'EXECUTIVE_ACTION' || room.executiveStage !== 'SHOW_RESULT') return;
    if (room.executiveActorId !== player.id) return;

    const powerTitle =
      room.activePower === 'POLICY_PEEK'
        ? 'Ojeada completada'
        : room.activePower === 'INVESTIGATE'
          ? 'Investigación completada'
          : 'Ejecución completada';

    this.finishRoundToNextNomination(room, powerTitle);
  }

  private finishRoundToNextNomination(room: InternalRoom, notice: string) {
    room.activePower = null;
    room.executiveStage = null;
    room.executiveTargetId = null;
    room.executiveActorId = null;
    room.investigatedResult = null;
    room.currentPresidentId = null;
    room.currentChancellorId = null;
    room.nominatedChancellorId = null;

    this.advanceTurn(room);
    room.phase = 'ELECTION_NOMINATION';
    room.roundNumber += 1;
    const nextCand = room.players[room.presidentialCandidateIndex];
    room.announcement = `${nextCand.name} es el Candidato a Presidente`;
    room.subAnnouncement = `${notice} · Nomina a un Canciller elegible.`;
    room.updatedAt = Date.now();
    this.scheduleSave();
    this.onRoomUpdated(room.roomCode);
  }

  public buildPublicState(room: InternalRoom): RoomPublicState {
    const revealAll = room.phase === 'GAME_OVER';
    const revealVotes = room.phase === 'VOTE_RESULT';
    const candidate = room.players[room.presidentialCandidateIndex];

    const players: PublicPlayer[] = room.players.map((p) => ({
      id: p.id,
      name: p.name,
      turnOrder: p.turnOrder,
      alive: p.alive,
      connected: p.connected,
      investigated: p.investigated,
      confirmedRoleReveal: p.confirmedRoleReveal,
      hasVoted: p.vote !== null,
      revealedVote: revealVotes && p.vote ? p.vote : undefined,
      isPresidentialCandidate:
        room.phase !== 'LOBBY' && room.phase !== 'ROLE_REVEAL' && candidate?.id === p.id,
      isNominatedChancellor: room.nominatedChancellorId === p.id,
      isCurrentPresident: room.currentPresidentId === p.id,
      isCurrentChancellor: room.currentChancellorId === p.id,
      isLastPresident: room.lastPresidentId === p.id,
      isLastChancellor: room.lastChancellorId === p.id,
      promptStayForNewGame: p.promptStayForNewGame,
      revealedRole: revealAll && p.role ? p.role : undefined,
      revealedRoleCard: revealAll && p.roleCard ? p.roleCard : undefined,
      revealedParty: revealAll && p.party ? p.party : undefined,
    }));

    return {
      roomCode: room.roomCode,
      phase: room.phase,
      initialPlayerCount: room.initialPlayerCount || room.players.length,
      players,
      liberalPolicies: room.liberalPolicies,
      fascistPolicies: room.fascistPolicies,
      electionTracker: room.electionTracker,
      drawPileCount: room.drawPile.length,
      discardPileCount: room.discardPile.length,
      vetoUnlocked: room.vetoUnlocked,
      vetoAttemptedThisSession: room.vetoAttemptedThisSession,
      reshuffledNotice: room.reshuffledNotice,
      lastEnactedPolicy: room.lastEnactedPolicy,
      lastEnactedSource: room.lastEnactedSource,
      activePower: room.activePower,
      executiveStage: room.executiveStage,
      executiveTargetId: room.executiveTargetId,
      executiveActorId: room.executiveActorId,
      announcement: room.announcement,
      subAnnouncement: room.subAnnouncement,
      votePassed: room.votePassed,
      winner: room.winner,
      winReason: room.winReason,
      roundNumber: room.roundNumber,
      awaitingNewGamePrompt: room.awaitingNewGamePrompt,
      updatedAt: room.updatedAt,
    };
  }

  public buildPrivateState(room: InternalRoom, player: InternalPlayer): PlayerPrivateState {
    const knownAllies: PlayerAllyInfo[] = [];
    if (player.role && room.phase !== 'LOBBY') {
      const count = room.initialPlayerCount;
      if (player.role === 'FASCISTA') {
        for (const other of room.players) {
          if (other.id !== player.id && (other.role === 'FASCISTA' || other.role === 'HITLER')) {
            knownAllies.push({ id: other.id, name: other.name, role: other.role });
          }
        }
      } else if (player.role === 'HITLER' && count <= 6) {
        for (const other of room.players) {
          if (other.id !== player.id && other.role === 'FASCISTA') {
            knownAllies.push({ id: other.id, name: other.name, role: other.role });
          }
        }
      }
    }

    const candidate = room.players[room.presidentialCandidateIndex];
    const eligibleChancellorIds =
      room.phase === 'ELECTION_NOMINATION' && candidate?.id === player.id
        ? this.getEligibleChancellorIds(room)
        : [];

    const eligibleExecutiveTargetIds =
      room.phase === 'EXECUTIVE_ACTION' &&
      room.executiveStage === 'SELECT_TARGET' &&
      room.executiveActorId === player.id &&
      room.activePower
        ? this.getEligibleExecutiveTargets(room, room.activePower)
        : [];

    const isLegislativePres =
      room.phase === 'LEGISLATIVE_PRESIDENT' && room.currentPresidentId === player.id;
    const isLegislativeChan =
      room.phase === 'LEGISLATIVE_CHANCELLOR' && room.currentChancellorId === player.id;

    const legislativeHand = isLegislativePres || isLegislativeChan ? [...room.legislativeHand] : [];

    const peekPolicies =
      room.phase === 'EXECUTIVE_ACTION' &&
      room.activePower === 'POLICY_PEEK' &&
      room.executiveActorId === player.id
        ? room.drawPile.slice(0, 3)
        : [];

    const investigatedResult =
      room.phase === 'EXECUTIVE_ACTION' &&
      room.activePower === 'INVESTIGATE' &&
      room.executiveStage === 'SHOW_RESULT' &&
      room.executiveActorId === player.id
        ? room.investigatedResult
        : null;

    return {
      playerId: player.id,
      name: player.name,
      alive: player.alive,
      role: player.role,
      roleCard: player.roleCard,
      party: player.party,
      partyCard: player.partyCard,
      knownAllies,
      strategicTip: player.strategicTip,
      confirmedRoleReveal: player.confirmedRoleReveal,
      myVote: player.vote,
      eligibleChancellorIds,
      eligibleExecutiveTargetIds,
      legislativeHand,
      peekPolicies,
      investigatedResult,
      promptStayForNewGame: player.promptStayForNewGame,
    };
  }
}
