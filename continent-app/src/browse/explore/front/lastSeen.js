/*
 * "Last viewed" on the search screen (K1, the final round): the last places,
 * walks, beaches, lakes, mountains and rides opened from Explore, on this
 * device only. A place's price is never kept: the screen reads today's.
 */
const KEY = 'viantra.explore.seen';
const MAX = 6;

export function readSeen(storage = globalThis.localStorage) {
  try {
    const list = JSON.parse(storage.getItem(KEY) || '[]');
    return Array.isArray(list) ? list.filter((x) => x && x.kind && x.id && x.name).slice(0, MAX) : [];
  } catch { return []; }
}

/** `vm` is a card's view model (viewModels.js). */
export function rememberSeen(vm, storage = globalThis.localStorage) {
  if (!vm?.id || !vm.kind) return;
  const it = {
    kind: vm.kind, id: String(vm.id), name: vm.name, cc: vm.cc || '', img: vm.img || '',
    score: vm.rating?.score ?? null, figure: vm.figure || null,
  };
  try {
    const rest = readSeen(storage).filter((x) => !(x.kind === it.kind && x.id === it.id));
    storage.setItem(KEY, JSON.stringify([it, ...rest].slice(0, MAX)));
  } catch { /* private mode: nothing is kept */ }
}
