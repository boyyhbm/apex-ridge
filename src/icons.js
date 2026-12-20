const paths = {
  volume: '<path d="M11 4 5.5 9H2v6h3.5l5.5 5zM15 8q4 4 0 8m3-11q7 7 0 14"/>',
  mute: '<path d="M11 4 5.5 9H2v6h3.5l5.5 5zM16 9l6 6m0-6-6 6"/>',
  full: '<path d="M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5"/>',
  exit: '<path d="M4 9h5V4m5 0v5h6M4 15h5v5m6 0v-5h5"/>',
  settings:
    '<circle cx="12" cy="12" r="3.3"/><path d="M10 2h4l.7 2.4 2.1 1.2 2.5-.5 2 3.5-1.7 1.9v2.9l1.7 2-2 3.5-2.5-.6-2.1 1.3L14 22h-4l-.7-2.4-2.1-1.3-2.5.6-2-3.5 1.7-2v-2.9L2.7 8.6l2-3.5 2.5.5 2.1-1.2z"/>',
  sun: '<path d="M2 17h20M6 21h12M6 17a6 6 0 0 1 12 0M12 4v3M4 7l2 2m12 0 2-2M2 12l1 .5m18 0 1-.5"/>',
  flag: '<path d="M4 22V4c6-5 10 4 17-1v12c-7 5-11-4-17 1"/><path fill="currentColor" stroke="none" d="M4 4l4-1v4L4 8zm4 3 4.5 1v4L8 11zm4.5-3 4.5 1v4l-4.5-1zm4.5 5 4-2v4l-4 2zm0 4v4l-4.5-1v-4zM4 12l4-1v4l-4 1z"/>',
  go: '<path d="m6 5 6 7-6 7m7-14 6 7-6 7" stroke-width="2.6"/>',
  wheel:
    '<circle cx="12" cy="12" r="9.5"/><path d="M3 10q9-4 18 0M3 12q8 0 7 9m11-9q-8 0-7 9"/><circle cx="12" cy="12" r="1"/>',
  cars: '<path d="M2 18v-5l2-2 1.5-4h13l1.5 4 2 2v5H2Zm2-7h16M5 15h2m10 0h2M4 18v2m16-2v2M3 8l1-4h6m4 0h6l1 4"/>',
  level:
    '<path d="M2.5 18a10.5 10.5 0 1 1 19 0H2.5ZM5 9l1.5 1M12 5v2m0 8 5-6"/><circle cx="12" cy="15" r="1"/>',
  down: '<path d="m5 9 7 7 7-7"/>',
  left: '<path d="m16 4-8 8 8 8"/>',
  right: '<path d="m8 4 8 8-8 8"/>',
  cam: '<path d="M3 7h4l2-3h6l2 3h4v13H3Z"/><circle cx="12" cy="13" r="4"/>',
  pause: '<path d="M8 5v14m8-14v14" stroke-width="3"/>',
  close: '<path d="m5 5 14 14m0-14L5 19"/>',
}
export const icon = (n) =>
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.75" aria-hidden="true">' +
  paths[n] +
  '</svg>'
