/** The inner markup of each hand drawn icon, on a 16 px grid. */
export const ICON_PATHS = {
  home: '<path d="M2.2 6.9L8 2.2l5.8 4.7v6.1c0 .6-.5 1-1.1 1H3.3c-.6 0-1.1-.4-1.1-1zM6.2 13.8V8.8h3.6v5"/>',
  "needs-you":
    '<path d="M1.8 9.4h3.4l1 1.8h3.6l1-1.8h3.4M3.6 3.2h8.8l1.8 6.2v3.4c0 .5-.4.9-.9.9H2.7c-.5 0-.9-.4-.9-.9V9.4z"/>',
  agent:
    '<path d="M8 1.8l5.4 3.1v6.2L8 14.2 2.6 11.1V4.9z"/><path d="M2.8 5L8 8l5.2-3"/><path d="M8 8v6.1"/>',
  project:
    '<path d="M1.9 4.2c0-.7.6-1.3 1.3-1.3h2.6l1.5 1.7h5.5c.7 0 1.3.6 1.3 1.3v5.9c0 .7-.6 1.3-1.3 1.3H3.2c-.7 0-1.3-.6-1.3-1.3z"/>',
  policies:
    '<path d="M2.4 4.4h11.2M12.2 4.4a2 2 0 11-4 0 2 2 0 014 0M13.6 11.6H2.4M7.8 11.6a2 2 0 11-4 0 2 2 0 014 0"/>',
  conversations: '<path d="M2 8h7.6M7.2 5.4L9.8 8l-2.6 2.6M13 3v10"/>',
  memory: '<path d="M8 1.9l6 3-6 3-6-3z"/><path d="M2 8l6 3 6-3"/><path d="M2 11.4l6 3 6-3"/>',
  orchestrator:
    '<path d="M9.9 3.6a1.9 1.9 0 11-3.8 0 1.9 1.9 0 013.8 0M5.1 12.4a1.9 1.9 0 11-3.8 0 1.9 1.9 0 013.8 0M14.7 12.4a1.9 1.9 0 11-3.8 0 1.9 1.9 0 013.8 0M6.9 5.3L4.2 10.7M9.1 5.3l2.7 5.4"/>',
  account:
    '<path d="M9.4 6a3.2 3.2 0 11-6.4 0 3.2 3.2 0 016.4 0M8.6 8.2l4.6 4.6M11.4 10.9l1.2 1.2M13.2 12.8l-.9.9"/>',
  organization:
    '<rect x="2.4" y="5" width="11.2" height="8.4" rx="1.4"/><path d="M5.6 5V3.2h4.8V5"/>',
  channel: '<path d="M5.6 2.6L4.4 13.4M11.6 2.6l-1.2 10.8M2.6 5.8h11M2.4 10.2h11"/>',
  person:
    '<circle cx="8" cy="5" r="2.4"/><path d="M3.4 13.6c.5-2.4 2.3-3.8 4.6-3.8s4.1 1.4 4.6 3.8"/>',
  role: '<circle cx="8" cy="5.4" r="2.4"/><path d="M3.6 13.4c.6-2.3 2.3-3.6 4.4-3.6s3.8 1.3 4.4 3.6"/>',
  repository:
    '<path d="M4 2.6h7.4v10.8H4.8A1.2 1.2 0 013.6 12.2V3a.4.4 0 01.4-.4z"/><path d="M3.6 11.2h7.8"/>',
  collection:
    '<rect x="2.2" y="5" width="9" height="8.4" rx="1.4"/><path d="M4.8 2.8h7.8a1.2 1.2 0 011.2 1.2v7.4"/>',
  ticket: '<path d="M2.4 4h11.2v2.3a1.7 1.7 0 000 3.4V12H2.4V9.7a1.7 1.7 0 000-3.4z"/>',
  decision:
    '<path d="M2.6 4.2A1.6 1.6 0 014.2 2.6h7.6a1.6 1.6 0 011.6 1.6v5a1.6 1.6 0 01-1.6 1.6H7l-3.2 2.6v-2.6a1.2 1.2 0 01-1.2-1.2z"/>',
  "awaiting-answer":
    '<path d="M2.6 4.2A1.6 1.6 0 014.2 2.6h7.6a1.6 1.6 0 011.6 1.6v5a1.6 1.6 0 01-1.6 1.6H7l-3.2 2.6v-2.6a1.2 1.2 0 01-1.2-1.2z"/><path d="M6.7 5.9a1.35 1.35 0 012.1 1.1c0 .55-.35.85-.8 1.15"/><path d="M8 9.9h.01"/>',
  approval:
    '<path d="M8 2l5 2v3.8c0 3-2.1 5.4-5 6.2-2.9-.8-5-3.2-5-6.2V4z"/><path d="M8 6v2.4"/><path d="M8 10.6h.01"/>',
  shield: '<path d="M8 1.9l4.8 1.9v3.9c0 2.8-1.9 5.2-4.8 6.4-2.9-1.2-4.8-3.6-4.8-6.4V3.8z"/>',
  delegation: '<path d="M2 8h8.4"/><path d="M7.6 5.2L10.4 8l-2.8 2.8"/><path d="M13.4 3v10"/>',
  "delegation-question":
    '<path d="M2 5.4h7.4"/><path d="M7 3l2.4 2.4L7 7.8"/><path d="M10.6 9.6a1.3 1.3 0 012 1c0 .6-.4.8-.8 1.1"/><path d="M11.8 13.6h.01"/>',
  ask: '<circle cx="7" cy="7" r="4.4"/><path d="M10.4 10.4L14 14"/><path d="M5.9 6.1a1.2 1.2 0 011.9.9c0 .5-.3.7-.7 1"/><path d="M7 9.2h.01"/>',
  wake: '<path d="M8 2.2v1.6"/><path d="M3.6 4l1.1 1.1"/><path d="M12.4 4l-1.1 1.1"/><path d="M4 10.4a4 4 0 018 0"/><path d="M2.4 12.8h11.2"/>',
  halt: '<rect x="3" y="3" width="10" height="10" rx="1.6"/><path d="M6 8h4"/>',
  capped:
    '<path d="M2.6 11.4a5.4 5.4 0 0110.8 0"/><path d="M8 11.4l2.6-3.4"/><path d="M2.4 13.6h11.2"/>',
  lift: '<rect x="3" y="7.2" width="10" height="6.6" rx="1.6"/><path d="M5.4 7.2V5a2.6 2.6 0 015-1"/>',
  lock: '<rect x="3" y="7.2" width="10" height="6.6" rx="1.6"/><path d="M5.4 7.2V5a2.6 2.6 0 015.2 0v2.2"/>',
  restriction: '<path d="M3 3.4h10"/><path d="M8 3.4v9.2"/><path d="M5.2 12.6h5.6"/>',
  risk: '<circle cx="8" cy="8" r="5.6"/><path d="M8 5.2v3.2"/><path d="M8 11h.01"/>',
  unreachable:
    '<path d="M6.2 2.5v3.1M10.2 2.5v3.1"/><path d="M4.2 6.1h8v1.6a4 4 0 01-4 4 4 4 0 01-4-4z"/><path d="M8.2 11.7v1.8"/><path d="M2.4 2.4l11.2 11.2"/>',
  working: '<circle cx="8" cy="8" r="3" fill="currentColor" stroke="none"/>',
  "winding-down": '<path d="M4 3.5l4 4 4-4M4 8.5l4 4 4-4"/>',
  "handing-off": '<path d="M2 8h7.4"/><path d="M7 5.2L9.8 8 7 10.8"/><path d="M13 3v10"/>',
  idle: '<circle cx="8" cy="8" r="5"/>',
  paused:
    '<rect x="4.6" y="3.6" width="2.4" height="8.8" rx="1" fill="currentColor" stroke="none"/><rect x="9" y="3.6" width="2.4" height="8.8" rx="1" fill="currentColor" stroke="none"/>',
  crashed: '<path d="M8 2.4l6 10.4H2z"/><path d="M8 6.6v3"/><path d="M8 11.4h.01"/>',
  completed: '<path d="M3.4 8.4l3 3 6.2-7"/>',
  retired: '<path d="M4 4l8 8M12 4l-8 8"/>',
  frozen: '<rect x="4" y="4" width="8" height="8" rx="1.2"/>',
  warning: '<path d="M8 2.4l6 10.6H2z"/><path d="M8 6.6v2.8"/><path d="M8 11.4h.01"/>',
  info: '<circle cx="8" cy="8" r="5.8"/><path d="M8 7.4v3.4"/><path d="M8 5.2h.01"/>',
  clock: '<circle cx="8" cy="8" r="5.6"/><path d="M8 5v3.2l2 1.4"/>',
  faded: '<circle cx="8" cy="8" r="5.6" stroke-dasharray="2.1 2.1"/>',
  refuses: '<circle cx="8" cy="8" r="5.6"/><path d="M4.1 11.9l7.8-7.8"/>',
  allows: '<circle cx="8" cy="8" r="5.8"/><path d="M5.6 8.2l1.7 1.7 3.3-3.6"/>',
  search: '<circle cx="7" cy="7" r="4.4"/><path d="M10.4 10.4L14 14"/>',
  research:
    '<path d="M2.4 3.6h7M2.4 7.2h4.6M2.4 10.8h3"/><circle cx="10.8" cy="10" r="2.6"/><path d="M12.8 12l1.6 1.6"/>',
  file: '<path d="M4 2.4h5.2l2.8 2.8v8.4H4z"/><path d="M9 2.4v3h3"/>',
  "folder-tree":
    '<path d="M3.4 2.6v10.4"/><path d="M3.4 5.6h4.2M3.4 11.2h4.2"/><rect x="8.4" y="4" width="5" height="3.2" rx=".8"/><rect x="8.4" y="9.6" width="5" height="3.2" rx=".8"/>',
  signpost:
    '<path d="M8 2.4v11.2"/><path d="M8 3.6h4.2l1.4 1.6-1.4 1.6H8"/><path d="M8 8.4H3.8L2.4 10l1.4 1.6H8"/>',
  commit: '<circle cx="8" cy="8" r="2.4"/><path d="M2 8h3.6M10.4 8H14"/>',
  branch:
    '<path d="M4 2.5v6.2M12 2.5v3.1a2 2 0 01-2 2H4"/><circle cx="4" cy="11.4" r="1.9"/><circle cx="12" cy="7.9" r="1.9"/>',
  bookmark: '<path d="M4 2.6h8v10.8L8 11l-4 2.4z"/>',
  "lift-up": '<path d="M8 13V3.8"/><path d="M4.6 7.2L8 3.8l3.4 3.4"/>',
  link: '<path d="M6.8 9.2l2.4-2.4"/><path d="M5.6 7.4L4.4 8.6a2.3 2.3 0 003.2 3.2l1.2-1.2"/><path d="M10.4 8.6l1.2-1.2a2.3 2.3 0 00-3.2-3.2L7.2 5.4"/>',
  send: '<path d="M2.4 8L13.6 2.6 10.4 13.4 8 9z"/><path d="M8 9l5.6-6.4"/>',
  rebalance: '<path d="M3 6h10M10 3.4L12.6 6 10 8.6"/><path d="M13 10.5H3M6 7.9L3.4 10.5 6 13.1"/>',
  eye: '<path d="M1.6 8s2.4-4.4 6.4-4.4S14.4 8 14.4 8s-2.4 4.4-6.4 4.4S1.6 8 1.6 8z"/><circle cx="8" cy="8" r="1.7"/>',
  trash: '<path d="M3 4.4h10"/><path d="M6.2 4.4V3h3.6v1.4"/><path d="M4.4 4.4l.6 8.8h6l.6-8.8"/>',
  plus: '<path d="M8 3v10M3 8h10"/>',
  close: '<path d="M4 4l8 8M12 4l-8 8"/>',
  check: '<path d="M3.4 8.4l3 3 6.2-7"/>',
  play: '<path d="M5 3.4l6.4 4.6L5 12.6z"/>',
  "chevron-down": '<path d="M4 6l4 4 4-4"/>',
  "chevron-right": '<path d="M6 4l4 4-4 4"/>',
  "chevron-left": '<path d="M10 4L6 8l4 4"/>',
  "chevron-up": '<path d="M4 10l4-4 4 4"/>',
  "arrow-right": '<path d="M2 8h9.4"/><path d="M8.6 5.2L11.4 8l-2.6 2.8"/>',
  more: '<path d="M3.6 8h.01M8 8h.01M12.4 8h.01"/>',
  drag: '<circle cx="8" cy="3.4" r="1.25"/><circle cx="8" cy="8" r="1.25"/><circle cx="8" cy="12.6" r="1.25"/>',
  bolt: '<path d="M8 1.6l-1.4 5.8h3.2L7.6 14.4l1.6-6H6.2z"/>',
  moon: '<path d="M12.4 9.4A5 5 0 016.6 3.6 5.2 5.2 0 1012.4 9.4z"/>',
  grid: '<rect x="2" y="2" width="5" height="5" rx="1.4"/><rect x="9" y="2" width="5" height="5" rx="1.4"/><rect x="2" y="9" width="5" height="5" rx="1.4"/><rect x="9" y="9" width="5" height="5" rx="1.4"/>',
  mail: '<path d="M2 4.5h12v7a1.5 1.5 0 01-1.5 1.5h-9A1.5 1.5 0 012 11.5z"/><path d="M2 5l6 4 6-4"/>',
  key: '<circle cx="5.6" cy="8" r="2.8"/><path d="M8.4 8h5.2M11.6 8v2.2M13.4 8v1.6"/>',
  scratch: '<path d="M2.6 2.6l10.8 10.8"/><path d="M3 6.4h10v6.2H3z"/>',
} as const;
