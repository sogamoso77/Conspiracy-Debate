# True Conspiracy: Case Files

A live game for Microsoft Teams meetings. Ten conspiracy theories, each with a gut-check vote, the evidence, a timed debate, and a re-vote. The results show how the room voted and who changed their mind.

- **Host:** the meeting organizer (or co-organizer). Runs the slides, sets the timers, shows the live tally, reads the speaker notes, and ends the game.
- **Players:** everyone else picks a nickname and avatar, then votes *Believe it / Doubt it / Not sure* twice per theory.
- **Timers (host sets once in the lobby; they apply to every case file):**
  - *Round 1 lock-in:* No timer, 15 seconds, 30 seconds or 1 minute (default 15 seconds). Starts when the claim slide opens, locks votes at zero, then moves on to the evidence slide.
  - *Debate:* No timer, 1, 2, 3, 5 or 10 minutes (default 3). Starts when the debate slide opens, and voting opens when it ends.
  - Both tick out loud for the last 10 seconds.
- **Lobby music:** an original synthesized track plays in the lobby. Each person can mute it.
- **Results:** shown to everyone when the host ends the game. Each theory shows both votes, who voted which way, and who switched.

## How it's built

| Piece | Role |
|---|---|
| GitHub Pages | Hosts the static site (public) |
| Teams Live Share | Syncs slides, timers, players and votes (no server or database) |
| Teams app package | `teams-app.zip`, built by the workflow with this site's address filled in |

Live Share keeps a meeting's game data for up to 24 hours, then deletes it. **Screenshot the results** if you want to keep them.

## Deploy

1. Push to `main`. The **Build and deploy True Conspiracy** workflow builds the site and `teams-app.zip` and publishes both to GitHub Pages. Pages must be set to **Source: GitHub Actions** (Settings → Pages).
2. The site is at `https://<account>.github.io/<repo>/` and the package is at `/teams-app.zip` on that site.
3. Local build: `npm ci && npm run build`. Preview server: `npm run dev`.

## Try it without Teams (preview mode)

Outside Teams the app syncs only between tabs of one browser.

- Host tab: `.../index.html?host=1`
- Player tabs: `.../index.html`
- Narrow side-panel layout: add `panel=1`

## Add it to Teams

1. Teams → Apps → Manage your apps → Upload an app → Upload a custom app → choose `teams-app.zip`. (A custom-app policy or JT IT approval may be required.)
2. Use a **scheduled meeting with invitees** (not Meet now or a channel meeting). Open it, select **Apps (+)**, add **True Conspiracy**, and select **Save**.
3. In the meeting, open the app from the toolbar. The host selects **Share to stage** so everyone sees the slides, then **Create the game**.

## Limits

- Teams on Windows, Mac or the web. No Teams mobile or Teams Rooms devices.
- The host's device clock drives the timers; players' countdowns can be off by a second or two if their clocks differ.
- Anyone in the meeting can read other players' votes in the shared state. It is a game, not a secure ballot.
- Browsers allow sound only after a click or tap. Joining the lobby counts.
