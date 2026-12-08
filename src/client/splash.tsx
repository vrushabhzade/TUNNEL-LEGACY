import './index.css';

import { context, requestExpandedMode } from '@devvit/web/client';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { PreviewSummaryResponse } from '../shared/api.ts';
import {
  DirectionArrow,
  LanternIcon,
  SignpostIcon,
  SubjectIcon,
} from './components/Icons.tsx';

export const Splash = () => {
  const [preview, setPreview] = useState<PreviewSummaryResponse | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch('/api/preview');
        if (!res.ok) return;
        const data: PreviewSummaryResponse = await res.json();
        if (active) setPreview(data);
      } catch {
        // Keep graceful defaults when preview is offline
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const depth = preview?.maxDepth ?? 3;
  const minersToday = preview?.minersToday ?? 0;
  const newestSign = preview?.newestSign ?? null;

  return (
    <div className="h-dvh w-full flex flex-col justify-between p-4 bg-[#120d0b] text-[#f6e7cb]">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-xl tl-wood-card flex items-center justify-center text-amber-300">
            <LanternIcon className="w-5 h-5 tl-lantern-flicker" />
          </div>
          <div>
            <h1 className="text-base font-extrabold text-amber-50 leading-tight">
              Tunnel Legacy
            </h1>
            <p className="text-[11px] text-amber-200/75">
              Daily Subreddit Mine · Welcome {context.username ?? 'Miner'}
            </p>
          </div>
        </div>
        <span className="text-xs px-2.5 py-1 rounded-full bg-amber-950/70 border border-amber-500/35 text-amber-200 font-semibold">
          {preview?.paused ? 'Paused' : `Depth ${depth}m`}
        </span>
      </div>

      <div className="tl-wood-card rounded-2xl p-3.5 flex flex-col gap-2.5">
        <div className="grid grid-cols-2 gap-2 text-center">
          <div className="tl-stone-panel rounded-xl py-2 px-3">
            <div className="text-[11px] text-amber-200/70 uppercase">Depth</div>
            <div className="text-base font-bold text-amber-50">Row {depth}</div>
          </div>
          <div className="tl-stone-panel rounded-xl py-2 px-3">
            <div className="text-[11px] text-amber-200/70 uppercase">
              Miners Today
            </div>
            <div className="text-base font-bold text-amber-50">{minersToday}</div>
          </div>
        </div>

        {newestSign ? (
          <div className="tl-sign-plank rounded-xl px-3 py-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <SignpostIcon className="w-4 h-4 shrink-0 text-amber-200" />
              <div className="text-sm font-bold text-white flex items-center gap-1.5 truncate">
                <SubjectIcon
                  subject={newestSign.subject}
                  className="w-4 h-4 shrink-0"
                />
                <span>
                  {newestSign.subject} {newestSign.direction}
                </span>
                <DirectionArrow
                  direction={newestSign.direction}
                  className="w-4 h-4 shrink-0"
                />
              </div>
            </div>
            <span className="text-[11px] text-amber-100/80 shrink-0">
              {newestSign.authorName}
            </span>
          </div>
        ) : (
          <div className="tl-stone-panel rounded-xl px-3 py-2 text-xs text-amber-100/75 text-center">
            Foreman lit the shaft — step down to leave the first sign.
          </div>
        )}
      </div>

      <button
        type="button"
        className="min-h-[48px] w-full rounded-2xl bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-stone-950 font-extrabold text-base cursor-pointer flex items-center justify-center gap-2"
        onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}
      >
        <LanternIcon className="w-5 h-5" />
        <span>Enter mine</span>
      </button>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
