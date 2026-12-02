// Builds the Teams app package folder (manifest + icons) for a given site URL.
// Usage: node scripts/package-teams-app.mjs https://<owner>.github.io/<repo>
// Output: dist/teams-app/ (zip it, or let the GitHub workflow zip it for you)
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs";

const arg = process.argv[2];
if (!arg || !/^https:\/\//.test(arg)) {
  console.error("Give the site's https address, e.g. https://contoso.github.io/debate-night");
  process.exit(1);
}
const base = arg.replace(/\/+$/, "");
const domain = new URL(base).host;
const tpl = readFileSync("teams-app/manifest.template.json", "utf8");
const manifest = tpl.replaceAll("{{BASE_URL}}", base).replaceAll("{{DOMAIN}}", domain);
JSON.parse(manifest); // fail loudly if the result isn't valid JSON
mkdirSync("dist/teams-app", { recursive: true });
writeFileSync("dist/teams-app/manifest.json", manifest);
copyFileSync("teams-app/color.png", "dist/teams-app/color.png");
copyFileSync("teams-app/outline.png", "dist/teams-app/outline.png");
console.log(`Teams app package prepared for ${base} (valid domain: ${domain})`);
