"use client";

import { useEffect, useRef, useState } from "react";
import { profile } from "@/data/profile";
import { projects } from "@/data/projects";
import { defaultOrbitCards, type OrbitCard } from "@/data/orbitTiles";
import { useTheme } from "@/lib/theme";
import { mediaUrl } from "@/lib/media";

const HERO_MARK_SRC = "/images/hero-mark.png";
const HERO_MARK_WHITE_SRC = "/images/hero-mark-white.png";

/** True on phones / coarse pointers / Save-Data — flips after mount (no SSR mismatch). */
function useIsMobile(): boolean {
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 991px)");
    const coarse = window.matchMedia("(pointer: coarse)");
    const update = () => setMobile(mq.matches || coarse.matches);
    update();
    mq.addEventListener("change", update);
    coarse.addEventListener("change", update);
    return () => {
      mq.removeEventListener("change", update);
      coarse.removeEventListener("change", update);
    };
  }, []);
  return mobile;
}

/**
 * Orbit tile: poster <img> until the tile nears the viewport, then swaps
 * in the compressed video which keeps running (muted loop). Mobile stays
 * lite — only the front tile streams video, the rest keep their posters
 * (tap opens the modal player). Desktop plays every tile like before.
 */
function OrbitTileMedia({ card, eager }: { card: OrbitCard; eager: boolean }) {
  const isMobile = useIsMobile();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(eager);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Observe visibility — only fetch/decode video when actually on screen.
  useEffect(() => {
    if (inView) return;
    const el = wrapRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setInView(true);
          io.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [inView]);

  // Pause offscreen videos, resume when scrolled back — tiles keep running
  // while visible instead of stalling after one play. Gated on orbit-ready
  // so nothing decodes/plays before the stage positions it (first-load
  // flash guard); the ready-watcher below handles the initial play.
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !inView) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (!v.closest("[data-orbit-tiles-init][data-orbit-ready]")) return;
        const vis = entries[0]?.isIntersecting;
        try {
          if (vis) void v.play().catch(() => {});
          else v.pause();
        } catch {
          /* ignore */
        }
      },
      { threshold: 0.1 },
    );
    io.observe(v);
    return () => io.disconnect();
  }, [inView]);

  // Initial play: wait until the orbit stage positions tiles, then play if
  // visible. Pre-ready the tile shows its poster (never motion).
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !inView) return;
    let raf = 0;
    let dead = false;
    const tryPlay = () => {
      if (dead) return;
      if (v.closest("[data-orbit-tiles-init][data-orbit-ready]")) {
        try {
          const io = new IntersectionObserver(
            (entries) => {
              if (entries[0]?.isIntersecting) {
                try {
                  void v.play().catch(() => {});
                } catch {
                  /* ignore */
                }
              }
              io.disconnect();
            },
            { threshold: 0 },
          );
          io.observe(v);
        } catch {
          /* ignore */
        }
        return;
      }
      raf = requestAnimationFrame(tryPlay);
    };
    raf = requestAnimationFrame(tryPlay);
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
    };
  }, [inView]);

  const showVideo = Boolean(card.videoSrc) && inView && (!isMobile || eager);
  // Only the eager (first) tile preloads metadata; others wait for intersection
  // to avoid blocking InitialLoader with 12+ simultaneous video metadata loads.
  const preload = eager && !isMobile ? "metadata" : "none";
  return (
    <div ref={wrapRef} style={{ width: "100%", height: "100%" }}>
      {showVideo ? (
        <video
          ref={videoRef}
          src={mediaUrl(card.videoSrc, { mobile: isMobile })}
          poster={card.image}
          muted
          loop
          playsInline
          preload={preload}
          aria-label={card.title}
          className="cover-image"
          disablePictureInPicture
        />
      ) : (
        <img
          src={card.image}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          alt={card.title}
          className="cover-image"
        />
      )}
    </div>
  );
}

