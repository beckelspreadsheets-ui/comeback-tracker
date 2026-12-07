// Time-trial HUD pieces: the chased-ghost plate with the live gap, the split
// line under the lap banner, and the medal block on the results panel. The
// numbers come from race/timeTrialTargets.js; this file only draws them.
import { deltaSign, formatDelta, targetLabel, targetName } from './timeTrialTargets.js';

// "VS GOLD 1:42.3" with the gap under it once the lights are out. Renders
// nothing when no ghost is being chased.
export const GhostGapPlate = ({ gap, target }) => {
  if (!target) return null;
  const showGap = Number.isFinite(gap);
  return (
    <div
      className="three-kart-race__badge three-kart-race__ghost-gap"
      data-gap-sign={showGap ? deltaSign(gap) : undefined}
      data-hud-stat="ghost"
      data-target={target.medal || 'best'}
      data-testid="race-ghost-gap"
    >
      <span className="three-kart-race__ghost-gap-label" data-testid="race-ghost-target">
        {targetLabel(target)}
      </span>
      {showGap ? (
        <span className="three-kart-race__ghost-gap-value" data-testid="race-ghost-gap-value">
          {formatDelta(gap)}
        </span>
      ) : null}
    </div>
  );
};

// "LAP 1  −0.31" under the lap banner, for the lap just completed.
export const LapSplitLine = ({ lap, split }) =>
  split && split.lap === lap && Number.isFinite(split.gap) ? (
    <span className="three-kart-race__lap-split" data-gap-sign={deltaSign(split.gap)} data-testid="race-lap-split">
      Lap {lap} <b>{formatDelta(split.gap)}</b>
    </span>
  ) : null;

// The results badge wears the medal this run earned. null leaves the badge
// to the old rule (gold for a record), which is also every cell with no
// staff ghosts.
export const timeTrialBadgeTier = (snapshot) =>
  snapshot.timeTrial && snapshot.ttOutcome?.next ? snapshot.ttOutcome.medal || 'field' : null;

const MEDAL_NAMES = { bronze: 'Bronze', gold: 'Gold', silver: 'Silver' };

// Results: the medal, how the run compared with the player's best, and what
// to chase next. Without staff ghosts it is the one line it always was.
export const TimeTrialResult = ({ formatTime, snapshot }) => {
  const { raceTime, ttGhostTime: best, ttOutcome: outcome, ttRecord: record } = snapshot;
  const next = outcome?.next;
  // Without staff ghosts the words are the ones this line has always used.
  const versusBest = record
    ? best
      ? `New record! ${(best - raceTime).toFixed(2)}s faster than your ${next ? 'best' : 'ghost'}`
      : next
        ? 'First time set'
        : 'New record! Your ghost will race you next time'
    : best
      ? `+${(raceTime - best).toFixed(2)}s behind your ${next ? 'best' : 'ghost'}`
      : 'Time trial';
  return (
    <div className="three-kart-race__results-trial" data-testid="race-results-time-trial">
      {next ? (
        <div
          className="three-kart-race__results-medal"
          data-medal={outcome.medal || 'none'}
          data-testid="race-results-medal"
        >
          <i aria-hidden="true" />
          {outcome.medal ? `${MEDAL_NAMES[outcome.medal]} medal` : 'No medal this run'}
          {outcome.bestMedal && outcome.bestMedal !== outcome.medal ? (
            <em> · best {MEDAL_NAMES[outcome.bestMedal]}</em>
          ) : null}
        </div>
      ) : null}
      <div className="three-kart-race__results-cup">{versusBest}</div>
      {next ? (
        <div className="three-kart-race__results-cup" data-testid="race-results-next-target">
          {next.kind === 'medal' && raceTime > next.time
            ? `Next: ${targetName(next)} ${formatTime(next.time)} · ${(raceTime - next.time).toFixed(2)}s to find`
            : `Next: beat ${targetName(next)} ${formatTime(next.time)}`}
        </div>
      ) : null}
    </div>
  );
};
