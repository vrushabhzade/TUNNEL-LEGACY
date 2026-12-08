import { useState } from 'react';
import type {
  PlayerProfileSummary,
  SignFeedbackItem,
} from '../../shared/api.ts';
import {
  formatSignText,
  isHazardOutcome,
  type ExpeditionState,
  type PublicMineView,
} from '../../shared/game/index.ts';
import {
  CaveInIcon,
  DirectionArrow,
  GasIcon,
  GemIcon,
  LanternIcon,
  RelicIcon,
  SignpostIcon,
  SubjectIcon,
} from './Icons.tsx';

type ResultCardScreenProps = {
  mine: PublicMineView;
  expedition: ExpeditionState;
  player: PlayerProfileSummary;
  legacyFeedback: readonly SignFeedbackItem[];
  isDemoMode?: boolean;
  onBrowseMine: () => void;
  onOpenLegacy: () => void;
  onOpenMuseum: () => void;
  onOpenLanternVote: () => void;
  onSubscribe: () => void;
  onPostComment: (text: string) => void;
  onResetDemo?: () => void;
  onExitDemo?: () => void;
};

function buildDefaultStory(
  mine: PublicMineView,
  expedition: ExpeditionState,
  player: PlayerProfileSummary
): string {
  const outcome = expedition.digOutcome ?? 'empty';
  const depthRow = expedition.digCoord?.row ?? expedition.position.row;
  const placedSign = expedition.signId
    ? mine.signs.find((s) => s.id === expedition.signId)
    : undefined;
  const signPhrase = placedSign
    ? formatSignText(placedSign.subject, placedSign.direction)
    : 'none';

  const resultPart =
    outcome === 'relic'
      ? `unearthed ${expedition.relicFound?.name ?? 'an ancient relic'}`
      : outcome === 'gems'
        ? `mined ${expedition.dayGems} gems`
        : outcome === 'gas'
          ? 'hit a gas pocket and lost my pocket haul'
          : outcome === 'cave_in'
            ? 'survived a cave-in'
            : 'carved an empty passage';

  return `Tunnel Legacy (${expedition.dayKey}) — Dug to Row ${depthRow} and ${resultPart}. Left a sign: "${signPhrase}". Streak: ${player.streak}d.`;
}

