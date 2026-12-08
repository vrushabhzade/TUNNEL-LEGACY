import {
  getLayerForRow,
  type PublicMineView,
  type SignRecord,
} from '../../shared/game/index.ts';
import {
  DirectionArrow,
  GemIcon,
  LanternIcon,
  LiftIcon,
  RelicIcon,
  SignpostIcon,
  SubjectIcon,
} from './Icons.tsx';
import type {
  PlayerProfileSummary,
  WeeklyGoalSummary,
} from '../../shared/api.ts';
import { WeeklyGoalBar } from './CommunitySheets.tsx';

type EntranceScreenProps = {
  mine: PublicMineView;
  player: PlayerProfileSummary;
  weeklyGoal: WeeklyGoalSummary;
  minersToday: number;
  selectedLiftRow: number;
  onSelectLiftRow: (row: number) => void;
  onEnterMine: () => void;
  onOpenLegacy: () => void;
  onOpenMuseum: () => void;
  onOpenLanternVote: () => void;
  onOpenMod?: () => void;
  onEnterDemo?: () => void;
  onExitDemo?: () => void;
  reducedMotion: boolean;
  onToggleReducedMotion: () => void;
  isDemoMode?: boolean;
};

export const EntranceScreen = ({
  mine,
  player,
  weeklyGoal,
  minersToday,
  selectedLiftRow,
  onSelectLiftRow,
  onEnterMine,
  onOpenLegacy,
  onOpenMuseum,
  onOpenLanternVote,
  onOpenMod,
  onEnterDemo,
  onExitDemo,
  reducedMotion,
  onToggleReducedMotion,
  isDemoMode = false,
}: EntranceScreenProps) => {
  const layer = getLayerForRow(mine.maxDepth);
  const newestSign: SignRecord | undefined =
    mine.signs.length > 0 ? mine.signs[mine.signs.length - 1] : undefined;

  return (
    <div className="h-dvh w-full max-w-md mx-auto flex flex-col justify-between p-3 sm:p-4 overflow-y-auto">
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-10 h-10 rounded-xl tl-wood-card flex items-center justify-center text-amber-300">
            <LanternIcon className="w-6 h-6 tl-lantern-flicker" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-amber-100 leading-tight">
              Tunnel Legacy
            </h1>
            <p className="text-xs text-amber-200/75">
              {layer.name} · Row {mine.maxDepth}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenLegacy}
            className="min-h-[44px] px-2.5 rounded-xl tl-stone-panel text-xs font-bold text-amber-100 cursor-pointer"
          >
            Legacy
          </button>
          {onOpenMod && (
            <button
              type="button"
              onClick={onOpenMod}
              className="min-h-[44px] px-2.5 rounded-xl bg-red-950/75 border border-red-500/45 text-xs font-bold text-red-200 cursor-pointer"
            >
              Mod
            </button>
          )}
          <button
            type="button"
            onClick={onToggleReducedMotion}
            className="min-h-[44px] px-2.5 rounded-xl tl-stone-panel text-xs font-medium text-amber-100/85 hover:text-amber-100 cursor-pointer"
            aria-pressed={reducedMotion}
          >
            {reducedMotion ? 'Still' : 'Glow'}
          </button>
        </div>
      </header>

      {/* Main Timber Portal Card */}
      <main className="flex-1 flex flex-col justify-center gap-3 my-2">
        {isDemoMode && (
          <div className="rounded-xl bg-sky-950/80 border border-sky-400/50 px-3 py-2 flex items-center justify-between gap-2 text-xs text-sky-100">
            <span className="font-bold">
              DEMO MODE · Does not affect the real mine
            </span>
            {onExitDemo && (
              <button
                type="button"
                onClick={onExitDemo}
                className="min-h-[44px] px-3 rounded-xl bg-sky-500 text-stone-950 font-extrabold cursor-pointer shrink-0"
              >
                Exit Demo
              </button>
            )}
          </div>
        )}
        <section className="tl-wood-card rounded-2xl p-4 relative overflow-hidden">
          <div
            className="pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 w-56 h-36 rounded-full opacity-55"
            style={{
              background:
                'radial-gradient(circle, rgba(251,191,36,0.34) 0%, rgba(251,191,36,0) 72%)',
            }}
          />
          <div className="relative flex flex-col items-center text-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-950/70 border border-amber-500/35 text-xs font-medium text-amber-200">
              <span>{isDemoMode ? 'Demo Sandbox' : 'Subreddit Mine'}</span>
              <span>·</span>
              <span>Streak {player.streak}d</span>
            </span>
            <h2 className="text-xl font-bold text-amber-50">
              One Mine. One Dig Today.
            </h2>
            <p className="text-sm text-amber-100/80 max-w-xs leading-snug">
              {layer.description}
            </p>
          </div>

          {/* Community Metrics */}
          <div className="relative grid grid-cols-3 gap-2 mt-4">
            <div className="tl-stone-panel rounded-xl p-2.5 text-center">
              <div className="text-[11px] uppercase tracking-wider text-amber-200/70">
                Depth
              </div>
              <div className="text-base font-bold text-amber-100 mt-0.5">
                {mine.maxDepth}m
              </div>
            </div>
            <div className="tl-stone-panel rounded-xl p-2.5 text-center">
              <div className="text-[11px] uppercase tracking-wider text-amber-200/70">
                Miners
              </div>
              <div className="text-base font-bold text-amber-100 mt-0.5">
                {minersToday} today
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenMuseum}
              className="tl-stone-panel rounded-xl p-2.5 text-center hover:border-amber-400/60 cursor-pointer"
            >
              <div className="text-[11px] uppercase tracking-wider text-amber-200/70 flex items-center justify-center gap-1">
                <RelicIcon className="w-3.5 h-3.5" />
                <span>Museum</span>
              </div>
              <div className="text-base font-bold text-amber-100 mt-0.5">
                {mine.relics.length}
              </div>
            </button>
          </div>

          {/* Weekly Depth Goal */}
          <div className="relative mt-3">
            <WeeklyGoalBar goal={weeklyGoal} />
          </div>

          {/* Newest Wooden Sign Preview */}
          {newestSign && (
            <div className="relative mt-3 tl-sign-plank rounded-xl px-3 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <SignpostIcon className="w-5 h-5 shrink-0 text-amber-200" />
                <div className="min-w-0">
                  <div className="text-[11px] text-amber-100/80 truncate">
                    Newest sign by {newestSign.authorName}
                  </div>
                  <div className="text-sm font-bold text-white flex items-center gap-1.5">
                    <SubjectIcon subject={newestSign.subject} className="w-4 h-4" />
                    <span>
                      {newestSign.subject} {newestSign.direction}
                    </span>
                    <DirectionArrow
                      direction={newestSign.direction}
                      className="w-4 h-4"
                    />
                  </div>
                </div>
              </div>
              <span className="text-xs font-semibold text-amber-100 bg-black/25 px-2 py-1 rounded-lg shrink-0">
                Row {newestSign.row}
              </span>
            </div>
          )}
        </section>

        {/* Lift Stop Selection & Lantern Vote */}
        <section className="tl-stone-panel rounded-2xl p-3">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-amber-200/80 flex items-center gap-1.5">
              <LiftIcon className="w-4 h-4 text-amber-400" />
              <span>Lift Drop-Off</span>
            </span>
            <button
              type="button"
              onClick={onOpenLanternVote}
              className="min-h-[44px] px-3 rounded-xl bg-amber-950/70 border border-amber-500/40 text-xs font-bold text-amber-200 flex items-center gap-1.5 cursor-pointer"
            >
              <LanternIcon className="w-3.5 h-3.5" />
              <span>Lantern Vote</span>
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {mine.unlockedLiftRows.map((row) => {
              const active = selectedLiftRow === row;
              return (
                <button
                  key={row}
                  type="button"
                  onClick={() => onSelectLiftRow(row)}
                  className={`min-h-[44px] flex-1 min-w-[96px] px-3 rounded-xl text-sm font-semibold transition-colors cursor-pointer border ${
                    active
                      ? 'bg-amber-500 text-stone-950 border-amber-300'
                      : 'bg-stone-900/90 text-amber-100 border-stone-700 hover:border-amber-500/60'
                  }`}
                >
                  {row === 0 ? 'Surface (Row 0)' : `Stop Row ${row}`}
                </button>
              );
            })}
          </div>
        </section>
      </main>

      {/* Bottom CTA & Contextual Hint */}
      <footer className="flex flex-col gap-2">
        <div className="flex items-center justify-between text-xs text-amber-200/80 px-1">
          <span className="flex items-center gap-1">
            <GemIcon className="w-4 h-4" />
            <span>
              {player.displayName} · {player.bankedGems} gems
            </span>
          </span>
          <span>
            {mine.paused ? 'Mine paused by mods' : 'Walk · Dig 1 · Sign 1'}
          </span>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onEnterMine}
            className="min-h-[52px] flex-1 rounded-2xl bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-stone-950 font-extrabold text-base tracking-wide shadow-lg shadow-amber-950/50 transition-colors cursor-pointer flex items-center justify-center gap-2"
          >
            <LanternIcon className="w-5 h-5" />
            <span>{mine.paused ? 'Inspect Mine (Paused)' : 'Enter Mine'}</span>
          </button>
          {!isDemoMode && onEnterDemo && (
            <button
              type="button"
              onClick={onEnterDemo}
              className="min-h-[52px] px-3.5 rounded-2xl tl-stone-panel text-xs font-bold text-sky-200 border border-sky-500/40 hover:border-sky-400 cursor-pointer shrink-0"
            >
              Demo Mode
            </button>
          )}
        </div>
      </footer>
    </div>
  );
};
