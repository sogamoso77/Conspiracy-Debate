// Preview mode for trying the game outside Teams. Syncs only between tabs of
// the same browser on the same device (BroadcastChannel + localStorage).
// Open index.html?host=1 in one tab to be the host, plain index.html in others.
const KEY = "debate-night-preview";

export function createDemoStore() {
  const q = new URLSearchParams(location.search);
  const host = q.get("host") === "1";
  let id;
  try { id = sessionStorage.getItem(KEY + "-id"); } catch (e) {}
  if (!id) { id = (host ? "host-" : "p-") + Math.random().toString(36).slice(2, 10); try { sessionStorage.setItem(KEY + "-id", id); } catch (e) {} }

  const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { return {}; } };
  let data = read();
  data.players ||= {}; data.votes ||= {};
  const listeners = new Set();
  const emit = () => listeners.forEach((fn) => fn());
  let bc = null;
  try { bc = new BroadcastChannel(KEY); bc.onmessage = () => { data = read(); data.players ||= {}; data.votes ||= {}; emit(); }; } catch (e) {}
  window.addEventListener("storage", (e) => { if (e.key === KEY) { data = read(); data.players ||= {}; data.votes ||= {}; emit(); } });
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {} if (bc) bc.postMessage(1); };

  return {
    me: { id },
    frame: q.get("panel") === "1" ? "sidePanel" : "web",
    isAdmin: () => host,
    game: () => data.game || { gameId: null },
    players: () => ({ ...data.players }),
    votes: () => ({ ...data.votes }),
    onChange: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    setGame: async (next) => { data.game = next; save(); },
    setPlayer: async (pid, doc) => { data.players[pid] = doc; save(); },
    deletePlayer: async (pid) => { delete data.players[pid]; save(); emit(); },
    setVote: async (pid, doc) => { data.votes[pid] = doc; save(); },
  };
}
