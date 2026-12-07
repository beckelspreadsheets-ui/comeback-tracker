// Where the shipped time-trial ghosts live, and how to fetch one.
//
// Each track's recorded lap is a JSON file the build emits as its own hashed
// asset. None of it is in the JavaScript bundle: this module carries only the
// file addresses, and a file is fetched when a time trial on that track
// starts. A new staffGhosts/<track>.json is picked up with no change here.
//
// Kept apart from timeTrialTargets.js because `?url` imports are a bundler
// feature and that module has to load in plain node for its tests.
const FILES = import.meta.glob('./staffGhosts/*.json', { eager: true, import: 'default', query: '?url' });

// Resolves to the parsed file, or null (no file for this track, offline, a
// bad response). A time trial without it runs as it always did.
export const loadStaffGhostFile = (trackKey) => {
  const url = FILES[`./staffGhosts/${trackKey}.json`];
  if (!url || typeof fetch !== 'function') return Promise.resolve(null);
  return fetch(url)
    .then((response) => (response.ok ? response.json() : null))
    .catch(() => null);
};
