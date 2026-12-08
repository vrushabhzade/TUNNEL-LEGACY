import { useState } from 'react';
import type {
  FlairStatusResponse,
  PlayerProfileSummary,
  SignFeedbackItem,
} from '../../shared/api.ts';
import { formatSignText, type SignRecord } from '../../shared/game/index.ts';
import { FlairOptInCard } from './CommunitySheets.tsx';
import { SignpostIcon } from './Icons.tsx';

type LegacySheetProps = {
  player: PlayerProfileSummary;
  legacyFeedback: readonly SignFeedbackItem[];
  flairStatus: FlairStatusResponse | null;
  isDemoMode: boolean;
  onToggleHideUsername: (hide: boolean) => void;
  onApplyFlair: (confirmOverwrite: boolean) => void;
  onClose: () => void;
};

export const LegacySheet = ({
  player,
  legacyFeedback,
  flairStatus,
  isDemoMode,
  onToggleHideUsername,
  onApplyFlair,
  onClose,
}: LegacySheetProps) => {
  return (
    <div
      className="fixed inset-0 z-30 bg-black/70 flex items-end justify-center p-3"
      onClick={onClose}
    >
      <div
        className="tl-wood-card w-full max-w-md rounded-2xl p-4 flex flex-col gap-3 max-h-[82dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-amber-50">
              Your Legacy &amp; Privacy
            </h2>
            <p className="text-xs text-amber-200/75">
              Reputation: {player.reputation.label} ({player.reputation.guidedCount}{' '}
              guided · {player.reputation.fooledCount} fooled)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-stone-900 border border-stone-700 text-xs font-bold text-amber-100 cursor-pointer"
          >
            Close
          </button>
        </div>

        {/* Tunnel Walks Summary */}
        <div className="tl-stone-panel rounded-xl p-3 flex items-center justify-between">
          <span className="text-sm font-bold text-amber-50">
            {player.tunnelWalksOnYourTiles} miners walked your tunnel
          </span>
          <span className="text-xs font-bold text-sky-300">
            {player.bankedGems} gems banked
          </span>
        </div>

        {/* Privacy Toggle */}
        <div className="tl-stone-panel rounded-xl p-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-bold text-amber-100">
              Hide Username in Mine
            </div>
            <div className="text-[11px] text-amber-200/75 truncate">
              Currently shown as: {player.displayName}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onToggleHideUsername(!player.hideUsername)}
            aria-pressed={player.hideUsername}
            className={`min-h-[44px] px-3.5 rounded-xl text-xs font-extrabold border shrink-0 cursor-pointer ${
              player.hideUsername
                ? 'bg-amber-500 text-stone-950 border-amber-300'
                : 'bg-stone-900 text-amber-100 border-stone-600'
            }`}
          >
            {player.hideUsername ? 'Hidden: ON' : 'Hidden: OFF'}
          </button>
        </div>

        {/* Opt-In Subreddit Flair */}
        <FlairOptInCard
          flairStatus={flairStatus}
          isDemoMode={isDemoMode}
          onApplyFlair={onApplyFlair}
        />

        {/* Guided / Fooled Ledger */}
        <div className="flex flex-col gap-2">
          <div className="text-xs font-bold uppercase tracking-wider text-amber-200/80">
            Who Your Signs Guided or Fooled
          </div>
          {legacyFeedback.length === 0 ? (
            <div className="tl-stone-panel rounded-xl p-3 text-xs text-amber-100/75">
              No miners have rated your signs yet. Leave a clever or helpful sign
              after your next dig!
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              {legacyFeedback.map((item) => (
                <div
                  key={`${item.signId}-${item.readerId}`}
                  className="tl-stone-panel rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-bold text-amber-50">
                      {item.readerName}
                    </span>{' '}
                    <span className="text-amber-100/80">
                      was {item.rating === 'guided' ? 'guided' : 'fooled'} by
                      &ldquo;{item.signText}&rdquo;
                    </span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[11px] font-bold shrink-0 ${
                      item.rating === 'guided'
                        ? 'bg-emerald-950/70 border border-emerald-500/40 text-emerald-200'
                        : 'bg-amber-950/70 border border-amber-500/40 text-amber-200'
                    }`}
                  >
                    {item.rating === 'guided' ? 'Guided' : 'Fooled'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

type ModControlsSheetProps = {
  paused: boolean;
  signs: readonly SignRecord[];
  onTogglePause: (paused: boolean) => void;
  onRemoveSign: (signId: string) => void;
  onResetMine: () => void;
  onClose: () => void;
};

export const ModControlsSheet = ({
  paused,
  signs,
  onTogglePause,
  onRemoveSign,
  onResetMine,
  onClose,
}: ModControlsSheetProps) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const playerSigns = signs.filter((s) => !s.isForeman);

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
          <div>
            <h2 className="text-base font-extrabold text-amber-50">
              Moderator Mine Controls
            </h2>
            <p className="text-xs text-amber-200/75">
              Pause digging, remove signs, or reset the mine
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-stone-900 border border-stone-700 text-xs font-bold text-amber-100 cursor-pointer"
          >
            Close
          </button>
        </div>

        {/* Pause & Reset Actions */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onTogglePause(!paused)}
            className={`min-h-[48px] px-3 rounded-xl text-xs font-extrabold border cursor-pointer ${
              paused
                ? 'bg-emerald-600 text-white border-emerald-400'
                : 'bg-amber-600 text-stone-950 border-amber-400'
            }`}
          >
            {paused ? 'Resume Mine' : 'Pause Mine'}
          </button>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="min-h-[48px] px-3 rounded-xl text-xs font-extrabold bg-red-950/75 border border-red-500/50 text-red-200 cursor-pointer"
            >
              Reset Mine
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setConfirmReset(false);
                onResetMine();
              }}
              className="min-h-[48px] px-3 rounded-xl text-xs font-extrabold bg-red-600 text-white border border-red-300 cursor-pointer"
            >
              Confirm Full Reset
            </button>
          )}
        </div>

        {/* Player Signs Moderation */}
        <div className="flex flex-col gap-2">
          <div className="text-xs font-bold uppercase tracking-wider text-amber-200/80">
            Community Signs ({playerSigns.length})
          </div>
          {playerSigns.length === 0 ? (
            <div className="tl-stone-panel rounded-xl p-3 text-xs text-amber-100/75">
              No player-placed signs yet.
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              {playerSigns.map((sign) => (
                <div
                  key={sign.id}
                  className="tl-stone-panel rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <SignpostIcon className="w-4 h-4 shrink-0 text-amber-300" />
                    <div className="min-w-0 text-xs">
                      <div className="font-bold text-amber-50 truncate">
                        {formatSignText(sign.subject, sign.direction)} · Row{' '}
                        {sign.row}
                      </div>
                      <div className="text-[11px] text-amber-200/75 truncate">
                        {sign.authorName} · {sign.guidedCount}✓ /{' '}
                        {sign.fooledCount}✗
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveSign(sign.id)}
                    className="min-h-[44px] px-3 rounded-xl bg-red-950/75 border border-red-500/50 text-xs font-bold text-red-200 shrink-0 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
