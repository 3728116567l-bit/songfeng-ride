const paths = {
  walk: '<circle cx="13.5" cy="3.8" r="1.9" fill="currentColor" stroke="none"/><path d="m5 12 4.2-4.3 4-.6 2.7 4.2 3.4 1.3M12.6 7.3l-2.3 6.1 4.6 3.3 1.1 4.7M10.3 13.4l-1.4 4.3-4 3.2"/>',
  mountain: '<path d="M2 19 9 5l4 7 3-5 6 12Z"/><path d="m6.6 10.2 2.7 2.1 2-1.8M11 19l3.7-8.2"/>',
  progress: '<path d="M4 21V4c6-5 9 4 16 0v10c-7 4-10-5-16 0"/><path d="m9 8 4 1"/>',
  map: '<path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16"/>',
  expand: '<path d="M14 4h6v6M20 4l-6.6 6.6M10 20H4v-6M4 20l6.6-6.6"/>',
  full: '<path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4"/>',
  exitFull: '<path d="M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5"/>',
  camera:
    '<rect x="2" y="6" width="20" height="15" rx="4"/><path d="m7 6 1.7-3h6.6L17 6"/><circle cx="12" cy="13" r="3.5"/>',
  volume: '<path d="M3 9h4l5-4v14l-5-4H3zM16 8c2.3 2.3 2.3 5.7 0 8m2.7-11a9.6 9.6 0 0 1 0 14"/>',
  mute: '<path d="M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6"/>',
  pause:
    '<rect x="5" y="4" width="5" height="16" rx="1.5" fill="currentColor" stroke="none"/><rect x="14" y="4" width="5" height="16" rx="1.5" fill="currentColor" stroke="none"/>',
  help: '<circle cx="12" cy="12" r="9.4"/><path d="M9.2 9a2.9 2.9 0 1 1 4.5 2.4c-1.2.8-1.7 1.1-1.7 2.4M12 16.8h.01"/>',
  play: '<path d="M6 4.5a1.5 1.5 0 0 1 2.3-1.24l12 7.5a1.46 1.46 0 0 1 0 2.48l-12 7.5A1.5 1.5 0 0 1 6 19.5Z" fill="currentColor" stroke="none"/>',
  keyboard:
    '<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15h8"/>',
  sprout: '<path d="M12 22v-8M12 16C12 10 9 6 2 6c0 7 4 10 10 10Zm0-3C12 6 15 3 22 3c0 7-4 10-10 10Z"/>',
  speed:
    '<path d="M2.6 17.6a10 10 0 1 1 18.8 0M12 7v1M6 10l1 1M5 15h1m12 0h1m-7 0 5-6"/><circle cx="12" cy="15" r="1.8"/>',
  time: '<circle cx="12" cy="13.6" r="8.2"/><path d="M12 9v4.8l3 1.6M10 2h4m-2 0v3m6 2 1.6-1.6"/>',
  route:
    '<circle cx="5.5" cy="17.5" r="2.7"/><circle cx="18.5" cy="6.5" r="2.7"/><path d="M8.2 17.5h9.4a2.75 2.75 0 1 0 0-5.5H6.4a2.75 2.75 0 0 1 0-5.5h9.4"/>',
  cadence:
    '<path d="M7 4a9 9 0 0 1 12.5 3.5L21 10m0-5v5h-5M17 20a9 9 0 0 1-12.5-3.5L3 14m0 5v-5h5"/><circle cx="12" cy="12" r="2.5"/><path d="m12 12 3 4h2"/>',
  heart:
    '<path fill="currentColor" stroke="none" d="M11 20.8C8 18.1 1 13.5 1 7.9 1 2.3 8.1.5 12 5.3 15.9.5 23 2.3 23 7.9c0 5.6-7 10.2-10 12.9a1.5 1.5 0 0 1-2 0Z"/><path d="M3 12h5l2-4 3 8 2-5 1 1h5" stroke="#682f42" stroke-width="1.6"/>',
  fire: '<path d="M13 2c1.7 7-1.9 7.6.7 11 1.8-1.4 2.4-3.2 2.5-5.3 3.2 2.6 4.6 5.2 3.3 9A8 8 0 0 1 4 15c0-5 4.4-6.4 5-9.5 1.6 1.3 1.7 2.6 1.7 3.7C12.5 7.3 12.4 5.3 13 2Z" fill="currentColor" stroke-width="1.1"/><path d="M11.9 20.6c-3.6-.1-3.6-4.7-.1-7.5 0 2.4 2.5 2.5 2.5 5a2.4 2.4 0 0 1-2.4 2.5" fill="#ffe2a1" stroke="none"/>',
  bike: '<circle cx="5.5" cy="16.5" r="4"/><circle cx="18.5" cy="16.5" r="4"/><path d="m5.5 16.5 4-8 4 8h-8m8 0 3-8.5M8 8h8m2.5 8.5L15 4h-2M7 5h3"/>',
  car: '<path d="m3 10 2-5q.5-1 2-1h10q1.5 0 2 1l2 5M3 10h18v8H3zM3 17v3h3v-2m12 0v2h3v-3M6 14h2m8 0h2M2 9l1 1m18 0 1-1"/>',
  turn: '<path d="M6 21V11q0-5 5-5h9m-5-4 5 4-5 4"/>',
  wind: '<path d="M3 8h11a3 3 0 1 0-3-3m-9 7h17a2.5 2.5 0 1 1-2.5 2.5M4 16h7a2.5 2.5 0 1 1-2.5 2.5"/>',
  flag: '<path d="M5 21V3h15v10H5"/><path fill="currentColor" stroke="none" d="M5 3h5v5H5zm5 5h5v5h-5zm5-5h5v5h-5z"/>',
  slope: '<path d="M2 19h20V6Z"/><path d="m3 12 10-7M8 5l5-1 .1 5"/>',
  up: '<path d="m5 11 7-7 7 7m-7-6v15" stroke-width="2.7"/>',
  down: '<path d="m5 13 7 7 7-7M12 4v15" stroke-width="2.7"/>',
  next: '<path d="m9 5 7 7-7 7"/>',
  back: '<path d="m15 5-7 7 7 7"/>',
  check: '<path d="m4 13 5.5 5L20 6" stroke-width="2.6"/>',
  close: '<path d="M5 5l14 14M19 5 5 19"/>',
  restart: '<path d="M3 4v6h6M3 10a9 9 0 1 1 1.6 7.2"/>',
  clock: '<circle cx="12" cy="12" r="9.3"/><path d="M12 6v6l4 2"/>',
  target:
    '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  peak: '<path d="m3 20 8-14 4.5 8 2.5-4 4 10H3ZM11 6V2h6l-1 2 1 2h-6Z"/>',
  road: '<path d="M8 3 3 21M16 3l5 18M12 3v3m0 4v3m0 4v4"/>',
  bell: '<path d="M5 10a7 7 0 0 1 14 0v3l2 4H3l2-4zM10 20a2.6 2.6 0 0 0 4 0"/>',
};
function icon(name, extra = '') {
  return (
    '<svg aria-hidden="true" class="ico ' +
    extra +
    '" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' +
    (paths[name] || paths.target) +
    '</svg>'
  );
}
function applyIcons(root = document) {
  for (const el of root.querySelectorAll('[data-icon]')) el.innerHTML = icon(el.dataset.icon);
}

export { icon, applyIcons };
