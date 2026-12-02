import { app, pages } from "@microsoft/teams-js";

(async () => {
  await app.initialize();
  pages.config.registerOnSaveHandler(async (saveEvent) => {
    try {
      const contentUrl = new URL("./index.html?inTeams=1", location.href).href;
      await pages.config.setConfig({
        contentUrl,
        websiteUrl: new URL("./index.html", location.href).href,
        entityId: "debate-night",
        suggestedDisplayName: "True Conspiracy",
      });
      saveEvent.notifySuccess();
    } catch (e) {
      saveEvent.notifyFailure(String(e && e.message ? e.message : e));
    }
  });
  pages.config.setValidityState(true);
})();
