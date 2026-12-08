import type { SignDirection, SignSubject, TileOutcome } from '../../shared/game/index.ts';

type IconProps = {
  className?: string;
};

export const LanternIcon = ({ className = 'w-5 h-5' }: IconProps) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M9 4h6M10 4V2.5h4V4M8 7h8l1 3v7a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-7l1-3Z"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M12 10.2c1.2 1.4 1.8 2.4 1.8 3.4a1.8 1.8 0 1 1-3.6 0c0-1 .6-2 1.8-3.4Z"
      fill="#fbbf24"
    />
    <path d="M7 20h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export const PickaxeIcon = ({ className = 'w-5 h-5' }: IconProps) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M4.5 7.5C7.5 4.5 13 4 17.5 6.5L15.5 8.5C12.5 7 8.5 7.5 6.5 9.5L4.5 7.5Z"
      fill="currentColor"
      opacity="0.9"
    />
    <path
      d="M4.5 7.5C7.5 4.5 13 4 17.5 6.5M14 7.5 5 19.5"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const GemIcon = ({ className = 'w-5 h-5' }: IconProps) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M6.5 4.5h11l3.5 5-9 10.5L3 9.5l3.5-5Z"
      fill="#38bdf8"
      fillOpacity="0.22"
      stroke="#38bdf8"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <path d="M3 9.5h18M9 4.5l-1.5 5L12 20l4.5-10.5L15 4.5" stroke="#7dd3fc" strokeWidth="1.4" />
  </svg>
);

export const RelicIcon = ({ className = 'w-5 h-5' }: IconProps) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M4 17h16l-1.5-8.5-4 3.5L12 6l-2.5 6-4-3.5L4 17Z"
      fill="#fbbf24"
      fillOpacity="0.25"
      stroke="#fbbf24"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <path d="M5 20h14" stroke="#fbbf24" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

export const GasIcon = ({ className = 'w-5 h-5' }: IconProps) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M7 16.5a3.5 3.5 0 0 1-.4-6.98A4.5 4.5 0 0 1 15.2 8a3.8 3.8 0 0 1 2.3 6.95"
      stroke="#a3e635"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <path
      d="M12 11v4M12 18h.01"
      stroke="#bef264"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
  </svg>
);

export const CaveInIcon = ({ className = 'w-5 h-5' }: IconProps) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M4 18 8.5 9l4 6 3.5-4.5L20 18H4Z"
      fill="#f87171"
      fillOpacity="0.24"
      stroke="#f87171"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <circle cx="8" cy="6" r="1.4" fill="#fca5a5" />
    <circle cx="15.5" cy="5.5" r="1.2" fill="#fca5a5" />
  </svg>
);

export const SignpostIcon = ({ className = 'w-5 h-5' }: IconProps) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M12 20V4" stroke="#d6a270" strokeWidth="2.2" strokeLinecap="round" />
    <path
      d="M5 6h12l2.5 2.5L17 11H5V6Z"
      fill="#8b5a33"
      stroke="#e2b486"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
  </svg>
);

export const LiftIcon = ({ className = 'w-5 h-5' }: IconProps) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M12 2v4M6 6h12v13H6V6Z" stroke="#fbbf24" strokeWidth="1.8" strokeLinejoin="round" />
    <path d="M9 11l3-2.5L15 11M9 15l3 2.5 3-2.5" stroke="#fde68a" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const MinerIcon = ({ className = 'w-5 h-5' }: IconProps) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M5.5 11.5a6.5 6.5 0 0 1 13 0H5.5Z"
      fill="#f59e0b"
      stroke="#fde68a"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <circle cx="12" cy="8.5" r="1.6" fill="#fef3c7" />
    <circle cx="12" cy="15.5" r="3.2" fill="#f6e7cb" stroke="#7c5130" strokeWidth="1.5" />
  </svg>
);

export const DirectionArrow = ({
  direction,
  className = 'w-4 h-4',
}: {
  direction: SignDirection;
  className?: string;
}) => {
  if (direction === 'left') {
    return (
      <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
        <path
          d="M15 10H5m0 0 4-4m-4 4 4 4"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (direction === 'right') {
    return (
      <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
        <path
          d="M5 10h10m0 0-4-4m4 4-4 4"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M10 4v11m0 0-4-4m4 4 4-4"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export const SubjectIcon = ({
  subject,
  className = 'w-4 h-4',
}: {
  subject: SignSubject;
  className?: string;
}) => {
  if (subject === 'Gems') return <GemIcon className={className} />;
  if (subject === 'Danger') return <CaveInIcon className={className} />;
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <circle cx="10" cy="10" r="6" stroke="currentColor" strokeWidth="1.8" strokeDasharray="3 2" />
    </svg>
  );
};

export const TileOutcomeIcon = ({
  outcome,
  className = 'w-5 h-5',
}: {
  outcome: TileOutcome;
  className?: string;
}) => {
  switch (outcome) {
    case 'lift':
      return <LiftIcon className={className} />;
    case 'gems':
      return <GemIcon className={className} />;
    case 'relic':
      return <RelicIcon className={className} />;
    case 'gas':
      return <GasIcon className={className} />;
    case 'cave_in':
      return <CaveInIcon className={className} />;
    case 'empty':
    default:
      return null;
  }
};
