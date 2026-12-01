"use client";
import { useRef } from "react";

/** A row of tiles you can scroll sideways, with arrow buttons. */
export function TeacherRow({ children }: { children: React.ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  const go = (dir: number) => row.current?.scrollBy({ left: dir * row.current.clientWidth * 0.8, behavior: "smooth" });
  return (
    <div className="tile-scroller">
      <button type="button" className="tile-arrow prev" aria-label="Previous teachers" onClick={() => go(-1)}>‹</button>
      <div className="tile-track" ref={row}>{children}</div>
      <button type="button" className="tile-arrow next" aria-label="More teachers" onClick={() => go(1)}>›</button>
    </div>
  );
}
