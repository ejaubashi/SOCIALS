import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Avatar } from "./components/Avatar";
import { Composer } from "./components/Composer";
import { Cursor } from "./components/Cursor";
import { Dock } from "./components/Dock";
import { Orbit } from "./components/Orbit";
import { PostCard } from "./components/PostCard";
import { Sigil } from "./components/Sigil";
import { ShaderBackground } from "./components/ShaderBackground";
import { StoriesRail } from "./components/StoriesRail";
import { StoryViewer } from "./components/StoryViewer";
import { fuse } from "./lib/fuse";
import { VIBES } from "./lib/palette";
import { buildSeed } from "./lib/seed";
import { liveStories, useStore } from "./store";
import type { ComposerKind } from "./types";

const FILTERS = ["all", "thought", "meme"] as const;
const TICKER = [
  "hold to charge",
  "collide two posts",
  "scrub the ink",
  "no emoji",
  "stay weird",
];

const useHydrated = () =>
  useSyncExternalStore(useStore.persist.onFinishHydration, () =>
    useStore.persist.hasHydrated(),
  );

export default function App() {
  const hydrated = useHydrated();
  const { posts, stories, vibe, handle, seeded, sound } = useStore();
  const setHandle = useStore((s) => s.setHandle);
  const setSound = useStore((s) => s.setSound);
  const [orbit, setOrbit] = useState(false);
  const [armed, setArmed] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const focused = posts.find((p) => p.id === focus);

  const collide = async (id: string, drop?: boolean) => {
    if (!armed || (armed === id && !drop)) return setArmed(armed ? null : id);
    const [a, b] = [
      posts.find((p) => p.id === armed),
      posts.find((p) => p.id === id),
    ];
    setArmed(null);
    if (!a || !b || a === b) return;
    useStore.getState().addPost(await fuse(a, b));
    setOrbit(false);
    scrollTo({
      top: document.getElementById("feed")!.offsetTop - 80,
      behavior: "smooth",
    });
  };
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all");
  const [composer, setComposer] = useState<ComposerKind | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);

  const h = VIBES.find((v) => v.id === vibe)?.h ?? 130;
  useEffect(() => {
    document.documentElement.style.setProperty("--h", String(h));
  }, [h]);

  useEffect(() => {
    if (!hydrated || seeded) return;
    let live = true;
    buildSeed().then(
      (s) => live && useStore.getState().seed(s.posts, s.stories),
    );
    return () => {
      live = false;
    };
  }, [hydrated, seeded]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setArmed(null);
        setFocus(null);
      }
      if (composer || viewing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (
        (e.target as HTMLElement).closest("input, textarea, [contenteditable]")
      )
        return;
      const k = { t: "thought", m: "meme", s: "story" }[e.key.toLowerCase()] as
        ComposerKind | undefined;
      if (k) {
        e.preventDefault();
        setComposer(k);
      }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [composer, viewing]);

  const live = useMemo(() => liveStories(stories), [stories]);
  const shown = posts.filter((p) => filter === "all" || p.kind === filter);

  return (
    <>
      <ShaderBackground hue={h / 360} />
      <div className="grain" />
      <Cursor />

      <div className="relative z-10 mx-auto max-w-6xl px-5 pb-40">
        <header className="flex items-center justify-between py-5">
          <button
            onClick={() => setSound(!sound)}
            aria-pressed={sound}
            className={`glass flex items-center gap-2 rounded-full px-3 py-2 font-mono text-xs tracking-widest uppercase ${sound ? "text-accent" : "text-white/60"}`}
          >
            <Sigil id="tide" /> sound {sound ? "on" : "off"}
          </button>
          <label className="glass flex items-center gap-2 rounded-full py-1.5 pr-4 pl-1.5">
            <Avatar name={handle || "?"} />
            <span className="text-white/50">@</span>
            <input
              value={handle}
              aria-label="Your handle"
              maxLength={20}
              spellCheck={false}
              onChange={(e) =>
                setHandle(e.target.value.replace(/[^\w.]/g, "").toLowerCase())
              }
              className="-ml-2 w-36 bg-transparent text-sm font-bold outline-none"
            />
          </label>
        </header>

        <section className="pt-6 pb-10">
          <h1
            className="flex font-display text-[clamp(3.2rem,15.5vw,13rem)] leading-[0.85] font-extrabold tracking-tighter"
            aria-label="SOCIALS"
          >
            {"SOCIALS".split("").map((c, i) => (
              <motion.span
                key={i}
                aria-hidden
                initial={{ y: "110%", rotate: 25, opacity: 0 }}
                animate={{ y: 0, rotate: 0, opacity: 1 }}
                transition={{
                  delay: 0.08 * i,
                  type: "spring",
                  stiffness: 130,
                  damping: 13,
                }}
                whileHover={{
                  y: -18,
                  rotate: i % 2 ? 8 : -8,
                  color: "var(--color-accent)",
                }}
                className={`inline-block cursor-default ${i % 3 === 1 ? "outline-text" : ""}`}
              >
                {c}
              </motion.span>
            ))}
          </h1>
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.8 }}
            className="mt-6 max-w-xl text-lg text-white/75 sm:text-2xl"
          >
            Thoughts that replay how they were typed. Posts that fade unless you{" "}
            <em className="font-serif text-accent">charge</em> them. Collide two
            and see what survives.
          </motion.p>
        </section>
      </div>

      <div className="relative z-10 -rotate-2 scale-105 overflow-hidden bg-accent py-3 text-black">
        <div className="marquee flex w-max gap-8 font-display text-lg font-extrabold whitespace-nowrap uppercase">
          {[...TICKER, ...TICKER, ...TICKER, ...TICKER].map((t, i) => (
            <span key={i} className="flex items-center gap-8">
              {t} <Sigil id="spark" className="h-5 w-5" />
            </span>
          ))}
        </div>
      </div>

      <main className="relative z-10 mx-auto max-w-6xl px-5 pt-12 pb-40">
        <h2 className="mb-1 font-display text-xl font-extrabold uppercase">
          Stories
        </h2>
        <StoriesRail
          stories={live}
          onOpen={setViewing}
          onCreate={() => setComposer("story")}
        />

        <div
          id="feed"
          className="mt-10 mb-6 flex flex-wrap items-center justify-between gap-4"
        >
          <h2 className="font-display text-xl font-extrabold uppercase">
            The feed
          </h2>
          <span className="flex-1" />
          <button
            onClick={() => setOrbit(!orbit)}
            aria-pressed={orbit}
            className={`glass flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-bold ${orbit ? "text-accent" : "text-white/70 hover:text-white"}`}
          >
            <Sigil id="orbit" /> Orbit
          </button>
          <div className="glass flex rounded-full p-1">
            {FILTERS.map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                aria-pressed={filter === f}
                className={`relative rounded-full px-4 py-1.5 text-sm font-bold capitalize transition-colors ${filter === f ? "text-black" : "text-white/70 hover:text-white"}`}
              >
                {filter === f && (
                  <motion.span
                    layoutId="filter"
                    className="absolute inset-0 rounded-full bg-white"
                  />
                )}
                <span className="relative">
                  {f === "all" ? "all" : `${f}s`}
                </span>
              </button>
            ))}
          </div>
        </div>

        {orbit ? (
          <Orbit posts={shown} onOpen={setFocus} />
        ) : (
          <div className="columns-1 gap-5 sm:columns-2 lg:columns-3">
            <AnimatePresence mode="popLayout">
              {shown.map((p, i) => (
                <PostCard
                  key={p.id}
                  post={p}
                  index={i}
                  armed={armed}
                  onCollide={collide}
                />
              ))}
            </AnimatePresence>
          </div>
        )}
        {hydrated && seeded && !shown.length && (
          <p className="py-24 text-center font-display text-2xl font-extrabold text-white/40 uppercase">
            nothing here yet — make something
          </p>
        )}
      </main>

      <Dock onCreate={setComposer} />

      {armed && (
        <div
          role="status"
          className="glass fixed top-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-full py-2 pr-2 pl-4 text-sm font-bold whitespace-nowrap"
        >
          <Sigil id="orbit" className="h-4 w-4 text-accent" /> pick a second
          post to collide
          <button
            onClick={() => setArmed(null)}
            className="rounded-full bg-white/10 px-3 py-1 text-xs hover:bg-white/20"
          >
            cancel
          </button>
        </div>
      )}
      {focused && (
        <div
          className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/70 p-5 backdrop-blur-md"
          onClick={() => setFocus(null)}
        >
          <div className="w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <PostCard post={focused} index={0} />
          </div>
        </div>
      )}

      <AnimatePresence>
        {composer && (
          <Composer
            key="composer"
            initial={composer}
            onClose={() => setComposer(null)}
          />
        )}
        {viewing && (
          <StoryViewer
            key="viewer"
            stories={live}
            startId={viewing}
            onClose={() => setViewing(null)}
          />
        )}
      </AnimatePresence>
    </>
  );
}
