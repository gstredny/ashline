// Small line icons, drawn for this game.
const P = {
  crate: '<path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/>',
  men: '<circle cx="9" cy="6.5" r="3"/><path d="M3.5 20v-4a5.5 5.5 0 0 1 11 0v4M16 4.2a3 3 0 0 1 0 5M17.5 12.2a5 5 0 0 1 3 4.300V20"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="3.4"/>', play: '<path d="M7 4.500l12 7.500-12 7.500z" fill="currentColor"/>',
  speed: '<path d="M4 6l7 6-7 6zM13 6l7 6-7 6z" fill="currentColor"/>',
  star: '<path d="M12 2.800l2.800 5.900 6.400.8-4.700 4.500 1.200 6.400L12 17.200l-5.700 3.200 1.200-6.400L2.800 9.500l6.400-.8z" fill="currentColor" stroke="none"/>',
  barrage: '<path d="M7 3v6M12 2v8M17 4v5"/><path d="M4.500 15.500l3 1M19.500 15.500l-3 1M12 12.500v3M7.500 20.500l1.500-2.500h6l1.500 2.500z"/>',
  airstrike: '<path d="M12 2.500l1.700 7L21 14v2l-7.300-2-.6 4.500 2.400 1.800V21.500L12 20.600l-3.500.9v-1.200l2.400-1.800-.6-4.500L3 16v-2l7.300-4.500z" fill="currentColor" stroke="none"/>',
  repair: '<path d="M14.500 6.500a4.500 4.500 0 0 1 5.800-1.500l-3 3 .6 2 2 .6 1.800-1.800a4.500 4.500 0 0 1-6 5L8 21.500 3 16.500l7.700-7.700a4.500 4.500 0 0 1 3.800-2.300z" transform="translate(-.5 -.8)"/>',
  reserve: '<path d="M3 15h18l-2.500 4.500h-13zM6.500 15v-3.500h8V15M14.500 12.500H22M8.500 11.500V8.500h4v3"/>',
  fire: '<path d="M12 2.500c1 4 6 6 6 11.500a6 6 0 0 1-12 0c0-2.500 1.500-4 2.500-5 .3 1.700 1 2.500 2 3 .5-3.500-.5-6 1.500-9.500z"/>',
  gear: '<circle cx="12" cy="12" r="3.200"/><path d="M12 2.500v3.200M12 18.300v3.200M2.500 12h3.200M18.300 12h3.200M5.300 5.300l2.200 2.200M16.500 16.500l2.200 2.200M18.700 5.300l-2.200 2.200M7.500 16.500l-2.200 2.200"/>',
  close: '<path d="M5 5l14 14M19 5L5 19"/>', up: '<path d="M5 12l7-7 7 7M5 19l7-7 7 7"/>', sell: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  all: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/><circle cx="12" cy="12" r="3" fill="currentColor"/>', base: '<path d="M4 20V10l8-6 8 6v10zM10 20v-6h4v6"/>',
  burst: '<path d="M12 1.500l2.300 6 5.600-3-3 5.600 6 2.300-6 2.300 3 5.600-5.600-3-2.300 6-2.300-6-5.600 3 3-5.600-6-2.300 6-2.300-3-5.600 5.600 3z" fill="currentColor" stroke="none"/>',
  heart: '<path d="M12 21C5 15.500 2.500 12 2.500 8.300A5 5 0 0 1 12 6a5 5 0 0 1 9.500 2.300C21.500 12 19 15.500 12 21z" fill="currentColor" stroke="none"/>',
  shield: '<path d="M12 2l8.500 3v7c0 5-3.500 8.300-8.500 10-5-1.700-8.500-5-8.500-10V5z" fill="currentColor" stroke="none"/>',
  coins: '<g fill="#dca93a" stroke="#8a6212" stroke-width=".7"><path d="M2.500 17.500v2.700c0 1.200 2.300 2 5 2s5-.8 5-2v-2.700M2.500 14.300v2.700c0 1.200 2.300 2 5 2s5-.8 5-2v-2.700"/><path d="M11.500 15.500v3.500c0 1.200 2.300 2 5 2s5-.8 5-2v-3.500M11.500 12.300v3c0 1.200 2.300 2 5 2s5-.8 5-2v-3M11.500 9v3.100c0 1.200 2.300 2 5 2s5-.8 5-2V9"/><ellipse cx="7.500" cy="14.300" rx="5" ry="2" fill="#f2cf73"/><ellipse cx="16.500" cy="9" rx="5" ry="2" fill="#f2cf73"/></g>',
  lock: '<path d="M5 11h14v9H5zM8 11V8a4 4 0 0 1 8 0v3"/>', back: '<path d="M14 5l-7 7 7 7"/>', sound: '<path d="M4 9.500h4l5-4.500v14l-5-4.500H4zM16.500 9a4.500 4.500 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11"/>',
  tick: '<path d="M4 13l5 5L20 6"/>', stop: '<path d="M8 3h8l5 5v8l-5 5H8l-5-5V8z"/>', next: '<path d="M4 6l7 6-7 6zM13 6v12M19 6v12" />',
};
export const icon = (n, c = '') => `<svg class="i ${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${P[n] || ''}</svg>`;