export const ResultCardScreen = ({
  mine,
  expedition,
  player,
  legacyFeedback,
  isDemoMode = false,
  onBrowseMine,
  onOpenLegacy,
  onOpenMuseum,
  onOpenLanternVote,
  onSubscribe,
  onPostComment,
  onResetDemo,
  onExitDemo,
}: ResultCardScreenProps) => {
  const outcome = expedition.digOutcome ?? 'empty';
  const hazard = isHazardOutcome(outcome);
  const placedSign = expedition.signId
    ? mine.signs.find((s) => s.id === expedition.signId)
    : undefined;

  const [storyText, setStoryText] = useState<string>(() =>
    buildDefaultStory(mine, expedition, player)
  );

  return (
    <div className="h-dvh w-full max-w-md mx-auto flex flex-col justify-between p-3 sm:p-4 overflow-y-auto">
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <LanternIcon className="w-5 h-5 text-amber-400" />
          <span className="text-sm font-bold text-amber-100">
            {isDemoMode ? 'Demo Expedition Complete' : 'Expedition Complete'}
          </span>
        </div>
        <span className="text-xs px-2.5 py-1 rounded-full bg-amber-950/70 border border-amber-500/35 text-amber-200 font-semibold">
          Streak: {player.streak}d
        </span>
      </header>

      <main className="flex-1 flex flex-col justify-center gap-3 my-2">
        {isDemoMode && (
          <div className="rounded-xl bg-sky-950/80 border border-sky-400/50 px-3 py-2 flex items-center justify-between gap-2 text-xs text-sky-100">
            <span className="font-bold">DEMO MODE · Real mine unchanged</span>
            {onExitDemo && (
              <button
                type="button"
                onClick={onExitDemo}
                className="min-h-[44px] px-3 rounded-xl bg-sky-500 text-stone-950 font-extrabold cursor-pointer"
              >
                Exit Demo
              </button>
            )}
          </div>
        )}

        <section className="tl-wood-card rounded-2xl p-4 flex flex-col gap-3">
          {/* Outcome Header */}
          <div className="flex items-center gap-3">
            <div
              className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 border ${
                hazard
                  ? 'bg-red-950/70 border-red-500/50 text-red-300'
                  : outcome === 'relic'
                    ? 'bg-amber-950/80 border-amber-400/60 text-amber-300'
                    : outcome === 'gems'
                      ? 'bg-sky-950/70 border-sky-400/60 text-sky-300'
                      : 'bg-stone-800 border-stone-600 text-stone-300'
              }`}
            >
              {outcome === 'gas' ? (
                <GasIcon className="w-7 h-7" />
              ) : outcome === 'cave_in' ? (
                <CaveInIcon className="w-7 h-7" />
              ) : outcome === 'relic' ? (
                <RelicIcon className="w-7 h-7" />
              ) : outcome === 'gems' ? (
                <GemIcon className="w-7 h-7" />
              ) : (
                <SignpostIcon className="w-7 h-7" />
              )}
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-amber-50 leading-tight">
                {outcome === 'relic' &&
                  `Unearthed ${expedition.relicFound?.name ?? 'Relic'}!`}
                {outcome === 'gems' && `Haul: +${expedition.dayGems} Gems`}
                {outcome === 'empty' && 'Safe Return · Empty Passage'}
                {outcome === 'gas' && 'Gas Pocket · 0 Gems Saved'}
                {outcome === 'cave_in' && 'Cave-In · 0 Gems Saved'}
              </h1>
              <p className="text-xs text-amber-100/80">
                Dug Row {expedition.digCoord?.row ?? expedition.position.row}, Col{' '}
                {expedition.digCoord?.col ?? expedition.position.col} · Vault:{' '}
                {player.bankedGems} gems
              </p>
            </div>
          </div>

          {/* Placed Sign */}
          {placedSign && (
            <div className="tl-sign-plank rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <SubjectIcon subject={placedSign.subject} className="w-5 h-5" />
                <div>
                  <div className="text-[11px] text-amber-100/80">
                    Your sign at Row {placedSign.row}
                  </div>
                  <div className="text-sm font-bold text-white flex items-center gap-1.5">
                    <span>
                      {formatSignText(placedSign.subject, placedSign.direction)}
                    </span>
                    <DirectionArrow
                      direction={placedSign.direction}
                      className="w-4 h-4"
                    />
                  </div>
                </div>
              </div>
              <span className="text-xs font-semibold px-2 py-1 rounded-lg bg-black/25 text-amber-100">
                {player.reputation.label}
              </span>
            </div>
          )}

          {/* Legacy Stats */}
          <div className="tl-stone-panel rounded-xl p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-amber-200/80">
                Your Legacy
              </span>
              <button
                type="button"
                onClick={onOpenLegacy}
                className="min-h-[44px] px-3 rounded-xl bg-stone-900 border border-stone-700 text-xs font-bold text-amber-100 cursor-pointer"
              >
                Details &amp; Privacy
              </button>
            </div>
            <div className="text-sm font-bold text-amber-50">
              {player.tunnelWalksOnYourTiles} miners walked your tunnel
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg bg-emerald-950/50 border border-emerald-500/30 px-2.5 py-2 text-emerald-200">
                <span className="font-bold">{player.reputation.guidedCount}</span>{' '}
                guided by your signs
              </div>
              <div className="rounded-lg bg-amber-950/60 border border-amber-500/30 px-2.5 py-2 text-amber-200">
                <span className="font-bold">{player.reputation.fooledCount}</span>{' '}
                fooled by your signs
              </div>
            </div>
            {legacyFeedback.length > 0 && (
              <div className="text-[11px] text-amber-100/80 pt-0.5 space-y-1">
                {legacyFeedback.slice(0, 2).map((fb) => (
                  <div key={`${fb.signId}-${fb.readerId}`} className="truncate">
                    <span className="font-bold">{fb.readerName}</span>{' '}
                    {fb.rating === 'guided' ? 'guided' : 'fooled'} by &ldquo;
                    {fb.signText}&rdquo;
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Editable Expedition Story Comment (Explicit Tap Only) */}
          <div className="tl-stone-panel rounded-xl p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-amber-100">
                Share Expedition Story (Optional)
              </span>
              <span className="text-amber-200/60">{storyText.length}/500</span>
            </div>
            <textarea
              value={storyText}
              onChange={(e) => setStoryText(e.target.value.slice(0, 500))}
              rows={2}
              disabled={player.commentPostedToday || isDemoMode}
              className="w-full rounded-xl bg-stone-950/80 border border-stone-700 px-3 py-2 text-xs text-amber-50 focus:outline-none focus:border-amber-400 resize-none disabled:opacity-60"
              aria-label="Editable expedition story comment"
            />
            <button
              type="button"
              disabled={
                isDemoMode ||
                player.commentPostedToday ||
                storyText.trim().length === 0
              }
              onClick={() => onPostComment(storyText.trim())}
              className={`min-h-[44px] w-full rounded-xl text-xs font-extrabold border transition-colors cursor-pointer ${
                player.commentPostedToday
                  ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200 cursor-default'
                  : isDemoMode
                    ? 'bg-stone-900/60 border-stone-800 text-stone-400 cursor-not-allowed'
                    : 'bg-amber-500 hover:bg-amber-400 text-stone-950 border-amber-300'
              }`}
            >
              {isDemoMode
                ? 'Comment Disabled in Demo Mode'
                : player.commentPostedToday
                  ? 'Story Posted to Thread'
                  : 'Post Story Comment'}
            </button>
          </div>

          {/* Single Subscribe CTA */}
          <button
            type="button"
            onClick={onSubscribe}
            disabled={player.subscribed || isDemoMode}
            className={`min-h-[44px] w-full rounded-xl text-sm font-bold border transition-colors cursor-pointer ${
              player.subscribed
                ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200 cursor-default'
                : isDemoMode
                  ? 'bg-stone-900/60 border-stone-800 text-stone-400 cursor-not-allowed'
                  : 'bg-stone-900/90 hover:bg-stone-800 border-amber-400/50 text-amber-100'
            }`}
          >
            {isDemoMode
              ? 'Subscribe Disabled in Demo Mode'
              : player.subscribed
                ? 'Subscribed to Daily Dig Alerts'
                : 'Subscribe for Tomorrow’s Mine'}
          </button>
        </section>
      </main>

      {/* Footer Actions */}
      <footer className="flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onOpenMuseum}
            className="min-h-[44px] rounded-xl tl-stone-panel text-xs font-bold text-amber-100 hover:border-amber-400/60 cursor-pointer flex items-center justify-center gap-1.5"
          >
            <RelicIcon className="w-4 h-4" />
            <span>Museum ({mine.relics.length})</span>
          </button>
          <button
            type="button"
            onClick={onOpenLanternVote}
            className="min-h-[44px] rounded-xl tl-stone-panel text-xs font-bold text-amber-100 hover:border-amber-400/60 cursor-pointer flex items-center justify-center gap-1.5"
          >
            <LanternIcon className="w-4 h-4 text-amber-300" />
            <span>Lantern Vote</span>
          </button>
        </div>
        <div
          className={`grid gap-2 ${onResetDemo ? 'grid-cols-2' : 'grid-cols-1'}`}
        >
          <button
            type="button"
            onClick={onBrowseMine}
            className="min-h-[48px] rounded-2xl tl-stone-panel text-sm font-bold text-amber-100 hover:border-amber-400/60 cursor-pointer"
          >
            Browse Mine
          </button>
          {onResetDemo && (
            <button
              type="button"
              onClick={onResetDemo}
              className="min-h-[48px] rounded-2xl bg-sky-400 hover:bg-sky-300 text-stone-950 text-sm font-extrabold cursor-pointer"
            >
              New Demo Run
            </button>
          )}
        </div>
      </footer>
    </div>
  );
};
