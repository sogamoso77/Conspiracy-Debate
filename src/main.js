import { startGame } from "./game.js";

const params = new URLSearchParams(location.search);
const inTeams = params.get("inTeams") === "1";

function fail(title, detail) {
  document.getElementById("app").innerHTML =
    `<div class="card center"><h1 class="serif" style="margin:0 0 6px"></h1><p class="muted"></p></div>`;
  document.querySelector("#app h1").textContent = title;
  document.querySelector("#app p").textContent = detail;
}

(async () => {
  try {
    if (inTeams) {
      const { createTeamsStore } = await import("./teams-store.js");
      const store = await Promise.race([
        createTeamsStore(),
        new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 30000)),
      ]);
      startGame(store, { frame: store.frame });
    } else {
      const { createDemoStore } = await import("./demo-store.js");
      const store = createDemoStore();
      startGame(store, {
        frame: store.frame,
        banner: `<b>Preview mode.</b> This only syncs between tabs in this browser. Add <code>?host=1</code> to the address in one tab to be the host. In Teams, open True Conspiracy from the meeting instead.`,
      });
    }
  } catch (e) {
    console.error(e);
    fail(
      "Couldn’t join the meeting’s game",
      e && e.message === "timeout"
        ? "Live Share didn’t answer. Close the True Conspiracy panel and open it again. Live Share works in Teams on Windows, Mac and the web."
        : "Close the True Conspiracy panel and open it again. If it keeps happening, ask the organizer to check the app setup. (" + (e && e.message ? e.message : e) + ")"
    );
  }
})();
