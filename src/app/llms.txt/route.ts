// /llms.txt: a plain-text guide to the site for AI assistants and anything else that would rather read
// markdown than a web app. Built from the same data as the game pages, so it never goes stale.
import { games } from "@/lib/games";
import { gameSeo } from "@/lib/gameSeo";
import { faq } from "../HomeAbout";

export const dynamic = "force-static";

const SITE = "https://www.imaginex.games";

export function GET() {
  const catalog = gameSeo.map((seo) => ({ seo, game: games.find((g) => g.id === seo.id) })).filter((x) => x.game);
  const lines = [
    "# ImagineX",
    "",
    `> ImagineX is a free web gaming console: ${catalog.length} original games that play instantly in the browser. No download, no install and no account. Progress saves in the browser and high scores go on shared leaderboards.`,
    "",
    "## Games",
    "",
    ...catalog.map(({ seo, game }) => `- [${game!.title}](${SITE}/play/${game!.id}): ${game!.genre}. ${seo.metaDescription}`),
    "",
    "## Pages",
    "",
    `- [Home: the console](${SITE}/): pick a nickname and play any game`,
    `- [All games](${SITE}/games): every game on one page with a description`,
    `- [History of ImagineX](${SITE}/history): when each game launched, every major update, and how each was built`,
    "",
    "## Questions",
    "",
    ...faq.flatMap((f) => [`### ${f.q}`, f.a, ""]),
  ];
  return new Response(lines.join("\n"), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
