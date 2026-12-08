import { useState } from 'react';
import type {
  FlairStatusResponse,
  LanternVoteSummary,
  WeeklyGoalSummary,
} from '../../shared/api.ts';
import {
  coordsEqual,
  ROCK_LAYERS,
  type Coord,
  type RelicEntry,
} from '../../shared/game/index.ts';
import { LanternIcon, RelicIcon } from './Icons.tsx';

export const WeeklyGoalBar = ({ goal }: { goal: WeeklyGoalSummary }) => {
  const pct = Math.min(
    100,
    Math.max(0, Math.round((goal.currentDepth / goal.targetDepth) * 100))
  );
  return (
    <div className="tl-stone-panel rounded-xl px-3 py-2 flex flex-col gap-1.5 text-left">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-bold text-amber-100">
          {goal.unlocked
            ? `Unlocked: ${goal.targetLayerName}!`
            : `Weekly Goal (${goal.weekKey}): Unlock ${goal.targetLayerName}`}
        </span>
        <span className="font-mono text-[11px] text-amber-300 shrink-0">
          {goal.currentDepth}m / {goal.targetDepth}m
        </span>
      </div>
      <div className="h-2 w-full rounded-full bg-stone-800 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${
            goal.unlocked ? 'bg-emerald-400' : 'bg-amber-400'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};

type MuseumSheetProps = {
  relics: readonly RelicEntry[];
  onClose: () => void;
};

export const MuseumSheet = ({ relics, onClose }: MuseumSheetProps) => {
  return (
    <div
      className="fixed inset-0 z-30 bg-black/75 flex items-end justify-center p-3"
      onClick={onClose}
    >
      <div
        className="tl-wood-card w-full max-w-md rounded-2xl p-4 flex flex-col gap-3 max-h-[82dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <RelicIcon className="w-6 h-6 text-amber-300" />
            <div>
              <h2 className="text-base font-extrabold text-amber-50">
                Relic Museum ({relics.length})
              </h2>
              <p className="text-xs text-amber-200/75">
                Rare finds recovered from the deep strata
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-stone-900 border border-stone-700 text-xs font-bold text-amber-100 cursor-pointer"
          >
            Close
          </button>
        </div>

        {relics.length === 0 ? (
          <div className="tl-stone-panel rounded-xl p-4 text-xs text-amber-100/80 text-center">
            No relics unearthed yet. Dig deeper into Copper Vein and Obsidian
            Seam to claim the first museum piece!
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {[...relics].reverse().map((relic) => {
              const layer = ROCK_LAYERS[relic.layerId] ?? ROCK_LAYERS[0]!;
              return (
                <div
                  key={relic.id}
                  className="tl-stone-panel rounded-xl p-3 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-amber-950/70 border border-amber-400/45 flex items-center justify-center shrink-0">
                      <RelicIcon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-amber-50 truncate">
                        {relic.name}
                      </div>
                      <div className="text-[11px] text-amber-200/80 truncate">
                        Found by <span className="font-bold">{relic.finderName}</span>{' '}
                        · {layer.name}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0 text-[11px] text-amber-100/70">
                    <div className="font-bold text-amber-200">
                      Row {relic.row}
                    </div>
                    <div>{relic.foundAtDay}</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

type LanternVoteSheetProps = {
  lanternVote: LanternVoteSummary;
  onVote: (coord: Coord) => void;
  onClose: () => void;
};

export const LanternVoteSheet = ({
  lanternVote,
  onVote,
  onClose,
}: LanternVoteSheetProps) => {
  return (
    <div
      className="fixed inset-0 z-30 bg-black/75 flex items-end justify-center p-3"
      onClick={onClose}
    >
      <div
        className="tl-wood-card w-full max-w-md rounded-2xl p-4 flex flex-col gap-3 max-h-[82dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <LanternIcon className="w-6 h-6 text-amber-300" />
            <div>
              <h2 className="text-base font-extrabold text-amber-50">
                Daily Lantern Vote
              </h2>
              <p className="text-xs text-amber-200/75">
                Winning spot grants +6 lamp oil tomorrow ({lanternVote.totalVotes}{' '}
                votes today)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-stone-900 border border-stone-700 text-xs font-bold text-amber-100 cursor-pointer"
          >
            Close
          </button>
        </div>

        <div className="tl-stone-panel rounded-xl px-3 py-2 text-xs text-amber-100/85">
          {lanternVote.activeLanternCoord
            ? `Today’s lantern is burning at Row ${lanternVote.activeLanternCoord.row}, Col ${lanternVote.activeLanternCoord.col}.`
            : 'No lantern placed today yet — vote below to light tomorrow’s mine!'}
        </div>

        <div className="flex flex-col gap-2">
          {lanternVote.candidates.map((cand) => {
            const isUserVote =
              lanternVote.userVoteCoord !== undefined &&
              coordsEqual(cand.coord, lanternVote.userVoteCoord);
            return (
              <button
                key={`${cand.coord.row}:${cand.coord.col}`}
                type="button"
                onClick={() => onVote(cand.coord)}
                className={`min-h-[48px] px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
                  isUserVote
                    ? 'bg-amber-500/20 border-amber-400 text-amber-50'
                    : 'bg-stone-900/90 border-stone-700 text-amber-100 hover:border-amber-500/60'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">{cand.label}</div>
                  {isUserVote && (
                    <div className="text-[11px] text-amber-300 font-semibold">
                      Your current vote
                    </div>
                  )}
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-black/35 text-xs font-extrabold text-amber-200 shrink-0">
                  {cand.votes} {cand.votes === 1 ? 'vote' : 'votes'}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

type FlairOptInCardProps = {
  flairStatus: FlairStatusResponse | null;
  isDemoMode: boolean;
  onApplyFlair: (confirmOverwrite: boolean) => void;
};

export const FlairOptInCard = ({
  flairStatus,
  isDemoMode,
  onApplyFlair,
}: FlairOptInCardProps) => {
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);

  if (isDemoMode) {
    return (
      <div className="tl-stone-panel rounded-xl p-3 text-xs text-amber-100/75">
        Opt-in subreddit flair is disabled in Demo Mode.
      </div>
    );
  }

  if (!flairStatus) {
    return (
      <div className="tl-stone-panel rounded-xl p-3 text-xs text-amber-100/75">
        Loading subreddit flair status...
      </div>
    );
  }

  const needsOverwriteConfirm = flairStatus.hasExistingNonAppFlair;

  return (
    <div className="tl-stone-panel rounded-xl p-3 flex flex-col gap-2">
      <div className="text-xs font-bold text-amber-100">
        Opt-In Subreddit Flair
      </div>
      <div className="text-[11px] text-amber-200/80 space-y-0.5">
        <div>
          Current flair:{' '}
          <span className="font-semibold">
            {flairStatus.currentFlairText ?? 'None'}
          </span>
        </div>
        <div>
          Proposed badge:{' '}
          <span className="font-bold text-amber-200">
            {flairStatus.proposedFlairText}
          </span>
        </div>
      </div>

      {needsOverwriteConfirm && (
        <label className="flex items-center gap-2 text-[11px] text-amber-200 cursor-pointer py-1">
          <input
            type="checkbox"
            checked={confirmOverwrite}
            onChange={(e) => setConfirmOverwrite(e.target.checked)}
            className="w-4 h-4 accent-amber-500"
          />
          <span>
            Replace my existing flair (&ldquo;{flairStatus.currentFlairText}
            &rdquo;)
          </span>
        </label>
      )}

      <button
        type="button"
        disabled={needsOverwriteConfirm && !confirmOverwrite}
        onClick={() => onApplyFlair(confirmOverwrite)}
        className="min-h-[44px] w-full rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-stone-800 disabled:text-stone-500 text-stone-950 text-xs font-extrabold cursor-pointer disabled:cursor-not-allowed"
      >
        {flairStatus.optedIn
          ? 'Update My Mine Flair'
          : 'Opt In & Set Mine Flair'}
      </button>
    </div>
  );
};
