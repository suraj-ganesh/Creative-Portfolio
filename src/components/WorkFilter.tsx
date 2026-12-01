"use client";

import { useState, useEffect } from "react";
import { usePathname } from "next/navigation";

type FilterKey = "all" | "video" | "poster";

const LABELS: Record<FilterKey, string> = {
  poster: "Poster",
  video: "Video",
  all: "All",
};

function PosterIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="2" y="3" width="20" height="18" rx="3" ry="3" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <polyline points="21 15 16 10 5 21" />
    </svg>
  );
}

function VideoIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polygon points="23 7 16 12 23 17 23 7" />
      <rect x="1" y="5" width="15" height="14" rx="3" ry="3" />
    </svg>
  );
}

function Label({ filterKey }: { filterKey: FilterKey }) {
  if (filterKey === "poster") return <PosterIcon />;
  if (filterKey === "video") return <VideoIcon />;
  return <>All</>;
}

export default function WorkFilter() {
  const pathname = usePathname();
  const isWorkPage = pathname === "/work";
  const [filter, setFilter] = useState<FilterKey>("all");
  const [showFilter, setShowFilter] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setShowFilter(window.scrollY > window.innerHeight * 0.3);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (!isWorkPage || !showFilter) return null;

  const handleSelect = (key: FilterKey) => {
    setFilter(key);
    window.dispatchEvent(new CustomEvent("work-filter-change", { detail: key }));
    // No hover on touch: collapse after picking so the pill fits again.
    if (window.matchMedia("(hover: none)").matches) setIsExpanded(false);
  };

  const button = (key: FilterKey, highlight: boolean) => (
    <button
      type="button"
      onClick={() => handleSelect(key)}
      aria-pressed={filter === key}
      aria-label={LABELS[key]}
      title={LABELS[key]}
      style={{
        width: "2.5em",
        height: "2.5em",
        flex: "0 0 2.5em",
        borderRadius: "50%",
        border: "none",
        padding: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: highlight ? "rgba(255,255,255,0.16)" : "transparent",
        color: "#ffffff",
        cursor: "pointer",
        fontFamily: "inherit",
        fontWeight: 500,
        fontSize: "0.9em",
        lineHeight: 1,
        transition: "background 0.25s ease",
      }}
    >
      <Label filterKey={key} />
    </button>
  );

  return (
    <div
      className="work-filter"
      style={{
        position: "fixed",
        top: "calc(var(--_special-units---global--padding, 1rem) + 3.6rem + max(4rem, 47px) + 2rem + 1rem)",
        right: "var(--_special-units---global--padding, 1rem)",
        zIndex: 92,
      }}
      onMouseEnter={() => setIsExpanded(true)}
      onMouseLeave={() => setIsExpanded(false)}
    >
      <div
        className="work-filter-pill"
        style={{
          position: "relative",
          width: isExpanded ? "9.6em" : "3em",
          height: "3em",
          borderRadius: "999px",
          background: "#1c1c1c",
          border: "1px solid rgba(255,255,255,0.14)",
          overflow: "hidden",
          transition: "width 0.32s cubic-bezier(0.4, 0, 0.2, 1)",
          boxShadow: "0 2px 12px rgba(0,0,0,0.18)",
        }}
        role="group"
        aria-label="Filter work by type"
      >
        {/* Expanded row: Poster, Video, All — All always last. The selected
            one carries the grey circle. */}
        <div
          aria-hidden={!isExpanded}
          style={{
            position: "absolute",
            top: 0,
            left: "0.25em",
            height: "100%",
            display: "flex",
            alignItems: "center",
            gap: "0.9em",
            opacity: isExpanded ? 1 : 0,
            transition: "opacity 0.18s ease",
            pointerEvents: isExpanded ? "auto" : "none",
          }}
        >
          {button("poster", filter === "poster")}
          {button("video", filter === "video")}
          {button("all", filter === "all")}
        </div>

        {/* Collapsed: a single circle at the right showing the active filter. */}
        <div
          aria-hidden={isExpanded}
          style={{
            position: "absolute",
            top: 0,
            right: "0.25em",
            height: "100%",
            display: "flex",
            alignItems: "center",
            opacity: isExpanded ? 0 : 1,
            transition: "opacity 0.18s ease",
            pointerEvents: isExpanded ? "none" : "auto",
          }}
        >
          {button(filter, false)}
        </div>
      </div>

      <style jsx>{`
        .work-filter {
          animation: work-filter-in 0.3s ease;
        }
        @keyframes work-filter-in {
          from {
            opacity: 0;
            transform: translateY(-8px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        .work-filter button:focus-visible {
          outline: 2px solid rgba(255, 255, 255, 0.7);
          outline-offset: -2px;
        }
      `}</style>
    </div>
  );
}
