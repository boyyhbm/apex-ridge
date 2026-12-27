// The server publishes the finish order once. Later messages for this start
// reflect room membership changes, including departure of the original host.
export function updateRoom(previous, next) {
  if (next.phase !== 'results') return next
  const sameFinish =
    previous?.phase === 'results' && previous.code === next.code && previous.start === next.start
  return { ...next, classification: sameFinish ? previous.classification : next.players }
}
