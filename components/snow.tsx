"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";
import { isSnowSeason } from "@/lib/snow-season";

const rng = (min: number, max: number) => Math.random() * (max - min) + min;

/**
 * The Snowfall album's flakes, falling slowly over every public page in the holidays. All CSS (`.snow` in globals.css), so
 * nothing runs per frame. Made after mount: the pages are static, so only the browser knows today's date.
 */
export function Snow() {
  const [flakes, setFlakes] = useState<CSSProperties[]>([]);
  const admin = usePathname()?.startsWith("/admin");

  useEffect(() => {
    if (!isSnowSeason(new Date())) return;
    setFlakes(
      Array.from({ length: window.innerWidth < 768 ? 22 : 45 }, () => {
        const size = rng(4, 8), fall = rng(9, 18);
        return {
          left: `${rng(0, 100)}%`,
          width: size,
          height: size,
          "--o": rng(0.5, 0.85),
          "--sway": `${rng(10, 40)}px`,
          animationDuration: `${fall}s, ${rng(3, 6)}s`,
          // Started in the past, so it is already snowing everywhere.
          animationDelay: `${-rng(0, fall)}s, ${-rng(0, 6)}s`,
        } as CSSProperties;
      }),
    );
  }, []);

  if (admin || !flakes.length) return null;
  return (
    <div className="snow" aria-hidden>
      {flakes.map((style, i) => (
        <i key={i} style={style} />
      ))}
    </div>
  );
}
