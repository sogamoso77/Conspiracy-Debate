# True Conspiracy: Case Files (Teams meeting app)

A live debate game for Microsoft Teams meetings, built from *Top Ten Conspiracy Theories – True Conspiracy.pptx*.

- The **meeting organizer** is the host. The host runs all 35 slides, can show the live tally, reads the speaker notes, and ends the game.
- **Everyone else** picks a nickname and avatar and votes *Believe it / Doubt it / Not sure* twice per theory: on the claim slide, then again after the debate.
- **Results**: when the host ends the game, at the end or early, everyone sees each theory's votes. The results show who voted which way, who switched sides, and four awards.

## How it works

| Piece | What it does | Cost |
|---|---|---|
| GitHub Pages | Hosts the game's web files | Free |
| Teams Live Share | Syncs slides, players and votes between everyone in the meeting | Free, included with Teams |
| Teams app package (`teams-app.zip`) | Adds True Conspiracy to meetings | — |

There's no server or database. Live Share keeps a meeting's game data for up to 24 hours (usually less than 6), then deletes it. **Screenshot the results** if you want to keep them.

## 1. Put the code on GitHub (about 5 minutes)

1. Create a new GitHub repository, for example `debate-night`. GitHub Pages sites are public on the internet. This one contains only the deck content and code, with no customer data and no secrets.
2. Upload every file in this folder to the repository's `main` branch, including the hidden `.github` folder.
   - Web upload: **Add file → Upload files**, then drag the folder contents in. If the `.github` folder doesn't come through, create `.github/workflows/deploy.yml` with **Add file → Create new file** and paste in its contents.
3. Go to **Settings → Pages**. Under **Build and deployment → Source**, choose **GitHub Actions**.
4. Go to **Actions**, open **Build and deploy True Conspiracy**, and select **Run workflow**. Wait for the green check, about 2 minutes.
   - If the first run fails at "Configure Pages" because Pages wasn't turned on yet, run it again after step 3.

The game is now live at `https://<your-account>.github.io/<repo>/`.

## 2. Try it before the meeting (preview mode)

Open the site in a normal browser. Outside Teams it runs in **preview mode**, which syncs only between tabs in the same browser:

- Tab 1: `https://<your-account>.github.io/<repo>/index.html?host=1` (the host)
- Tabs 2, 3 and so on: `https://<your-account>.github.io/<repo>/index.html` (players)
- Add `&panel=1` or `?panel=1` to see the narrow layout players get in the Teams side panel.

## 3. Get the Teams app package

The workflow builds `teams-app.zip` with your site's address already filled in. Download it from either place:

- `https://<your-account>.github.io/<repo>/teams-app.zip`, or
- the workflow run's page in **Actions**, under **Artifacts → teams-app**.

## 4. Add it to Teams (JourneyTeam IT)

Adding an app to JourneyTeam's Teams tenant is a Production change, so JT IT (Nate Johnson or Andrew Jones) does this step:

- **Option A:** in Teams, go to **Apps → Manage your apps → Upload an app → Submit an app to your org** and choose `teams-app.zip`. IT approves it in the Teams admin center.
- **Option B:** send IT the zip. They upload it in **Teams admin center → Teams apps → Manage apps → Upload new app**.

Ask IT to make sure the app is allowed for the people coming to True Conspiracy, through the app permission or app-centric management policies.

## 5. Run True Conspiracy

1. **Add the app to the meeting.** Open the meeting in Teams. Before or during it, select **Apps (+)**, find **True Conspiracy**, and select **Save**.
2. **Open the app.** In the meeting, select the **True Conspiracy** icon in the meeting toolbar to open the side panel.
3. **Share to stage (host).** In the side panel, select the **Share to stage** icon at the top so everyone sees the slides on the meeting stage.
4. **Create the game and join (host).** Select **Create the game**, then pick your nickname. You don't vote.
5. **Join (players).** Players open True Conspiracy from the meeting, pick a nickname and avatar, and vote in the panel or on the stage.
6. **Run the slides.** Use **Next / Prev**, the arrow keys, or the slide list. The case-files slide lets you jump straight to a theory.
7. **Reveal the results.** Select **End game & show results** when you're done. You can end early, and **New game** clears the votes.

## Notes

- **Who can host:** the meeting **organizer and co-organizers**. To let presenters host too, add `UserMeetingRole.presenter` to `HOST_ROLES` in `src/teams-store.js`.
- **Devices:** use Teams on Windows, Mac or the web. Live Share isn't supported on Teams mobile or on Teams Rooms devices, so people in a meeting room should join from a laptop.
- **Guests and external attendees:** whether they can open the app depends on JourneyTeam's Teams app policies. Test this with IT if outside guests will play.
- **Changing the content:** the slides come from `src/deck.js`, and the images are in `public/img/`. Commit a change to `main` and the site redeploys by itself. A new app package is only needed if the site's address changes.
- **Packages:** `@microsoft/live-share` 1.4.2 with `fluid-framework` 1.x and `@microsoft/teams-js` 2.23 or later, as Microsoft's compatibility table requires.

## Files

```
index.html             game page
config.html            Teams "add to meeting" page
privacy.html, terms.html  required by the Teams app manifest
src/game.js            game logic and screens
src/teams-store.js     Live Share sync, used in Teams
src/demo-store.js      preview mode, used outside Teams
src/deck.js            slide content from the deck
public/img/            slide images (AI-generated illustrations from the deck)
teams-app/             manifest template and icons
scripts/package-teams-app.mjs  builds the Teams manifest for your site address
.github/workflows/deploy.yml   builds, publishes to GitHub Pages, makes teams-app.zip
```
