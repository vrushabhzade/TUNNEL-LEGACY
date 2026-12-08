import { useMemo, useState } from 'react';
import {
  LIFT_COLUMN,
  MINE_COLUMNS,
  canRateSign,
  coordKey,
  coordsEqual,
  findShortestPath,
  formatSignText,
  getLayerForRow,
  isAdjacent,
  isLiftStopCoord,
  type Coord,
  type ExpeditionState,
  type PlayerReputation,
  type PublicMineView,
  type SignRating,
  type SignRecord,
} from '../../shared/game/index.ts';
import {
  DirectionArrow,
  LanternIcon,
  LiftIcon,
  MinerIcon,
  PickaxeIcon,
  SignpostIcon,
  SubjectIcon,
  TileOutcomeIcon,
} from './Icons.tsx';

type MineScreenProps = {
  mine: PublicMineView;
  expedition: ExpeditionState;
  bankedGems: number;
  ratedSignIds: readonly string[];
  authorReputations: Record<string, PlayerReputation>;
  isModerator?: boolean;
  isDemoMode?: boolean;
  onExitDemo?: () => void;
  reducedMotion: boolean;
  onToggleReducedMotion: () => void;
  onWalkPath: (path: Coord[]) => void;
  onRideLift: (liftRow: number) => void;
  onDigTile: (target: Coord) => void;
  onRateSign: (signId: string, rating: SignRating) => void;
  onModRemoveSign?: (signId: string) => void;
  onBackToResult?: () => void;
};

