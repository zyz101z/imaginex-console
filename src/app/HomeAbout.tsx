// The words on the home page. The console is an app (a splash, then a nickname prompt, then the shelf), so on
// its own it gives a search engine or an AI assistant almost nothing to read. This block is real, visible
// content rendered into the page's first HTML: what ImagineX is, every launched game with a sentence or two,
// and the questions people actually ask. It sits under the splash, under the nickname prompt and at the foot
// of the shelf, so it is on the page whichever of those a visitor (or a crawler) is looking at.
import { games } from "@/lib/games";
import { gameSeo } from "@/lib/gameSeo";

// gameSeo is the list of publicly launched games (never the local / unreleased registry entries)
const catalog = gameSeo
  .map((seo) => ({ seo, game: games.find((g) => g.id === seo.id) }))
  .filter((x): x is { seo: (typeof gameSeo)[number]; game: (typeof games)[number] } => Boolean(x.game));

export const publicGameCount = catalog.length;

export const faq: { q: string; a: string }[] = [
  {
    q: "Is ImagineX free?",
    a: `Yes. All ${catalog.length} games on ImagineX are free to play, start to finish. There is nothing to buy.`,
  },
  {
    q: "Do I need to download or install anything?",
    a: "No. Every game runs right in your web browser. Pick a game and it starts in a few seconds.",
  },
  {
    q: "Do I need an account?",
    a: "No account, email or password. You pick a nickname so your scores can go on the leaderboards, and that is all.",
  },
  {
    q: "Where is my progress saved?",
    a: "In the browser you play in. Come back in the same browser on the same device and your games pick up where you left off. Private or incognito windows forget everything when they close, so use a normal window if you want to keep your saves.",
  },
  {
    q: "What can I play ImagineX on?",
    a: "Any modern browser on a computer, with a keyboard and mouse. Many of the games also have touch controls and play on tablets and phones.",
  },
  {
    q: "What kinds of games are on ImagineX?",
    a: "A mix: sports management sims, arcade baseball, strategy and tower defense, idle and merge tycoons, a platform fighter, racing, platformers, 3D mini golf and a calm 3D fishing game. Some are quick arcade sessions and some are long games you build over weeks.",
  },
  {
    q: "Who makes the games?",
    a: "ImagineX is a small independent studio. Every game here is an original, designed and built for this console with the help of AI models. The history page tells the story of each one.",
  },
];

export const homeJsonLd = [
  {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "ImagineX",
    url: "https://www.imaginex.games",
    description: `A free web gaming console with ${catalog.length} original games that play instantly in the browser.`,
  },
  {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "ImagineX",
    url: "https://www.imaginex.games",
    logo: "https://www.imaginex.games/Imaginex.png",
  },
  {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  },
];

export default function HomeAbout({ showGames = true }: { showGames?: boolean }) {
  return (
    <section aria-label="About ImagineX" className="text-gray-300 text-left cursor-auto" onClick={(e) => e.stopPropagation()}>
      <div className="max-w-4xl mx-auto px-6 py-12">
        <h2 className="text-3xl font-bold text-white">Free browser games you can play right now</h2>
        <p className="mt-4 text-lg leading-relaxed text-gray-400">
          ImagineX is a free web gaming console: {catalog.length} original games on one shelf, each one a cartridge you
          click to play. Nothing to download, nothing to install and no account to make. Pick a nickname, pick a
          game, and you are playing in seconds.
        </p>
        <p className="mt-3 leading-relaxed text-gray-400">
          Your progress saves in your browser, your best scores go up on shared leaderboards, and new games and big
          updates land regularly. Run a football franchise, build a baseball club, defend a castle, merge pigs, conquer a map, catch a trophy fish, sink a putt
          on a 3D mini-golf course or settle it in a four-player brawl.
        </p>

        {showGames && (
          <>
            <h2 className="mt-12 text-2xl font-bold text-white">The games</h2>
            <ul className="mt-6 grid gap-x-10 gap-y-7 sm:grid-cols-2">
              {catalog.map(({ seo, game }) => (
                <li key={game.id}>
                  <h3 className="text-lg font-bold">
                    <a href={`/play/${game.id}`} style={{ color: game.color }} className="hover:underline">
                      {game.title}
                    </a>
                    <span className="ml-2 text-xs font-normal text-gray-500">{game.genre}</span>
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-gray-400">{seo.metaDescription}</p>
                </li>
              ))}
            </ul>
            <p className="mt-6 text-sm">
              <a href="/games" className="text-[var(--accent)] hover:underline">See every game on one page →</a>
            </p>
          </>
        )}

        <h2 className="mt-12 text-2xl font-bold text-white">How it works</h2>
        <ul className="mt-4 space-y-2 leading-relaxed text-gray-400">
          <li><strong className="text-gray-200">Instant.</strong> Every game runs in the browser tab you already have open.</li>
          <li><strong className="text-gray-200">Free.</strong> All of every game, with nothing to buy.</li>
          <li><strong className="text-gray-200">No sign-up.</strong> A nickname is all the console asks for.</li>
          <li><strong className="text-gray-200">Saves and leaderboards.</strong> Progress stays in your browser, and high scores are shared with everybody who plays.</li>
          <li><strong className="text-gray-200">Always growing.</strong> New games join the shelf and the old ones keep getting updates.</li>
        </ul>

        <h2 className="mt-12 text-2xl font-bold text-white">Questions</h2>
        <dl className="mt-4 space-y-5">
          {faq.map((f) => (
            <div key={f.q}>
              <dt className="font-bold text-gray-200">{f.q}</dt>
              <dd className="mt-1 leading-relaxed text-gray-400">{f.a}</dd>
            </div>
          ))}
        </dl>

        <h2 className="mt-12 text-2xl font-bold text-white">The story so far</h2>
        <p className="mt-4 leading-relaxed text-gray-400">
          ImagineX started as an idea for a game console that lives in a web page, and it has been growing a game at
          a time ever since. The <a href="/history" className="text-[var(--accent)] hover:underline">history of ImagineX</a>{" "}
          has the whole timeline: when each game launched, every major update, and how each one was built.
        </p>

        <nav aria-label="More on ImagineX" className="mt-10 border-t border-gray-800 pt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <a href="/games" className="text-gray-400 hover:text-white">All games</a>
          <a href="/history" className="text-gray-400 hover:text-white">History of ImagineX</a>
        </nav>
      </div>
    </section>
  );
}
