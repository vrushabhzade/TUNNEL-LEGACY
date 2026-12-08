import { useState } from 'react';
import {
  formatSignText,
  isHazardOutcome,
  type ExpeditionState,
  type PlayerReputation,
  type SignDirection,
  type SignSubject,
} from '../../shared/game/index.ts';
import {
  CaveInIcon,
  DirectionArrow,
  GasIcon,
  GemIcon,
  RelicIcon,
  SignpostIcon,
  SubjectIcon,
} from './Icons.tsx';

type SignMakerScreenProps = {
  expedition: ExpeditionState;
  reputation: PlayerReputation;
  authorDisplayName: string;
  onSubmitSign: (subject: SignSubject, direction: SignDirection) => void;
};

const SUBJECTS: readonly SignSubject[] = ['Gems', 'Danger', 'Nothing'];
const DIRECTIONS: readonly SignDirection[] = ['left', 'below', 'right'];

export const SignMakerScreen = ({
  expedition,
  reputation,
  authorDisplayName,
  onSubmitSign,
}: SignMakerScreenProps) => {
  const outcome = expedition.digOutcome ?? 'empty';
  const hazard = isHazardOutcome(outcome);

  const [subject, setSubject] = useState<SignSubject>(
    hazard ? 'Danger' : outcome === 'gems' || outcome === 'relic' ? 'Gems' : 'Nothing'
  );
  const [direction, setDirection] = useState<SignDirection>('below');

  return (
    <div className="h-dvh w-full max-w-md mx-auto flex flex-col justify-between p-3 sm:p-4 overflow-y-auto">
      {/* Outcome Banner */}
      <header className="tl-stone-panel rounded-2xl p-3.5 flex items-center gap-3">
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
        <div className="min-w-0">
          <h1 className="text-base font-bold text-amber-50 leading-tight">
            {outcome === 'gas' && 'Gas Pocket Triggered!'}
            {outcome === 'cave_in' && 'Cave-In Collapse!'}
            {outcome === 'relic' &&
              `Relic Found: ${expedition.relicFound?.name ?? 'Ancient Relic'}`}
            {outcome === 'gems' && `Struck ${expedition.dayGems} Gems!`}
            {outcome === 'empty' && 'Hollow Earth — Empty Passage'}
          </h1>
          <p className="text-xs text-amber-100/80 mt-0.5">
            {hazard
              ? "Today's pocket gems were lost, but you can still leave one sign."
              : 'Before the lift hauls you up, nail one wooden sign to the wall.'}
          </p>
        </div>
      </header>

      {/* Live Wooden Sign Preview */}
      <main className="flex-1 flex flex-col justify-center gap-4 my-3">
        <div className="flex flex-col items-center">
          <div className="tl-sign-plank rounded-2xl px-5 py-4 w-full text-center relative">
            <div className="text-[11px] uppercase tracking-wider text-amber-100/75">
              Row {expedition.position.row}, Col {expedition.position.col} ·{' '}
              {authorDisplayName} ({reputation.label})
            </div>
            <div className="mt-2 text-2xl font-extrabold text-white flex items-center justify-center gap-2.5">
              <SubjectIcon subject={subject} className="w-7 h-7" />
              <span>{formatSignText(subject, direction)}</span>
              <DirectionArrow direction={direction} className="w-6 h-6" />
            </div>
            <div className="mt-1.5 text-xs text-amber-100/75">
              Truthful warning or clever bluff — miners can mark it Guided or Fooled.
            </div>
          </div>
          <div className="w-3 h-5 bg-[#5c3a21] border-x border-[#8b5a33]" />
        </div>

        {/* Phrase Selectors */}
        <section className="tl-stone-panel rounded-2xl p-3 flex flex-col gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-amber-200/80 mb-2">
              1. What lies ahead?
            </div>
            <div className="grid grid-cols-3 gap-2">
              {SUBJECTS.map((s) => {
                const active = subject === s;
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSubject(s)}
                    className={`min-h-[48px] px-2 rounded-xl text-sm font-bold border flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      active
                        ? 'bg-amber-500 text-stone-950 border-amber-300'
                        : 'bg-stone-900 text-amber-100 border-stone-700 hover:border-amber-500/60'
                    }`}
                  >
                    <SubjectIcon subject={s} className="w-4 h-4 shrink-0" />
                    <span>{s}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-amber-200/80 mb-2">
              2. Which direction?
            </div>
            <div className="grid grid-cols-3 gap-2">
              {DIRECTIONS.map((d) => {
                const active = direction === d;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDirection(d)}
                    className={`min-h-[48px] px-2 rounded-xl text-sm font-bold border flex items-center justify-center gap-1.5 capitalize cursor-pointer transition-colors ${
                      active
                        ? 'bg-amber-500 text-stone-950 border-amber-300'
                        : 'bg-stone-900 text-amber-100 border-stone-700 hover:border-amber-500/60'
                    }`}
                  >
                    <DirectionArrow direction={d} className="w-4 h-4 shrink-0" />
                    <span>{d}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Submit */}
      <footer>
        <button
          type="button"
          onClick={() => onSubmitSign(subject, direction)}
          className="min-h-[52px] w-full rounded-2xl bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-stone-950 font-extrabold text-base tracking-wide shadow-lg cursor-pointer flex items-center justify-center gap-2"
        >
          <SignpostIcon className="w-5 h-5 text-stone-950" />
          <span>Nail Wooden Sign</span>
        </button>
      </footer>
    </div>
  );
};