export const MineScreen = ({
  mine,
  expedition,
  bankedGems,
  ratedSignIds,
  authorReputations,
  isModerator = false,
  isDemoMode = false,
  onExitDemo,
  reducedMotion,
  onToggleReducedMotion,
  onWalkPath,
  onRideLift,
  onDigTile,
  onRateSign,
  onModRemoveSign,
  onBackToResult,
}: MineScreenProps) => {
  const [selectedDigCoord, setSelectedDigCoord] = useState<Coord | null>(null);
  const [activeSignList, setActiveSignList] = useState<SignRecord[] | null>(
    null
  );
  const [hintMessage, setHintMessage] = useState<string | null>(null);
  const [showLiftPicker, setShowLiftPicker] = useState(false);

  const isExploring = !mine.paused && expedition.status === 'exploring';
  const totalRowsToRender = mine.maxDepth + 3;
  const currentLayer = getLayerForRow(expedition.position.row);

  const signsByCoord = useMemo(() => {
    const map = new Map<string, SignRecord[]>();
    for (const s of mine.signs) {
      const k = coordKey(s.row, s.col);
      const existing = map.get(k);
      if (existing) {
        existing.push(s);
      } else {
        map.set(k, [s]);
      }
    }
    return map;
  }, [mine.signs]);

  const canSwitchLiftNow =
    isExploring &&
    (expedition.path.length <= 1 ||
      isLiftStopCoord(expedition.position, mine.maxDepth));

  const contextualHint = useMemo(() => {
    if (mine.paused) {
      return 'Mine is paused by moderators. Tunnels are read-only.';
    }
    if (hintMessage) return hintMessage;
    if (!isExploring) {
      return 'Expedition finished — tap any wooden sign to read or test.';
    }
    if (selectedDigCoord) {
      return `Ready to dig Row ${selectedDigCoord.row}, Col ${selectedDigCoord.col}. Tap Dig below.`;
    }
    if (expedition.oilRemaining === 0) {
      return 'Lamp oil empty! Tap an adjacent glowing rock tile to dig.';
    }
    return 'Tap a lit tunnel to walk, a signpost to read, or adjacent rock to dig.';
  }, [
    mine.paused,
    hintMessage,
    isExploring,
    selectedDigCoord,
    expedition.oilRemaining,
  ]);

  const handleCellTap = (coord: Coord) => {
    setHintMessage(null);
    const key = coordKey(coord.row, coord.col);
    const tile = mine.tiles[key];
    const signsHere = signsByCoord.get(key);

    if (tile) {
      setSelectedDigCoord(null);
      if (isExploring && !coordsEqual(coord, expedition.position)) {
        const path = findShortestPath(
          mine,
          expedition.position,
          coord,
          expedition.oilRemaining,
          expedition.lanternBonusClaimed
        );
        if (path && path.length > 0) {
          onWalkPath(path);
          if (signsHere && signsHere.length > 0) {
            setActiveSignList(signsHere);
          }
          return;
        }
        if (signsHere && signsHere.length > 0) {
          setActiveSignList(signsHere);
          return;
        }
        setHintMessage('Too far for remaining lamp oil — use a closer lift stop.');
        return;
      }
      if (signsHere && signsHere.length > 0) {
        setActiveSignList(signsHere);
      }
      return;
    }

    // Unrevealed rock
    if (!isExploring) {
      setHintMessage('You already used your 1 daily dig today.');
      return;
    }
    if (isAdjacent(expedition.position, coord)) {
      setSelectedDigCoord(coord);
    } else {
      setSelectedDigCoord(null);
      setHintMessage('Walk next to that rock tile first before digging.');
    }
  };

  const oilPct = Math.max(
    0,
    Math.min(100, Math.round((expedition.oilRemaining / expedition.maxOil) * 100))
  );

  return (
    <div className="h-dvh w-full max-w-md mx-auto flex flex-col bg-[#0f0b09] relative overflow-hidden">
      {/* Compact Top HUD */}
      <header className="shrink-0 px-3 pt-2.5 pb-2 bg-[#1a1310] border-b border-stone-800 flex flex-col gap-2">
        {isDemoMode && (
          <div className="rounded-lg bg-sky-950/80 border border-sky-400/50 px-2.5 py-1 flex items-center justify-between text-[11px] text-sky-100">
            <span className="font-bold">DEMO MODE · Safe Sandbox</span>
            {onExitDemo && (
              <button
                type="button"
                onClick={onExitDemo}
                className="min-h-[44px] px-3 rounded-lg bg-sky-500 text-stone-950 font-extrabold cursor-pointer"
              >
                Exit Demo
              </button>
            )}
          </div>
        )}
        <div className="flex items-center justify-between gap-2">
          {/* Lamp Oil Meter */}
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-xl bg-amber-950/70 border border-amber-500/40 flex items-center justify-center text-amber-300 shrink-0">
              <LanternIcon className="w-5 h-5 tl-lantern-flicker" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between text-xs font-bold text-amber-100">
                <span>Oil {expedition.oilRemaining}/{expedition.maxOil}</span>
                <span className="text-amber-300/90">
                  Row {expedition.position.row} · {currentLayer.name}
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-stone-800 mt-1 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    expedition.oilRemaining <= 4 ? 'bg-red-500' : 'bg-amber-400'
                  }`}
                  style={{ width: `${oilPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Right HUD Buttons (44px targets) */}
          <div className="flex items-center gap-1.5 shrink-0">
            {isExploring && (
              <button
                type="button"
                onClick={() => setShowLiftPicker((v) => !v)}
                disabled={!canSwitchLiftNow}
                className={`min-h-[44px] px-2.5 rounded-xl border text-xs font-bold flex items-center gap-1 cursor-pointer ${
                  canSwitchLiftNow
                    ? 'bg-stone-900 border-amber-500/45 text-amber-200 hover:bg-stone-800'
                    : 'bg-stone-900/40 border-stone-800 text-stone-500 cursor-not-allowed'
                }`}
                title="Ride Lift"
              >
                <LiftIcon className="w-4 h-4" />
                <span>Lift</span>
              </button>
            )}
            <button
              type="button"
              onClick={onToggleReducedMotion}
              className="min-h-[44px] px-2.5 rounded-xl bg-stone-900 border border-stone-700 text-[11px] font-semibold text-amber-100/85 cursor-pointer"
              aria-pressed={reducedMotion}
            >
              {reducedMotion ? 'Still' : 'Glow'}
            </button>
          </div>
        </div>

        {/* Optional Lift Picker Drawer */}
        {showLiftPicker && canSwitchLiftNow && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {mine.unlockedLiftRows.map((row) => (
              <button
                key={row}
                type="button"
                onClick={() => {
                  onRideLift(row);
                  setSelectedDigCoord(null);
                  setShowLiftPicker(false);
                }}
                className={`min-h-[44px] px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                  expedition.position.row === row &&
                  expedition.position.col === LIFT_COLUMN
                    ? 'bg-amber-500 text-stone-950 border-amber-300'
                    : 'bg-stone-900 text-amber-100 border-stone-700'
                }`}
              >
                {row === 0 ? 'Row 0 (Top)' : `Row ${row}`}
              </button>
            ))}
          </div>
        )}

        {/* Contextual Hint Bar */}
        <div className="flex items-center justify-between gap-2 text-xs bg-stone-900/90 border border-stone-800 rounded-xl px-2.5 py-1.5 text-amber-100/90">
          <span className="truncate">{contextualHint}</span>
          <span className="shrink-0 font-bold text-sky-300">
            {bankedGems}💎
          </span>
        </div>
      </header>

      {/* 9-Column Side-View Scrollable Mine */}
      <main className="flex-1 overflow-y-auto px-2 py-2.5">
        <div className="grid grid-cols-9 gap-1">
          {Array.from({ length: totalRowsToRender }, (_, row) =>
            Array.from({ length: MINE_COLUMNS }, (_, col) => {
              const coord: Coord = { row, col };
              const key = coordKey(row, col);
              const tile = mine.tiles[key];
              const isMinerHere = coordsEqual(coord, expedition.position);
              const adj = isExploring && isAdjacent(expedition.position, coord);
              const isDiggable = !tile && adj;
              const isSelectedDig =
                selectedDigCoord !== null && coordsEqual(coord, selectedDigCoord);
              const signsHere = signsByCoord.get(key);
              const hasLantern =
                mine.lanternCoord !== undefined &&
                coordsEqual(coord, mine.lanternCoord);

              const dist =
                Math.abs(row - expedition.position.row) +
                Math.abs(col - expedition.position.col);
              const lightClass =
                dist <= 1
                  ? 'brightness-110'
                  : dist <= 3
                    ? 'brightness-95'
                    : 'brightness-75';

              const isLiftShaft = col === LIFT_COLUMN && row <= mine.maxDepth;

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleCellTap(coord)}
                  aria-label={`Row ${row} Column ${col} ${tile ? tile.outcome : 'unrevealed rock'}`}
                  className={`relative min-h-[44px] w-full rounded-lg flex flex-col items-center justify-center transition-colors cursor-pointer select-none border ${lightClass} ${
                    isMinerHere
                      ? 'bg-amber-800/75 border-amber-300 ring-2 ring-amber-400/70'
                      : tile
                        ? tile.outcome === 'gas'
                          ? 'bg-lime-950/60 border-lime-500/45'
                          : tile.outcome === 'cave_in'
                            ? 'bg-red-950/60 border-red-500/45'
                            : tile.outcome === 'lift'
                              ? 'bg-amber-950/75 border-amber-500/50'
                              : 'bg-[#35261c] border-[#5b412f]'
                        : isSelectedDig
                          ? 'bg-amber-900/50 border-amber-300 ring-2 ring-amber-400'
                          : isDiggable
                            ? 'bg-[#261c17] border-amber-500/70 tl-dig-pulse'
                            : isLiftShaft
                              ? 'bg-[#1a1411] border-amber-900/40'
                              : 'bg-[#17120f] border-[#261e1a]'
                  }`}
                >
                  {/* Row label on leftmost column */}
                  {col === 0 && (
                    <span className="absolute top-0.5 left-1 text-[9px] font-mono text-amber-100/45 leading-none">
                      {row}
                    </span>
                  )}

                  {/* Center Tile Content */}
                  {isMinerHere ? (
                    <MinerIcon className="w-6 h-6" />
                  ) : tile ? (
                    <TileOutcomeIcon
                      outcome={tile.outcome}
                      className="w-5 h-5"
                    />
                  ) : isDiggable ? (
                    <PickaxeIcon className="w-4 h-4 text-amber-300/85" />
                  ) : null}

                  {/* Community Lantern Bonus Badge */}
                  {hasLantern && !isMinerHere && (
                    <span
                      className="absolute bottom-0.5 right-0.5 w-4 h-4 rounded-full bg-amber-500/25 flex items-center justify-center text-amber-300"
                      title="Community Lantern (+6 Oil)"
                    >
                      <LanternIcon className="w-3 h-3" />
                    </span>
                  )}

                  {/* Wooden Sign Badge */}
                  {signsHere && signsHere.length > 0 && (
                    <span
                      className="absolute -top-1 -right-1 w-4 h-4 rounded bg-[#7c5130] border border-amber-200/70 flex items-center justify-center shadow"
                      title="Wooden sign"
                    >
                      <SignpostIcon className="w-3 h-3" />
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </main>

      {/* Bottom Action Bar (when dig target selected or post-expedition browse) */}
      {(selectedDigCoord || onBackToResult) && (
        <footer className="shrink-0 p-2.5 bg-[#1a1310] border-t border-stone-800 flex items-center gap-2">
          {selectedDigCoord && isExploring && (
            <>
              <button
                type="button"
                onClick={() => setSelectedDigCoord(null)}
                className="min-h-[48px] px-4 rounded-xl bg-stone-900 border border-stone-700 text-sm font-semibold text-amber-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = selectedDigCoord;
                  setSelectedDigCoord(null);
                  onDigTile(target);
                }}
                className="min-h-[48px] flex-1 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <PickaxeIcon className="w-5 h-5" />
                <span>
                  Dig Row {selectedDigCoord.row}, Col {selectedDigCoord.col}
                </span>
              </button>
            </>
          )}
          {!selectedDigCoord && onBackToResult && (
            <button
              type="button"
              onClick={onBackToResult}
              className="min-h-[48px] w-full rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-extrabold text-sm cursor-pointer"
            >
              Back to Result Card
            </button>
          )}
        </footer>
      )}

      {/* Sign Inspector Overlay */}
      {activeSignList && activeSignList.length > 0 && (
        <div
          className="absolute inset-0 bg-black/65 flex items-end justify-center p-3 z-20"
          onClick={() => setActiveSignList(null)}
        >
          <div
            className="tl-wood-card w-full rounded-2xl p-3.5 flex flex-col gap-3 max-h-[75dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-200">
                Wooden Signpost · Row {activeSignList[0]!.row}, Col{' '}
                {activeSignList[0]!.col}
              </span>
              <button
                type="button"
                onClick={() => setActiveSignList(null)}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-stone-900/90 border border-stone-700 text-xs font-bold text-amber-100 cursor-pointer"
              >
                Close
              </button>
            </div>

            {activeSignList.map((sign) => {
              const rep = authorReputations[sign.authorId];
              const rateCheck = canRateSign(
                mine,
                expedition,
                sign.id,
                ratedSignIds
              );
              const alreadyRated = ratedSignIds.includes(sign.id);

              return (
                <div
                  key={sign.id}
                  className="tl-sign-plank rounded-xl p-3 flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-base font-extrabold text-white flex items-center gap-2">
                      <SubjectIcon subject={sign.subject} className="w-5 h-5" />
                      <span>{formatSignText(sign.subject, sign.direction)}</span>
                      <DirectionArrow
                        direction={sign.direction}
                        className="w-5 h-5"
                      />
                    </div>
                    <span className="text-[11px] px-2 py-0.5 rounded-md bg-black/30 text-amber-100 font-semibold">
                      {sign.isForeman
                        ? 'Foreman'
                        : rep?.label ?? 'Newcomer'}
                    </span>
                  </div>

                  <div className="text-xs text-amber-100/85 flex items-center justify-between">
                    <span>By {sign.authorName}</span>
                    <span>
                      {sign.guidedCount} guided · {sign.fooledCount} fooled
                    </span>
                  </div>

                  {rateCheck.ok ? (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          onRateSign(sign.id, 'guided');
                          setActiveSignList(null);
                        }}
                        className="min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                      >
                        Guided me
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onRateSign(sign.id, 'fooled');
                          setActiveSignList(null);
                        }}
                        className="min-h-[44px] rounded-xl bg-amber-900 hover:bg-amber-800 border border-amber-400/50 text-amber-100 text-xs font-bold cursor-pointer"
                      >
                        Fooled me
                      </button>
                    </div>
                  ) : (
                    <div className="text-[11px] text-amber-100/75 bg-black/20 rounded-lg px-2.5 py-1.5">
                      {alreadyRated
                        ? 'You already rated this sign.'
                        : rateCheck.message}
                    </div>
                  )}

                  {isModerator && !sign.isForeman && onModRemoveSign && (
                    <button
                      type="button"
                      onClick={() => {
                        onModRemoveSign(sign.id);
                        setActiveSignList(null);
                      }}
                      className="min-h-[44px] w-full rounded-xl bg-red-950/80 border border-red-500/50 text-red-200 text-xs font-bold cursor-pointer"
                    >
                      Remove Sign (Mod)
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
