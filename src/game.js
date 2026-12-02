// True Conspiracy game UI. Works with any "store" that provides:
//   me.id, isAdmin(), game(), players(), votes(), onChange(fn),
//   setGame(obj), setPlayer(id, doc), deletePlayer(id), setVote(id, doc)
import { DECK } from "./deck.js";
import { music } from "./music.js";

const CASES = DECK.cases;
const IMG = ["c01", "c02", "c03", "c04", "c05", "c06", "c07", "c08", "c09", "c10"];
const AVATARS = ["🕵️", "👽", "🛸", "🦎", "🧙", "🐸", "🤖", "👁️", "🎩", "🦉", "🐈‍⬛", "🧛", "🧟", "🦊", "🐻", "🐼", "🦄", "🐙", "👻", "🧠", "🛰️", "🔦", "🧲", "🎭", "🌕", "🐝", "🦖", "🍄"];
const COLORS = ["#f0b429", "#4fb6a8", "#ef6b5b", "#8f7cf0", "#5aa0e6", "#e58bd0", "#9bc46a", "#d9d2c3"];
const CH = { b: { label: "Believe it", cls: "c-b" }, d: { label: "Doubt it", cls: "c-d" }, n: { label: "Not sure", cls: "c-n" } };
const SL = [{ k: "cover", t: "Title" }, { k: "how", t: "How tonight works" }, { k: "files", t: "The case files" }, { k: "signs", t: "Spotting a conspiracy theory" }];
CASES.forEach((c, i) => {
  SL.push({ k: "claim", c: i, t: `${c.n} ${c.title}: the claim (vote)` }, { k: "ev", c: i, t: `${c.n} ${c.title}: evidence` }, { k: "deb", c: i, t: `${c.n} ${c.title}: debate (re-vote)` });
});
SL.push({ k: "close", t: "Case closed?" });
const voteKey = (s) => (s.k === "claim" ? s.c + "a" : s.k === "deb" ? s.c + "b" : null);
const claimIdx = (i) => 4 + i * 3;
export const newGameState = () => ({ gameId: "g" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), status: "lobby", slide: 0, maxSlide: 0, tally: false, ended: null, timers: {}, claimSecs: 15, debateSecs: 180 });

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
const $ = (id) => document.getElementById(id);

