import './index.css';

import { showToast } from '@devvit/web/client';
import { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type {
  DigResponse,
  FlairStatusResponse,
  MineSnapshotResponse,
  PlaceSignResponse,
  RateSignResponse,
  SnapshotActionResponse,
} from '../shared/api.ts';
import {
  getDeepestUnlockedLiftRow,
  rideLift,
  stepExpedition,
  type Coord,
  type SignDirection,
  type SignRating,
  type SignSubject,
} from '../shared/game/index.ts';
import {
  LanternVoteSheet,
  MuseumSheet,
} from './components/CommunitySheets.tsx';
import { EntranceScreen } from './components/EntranceScreen.tsx';
import { LanternIcon } from './components/Icons.tsx';
import {
  LegacySheet,
  ModControlsSheet,
} from './components/LegacyAndModSheet.tsx';
import { MineScreen } from './components/MineScreen.tsx';
import { ResultCardScreen } from './components/ResultCardScreen.tsx';
import { SignMakerScreen } from './components/SignMakerScreen.tsx';
import {
  createInitialMockWorld,
  resolveMockDig,
  resolveMockLanternVote,
  resolveMockPlaceSign,
  resolveMockRateSign,
  type MockWorldState,
} from './mock/mockMineData.ts';

type ScreenMode = 'entrance' | 'mine' | 'sign_maker' | 'result';

function getInitialReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function mockToSnapshot(mock: MockWorldState): MineSnapshotResponse {
  return {
    mine: mock.publicMine,
    expedition: mock.expedition,
    player: {
      playerId: mock.player.playerId,
      username: mock.player.username,
      displayName: mock.player.hideUsername
        ? 'Anonymous Miner'
        : mock.player.username,
      hideUsername: mock.player.hideUsername,
      bankedGems: mock.player.bankedGems,
      streak: mock.player.streak,
      tunnelWalksOnYourTiles: mock.player.tunnelWalksOnYourTiles,
      reputation: mock.player.reputation,
      subscribed: mock.player.subscribed,
      commentPostedToday: mock.player.commentPostedToday,
    },
    ratedSignIds: mock.ratedSignIds,
    authorReputations: mock.authorReputations,
    legacyFeedback: mock.legacyFeedback,
    weeklyGoal: mock.weeklyGoal,
    lanternVote: mock.lanternVote,
    minersToday: mock.player.minersToday,
    dayKey: mock.expedition.dayKey,
    isModerator: false,
  };
}

export const App = () => {
  const [liveSnapshot, setLiveSnapshot] =
    useState<MineSnapshotResponse | null>(null);
  const [snapshot, setSnapshot] = useState<MineSnapshotResponse | null>(null);
  const [demoWorld, setDemoWorld] = useState<MockWorldState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [screen, setScreen] = useState<ScreenMode>('entrance');
  const [selectedLiftRow, setSelectedLiftRow] = useState(0);
  const [reducedMotion, setReducedMotion] = useState<boolean>(
    getInitialReducedMotion
  );
  const [showLegacy, setShowLegacy] = useState(false);
  const [showMuseum, setShowMuseum] = useState(false);
  const [showLanternVote, setShowLanternVote] = useState(false);
  const [showMod, setShowMod] = useState(false);
  const [flairStatus, setFlairStatus] = useState<FlairStatusResponse | null>(
    null
  );
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    try {
      showToast(msg);
    } catch {
      // Ignore outside Devvit iframe
    }
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  const syncScreenToSnapshot = useCallback((data: MineSnapshotResponse) => {
    setSelectedLiftRow(getDeepestUnlockedLiftRow(data.mine.maxDepth));
    if (data.expedition.status === 'dug_awaiting_sign') {
      setScreen('sign_maker');
    } else if (data.expedition.status === 'completed') {
      setScreen('result');
    } else {
      setScreen('entrance');
    }
  }, []);

  const applyLiveSnapshot = useCallback(
    (data: MineSnapshotResponse) => {
      setDemoWorld(null);
      setLiveSnapshot(data);
      setSnapshot(data);
      syncScreenToSnapshot(data);
    },
    [syncScreenToSnapshot]
  );

  const loadLiveState = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch('/api/state');
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data: MineSnapshotResponse = await res.json();
      applyLiveSnapshot(data);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to reach mine server.';
      setLoadError(msg);
    } finally {
      setLoading(false);
    }
  }, [applyLiveSnapshot]);

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const res = await fetch('/api/state');
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const data: MineSnapshotResponse = await res.json();
        if (active) applyLiveSnapshot(data);
      } catch (err) {
        if (active) {
          const msg =
            err instanceof Error ? err.message : 'Unable to reach mine server.';
          setLoadError(msg);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, [applyLiveSnapshot]);

  const enterDemoMode = () => {
    const fresh = createInitialMockWorld();
    setDemoWorld(fresh);
    setSnapshot(mockToSnapshot(fresh));
    setSelectedLiftRow(getDeepestUnlockedLiftRow(fresh.publicMine.maxDepth));
    setLoadError(null);
    setShowMod(false);
    setShowLegacy(false);
    setScreen('entrance');
    notify('Entered Demo Mode — real mine is untouched.');
  };

  const exitDemoMode = () => {
    setDemoWorld(null);
    setShowLegacy(false);
    if (liveSnapshot) {
      setSnapshot(liveSnapshot);
      syncScreenToSnapshot(liveSnapshot);
      notify('Returned to the real subreddit mine.');
    } else {
      setSnapshot(null);
      void loadLiveState();
    }
  };

  const updateSnapshotAndLive = (next: MineSnapshotResponse) => {
    setSnapshot(next);
    if (!demoWorld) {
      setLiveSnapshot(next);
    }
  };

  if (loading) {
    return (
      <div className="h-dvh w-full flex flex-col items-center justify-center gap-3 bg-[#0b0807] text-[#f6e7cb]">
        <LanternIcon className="w-10 h-10 text-amber-400 tl-lantern-flicker" />
        <p className="text-sm font-semibold text-amber-100/80">
          Lighting the mine lantern...
        </p>
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="h-dvh w-full max-w-md mx-auto flex flex-col items-center justify-center p-4 gap-3 bg-[#0b0807] text-[#f6e7cb] text-center">
        <LanternIcon className="w-10 h-10 text-amber-400" />
        <h1 className="text-lg font-bold">Could not load Tunnel Legacy</h1>
        <p className="text-xs text-amber-200/75">
          {loadError ?? 'Server unavailable.'}
        </p>
        <div className="flex flex-col w-full gap-2 mt-2">
          <button
            type="button"
            onClick={() => void loadLiveState()}
            className="min-h-[48px] w-full rounded-2xl bg-amber-500 text-stone-950 font-extrabold text-sm cursor-pointer"
          >
            Retry Connection
          </button>
          <button
            type="button"
            onClick={enterDemoMode}
            className="min-h-[48px] w-full rounded-2xl tl-stone-panel text-sky-200 border border-sky-500/40 font-bold text-sm cursor-pointer"
          >
            Try Demo Mode (Safe Sandbox)
          </button>
        </div>
      </div>
    );
  }

  const isDemoMode = demoWorld !== null;

  const handleEnterMine = () => {
    if (selectedLiftRow !== snapshot.expedition.startLiftRow) {
      const lifted = rideLift(
        snapshot.mine,
        snapshot.expedition,
        selectedLiftRow
      );
      if (lifted.ok) {
        updateSnapshotAndLive({ ...snapshot, expedition: lifted.value });
        if (demoWorld) {
          setDemoWorld({ ...demoWorld, expedition: lifted.value });
        }
      }
    }
    setScreen('mine');
  };

  const handleWalkPath = (path: Coord[]) => {
    let nextExp = snapshot.expedition;
    const beforeLantern = nextExp.lanternBonusClaimed;
    for (const step of path) {
      const res = stepExpedition(snapshot.mine, nextExp, step);
      if (!res.ok) {
        notify(res.message);
        return;
      }
      nextExp = res.value;
    }
    if (!beforeLantern && nextExp.lanternBonusClaimed) {
      notify('Community Lantern lit! +6 Lamp Oil');
    }
    updateSnapshotAndLive({ ...snapshot, expedition: nextExp });
    if (demoWorld) {
      setDemoWorld({ ...demoWorld, expedition: nextExp });
    }
  };

  const handleRideLift = (liftRow: number) => {
    const res = rideLift(snapshot.mine, snapshot.expedition, liftRow);
    if (!res.ok) {
      notify(res.message);
      return;
    }
    updateSnapshotAndLive({ ...snapshot, expedition: res.value });
    if (demoWorld) {
      setDemoWorld({ ...demoWorld, expedition: res.value });
    }
  };

  const handleDigTile = async (target: Coord) => {
    if (busy) return;
    if (demoWorld) {
      const res = resolveMockDig(demoWorld, target);
      if (res.error) {
        notify(res.error);
        return;
      }
      setDemoWorld(res.world);
      setSnapshot(mockToSnapshot(res.world));
      setScreen('sign_maker');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/dig', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          startLiftRow: snapshot.expedition.startLiftRow,
          path: snapshot.expedition.path.slice(1),
          target,
        }),
      });
      const data: DigResponse = await res.json();
      if (data.status === 'conflict') {
        updateSnapshotAndLive(data.snapshot);
        notify(data.message);
        return;
      }
      if (data.status === 'error') {
        notify(data.message);
        return;
      }
      updateSnapshotAndLive(data.snapshot);
      if (data.unlockedNewLiftRow !== null) {
        notify(`New lift stop unlocked at Row ${data.unlockedNewLiftRow}!`);
      }
      setScreen('sign_maker');
    } catch {
      notify('Network error while digging — your turn is safe.');
    } finally {
      setBusy(false);
    }
  };

  const handlePlaceSign = async (
    subject: SignSubject,
    direction: SignDirection
  ) => {
    if (busy) return;
    if (demoWorld) {
      const res = resolveMockPlaceSign(demoWorld, subject, direction);
      if (res.error) {
        notify(res.error);
        return;
      }
      setDemoWorld(res.world);
      setSnapshot(mockToSnapshot(res.world));
      setScreen('result');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/sign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject, direction }),
      });
      const data: PlaceSignResponse = await res.json();
      if (data.status === 'error') {
        notify(data.message);
        return;
      }
      updateSnapshotAndLive(data.snapshot);
      setScreen('result');
    } catch {
      notify('Network error while placing sign.');
    } finally {
      setBusy(false);
    }
  };

  const handleRateSign = async (signId: string, rating: SignRating) => {
    if (busy) return;
    if (demoWorld) {
      const res = resolveMockRateSign(demoWorld, signId, rating);
      if (res.error) {
        notify(res.error);
        return;
      }
      setDemoWorld(res.world);
      setSnapshot(mockToSnapshot(res.world));
      notify(rating === 'guided' ? 'Marked: Guided me' : 'Marked: Fooled me');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/sign/rate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          signId,
          rating,
          visitedKeys: snapshot.expedition.visitedKeys,
        }),
      });
      const data: RateSignResponse = await res.json();
      if (data.status === 'error') {
        notify(data.message);
        return;
      }
      updateSnapshotAndLive(data.snapshot);
      notify(rating === 'guided' ? 'Marked: Guided me' : 'Marked: Fooled me');
    } catch {
      notify('Network error while rating sign.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleHideUsername = async (hideUsername: boolean) => {
    if (busy) return;
    if (demoWorld) {
      const nextMock: MockWorldState = {
        ...demoWorld,
        player: { ...demoWorld.player, hideUsername },
      };
      setDemoWorld(nextMock);
      setSnapshot(mockToSnapshot(nextMock));
      notify(
        hideUsername ? 'Username hidden (Demo)' : 'Username visible (Demo)'
      );
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/privacy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hideUsername }),
      });
      const data: SnapshotActionResponse = await res.json();
      if (data.status === 'error') {
        notify(data.message);
        return;
      }
      updateSnapshotAndLive(data.snapshot);
      notify(
        hideUsername
          ? 'You now appear as Anonymous Miner.'
          : 'Your Reddit username is now shown.'
      );
    } catch {
      notify('Failed to update privacy setting.');
    } finally {
      setBusy(false);
    }
  };

  const handlePostStoryComment = async (text: string) => {
    if (busy || demoWorld) return;
    setBusy(true);
    try {
      const res = await fetch('/api/comment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      const data: SnapshotActionResponse = await res.json();
      if (data.status === 'error') {
        notify(data.message);
        return;
      }
      updateSnapshotAndLive(data.snapshot);
      notify('Expedition story posted to the thread!');
    } catch {
      notify('Network error while posting comment.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubscribe = async () => {
    if (busy || demoWorld) return;
    setBusy(true);
    try {
      const res = await fetch('/api/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data: SnapshotActionResponse = await res.json();
      if (data.status === 'error') {
        notify(data.message);
        return;
      }
      updateSnapshotAndLive(data.snapshot);
      notify('Subscribed for daily mine posts!');
    } catch {
      notify('Network error while subscribing.');
    } finally {
      setBusy(false);
    }
  };

  const openLegacySheet = async () => {
    setShowLegacy(true);
    if (demoWorld) return;
    try {
      const res = await fetch('/api/flair/status');
      if (res.ok) {
        const data: FlairStatusResponse = await res.json();
        setFlairStatus(data);
      }
    } catch {
      // Non-fatal if flair check fails
    }
  };

  const handleApplyFlair = async (confirmOverwrite: boolean) => {
    if (busy || demoWorld) return;
    setBusy(true);
    try {
      const res = await fetch('/api/flair/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ consent: true, confirmOverwrite }),
      });
      const raw: unknown = await res.json();
      if (!res.ok) {
        const msg =
          typeof raw === 'object' &&
          raw !== null &&
          'message' in raw &&
          typeof raw.message === 'string'
            ? raw.message
            : 'Could not set subreddit flair.';
        notify(msg);
        return;
      }
      const nextStatus: FlairStatusResponse = await Promise.resolve(
        JSON.parse(JSON.stringify(raw))
      );
      setFlairStatus(nextStatus);
      notify(`Flair updated: ${nextStatus.proposedFlairText}`);
    } catch {
      notify('Network error while setting flair.');
    } finally {
      setBusy(false);
    }
  };

  const handleCastLanternVote = async (coord: Coord) => {
    if (busy) return;
    if (demoWorld) {
      const nextMock = resolveMockLanternVote(demoWorld, coord);
      setDemoWorld(nextMock);
      setSnapshot(mockToSnapshot(nextMock));
      notify(`Voted for Row ${coord.row}, Col ${coord.col} (Demo)`);
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/lantern/vote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ coord }),
      });
      const data: SnapshotActionResponse = await res.json();
      if (data.status === 'error') {
        notify(data.message);
        return;
      }
      updateSnapshotAndLive(data.snapshot);
      notify(`Vote saved for Row ${coord.row}, Col ${coord.col}!`);
    } catch {
      notify('Network error while voting.');
    } finally {
      setBusy(false);
    }
  };

  const handleModAction = async (
    endpoint: '/api/mod/remove-sign' | '/api/mod/pause' | '/api/mod/reset',
    payload: Record<string, unknown>,
    successMsg: string
  ) => {
    if (busy || demoWorld) return;
    setBusy(true);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data: SnapshotActionResponse = await res.json();
      if (data.status === 'error') {
        notify(data.message);
        return;
      }
      updateSnapshotAndLive(data.snapshot);
      if (endpoint === '/api/mod/reset') {
        setSelectedLiftRow(getDeepestUnlockedLiftRow(data.snapshot.mine.maxDepth));
        setScreen('entrance');
        setShowMod(false);
      }
      notify(successMsg);
    } catch {
      notify('Moderator action failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="h-dvh w-full bg-[#0b0807] text-[#f6e7cb] relative"
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
    >
      {screen === 'entrance' && (
        <EntranceScreen
          mine={snapshot.mine}
          player={snapshot.player}
          weeklyGoal={snapshot.weeklyGoal}
          minersToday={snapshot.minersToday}
          selectedLiftRow={selectedLiftRow}
          onSelectLiftRow={setSelectedLiftRow}
          onEnterMine={handleEnterMine}
          onOpenLegacy={() => void openLegacySheet()}
          onOpenMuseum={() => setShowMuseum(true)}
          onOpenLanternVote={() => setShowLanternVote(true)}
          {...(!isDemoMode && snapshot.isModerator
            ? { onOpenMod: () => setShowMod(true) }
            : {})}
          {...(!isDemoMode ? { onEnterDemo: enterDemoMode } : {})}
          {...(isDemoMode ? { onExitDemo: exitDemoMode } : {})}
          reducedMotion={reducedMotion}
          onToggleReducedMotion={() => setReducedMotion((v) => !v)}
          isDemoMode={isDemoMode}
        />
      )}

      {screen === 'mine' && (
        <MineScreen
          mine={snapshot.mine}
          expedition={snapshot.expedition}
          bankedGems={snapshot.player.bankedGems}
          ratedSignIds={snapshot.ratedSignIds}
          authorReputations={snapshot.authorReputations}
          isModerator={!isDemoMode && snapshot.isModerator}
          isDemoMode={isDemoMode}
          {...(isDemoMode ? { onExitDemo: exitDemoMode } : {})}
          reducedMotion={reducedMotion}
          onToggleReducedMotion={() => setReducedMotion((v) => !v)}
          onWalkPath={handleWalkPath}
          onRideLift={handleRideLift}
          onDigTile={(target) => void handleDigTile(target)}
          onRateSign={(signId, rating) => void handleRateSign(signId, rating)}
          onModRemoveSign={(signId) =>
            void handleModAction(
              '/api/mod/remove-sign',
              { signId },
              'Sign removed by moderator.'
            )
          }
          {...(snapshot.expedition.status === 'completed'
            ? { onBackToResult: () => setScreen('result') }
            : {})}
        />
      )}

      {screen === 'sign_maker' && (
        <SignMakerScreen
          expedition={snapshot.expedition}
          reputation={snapshot.player.reputation}
          authorDisplayName={snapshot.player.displayName}
          onSubmitSign={(subject, direction) =>
            void handlePlaceSign(subject, direction)
          }
        />
      )}

      {screen === 'result' && (
        <ResultCardScreen
          mine={snapshot.mine}
          expedition={snapshot.expedition}
          player={snapshot.player}
          legacyFeedback={snapshot.legacyFeedback}
          isDemoMode={isDemoMode}
          onBrowseMine={() => setScreen('mine')}
          onOpenLegacy={() => void openLegacySheet()}
          onOpenMuseum={() => setShowMuseum(true)}
          onOpenLanternVote={() => setShowLanternVote(true)}
          onSubscribe={() => void handleSubscribe()}
          onPostComment={(text) => void handlePostStoryComment(text)}
          {...(isDemoMode ? { onResetDemo: enterDemoMode } : {})}
          {...(isDemoMode ? { onExitDemo: exitDemoMode } : {})}
        />
      )}

      {showLegacy && (
        <LegacySheet
          player={snapshot.player}
          legacyFeedback={snapshot.legacyFeedback}
          flairStatus={flairStatus}
          isDemoMode={isDemoMode}
          onToggleHideUsername={(hide) => void handleToggleHideUsername(hide)}
          onApplyFlair={(confirmOverwrite) =>
            void handleApplyFlair(confirmOverwrite)
          }
          onClose={() => setShowLegacy(false)}
        />
      )}

      {showMuseum && (
        <MuseumSheet
          relics={snapshot.mine.relics}
          onClose={() => setShowMuseum(false)}
        />
      )}

      {showLanternVote && (
        <LanternVoteSheet
          lanternVote={snapshot.lanternVote}
          onVote={(coord) => void handleCastLanternVote(coord)}
          onClose={() => setShowLanternVote(false)}
        />
      )}

      {showMod && !isDemoMode && snapshot.isModerator && (
        <ModControlsSheet
          paused={snapshot.mine.paused}
          signs={snapshot.mine.signs}
          onTogglePause={(paused) =>
            void handleModAction(
              '/api/mod/pause',
              { paused },
              paused ? 'Mine paused.' : 'Mine resumed.'
            )
          }
          onRemoveSign={(signId) =>
            void handleModAction(
              '/api/mod/remove-sign',
              { signId },
              'Sign removed.'
            )
          }
          onResetMine={() =>
            void handleModAction(
              '/api/mod/reset',
              {},
              'Mine reset with a fresh seed!'
            )
          }
          onClose={() => setShowMod(false)}
        />
      )}

      {toast && (
        <div
          role="status"
          className="fixed bottom-16 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-full bg-stone-900/95 border border-amber-400/60 text-xs font-bold text-amber-100 shadow-lg pointer-events-none whitespace-nowrap"
        >
          {toast}
        </div>
      )}
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
