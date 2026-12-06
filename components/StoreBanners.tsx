"use client";

import Link from "next/link";
import React, { useEffect, useMemo, useRef, useState } from "react";

export interface StoreBanner {
  id: string;
  placement: "hero" | "promo";
  section_title: string | null;
  title: string | null;
  image_url: string;
  link_url: string | null;
  sort_order: number;
}

// Cloudinary optimisation (auto format/quality/width). Other URLs pass through.
function optimize(url: string, width: number) {
  if (!url.includes("res.cloudinary.com") || !url.includes("/upload/")) {
    return url;
  }
  return url.replace("/upload/", `/upload/f_auto,q_auto,w_${width},c_limit/`);
}

function BannerLink({
  banner,
  className,
  children,
}: {
  banner: StoreBanner;
  className?: string;
  children: React.ReactNode;
}) {
  const href = banner.link_url?.trim();
  if (!href) return <div className={className}>{children}</div>;
  if (/^https?:\/\//i.test(href)) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={className}
      >
        {children}
      </a>
    );
  }
  return (
    <Link href={href.startsWith("/") ? href : `/${href}`} className={className}>
      {children}
    </Link>
  );
}

const HIDE_SCROLLBAR =
  "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

/** Full-width banner slider shown at the top of the storefront. */
export function HeroSlider({ banners }: { banners: StoreBanner[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (banners.length < 2) return;
    const timer = setInterval(() => {
      const el = ref.current;
      if (!el) return;
      const next = (index + 1) % banners.length;
      el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
    }, 4500);
    return () => clearInterval(timer);
  }, [index, banners.length]);

  const onScroll = () => {
    const el = ref.current;
    if (!el || el.clientWidth === 0) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    if (i !== index) setIndex(i);
  };

  if (banners.length === 0) return null;

  return (
    <div className="relative overflow-hidden rounded-2xl shadow-sm">
      <div
        ref={ref}
        onScroll={onScroll}
        className={`flex snap-x snap-mandatory overflow-x-auto ${HIDE_SCROLLBAR}`}
      >
        {banners.map((b, i) => (
          <BannerLink
            key={b.id}
            banner={b}
            className="block w-full shrink-0 snap-center"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={optimize(b.image_url, 1200)}
              alt={b.title || "Offer"}
              loading={i === 0 ? "eager" : "lazy"}
              draggable={false}
              className="aspect-[12/5] w-full bg-slate-100 object-cover"
            />
          </BannerLink>
        ))}
      </div>

      {banners.length > 1 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center gap-1.5">
          {banners.map((b, i) => (
            <span
              key={b.id}
              className={`h-1.5 rounded-full transition-all ${
                i === index ? "w-5 bg-white" : "w-1.5 bg-white/60"
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/** Titled banner rows ("Get Flash Fiber  ·  View all"). Grouped by section title. */
export function PromoSections({ banners }: { banners: StoreBanner[] }) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const sections = useMemo(() => {
    const order: string[] = [];
    const map = new Map<string, StoreBanner[]>();
    banners.forEach((b) => {
      const key = (b.section_title || "").trim() || "Promotions";
      if (!map.has(key)) {
        map.set(key, []);
        order.push(key);
      }
      map.get(key)!.push(b);
    });
    return order.map((title) => ({ title, items: map.get(title)! }));
  }, [banners]);

  if (sections.length === 0) return null;

  return (
    <div className="space-y-5">
      {sections.map(({ title, items }) => {
        const open = !!expanded[title];
        return (
          <section key={title} className="space-y-2.5">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-base font-extrabold text-slate-900">
                {title}
              </h2>
              {items.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setExpanded((prev) => ({ ...prev, [title]: !open }))
                  }
                  className="shrink-0 text-xs font-bold text-orange-600 hover:underline"
                >
                  {open ? "Show less" : "View all"}
                </button>
              )}
            </div>

            <div
              className={
                open
                  ? "space-y-3"
                  : `flex snap-x snap-mandatory gap-3 overflow-x-auto ${HIDE_SCROLLBAR}`
              }
            >
              {items.map((b) => (
                <BannerLink
                  key={b.id}
                  banner={b}
                  className={
                    open
                      ? "block overflow-hidden rounded-2xl"
                      : "block w-[88%] shrink-0 snap-start overflow-hidden rounded-2xl"
                  }
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={optimize(b.image_url, 900)}
                    alt={b.title || title}
                    loading="lazy"
                    draggable={false}
                    className="aspect-[2/1] w-full bg-slate-100 object-cover"
                  />
                </BannerLink>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}