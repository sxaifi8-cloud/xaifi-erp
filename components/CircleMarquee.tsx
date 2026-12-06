"use client";

import Link from "next/link";
import { useState } from "react";

export interface MarqueeItem {
  id: string;
  name: string;
  image?: string | null;
  href: string;
  active?: boolean;
}

interface CircleMarqueeProps {
  title: string;
  items: MarqueeItem[];
  /** Seconds each item spends crossing the screen. Higher = slower. */
  secondsPerItem?: number;
}

const FALLBACK_TINTS = [
  "bg-blue-100 text-blue-700",
  "bg-indigo-100 text-indigo-700",
  "bg-emerald-100 text-emerald-700",
  "bg-amber-100 text-amber-700",
  "bg-rose-100 text-rose-700",
  "bg-cyan-100 text-cyan-700",
];

function Circle({ item }: { item: MarqueeItem }) {
  return (
    <>
      <span
        className={`cm-circle ${
          item.active
            ? "ring-2 ring-blue-600 ring-offset-2"
            : "ring-1 ring-slate-200"
        } ${
          item.image
            ? "bg-white"
            : FALLBACK_TINTS[item.name.charCodeAt(0) % FALLBACK_TINTS.length]
        }`}
      >
        {item.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.image}
            alt={item.name}
            loading="lazy"
            draggable={false}
          />
        ) : (
          <span className="text-lg font-extrabold">
            {item.name.charAt(0).toUpperCase()}
          </span>
        )}
      </span>
      <span
        className={`cm-label ${item.active ? "text-blue-700" : "text-slate-700"}`}
      >
        {item.name}
      </span>
    </>
  );
}

export default function CircleMarquee({
  title,
  items,
  secondsPerItem = 3,
}: CircleMarqueeProps) {
  const [showAll, setShowAll] = useState(false);

  if (!items || items.length === 0) return null;

  // Repeat short lists until they are wide enough to fill the screen,
  // then render the whole set twice so the -50% loop is seamless.
  const MIN_ITEMS = 8;
  const base =
    items.length >= MIN_ITEMS
      ? items
      : Array.from(
          { length: Math.ceil(MIN_ITEMS / items.length) },
          () => items
        ).flat();
  const duration = Math.max(18, base.length * secondsPerItem);

  return (
    <section className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3.5">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-extrabold text-slate-900">{title}</h2>
        {items.length > 4 && (
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="text-xs font-bold text-blue-600 hover:underline"
          >
            {showAll ? "Show less" : "See more"}
          </button>
        )}
      </div>

      {showAll ? (
        <div className="grid grid-cols-4 gap-y-3 sm:grid-cols-5">
          {items.map((item) => (
            <Link
              key={item.id}
              href={item.href}
              prefetch={false}
              className="cm-item cm-item-grid"
            >
              <Circle item={item} />
            </Link>
          ))}
        </div>
      ) : (
        <div className="cm-viewport">
          <div
            className="cm-track"
            style={{ animationDuration: `${duration}s` }}
          >
            {[0, 1].map((copy) =>
              base.map((item, i) => (
                <Link
                  key={`${copy}-${i}-${item.id}`}
                  href={item.href}
                  prefetch={false}
                  aria-hidden={copy === 1 ? true : undefined}
                  tabIndex={copy === 1 ? -1 : undefined}
                  className="cm-item"
                >
                  <Circle item={item} />
                </Link>
              ))
            )}
          </div>
        </div>
      )}

      <style>{`
        .cm-viewport { overflow: hidden; width: 100%; }
        .cm-track {
          display: flex;
          width: max-content;
          animation-name: cm-scroll-left;
          animation-timing-function: linear;
          animation-iteration-count: infinite;
        }
        .cm-viewport:hover .cm-track,
        .cm-viewport:active .cm-track,
        .cm-viewport:focus-within .cm-track { animation-play-state: paused; }
        .cm-item {
          display: flex;
          flex-direction: column;
          align-items: center;
          flex: none;
          width: 68px;
          margin-right: 14px;
          text-decoration: none;
        }
        .cm-item-grid { margin-right: 0; width: auto; }
        .cm-circle {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 60px;
          height: 60px;
          border-radius: 9999px;
          overflow: hidden;
          transition: transform 0.15s ease;
        }
        .cm-item:active .cm-circle { transform: scale(0.94); }
        .cm-circle img { width: 100%; height: 100%; object-fit: cover; }
        .cm-label {
          margin-top: 5px;
          max-width: 68px;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          font-size: 10px;
          font-weight: 700;
          text-align: center;
        }
        @keyframes cm-scroll-left {
          from { transform: translateX(0); }
          to { transform: translateX(-50%); }
        }
        @media (prefers-reduced-motion: reduce) {
          .cm-track { animation: none; }
          .cm-viewport { overflow-x: auto; }
        }
      `}</style>
    </section>
  );
}