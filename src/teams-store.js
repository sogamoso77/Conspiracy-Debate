// Sync layer for Microsoft Teams meetings, using the Live Share SDK.
// - Game state (slide, status) lives in a LiveState that only the meeting
//   organizer can change (Live Share checks the meeting role).
// - Players and votes live in SharedMaps: each person writes only their own
//   entry, keyed by their Teams user id. Data lasts for the Live Share session.
import { app, LiveShareHost } from "@microsoft/teams-js";
import { LiveShareClient, LiveState, LivePresence, UserMeetingRole } from "@microsoft/live-share";
import { SharedMap } from "fluid-framework";

// Who can run the game. Co-organizers count as organizers.
// To let presenters run it too, add UserMeetingRole.presenter.
export const HOST_ROLES = [UserMeetingRole.organizer];

export async function createTeamsStore() {
  await app.initialize();
  const ctx = await app.getContext();
  const host = LiveShareHost.create();
  const client = new LiveShareClient(host);
  const { container } = await client.joinContainer({
    initialObjects: { gameState: LiveState, presence: LivePresence, players: SharedMap, votes: SharedMap },
  });
  const { gameState, presence, players, votes } = container.initialObjects;

  const listeners = new Set();
  const emit = () => listeners.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });

  let userId = (ctx.user && ctx.user.id) || "";
  let roles = [];
  const readRoles = async (user) => {
    try {
      const r = typeof user.getRoles === "function" ? await user.getRoles() : user.roles;
      if (Array.isArray(r)) roles = r;
      if (!userId && user.userId) userId = user.userId;
    } catch (e) { console.warn("Could not read meeting roles", e); }
  };

  gameState.on("stateChanged", emit);
  players.on("valueChanged", emit);
  votes.on("valueChanged", emit);
  presence.on("presenceChanged", async (user, local) => { if (local) { await readRoles(user); emit(); } });

  await gameState.initialize({ gameId: null }, HOST_ROLES);
  await presence.initialize();
  if (presence.localUser) await readRoles(presence.localUser);
  if (!userId) throw new Error("Teams didn’t share your user id with the app.");

  const toObj = (map) => { const o = {}; for (const [k, v] of map.entries()) o[k] = v; return o; };
  return {
    me: { id: userId },
    frame: ctx.page && ctx.page.frameContext,
    isAdmin: () => roles.some((r) => HOST_ROLES.includes(r)),
    game: () => gameState.state,
    players: () => toObj(players),
    votes: () => toObj(votes),
    onChange: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    setGame: (next) => gameState.set(next),
    setPlayer: async (id, doc) => { players.set(id, doc); },
    deletePlayer: async (id) => { players.delete(id); },
    setVote: async (id, doc) => { votes.set(id, doc); },
  };
}