export function startGame(store, env = {}) {
  const app = $("app");
  const panel = env.frame === "sidePanel";
  document.body.classList.toggle("panel", panel);
  if (env.banner) $("banner").innerHTML = `<div class="banner">${env.banner}</div>`;

  const uid = store.me.id;
  let isAdmin = store.isAdmin();
  let game = store.game(), players = store.players(), votes = store.votes();
  let view = "", stageIdx = -1, editingProfile = false, showNotes = false, showSlide = false;
  let draft = { nick: "", avatar: AVATARS[0], color: COLORS[0] };

  let tt;
  const toast = (m) => { const t = $("toast"); t.textContent = m; t.classList.remove("hidden"); clearTimeout(tt); tt = setTimeout(() => t.classList.add("hidden"), 4200); };
  const safe = (p, msg) => Promise.resolve().then(p).catch((e) => { console.error(e); toast(msg || "That didn’t sync. Check your connection and try again."); });

  /* ---------- derived state ---------- */
  const gid = () => game && game.gameId;
  const roster = () => Object.entries(players).filter(([, p]) => p && p.gameId === gid()).map(([id, p]) => ({ id, ...p }))
    .sort((a, b) => (b.host ? 1 : 0) - (a.host ? 1 : 0) || (a.joinedAt || 0) - (b.joinedAt || 0));
  const voters = () => roster().filter((p) => !p.host);
  const picksOf = (id) => { const v = votes[id]; return v && v.gameId === gid() && v.picks ? v.picks : {}; };
  const tally = (key) => { const t = { b: 0, d: 0, n: 0 }; for (const p of voters()) { const c = picksOf(p.id)[key]; if (t[c] != null) t[c]++; } return t; };
  const me = () => (players[uid] && players[uid].gameId === gid() ? players[uid] : null);
  const col = (p) => (COLORS.includes(p.color) ? p.color : COLORS[0]);
  const avatar = (p, cls = "") => `<span class="av ${cls}" style="background:${col(p)}33;box-shadow:inset 0 0 0 2px ${col(p)}">${esc(AVATARS.includes(p.avatar) ? p.avatar : "🕵️")}</span>`;

  /* ---------- debate timer ---------- */
  // timers[slideIndex] = { endsAt, dur } (host clock) or { open: true } when the host skips the timer.
  let debMins = 3;
  const debState = (i) => {
    const t = game && game.timers && game.timers[i];
    if (!t) return { phase: "none", left: 0 };
    if (t.open) return { phase: "done", left: 0 };
    const left = t.endsAt - Date.now();
    return left > 0 ? { phase: "running", left } : { phase: "done", left: 0 };
  };
  const fmtClock = (ms) => { const s = Math.ceil(ms / 1000); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
  // Round 1 (claim slides): voting is open while the lock-in countdown runs, then locks. claimSecs is a global host setting (0 = no timer).
  const secsLabel = (s) => (s ? (s < 60 ? s + " seconds" : (s / 60 === 1 ? "1 minute" : s / 60 + " minutes")) : "No timer");
  const claimSecs = () => (game && game.claimSecs != null ? +game.claimSecs : 15);
  const debateSecs = () => (game && game.debateSecs != null ? +game.debateSecs : 180);
  const canVoteAt = (i) => (SL[i].k === "deb" ? debState(i).phase === "done" || (debState(i).phase === "none" && debateSecs() === 0) : SL[i].k === "claim" ? debState(i).phase !== "done" : true);
  const claimBlock = (i) => {
    const ds = debState(i);
    if (ds.phase === "running") return `<div class="debtimer"><span class="debclock" data-clock>${fmtClock(ds.left)}</span><span>Lock in your first guess before time runs out.</span></div>`;
    if (ds.phase === "done") return `<p class="debwait">Time’s up. Votes are locked in.</p>`;
    return "";
  };
  const claimControls = (i) => {
    const ds = debState(i), secs = claimSecs();
    return `<div class="console" style="margin-top:12px"><span class="note">Round 1 lock-in timer: ${secs > 0 ? secsLabel(secs) : "no timer"}</span>${secs > 0 || ds.phase !== "none" ? `<button id="claimStart">${ds.phase === "none" ? "Start timer" : "Restart timer"}</button>` : ""}${ds.phase === "running" ? `<span class="debclock sm" data-clock>${fmtClock(ds.left)}</span><button id="claimLock">Lock votes now</button>` : ds.phase === "done" ? `<span class="note">Votes locked</span>` : ""}</div>`;
  };
  const claimSetting = () => `<div class="console" style="margin-top:12px"><label class="f" for="claimSecs" style="margin:0">Round 1 lock-in timer</label><select id="claimSecs">${[0, 15, 30, 60].map((s) => `<option value="${s}" ${claimSecs() === s ? "selected" : ""}>${secsLabel(s)}</option>`).join("")}</select><label class="f" for="debateSecs" style="margin:0 0 0 8px">Debate timer</label><select id="debateSecs">${[0, 60, 120, 180, 300, 600].map((s) => `<option value="${s}" ${debateSecs() === s ? "selected" : ""}>${secsLabel(s)}</option>`).join("")}</select><span class="note">Applies to every case file.</span></div>`;
  const debBlock = (i, showT, key) => {
    const ds = debState(i);
    if (ds.phase === "running") return `<div class="debtimer"><span class="debclock" data-clock>${fmtClock(ds.left)}</span><span>Debate time left. Voting opens when it hits zero.</span></div>${showT ? liveTally(key) : ""}`;
    if (ds.phase === "none" && debateSecs() > 0) return `<p class="debwait">Debate first. Voting opens when the timer ends.</p>${showT ? liveTally(key) : ""}`;
    return showT ? liveTally(key) : `<p class="revote">Time’s up! Re-vote now: believe it, doubt it or not sure. Who switched sides?</p>`;
  };
  const debControls = (i) => {
    const ds = debState(i), secs = debateSecs();
    return `<div class="console" style="margin-top:12px"><span class="note">Debate timer: ${secs > 0 ? secsLabel(secs) : "no timer"}</span>${secs > 0 || ds.phase !== "none" ? `<button id="debStart">${ds.phase === "none" ? "Start timer" : "Restart timer"}</button>` : ""}${ds.phase === "running" ? `<span class="debclock sm" data-clock>${fmtClock(ds.left)}</span>` : ""}${ds.phase === "running" || (ds.phase === "none" && secs > 0) ? `<button id="debOpen">Skip timer · open voting</button>` : ds.phase === "done" ? `<span class="note">Voting is open</span>` : ""}</div>`;
  };

  /* ---------- writes ---------- */
  function setGame(patch) {
    if (!isAdmin) { toast("Only the meeting organizer can run the game."); return; }
    const next = { ...(game || {}), ...patch, updatedAt: Date.now() };
    game = next; render();
    safe(() => store.setGame(next), "Couldn’t update the game. Only the meeting organizer can run it.");
  }
  function castVote(key, choice) {
    if (!canVoteAt(game.slide || 0)) { toast("Voting opens when the debate timer ends."); return; }
    const picks = { ...picksOf(uid), [key]: choice };
    votes = { ...votes, [uid]: { gameId: gid(), picks } }; render();
    safe(() => store.setVote(uid, { gameId: gid(), picks, at: Date.now() }));
  }
  const go = (i) => {
    i = Math.max(0, Math.min(SL.length - 1, i));
    const patch = { slide: i, maxSlide: Math.max(game.maxSlide || 0, i), tally: false, status: "live" };
    const secs = claimSecs();
    if (SL[i].k === "claim" && secs > 0 && !(game.timers && game.timers[i])) patch.timers = { ...(game.timers || {}), [i]: { endsAt: Date.now() + secs * 1000, dur: secs * 1000 } };
    const dsecs = debateSecs();
    if (SL[i].k === "deb" && dsecs > 0 && !(game.timers && game.timers[i])) patch.timers = { ...(game.timers || {}), [i]: { endsAt: Date.now() + dsecs * 1000, dur: dsecs * 1000 } };
    setGame(patch);
  };

  /* ---------- slides ---------- */
  function liveTally(key) {
    const t = tally(key), tot = t.b + t.d + t.n;
    return `<div class="live-tally" aria-label="Live tally">${["b", "d", "n"].map((c) => `<div class="trow"><span>${CH[c].label}</span><div class="bar"><i class="${CH[c].cls}" style="width:${tot ? Math.round((t[c] / tot) * 100) : 0}%"></i></div><span>${t[c]}</span></div>`).join("")}</div>`;
  }
  function slideHTML(i) {
    const s = SL[i], c = CASES[s.c], showT = game.tally;
    switch (s.k) {
      case "cover": return `<div class="half" style="background-image:url(img/cover.jpg)"></div><div class="lefty"><div class="eyebrow">Case files · True Conspiracy</div><h1 class="serif">Top Ten<br>Conspiracy<br>Theories</h1><p class="claim">Hear the claim. Weigh the evidence. Argue it out.</p><p class="eyebrow" style="letter-spacing:.04em;text-transform:none">10 theories · 3 rounds each · 1 final vote</p></div>`;
      case "how": return `<div class="eyebrow">Before we open the files</div><h2 class="serif">How tonight works</h2><div class="steps">
        <div><b>01 The claim</b>We read the theory out loud, with a straight face.</div>
        <div><b>02 Your take</b>Gut-check vote before any evidence: believe it, doubt it or not sure.</div>
        <div><b>03 The evidence</b>What believers point to, and what the record actually shows.</div>
        <div><b>04 The debate</b>Argue it out, re-vote, then open the next case file.</div></div>
        <div><div class="eyebrow" style="color:var(--teal)">House rules</div><div class="rules" style="margin-top:1cqw"><span>Play the idea, not the person.</span><span>Bring receipts: name your source.</span><span>Changing your mind is a win, not a loss.</span></div></div>
        <p class="muted">Vote from the True Conspiracy panel. Your vote can change until the host moves on.</p>`;
      case "files": return `<div class="eyebrow">The case files</div><h2 class="serif">Ten theories, 250 years</h2><p class="muted">In the order each theory was born: from a Bavarian secret society to a pandemic.</p>
        <div class="timeline">${CASES.map((c, k) => `<button data-jump="${claimIdx(k)}" class="${isAdmin ? "go" : ""}" ${isAdmin ? "" : "tabindex=-1"}><small>${esc(c.n)} · ${esc(c.year)}</small><span>${esc(c.title)}</span></button>`).join("")}</div>
        <p class="muted">Each file gets three rounds: the claim and your vote, the evidence, then the debate.</p>`;
      case "signs": return `<div class="eyebrow">Know the warning signs</div><h2 class="serif">Spotting a conspiracy theory</h2><div class="signs"><div class="g">
        <div class="box"><h3>An all-powerful “they”</h3><p class="muted">A small group secretly steers huge events, and never slips up.</p></div>
        <div class="box"><h3>Can’t be proven wrong</h3><p class="muted">Missing evidence becomes proof of a cover-up; debunkers are “in on it.”</p></div>
        <div class="box"><h3>Anomaly hunting</h3><p class="muted">One odd detail, a waving flag or a missing star, outweighs everything else.</p></div>
        <div class="box"><h3>Impossible silence</h3><p class="muted">The plot needs thousands of people to keep a secret for decades.</p></div></div>
        <div class="real"><div class="eyebrow" style="color:var(--teal)">But some were real</div>
        <div class="box"><h3>Watergate · 1972</h3><p class="muted">A White House-linked break-in and cover-up; President Nixon resigned in 1974.</p></div>
        <div class="box"><h3>MKUltra · 1953–73</h3><p class="muted">Secret CIA mind-control experiments, exposed by Congress in 1975.</p></div>
        <div class="box"><h3>Tuskegee study · 1932–72</h3><p class="muted">U.S. health officials withheld syphilis treatment from Black men for decades.</p></div>
        <p>What exposed them? Documents, whistleblowers and reporters: evidence.</p></div></div>`;
      case "claim": return `<div class="half" style="background-image:url(img/${IMG[s.c]}.jpg)"></div><div class="lefty"><div class="eyebrow">Case file ${esc(c.n)} · ${esc(c.year)}</div><h1 class="serif" style="font-size:max(26px,4.4cqw)">${esc(c.title)}</h1><p class="claim">${esc(c.claim)}</p>
        <div class="eyebrow">Your take? Vote now</div>${claimBlock(i)}${showT ? liveTally(voteKey(s)) : `<div class="votecue"><span class="chip">Believe it</span><span class="chip">Doubt it</span><span class="chip">Not sure</span></div>`}<p class="ask">${esc(c.q)}</p></div>`;
      case "ev": return `<div class="bgimg dim" style="background-image:url(img/${IMG[s.c]}.jpg)"></div><div class="eyebrow">Case file ${esc(c.n)} · The evidence</div><h2 class="serif">${esc(c.evTitle)}</h2>
        <div class="cols"><div class="col"><div class="eyebrow">The “supporting evidence”</div><ul>${c.believers.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>
        <div class="col rec"><div class="eyebrow">Why it’s called a conspiracy theory</div><ul>${c.record.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div></div>
        <div class="stat"><b>${esc(c.stat)}</b><span>${esc(c.statText)}</span></div><p class="src">${esc(c.sources)}</p>`;
      case "deb": return `<div class="bgimg dim" style="background-image:url(img/${IMG[s.c]}.jpg)"></div><div class="qmark" aria-hidden="true">?</div><div class="eyebrow">Case file ${esc(c.n)} · Open for debate</div><h2 class="serif" style="max-width:72%">${esc(c.debateQ)}</h2>
        ${debBlock(i, showT, voteKey(s))}
        <div class="prompts">${c.prompts.map((p, k) => `<div><span>0${k + 1}</span>${esc(p)}</div>`).join("")}</div>`;
      case "close": return `<div class="half" style="background-image:url(img/close.jpg)"></div><div class="lefty"><div class="eyebrow">Case closed?</div><h1 class="serif">Final verdict</h1><p class="claim">Which theory made the strongest case?<br>Which one fell apart fastest?<br>Did anyone change their mind tonight?</p><p class="muted">Real conspiracies, like Watergate and MKUltra, were exposed by evidence. Follow it wherever it leads.</p><p class="revote">${isAdmin ? "Host: end the game to reveal everyone’s votes." : "The host will reveal the results next."}</p></div>`;
    }
  }
  const notesFor = (i) => { const s = SL[i], c = CASES[s.c]; return ({ cover: DECK.s1notes, how: DECK.s2notes, files: DECK.s3notes, signs: DECK.s4notes, close: DECK.s35notes, claim: c && c.claimNotes, ev: c && c.evNotes, deb: c && c.debateNotes })[s.k] || ""; };

  /* ---------- views ---------- */
  function headerMe() {
    const m = me();
    $("me").innerHTML = m ? `${avatar(m, "sm")}<span>${esc(m.nick)}</span>${isAdmin ? `<span class="pill host">Host</span>` : ""}<button class="ghost x" id="editMe">Edit</button>` : isAdmin ? `<span class="pill host">Host</span>` : "";
  }
  function joinView() {
    const m = players[uid];
    if (m && !draft.nick) draft = { nick: m.nick || "", avatar: m.avatar || AVATARS[0], color: m.color || COLORS[0] };
    app.innerHTML = `<div class="card center"><div class="eyebrow">${isAdmin ? "You’re the host" : "Join the table"}</div>
    <h1 class="serif" style="font-size:clamp(28px,5vw,44px);margin:6px 0 8px">Pick your detective</h1>
    <p class="muted">${isAdmin ? "You’ll run the slides and reveal the results. Hosts don’t vote." : "Choose a nickname and avatar. Everyone sees them on the final results."}</p>
    <div class="preview">${avatar(draft, "lg")}<div><b class="serif" style="font-size:24px" id="pvName">${esc(draft.nick || "Your nickname")}</b></div></div>
    <form id="joinForm"><label class="f" for="nick">Nickname</label><input type="text" id="nick" maxlength="20" autocomplete="off" value="${esc(draft.nick)}" placeholder="e.g. Agent Mulder">
    <div class="err" id="nickErr"></div>
    <div class="f">Avatar</div><div class="avgrid" role="group" aria-label="Avatar">${AVATARS.map((a) => `<button type="button" data-av="${a}" aria-pressed="${a === draft.avatar}" aria-label="Avatar ${a}">${a}</button>`).join("")}</div>
    <div class="f">Colour</div><div class="swatches" role="group" aria-label="Colour">${COLORS.map((c) => `<button type="button" data-col="${c}" aria-pressed="${c === draft.color}" style="background:${c}" aria-label="Colour ${c}"></button>`).join("")}</div>
    <button class="pri" type="submit" style="width:100%">${m && m.gameId === gid() ? "Save" : "Join the game"}</button>
    ${editingProfile ? `<button type="button" class="ghost" id="cancelEdit" style="width:100%;margin-top:8px">Cancel</button>` : ""}</form></div>`;
  }
  const stageHint = () => (panel && isAdmin ? `<p class="hint">Select the <b>Share to stage</b> icon at the top of this panel so everyone sees the slides on the meeting stage.</p>` : "");
  function lobbyView() {
    const r = roster(), v = voters();
    app.innerHTML = `<div class="live"><div><div class="stage" id="stage"><div class="sl"><div class="half" style="background-image:url(img/cover.jpg)"></div><div class="lefty"><div class="eyebrow">Lobby · ${v.length} ${v.length === 1 ? "player" : "players"} at the table</div><h1 class="serif">Top Ten Conspiracy Theories</h1><p class="claim">${isAdmin ? "When everyone has joined, open the case files." : "You’re in. The host will open the case files shortly."}</p></div></div></div>
    <div class="nowcard"><div class="eyebrow">Lobby</div><h2 class="serif">${v.length} ${v.length === 1 ? "player" : "players"} at the table</h2></div>
    <div class="dock card">${isAdmin ? `<div class="console"><button class="pri" id="startBtn">Open the case files</button><button class="ghost" id="musicBtn">${music.isMuted() ? "🔇 Music off" : "🔊 Music on"}</button><span class="spacer"></span><span class="note">Everyone in the meeting can open True Conspiracy from the meeting’s apps.</span></div>${stageHint()}${claimSetting()}` : `<div class="console"><p class="muted" style="margin:0">Waiting for the host to start…</p><span class="spacer"></span><button class="ghost" id="musicBtn">${music.isMuted() ? "🔇 Music off" : "🔊 Music on"}</button></div>`}</div></div>
    <aside class="card"><div class="dockhead"><b>At the table</b><span class="muted">${r.length}</span></div><div class="roster" id="roster"></div></aside></div>`;
    renderRoster();
  }
  function liveView() {
    app.innerHTML = `<div class="live"><div><div class="stage" id="stage"></div><div class="nowcard" id="nowcard"></div><div class="dock card" id="dock"></div>${isAdmin ? `<div id="notesBox"></div>` : ""}</div>
    <aside class="card"><div class="dockhead"><b>At the table</b><span class="muted" id="rcount"></span></div><div class="roster" id="roster"></div></aside></div>`;
    stageIdx = -1;
    observeStage();
  }
  function renderStage(force) {
    const st = $("stage"); if (!st) return;
    st.classList.toggle("flow", st.clientWidth > 0 && st.clientWidth < 640);
    const i = game.slide || 0;
    const key = i + "|" + (game.tally ? 1 : 0) + "|" + (game.tally ? JSON.stringify(tally(voteKey(SL[i]) || "")) : "") + "|" + isAdmin + "|" + (game.timers && game.timers[i] ? debState(i).phase + ":" + (game.timers[i].endsAt || "open") : "");
    if (!force && st.dataset.k === key) return;
    st.dataset.k = key;
    if (stageIdx === i && st.firstElementChild) st.firstElementChild.innerHTML = slideHTML(i);
    else { st.innerHTML = `<div class="sl">${slideHTML(i)}</div>`; stageIdx = i; }
    st.setAttribute("aria-label", `Slide ${i + 1} of ${SL.length}: ${SL[i].t}`);
  }
  function renderNow() {
    const n = $("nowcard"); if (!n) return;
    const i = game.slide || 0, s = SL[i], c = CASES[s.c];
    const label = c ? `Case file ${esc(c.n)} · ${s.k === "claim" ? "The claim" : s.k === "ev" ? "The evidence" : "Open for debate"}` : `Slide ${i + 1} of ${SL.length}`;
    const title = c ? (s.k === "deb" ? c.debateQ : c.title) : SL[i].t;
    n.innerHTML = `<div class="eyebrow">${label}</div><h2 class="serif">${esc(title)}</h2><button class="ghost x" id="slideToggle" style="margin-top:8px">${showSlide ? "Hide slide" : "Show slide here"}</button>`;
  }
  function renderDock() {
    const d = $("dock"); if (!d) return;
    const i = game.slide || 0, s = SL[i], key = voteKey(s), v = voters();
    const nVoted = key ? v.filter((p) => picksOf(p.id)[key]).length : 0;
    if (isAdmin) {
      d.innerHTML = `<div class="dockhead"><b>Host console</b><span class="muted">Slide ${i + 1} of ${SL.length}${key ? ` · ${nVoted} of ${v.length} voted` : ""}</span></div>
      <div class="console"><button id="prevBtn" ${i === 0 ? "disabled" : ""} aria-label="Previous slide">← Prev</button><button class="pri" id="nextBtn" ${i === SL.length - 1 ? "disabled" : ""}>Next →</button>
      <select id="jump" aria-label="Jump to slide">${SL.map((x, k) => `<option value="${k}" ${k === i ? "selected" : ""}>${k + 1}. ${esc(x.t)}</option>`).join("")}</select>
      ${key ? `<button id="tallyBtn" aria-pressed="${!!game.tally}">${game.tally ? "Hide tally" : "Show tally to all"}</button>` : ""}
      <button id="notesBtn" class="ghost" aria-pressed="${showNotes}">${showNotes ? "Hide notes" : "Notes"}</button>
      <span class="spacer"></span><button class="danger" id="endBtn">End game & show results</button></div>
      ${s.k === "deb" ? debControls(i) : s.k === "claim" ? claimControls(i) : ""}${claimSetting()}${key && !game.tally ? `<div style="margin-top:12px">${liveTallyPlain(key)}</div>` : ""}${stageHint()}`;
      const nb = $("notesBox"); if (nb) nb.innerHTML = showNotes ? `<div class="notes"><b>Speaker notes</b><br>${esc(notesFor(i))}</div>` : "";
    } else if (!key) {
      d.innerHTML = `<div class="dockhead"><b>${esc(SL[i].t)}</b><span class="muted">Slide ${i + 1} of ${SL.length}</span></div><p class="muted" style="margin:0">${s.k === "ev" ? "Weigh the evidence. A re-vote is coming after the debate." : s.k === "close" ? "Votes are in. Results are coming." : "Listen in. Voting opens on each case file’s claim and debate slides."}</p>`;
    } else {
      const mine = picksOf(uid)[key], ds = debState(i), locked = !canVoteAt(i);
      d.innerHTML = `<div class="dockhead"><b>${s.k === "claim" ? "Round 1: your gut call" : "Re-vote: after the debate"}</b><span class="muted">${s.k === "claim" ? (ds.phase === "running" ? `Lock in your guess: <b data-clock>${fmtClock(ds.left)}</b>` : ds.phase === "done" ? (mine ? "Time’s up. Your vote is locked in." : "Time’s up. Voting is locked.") : mine ? "Vote saved. You can change it until time runs out." : "Tap one") : locked ? (ds.phase === "running" ? `Voting opens in <b data-clock>${fmtClock(ds.left)}</b>` : "Voting opens after the debate timer") : mine ? "Vote saved. You can change it until the host moves on." : "Tap one"}</span></div>
      <div class="ballot">${["b", "d", "n"].map((c) => `<button class="${c}" data-vote="${c}" aria-pressed="${mine === c}" ${locked ? "disabled" : ""}>${CH[c].label}</button>`).join("")}</div>
      <p class="note" style="margin:10px 0 0">${nVoted} of ${v.length} voted</p>`;
    }
  }
  const liveTallyPlain = (key) => { const t = tally(key); return `<span class="legend">${["b", "d", "n"].map((c) => `<span><i class="${CH[c].cls}"></i>${CH[c].label}: <b style="color:var(--ink)">${t[c]}</b></span>`).join("")}<span>(only you see this)</span></span>`; };
  function renderRoster() {
    const el = $("roster"); if (!el) return;
    const r = roster(), key = game && game.status === "live" ? voteKey(SL[game.slide || 0]) : null;
    const rc = $("rcount"); if (rc) rc.textContent = r.length;
    el.innerHTML = r.length ? r.map((p) => `<div class="person">${avatar(p, "sm")}<span class="nm">${esc(p.nick)}${p.id === uid ? " (you)" : ""}</span>${p.host ? `<span class="pill host">Host</span>` : key ? (picksOf(p.id)[key] ? `<span class="tick">✓ voted</span>` : `<span class="wait">thinking…</span>`) : ""}${isAdmin && !p.host ? `<button class="ghost x" data-kick="${esc(p.id)}" aria-label="Remove ${esc(p.nick)}">×</button>` : ""}</div>`).join("") : `<p class="muted">No one has joined yet.</p>`;
  }
  function resultsView() {
    const v = voters(), reachedMax = game.maxSlide || 0;
    const rows = CASES.map((c, k) => {
      const ka = k + "a", kb = k + "b", ta = tally(ka), tb = tally(kb);
      const groups = { b: [], d: [], n: [] }; let switched = 0;
      for (const p of v) { const pk = picksOf(p.id), f = pk[kb] || pk[ka]; if (!f || !groups[f]) continue; const sw = !!(pk[ka] && pk[kb] && pk[ka] !== pk[kb]); if (sw) switched++; groups[f].push({ p, sw, from: pk[ka] }); }
      return { c, k, ta, tb, reached: reachedMax >= claimIdx(k), groups, switched, na: ta.b + ta.d + ta.n, nb: tb.b + tb.d + tb.n };
    });
    const withVotes = rows.filter((r) => r.na || r.nb);
    const fin = (r) => (r.nb ? r.tb : r.ta), n = (r) => r.nb || r.na;
    const best = (f) => { const r = withVotes.slice().sort((a, b) => f(b) - f(a))[0]; return r && f(r) > 0 ? r : null; };
    const mostB = best((r) => fin(r).b / n(r)), mostD = best((r) => fin(r).d / n(r)), swing = best((r) => r.switched);
    const switchers = {}; for (const r of rows) for (const g of Object.values(r.groups)) for (const x of g) if (x.sw) switchers[x.p.id] = (switchers[x.p.id] || 0) + 1;
    const topSw = Object.entries(switchers).sort((a, b) => b[1] - a[1])[0];
    const topP = topSw && v.find((p) => p.id === topSw[0]);
    const bar = (t, tot) => tot ? `<div class="rbar" role="img" aria-label="${["b", "d", "n"].map((c) => `${CH[c].label} ${t[c]}`).join(", ")}">${["b", "d", "n"].map((c) => t[c] ? `<i class="${CH[c].cls}" style="width:${(t[c] / tot) * 100}%">${Math.round((t[c] / tot) * 100)}%</i>` : "").join("")}</div>` : `<div class="rbar"></div>`;
    app.innerHTML = `<div class="rhead"><div><div class="eyebrow">${game.ended === "early" ? "Ended early by the host" : "Case closed"}</div><h1 class="serif">The verdict: how the table voted</h1><p class="muted" style="margin:6px 0 0">${v.length} ${v.length === 1 ? "player" : "players"} · ${withVotes.length} of 10 case files voted on</p></div>
    <div class="console">${isAdmin ? `<button id="backBtn">Back to slides</button><button class="danger" id="newBtn">New game</button>` : ""}</div></div>
    <div class="awards">
     <div class="award"><span class="eyebrow">Most believed</span><b>${mostB ? esc(mostB.c.title) : "—"}</b><span class="muted">${mostB ? `${Math.round((fin(mostB).b / n(mostB)) * 100)}% believe it` : withVotes.length ? "Nobody believed a thing" : "No votes yet"}</span></div>
     <div class="award"><span class="eyebrow" style="color:var(--teal)">Most doubted</span><b>${mostD ? esc(mostD.c.title) : "—"}</b><span class="muted">${mostD ? `${Math.round((fin(mostD).d / n(mostD)) * 100)}% doubt it` : withVotes.length ? "Nobody doubted anything" : "No votes yet"}</span></div>
     <div class="award"><span class="eyebrow">Biggest swing</span><b>${swing && swing.switched ? esc(swing.c.title) : "No one switched"}</b><span class="muted">${swing && swing.switched ? `${swing.switched} changed their vote in the debate` : "Votes held firm"}</span></div>
     <div class="award"><span class="eyebrow">Most open mind</span><b>${topP ? `${avatar(topP, "sm")} ${esc(topP.nick)}` : "—"}</b><span class="muted">${topP ? `switched sides ${topSw[1]} ${topSw[1] === 1 ? "time" : "times"}` : "Nobody changed their mind"}</span></div>
    </div>
    <div class="legend" style="margin-bottom:10px"><span><i class="c-b"></i>Believe it</span><span><i class="c-d"></i>Doubt it</span><span><i class="c-n"></i>Not sure</span><span>↺ = changed vote in the debate</span></div>
    <div class="cases">${rows.map((r) => `<article class="case ${r.reached || r.na ? "" : "off"}"><div class="thumb" style="background-image:url(img/${IMG[r.k]}.jpg)"></div><div>
     <div class="eyebrow">Case file ${esc(r.c.n)} · ${esc(r.c.year)}</div><h2 class="serif">${esc(r.c.title)}</h2>
     ${!r.reached && !r.na ? `<p class="muted">Not reached tonight.</p>` : `
     <div class="rrow"><span class="muted">Round 1</span>${bar(r.ta, r.na)}<span class="muted">${r.na} votes</span></div>
     <div class="rrow"><span class="muted">Re-vote</span>${bar(r.tb, r.nb)}<span class="muted">${r.nb ? r.nb + " votes" : "—"}</span></div>
     <div class="groups">${["b", "d", "n"].map((c) => `<div class="g"><h4><i class="sw ${CH[c].cls}"></i>${CH[c].label} (${r.groups[c].length})</h4><div class="who-list">${r.groups[c].map((x) => `<span>${avatar(x.p, "sm")}${esc(x.p.nick)}${x.sw ? ` <em title="Round 1: ${esc(CH[x.from].label)}">↺ was ${esc(CH[x.from].label.toLowerCase())}</em>` : ""}</span>`).join("") || `<span class="muted" style="background:none">—</span>`}</div></div>`).join("")}</div>`}
    </div></article>`).join("")}</div>`;
  }
  function confirmBox(title, body, yes, fn) {
    $("modal").innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="mt"><div class="card"><h2 class="serif" id="mt" style="margin:0 0 8px">${title}</h2><p class="muted">${body}</p><div class="console" style="justify-content:flex-end;margin-top:14px"><button class="ghost" id="mNo">Cancel</button><button class="pri" id="mYes">${yes}</button></div></div></div>`;
    $("mNo").onclick = () => ($("modal").innerHTML = "");
    $("mYes").onclick = () => { $("modal").innerHTML = ""; fn(); };
    $("mYes").focus();
  }

  /* ---------- render ---------- */
  function render() {
    headerMe();
    document.body.classList.toggle("showslide", showSlide);
    if (!game || !game.gameId) {
      view = "nogame";
      app.innerHTML = isAdmin
        ? `<div class="card center"><div class="eyebrow">Host setup</div><h1 class="serif" style="margin:6px 0">Set up tonight’s game</h1><p class="muted">This starts a fresh game for this meeting. Then pick your nickname and open the case files when everyone’s in.</p><button class="pri" id="setupBtn">Create the game</button></div>`
        : `<div class="card center"><h1 class="serif" style="margin:0 0 6px">The host hasn’t set up the game yet</h1><p class="muted">Keep this panel open. It will update by itself.</p></div>`;
      return;
    }
    const needJoin = !me() || editingProfile;
    const want = needJoin ? "join" : game.status === "results" ? "results" : game.status === "live" ? "live" : "lobby";
    music.sync(want === "lobby");
    if (want === "join") { if (view !== "join") { view = "join"; joinView(); } return; }
    if (want !== view) { view = want; ({ lobby: lobbyView, live: liveView, results: resultsView })[want](); }
    else if (want === "lobby") lobbyView();
    else if (want === "results") resultsView();
    if (want === "live") { renderStage(); renderNow(); renderDock(); renderRoster(); }
  }

  /* ---------- events ---------- */
  document.addEventListener("pointerdown", () => music.unlock());
  document.addEventListener("click", (e) => {
    const t = e.target.closest("button"); if (!t) return;
    if (t.dataset.av) { draft.avatar = t.dataset.av; refreshJoin(); return; }
    if (t.dataset.col) { draft.color = t.dataset.col; refreshJoin(); return; }
    if (t.dataset.vote) { const key = voteKey(SL[game.slide || 0]); if (key && !isAdmin && game.status === "live" && canVoteAt(game.slide || 0)) castVote(key, t.dataset.vote); return; }
    if (t.dataset.jump && isAdmin) { go(+t.dataset.jump); return; }
    if (t.dataset.kick && isAdmin) { const id = t.dataset.kick, p = players[id]; confirmBox("Remove player?", `${esc(p && p.nick)} will go back to the join screen.`, "Remove", () => safe(() => store.deletePlayer(id))); return; }
    switch (t.id) {
      case "setupBtn": setGame(newGameState()); break;
      case "startBtn": go(0); break;
      case "musicBtn": { const m = music.toggle(); t.textContent = m ? "🔇 Music off" : "🔊 Music on"; break; }
      case "prevBtn": go((game.slide || 0) - 1); break;
      case "nextBtn": go((game.slide || 0) + 1); break;
      case "debStart": { const i = game.slide || 0; const secs = debateSecs() || 180; setGame({ timers: { ...(game.timers || {}), [i]: { endsAt: Date.now() + secs * 1000, dur: secs * 1000 } } }); break; }
      case "claimStart": { const i = game.slide || 0; const secs = claimSecs() || 15; setGame({ timers: { ...(game.timers || {}), [i]: { endsAt: Date.now() + secs * 1000, dur: secs * 1000 } } }); break; }
      case "claimLock": { const i = game.slide || 0; setGame({ timers: { ...(game.timers || {}), [i]: { endsAt: Date.now() } } }); break; }
      case "debOpen": { const i = game.slide || 0; setGame({ timers: { ...(game.timers || {}), [i]: { open: true } } }); break; }
      case "tallyBtn": setGame({ tally: !game.tally }); break;
      case "notesBtn": showNotes = !showNotes; renderDock(); break;
      case "slideToggle": showSlide = !showSlide; document.body.classList.toggle("showslide", showSlide); renderNow(); renderStage(true); break;
      case "endBtn": confirmBox("End the game?", (game.slide || 0) < SL.length - 1 ? "You haven’t reached the last slide. Everyone will see the results for the case files covered so far." : "Everyone will see how the table voted on each theory.", "Show results", () => setGame({ status: "results", ended: (game.maxSlide || 0) < SL.length - 1 ? "early" : "complete" })); break;
      case "backBtn": setGame({ status: "live", ended: null }); break;
      case "newBtn": confirmBox("Start a new game?", "All votes from this game are cleared and players rejoin with one tap. This can’t be undone.", "Start new game", () => setGame(newGameState())); break;
      case "editMe": editingProfile = true; draft = { nick: "", avatar: AVATARS[0], color: COLORS[0] }; view = ""; render(); break;
      case "cancelEdit": editingProfile = false; view = ""; render(); break;
    }
  });
  document.addEventListener("change", (e) => {
    if (e.target.id === "jump" && isAdmin) go(+e.target.value);
    if (e.target.id === "claimSecs" && isAdmin) setGame({ claimSecs: +e.target.value });
    if (e.target.id === "debateSecs" && isAdmin) setGame({ debateSecs: +e.target.value });
  });
  document.addEventListener("input", (e) => {
    if (e.target.id === "nick") { draft.nick = e.target.value; $("pvName").textContent = draft.nick.trim() || "Your nickname"; $("nickErr").textContent = ""; }
  });
  document.addEventListener("submit", (e) => {
    if (e.target.id !== "joinForm") return; e.preventDefault();
    const nick = draft.nick.trim().replace(/\s+/g, " ");
    if (!nick) { $("nickErr").textContent = "Pick a nickname first."; return; }
    if (roster().some((p) => p.id !== uid && String(p.nick).toLowerCase() === nick.toLowerCase())) { $("nickErr").textContent = "Someone already took that nickname."; return; }
    const prev = players[uid];
    const doc = { gameId: gid(), nick, avatar: draft.avatar, color: draft.color, host: isAdmin, joinedAt: (prev && prev.gameId === gid() && prev.joinedAt) || Date.now() };
    players = { ...players, [uid]: doc }; editingProfile = false; view = ""; render();
    safe(() => store.setPlayer(uid, doc));
  });
  document.addEventListener("keydown", (e) => {
    if (!isAdmin || !game || game.status !== "live" || view !== "live") return;
    if (e.target.closest("input,select,textarea") || $("modal").innerHTML) return;
    if (e.key === "ArrowRight" || e.key === "PageDown") { e.preventDefault(); go((game.slide || 0) + 1); }
    if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); go((game.slide || 0) - 1); }
  });
  function refreshJoin() {
    document.querySelectorAll("[data-av]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.av === draft.avatar));
    document.querySelectorAll("[data-col]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.col === draft.color));
    const pv = document.querySelector(".preview .av"); if (pv) pv.outerHTML = avatar(draft, "lg");
  }
  let lastW = 0;
  const ro = new ResizeObserver((en) => { const w = Math.round(en[0].contentRect.width); if (w === lastW) return; lastW = w; if (view === "live" && game) renderStage(true); });
  function observeStage() { const st = $("stage"); if (st) { lastW = 0; ro.disconnect(); ro.observe(st); } }

  store.onChange(() => {
    const wasAdmin = isAdmin;
    isAdmin = store.isAdmin(); game = store.game(); players = store.players(); votes = store.votes();
    if (wasAdmin !== isAdmin && view !== "join") view = "";
    render();
  });
  // Debate countdown: tick the clocks, and re-render when the timer starts, ends or is reset.
  let lastTick = "", lastSec = -1;
  setInterval(() => {
    if (view !== "live" || !game) { lastTick = ""; return; }
    const i = game.slide || 0;
    if (SL[i].k !== "deb" && SL[i].k !== "claim") { lastTick = ""; return; }
    const ds = debState(i), t = game.timers && game.timers[i];
    const sig = [game.gameId, i, ds.phase, t && t.endsAt].join("|");
    if (sig !== lastTick) {
      // Round 1 ran out while the host was watching: move everyone on to the evidence slide.
      const wasRunning = lastTick === [game.gameId, i, "running", t && t.endsAt].join("|");
      lastTick = sig; lastSec = -1; render();
      if (wasRunning && ds.phase === "done") music.tick(0);
      if (wasRunning && ds.phase === "done" && SL[i].k === "claim" && isAdmin && game.status === "live" && (game.slide || 0) === i) { toast("Time’s up. Moving to the evidence."); go(i + 1); }
      return;
    }
    if (ds.phase === "running") {
      document.querySelectorAll("[data-clock]").forEach((el) => { el.textContent = fmtClock(ds.left); });
      // Round 1 and debate countdowns: tick out loud for the last 10 seconds (stops by itself when the slide changes).
      const sec = Math.ceil(ds.left / 1000);
      if (sec <= 10 && sec !== lastSec) { lastSec = sec; music.tick(sec); }
    }
  }, 250);
  app.innerHTML = "";
  render();
}
