export type Party = 'LIBERAL' | 'FASCISTA';
export type Role = 'LIBERAL' | 'FASCISTA' | 'HITLER';
export type PolicyType = 'LIBERAL' | 'FASCISTA';
export type VoteChoice = 'JA' | 'NEIN';

export type ExecutivePower =
  | 'POLICY_PEEK'
  | 'INVESTIGATE'
  | 'SPECIAL_ELECTION'
  | 'EXECUTION';

export type GamePhase =
  | 'LOBBY'
  | 'ROLE_REVEAL'
  | 'ELECTION_NOMINATION'
  | 'ELECTION_VOTING'
  | 'VOTE_RESULT'
  | 'LEGISLATIVE_PRESIDENT'
  | 'LEGISLATIVE_CHANCELLOR'
  | 'VETO_CONFIRMATION'
  | 'POLICY_ENACTED'
  | 'EXECUTIVE_ACTION'
  | 'GAME_OVER';

export type WinReason =
  | 'LIBERAL_POLICIES'
  | 'HITLER_ASSASSINATED'
  | 'FASCIST_POLICIES'
  | 'HITLER_CHANCELLOR';

export interface PublicPlayer {
  id: string;
  name: string;
  turnOrder: number;
  alive: boolean;
  connected: boolean;
  investigated: boolean;
  confirmedRoleReveal: boolean;
  hasVoted: boolean;
  revealedVote?: VoteChoice;
  isPresidentialCandidate: boolean;
  isNominatedChancellor: boolean;
  isCurrentPresident: boolean;
  isCurrentChancellor: boolean;
  isLastPresident: boolean;
  isLastChancellor: boolean;
  promptStayForNewGame?: boolean;
  // Only populated at GAME_OVER
  revealedRole?: Role;
  revealedRoleCard?: string;
  revealedParty?: Party;
}

export interface RoomPublicState {
  roomCode: string;
  phase: GamePhase;
  initialPlayerCount: number;
  players: PublicPlayer[];
  liberalPolicies: number;
  fascistPolicies: number;
  electionTracker: number;
  drawPileCount: number;
  discardPileCount: number;
  vetoUnlocked: boolean;
  vetoAttemptedThisSession: boolean;
  reshuffledNotice: boolean;
  lastEnactedPolicy: PolicyType | null;
  lastEnactedSource: 'GOVERNMENT' | 'CHAOS' | null;
  activePower: ExecutivePower | null;
  executiveStage: 'SELECT_TARGET' | 'SHOW_RESULT' | null;
  executiveTargetId: string | null;
  executiveActorId: string | null;
  announcement: string | null;
  subAnnouncement: string | null;
  votePassed: boolean | null;
  winner: Party | null;
  winReason: WinReason | null;
  roundNumber: number;
  awaitingNewGamePrompt: boolean;
  updatedAt: number;
}

export interface PlayerAllyInfo {
  id: string;
  name: string;
  role: Role;
}

export interface PlayerPrivateState {
  playerId: string;
  name: string;
  alive: boolean;
  role: Role | null;
  roleCard: string | null;
  party: Party | null;
  partyCard: string | null;
  knownAllies: PlayerAllyInfo[];
  strategicTip: string | null;
  confirmedRoleReveal: boolean;
  myVote: VoteChoice | null;
  eligibleChancellorIds: string[];
  eligibleExecutiveTargetIds: string[];
  legislativeHand: PolicyType[];
  peekPolicies: PolicyType[];
  investigatedResult: {
    targetId: string;
    targetName: string;
    party: Party;
    partyCard: string;
  } | null;
  promptStayForNewGame: boolean;
}

// Client -> Server WebSocket Messages
export type ClientWsMessage =
  | { type: 'HOST_ATTACH'; roomCode: string; hostToken: string }
  | { type: 'PLAYER_ATTACH'; roomCode: string; playerId: string; playerToken: string }
  | { type: 'HOST_START_GAME' }
  | { type: 'HOST_KICK_PLAYER'; playerId: string }
  | { type: 'HOST_REMATCH' }
  | { type: 'HOST_NEW_GAME' }
  | { type: 'HOST_CLOSE_GAME' }
  | { type: 'PLAYER_CONFIRM_ROLE' }
  | { type: 'PLAYER_NOMINATE_CHANCELLOR'; chancellorId: string }
  | { type: 'PLAYER_CAST_VOTE'; vote: VoteChoice }
  | { type: 'PLAYER_PRESIDENT_DISCARD'; index: number }
  | { type: 'PLAYER_CHANCELLOR_ENACT'; index: number }
  | { type: 'PLAYER_CHANCELLOR_PROPOSE_VETO' }
  | { type: 'PLAYER_PRESIDENT_DECIDE_VETO'; accept: boolean }
  | { type: 'PLAYER_EXEC_SELECT_TARGET'; targetId: string }
  | { type: 'PLAYER_EXEC_FINISH' }
  | { type: 'PLAYER_NEW_GAME_RESPONSE'; stay: boolean }
  | { type: 'PING' };

// Server -> Client WebSocket Messages
export type ServerWsMessage =
  | { type: 'HOST_STATE'; publicState: RoomPublicState; joinUrl: string }
  | { type: 'PLAYER_STATE'; publicState: RoomPublicState; privateState: PlayerPrivateState }
  | { type: 'ROOM_CLOSED'; reason: string }
  | { type: 'ERROR'; message: string }
  | { type: 'PONG' };