export default function Hero() {
  // Custom motion mark with totem fallback: if the artist-supplied SVG
  // asset fails to decode (or decodes to a blank frame, which does NOT
  // fire img onError), fall back to the inline totem so the hero never
  // shows an empty/broken mark.
  const [markOk, setMarkOk] = useState(true);
  // White mark on dark theme (mode 4) so the logo stays visible.
  const { mode } = useTheme();
  const isDark = mode === "4";
  // SVG rasterization can lag behind img onLoad by a frame, so verify
  // after paint settles instead of synchronously in the handler.
  const queueMarkCheck = (el: HTMLImageElement) => {
    requestAnimationFrame(() =>
      requestAnimationFrame(() =>
        window.setTimeout(() => verifyMark(el), 120),
      ),
    );
  };
  const verifyMark = (el: HTMLImageElement | null) => {
    if (!el) {
      setMarkOk(false);
      return;
    }
    try {
      const c = document.createElement("canvas");
      c.width = 48;
      c.height = 48;
      const ctx = c.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(el, 0, 0, 48, 48);
      const d = ctx.getImageData(0, 0, 48, 48).data;
      let alpha = 0;
      for (let i = 3; i < d.length; i += 16) alpha += d[i];
      if (alpha === 0) setMarkOk(false);
    } catch {
      setMarkOk(false);
    }
  };
  const featured = projects.filter((p) => p.featured && !p.hideFromHome);
  // Horizontal sources (16:9) — everything else in the library is
  // vertical 720x1280 / 1080x1920, i.e. native 9:16.
  const HORIZONTAL_SLUGS = new Set([
    "short-film-cut", // dino dai.mp4 — 1280x720
    "marketing-promo-edit", // class1.mp4 — 1276x718
  ]);
  const orbitCards: OrbitCard[] =
    defaultOrbitCards.length > 0
      ? defaultOrbitCards
      : featured.map((p) => ({
          title: p.title,
          image: p.coverImage,
          link: `/works/${p.slug}`,
          videoSrc: p.videoSrc,
          aspect: (HORIZONTAL_SLUGS.has(p.slug)
            ? "16:9"
            : "9:16") as "16:9" | "9:16",
        }));
  // Clicking a tile opens a modal player with sound. The orbit tiles
  // themselves stay muted (autoplay with sound is blocked without a
  // user gesture) — the click IS the gesture, so the modal can autoplay
  // unmuted.
  const [activeCard, setActiveCard] = useState<OrbitCard | null>(null);
  useEffect(() => {
    if (!activeCard) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.body.classList.add("is-lightbox-open");
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveCard(null);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.classList.remove("is-lightbox-open");
      window.removeEventListener("keydown", onKey);
    };
  }, [activeCard]);

  return (
    <section className="intro">
      <div className="intro-inner">
        <div className="w-layout-grid grid">
          {/* Preloader / Logo Cell */}
          <div
            data-preloader="progress"
            id="w-node-abaa122c-64c0-5bbc-efd8-fe75eb629930-ef9a5cf3"
            className="progress-wrap"
          >
            <div
              data-logo-goo=""
              data-intro-step="1"
              data-reveal-delay="0.25"
              className="icon-wrap is-logo"
              // Staged hidden until the intro wires it (blob morph) — without
              // this the raw mark flashes for a beat on the hero swap, since
              // the base CSS only pre-hides [data-reveal] hooks. Cleared by
              // wireLogoGoo initial + revealHeroInstant fallback. Full Hero
              // only; HeroLite (mobile) is untouched.
              style={{ visibility: "hidden" }}
            >
              {markOk ? (
                <img
                  src={isDark ? HERO_MARK_WHITE_SRC : HERO_MARK_SRC}
                  alt="Suraj Ganesh — motion mark"
                  width={491}
                  height={457}
                  ref={(el) => {
                    // SSR/hydration can complete the image before React
                    // attaches onLoad — check eagerly on mount too.
                    if (el && el.complete && el.naturalWidth > 0)
                      queueMarkCheck(el);
                  }}
                  onLoad={(e) => queueMarkCheck(e.currentTarget)}
                  onError={() => setMarkOk(false)}
                  style={{ width: "100%", height: "auto", display: "block" }}
                />
              ) : (
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="100%"
                  viewBox="0 0 95 160"
                  fill="none"
                  preserveAspectRatio="none"
                  className="svg"
                >
                  <path
                    d="M20.064 1.6663C22.0173 1.32437 25.2528 1.28553 30.4712 2.37724C41.3446 4.65309 52.9548 14.991 55.1089 17.2669C57.2584 19.5425 63.8639 29.5439 67.2037 33.5735C70.5434 37.6031 73.399 52.1129 75.1255 54.0159C76.8525 55.9201 82.8245 67.6086 81.2681 74.9612C79.7116 82.3143 80.8632 86.9047 85.8335 89.3294C90.8038 91.7585 92.957 87.4274 92.399 91.2727C91.8059 97.3185 89.0206 97.1305 86.4615 102.431C84.4341 106.631 84.4074 110.035 84.4859 111.267C84.5076 111.613 84.4639 111.955 84.3462 112.283C83.8666 113.638 82.629 117.195 82.5679 117.918C82.4933 118.814 77.911 131.91 74.9595 133.703C72.2259 135.361 67.2036 139.946 66.4751 140.617C66.4141 140.67 66.3614 140.723 66.3091 140.784C65.4622 141.737 57.7371 150.331 51.4332 155.684C44.7539 161.357 41.6365 159.415 40.3765 158.893C39.1214 158.373 35.7294 155.039 35.7027 155.013L29.2457 147.997C29.2457 147.997 18.4854 135.273 15.7037 119.339C13.3276 105.738 5.7855 85.3936 3.6314 79.7278C3.31748 78.8947 3.45261 77.9601 3.99761 77.263C7.09727 73.3034 6.71385 64.2535 6.64409 62.8636C6.56085 61.35 1.55113 49.0909 3.60893 47.5257C5.66305 45.962 6.49793 37.5167 6.50444 37.4505C6.50444 37.4505 8.64944 19.9949 11.6578 14.9261C11.9193 14.4788 12.3115 14.1102 12.7955 13.9173C15.3983 12.8869 16.5975 7.66517 17.0728 4.74052C17.3257 3.17956 18.5162 1.93377 20.064 1.6663ZM47.7915 73.969C44.286 73.9691 41.4263 76.7465 41.2681 80.2327L23.4078 80.888C23.0007 77.654 20.2574 75.1528 16.9312 75.1526C13.3241 75.1526 10.4 78.0934 10.4 81.721C10.4002 85.3484 13.3243 88.2893 16.9312 88.2893C20.1605 88.2891 22.8407 85.9311 23.3667 82.8343L41.4634 82.1682C42.1848 85.0066 44.7445 87.1057 47.7915 87.1057C51.3983 87.1055 54.3225 84.1646 54.3228 80.5374C54.3228 76.9099 51.3985 73.9692 47.7915 73.969Z"
                    fill="currentColor"
                    data-morph-final=""
                    className="path"
                  ></path>
                </svg>
              )}
            </div>
            <div data-preloader="text-1" data-intro-step="4" className="p1 events-auto">
              {profile.role.split("&")[0]}
              <br />&amp; {profile.role.split("&")[1] || "Developer"}
            </div>
          </div>

          {/* Name headings (empty meta spacer preserves the original
              44.25vh drop so the name sits at the bottom on load) */}
          <div
            id="w-node-_1b6f1581-6773-0695-794b-998a67dcf734-ef9a5cf3"
            className="hero-heading-wrap"
          >
            <div className="hero-meta" aria-hidden="true" />
            <div className="heading-group-wrap">
              <h1 data-reveal="text" data-intro-step="3" data-reveal-delay="0.55" className="h1">
                {profile.firstName}
              </h1>
              <h1 data-reveal="text" data-intro-step="3" data-reveal-delay="0.65" className="h1">
                {profile.lastName}
              </h1>
            </div>
          </div>

          {/* Main Hero Headings - appear only after Suraj Ganesh */}
          {/* Main Hero Headings - appear after Suraj Ganesh intro */}
          <div
            id="w-node-_5ab48863-5061-473e-95d0-d0f92d1f9d5f-ef9a5cf3"
            className="heading-group-wrap mt-8"
          >
            <h1 data-reveal="text" data-intro-step="4" className="h1">
              {profile.heroHeadings.line1}
            </h1>
            <h1 data-reveal="text" data-intro-step="4" className="h1">
              {profile.heroHeadings.line2}
            </h1>
            <h1 data-reveal="text" data-intro-step="4" className="h1">
              {profile.heroHeadings.line3}
            </h1>
          </div>

          {/* Lower hero texts - appear after Suraj Ganesh (step 4) */}
          <div
            id="w-node-ce00d9c2-292e-44fb-6f7b-d9a01f73fd22-ef9a5cf3"
            className="heading-group-wrap mt-8 events-auto"
          >
            <h1 data-reveal="text" data-intro-step="4" className="h1">
              {profile.heroHeadings.line4}
            </h1>
            <h1 data-reveal="text" data-intro-step="4" className="h1">
              {profile.heroHeadings.line5.split(" ")[0]}
            </h1>
            <h1 data-reveal="text" data-intro-step="4" className="h1">
              {profile.heroHeadings.line5.split(" ")[1] || "dev."}
            </h1>
            <h1
              data-reveal="text"
              data-intro-step="4"
              className="h1 left-offset-120 mb-104"
            >
              {profile.heroHeadings.line5.split(" ")[2] || ""}
            </h1>
          </div>

          <div
            data-reveal="clip-down"
            data-intro-step="2"
            id="w-node-_1f514f62-4633-54c7-6939-4da391c4f490-ef9a5cf3"
            className="spacer mt-8"
          ></div>

          {/* Bio statement */}
          <div
            data-reveal="text"
            id="w-node-b3ffe939-77a9-9ffd-556a-a54954be4b55-ef9a5cf3"
            className="p1 mb-104 events-auto"
          >
            {profile.heroBio}
          </div>

          {/* Motto / Bottom Headline */}
          <h1
            data-reveal="text"
            id="w-node-_795aae42-750b-b740-f810-4b4a40ef7352-ef9a5cf3"
            className="h1 events-auto"
          >
            {profile.heroMotto.line1}
          </h1>
          <h1
            data-reveal="text"
            id="w-node-_9eb95de1-11ff-94e8-fae3-7237a73fd2cf-ef9a5cf3"
            className="h1 events-auto"
          >
            {profile.heroMotto.line2}
          </h1>
          <div
            id="w-node-_795aae42-750b-b740-f810-4b4a40ef7351-ef9a5cf3"
            className="heading-group-wrap offset-16 events-auto"
          >
            <h1 data-reveal="text" className="h1">
              {profile.heroMotto.line3}
            </h1>
            <h1 data-reveal="text" className="h1">
              {profile.heroMotto.line4}
            </h1>
          </div>

          <div
            data-reveal="clip-down"
            data-intro-step="2"
            id="w-node-_63bb6d4f-5751-e85f-33f0-e0419eee53d2-ef9a5cf3"
            className="spacer mt-8"
          ></div>
          <div
            data-reveal="text"
            id="w-node-dcd49ee0-e90c-2ffe-cf7c-21f57ae4ce38-ef9a5cf3"
            className="p1 mt-240 events-auto"
          >
            © {profile.copyrightYear.replace("‘", "'")}
          </div>
        </div>
      </div>

      {/* Interactive Fluid Three.js Canvas & 3D Orbit Cards */}
      <div className="reveal-block-wrap">
        <div data-fluid-reveal="" className="reveal-block">
          <canvas data-fluid-canvas="" className="fluid-canvas"></canvas>
          <div data-orbit-tiles-init="" className="orbit-tiles">
            <div
              data-orbit-tiles-collection=""
              className="orbit-tiles__collection w-dyn-list"
            >
              <div
                data-orbit-tiles-list=""
                role="list"
                className="orbit-tiles__list w-dyn-items"
              >
{orbitCards.map((card, idx) => {
                  const isActive = card.videoSrc || card.mediaType === "poster";
                  return (
                    <div
                      key={card.title + idx}
                      data-orbit-tiles-item=""
                      role={isActive ? "button" : "listitem"}
                      tabIndex={isActive ? 0 : undefined}
                      aria-label={isActive
                        ? `${card.title} — ${card.mediaType || "video"}`
                        : card.title
                      }
                      title={isActive
                        ? `${card.title} — click to view`
                        : card.title
                      }
                      className="orbit-tiles__item w-dyn-item"
                      style={isActive ? { cursor: "pointer" } : undefined}
                      onClick={() => {
                        if (isActive) setActiveCard(card);
                      }}
                      onKeyDown={(e) => {
                        if (isActive && (e.key === "Enter" || e.key === " ")) {
                          e.preventDefault();
                          setActiveCard(card);
                        }
                      }}
                    >
                      <div
                        className={`demo-card${card.aspect === "16:9" ? " is-landscape" : (card.aspect === "3:4" ? " is-poster" : " is-portrait")}`}
                        style={{
                          aspectRatio: card.aspect === "16:9" ? "16 / 9" : (card.aspect === "3:4" ? "3 / 4" : "9 / 16"),
                        }}
                      >
                        <div className={`orbit-tile-type-badge ${card.mediaType || "video"}`}>
                          {card.mediaType || "video"}
                        </div>
                        <OrbitTileMedia card={card} eager={idx === 0} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Click-for-sound player: unmuted + controls, autoplay allowed
          because the tile click counts as the user gesture. */}
      {activeCard && (activeCard.videoSrc || activeCard.mediaType === "poster") && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${activeCard.title} — ${activeCard.mediaType || "video"} viewer`}
          onClick={() => setActiveCard(null)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 200,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(0,0,0,0.88)",
            padding: "4vmin",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width:
                activeCard.aspect === "16:9"
                  ? "min(1100px, 92vw)"
                  : activeCard.aspect === "3:4"
                  ? "min(600px, 48vw)"
                  : "min(420px, 92vw)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "baseline",
                justifyContent: "space-between",
                gap: 16,
                marginBottom: 12,
              }}
            >
              <div className="p1" style={{ color: "#fff" }}>
                {activeCard.title}
                {activeCard.mediaType === "poster" && (
                  <span style={{ opacity: 0.6, fontSize: "0.8em" }}> — poster</span>
                )}
              </div>
              <button
                onClick={() => setActiveCard(null)}
                aria-label="Close viewer"
                className="p1"
                style={{
                  color: "#fff",
                  background: "transparent",
                  border: "1px solid rgba(255,255,255,0.4)",
                  borderRadius: 999,
                  padding: "6px 18px",
                  cursor: "pointer",
                }}
              >
                Close
              </button>
            </div>
            {activeCard.videoSrc ? (
              <video
                key={activeCard.videoSrc}
                src={mediaUrl(activeCard.videoSrc)}
                poster={activeCard.image}
                controls
                autoPlay
                playsInline
                preload="auto"
                style={{
                  width: "100%",
                  maxHeight: "76vh",
                  background: "#000",
                  display: "block",
                  objectFit: "contain",
                  aspectRatio:
                    activeCard.aspect === "16:9" ? "16 / 9" : "9 / 16",
                }}
              />
            ) : (
              <img
                src={activeCard.image}
                alt={activeCard.title}
                style={{
                  width: "100%",
                  maxHeight: "76vh",
                  background: "#000",
                  display: "block",
                  objectFit: "contain",
                  aspectRatio:
                    activeCard.aspect === "16:9" ? "16 / 9" : (activeCard.aspect === "3:4" ? "3 / 4" : "9 / 16"),
                }}
              />
            )}
          </div>
        </div>
      )}
    </section>
  );
}
