'use strict';

const glyphs = {
  cloud: '<path fill="#f3f5ff" d="M8 26C0 26 0 15 7 14C7 3 22 2 24 13C33 12 33 26 25 26Z"/><path d="M5 22Q15 25 27 21" stroke="#bcc9ef"/><path d="M12 16q2 3 4 0m3 0q2 3 4 0" stroke-width="1.7"/><path fill="#ffce54" d="m25 1 1.5 4L31 6.5 26.5 8 25 12l-1.6-4L19 6.5 23.4 5Z" stroke-width="1.3"/>',
  replay: '<path d="M6 13a11 11 0 1 1 1 9M5 5v9h9" stroke-width="3.7"/>',
  flag: '<path d="M6 4v26m-3 0h8" stroke-width="3"/><path fill="#ed5346" d="M6 4Q13 1 21 7l9 5-24 9Z"/><path fill="#ffda59" stroke="none" d="m8 6 8 2-1 7-7 3Z"/><circle fill="#ffda59" cx="6" cy="4" r="2.6"/>',
  sock: '<path fill="#79bdad" d="M13 4h14l-1 16q0 4-5 5L9 30q-5 1-7-4-1-4 3-7l8-5Z"/><path fill="#fff3cc" d="M12 2h16v6H12zM5 19q8 2 6 10l-3 1q-5 0-6-5-1-3 3-6ZM26 17q-7 0-8 9l5-2q3-1 3-7Z"/><path stroke="#fff3cc" d="M15 12h9"/>',
  sun: '<g stroke="#c27720" fill="#ffcb4e"><circle cx="16" cy="16" r="8.6"/><path d="M16 1v3m0 24v3M1 16h3m24 0h3M5.5 5.5l2 2m17 17 2 2m0-21-2 2m-17 17-2 2"/></g><path stroke="#fff1aa" d="M11 15q1-3 4-4"/>',
  moon: '<path fill="#f3bd51" d="M29 19A13.5 13.5 0 1 1 13 3Q9 23 29 19Z"/><path d="m22 3 1 4 4 1-4 1-1 4-1-4-4-1 4-1Z" fill="#ffdb6b"/>',
  bed: '<path fill="#f3bf7b" d="M3 8h3v11h21v-6h3v15h-3v-4H6v4H3Z"/><path fill="#fff5da" d="M6 17v-3q4-5 10 0v3Z"/><path fill="#78c9bb" d="M14 11h8q5 0 5 5v4H6v-3h8Z"/><path stroke="#fff5da" d="M17 14h6"/>',
  sleep:
    '<path fill="#fed377" d="M28 21A13.5 13.5 0 1 1 11 4Q8 24 28 21Z"/><path d="M15 10h5l-5 6h5m2-13h7l-6 7h6"/>',
  meow: '<path fill="#fff5da" d="M5 11 5 4l8 5q3-1 7 0l6-5v12c0 12-21 12-21 0Z"/><path d="m9 15 3-1m6 0 3 1M2 19h5m17 0h5M4 23l4-2m15 0 4 2"/><ellipse cx="15.3" cy="19" rx="2.1" ry="3" fill="#ed8982"/>',
  dogNose: '<path fill="#744638" stroke="#462420" d="M2 12Q2 5 16 6Q30 5 30 12Q30 19 19 25Q16 27 13 25Q2 19 2 12Z"/><path fill="#321e20" stroke="none" d="M12 20Q11 12 5 14Q6 20 12 20M20 20Q21 12 27 14Q26 20 20 20"/><path stroke="#f2cfae" d="M7 11Q9 9 13 9"/>',
  nose: '<path d="M7 9Q16 6 25 9Q27 11 21 15L16 19 11 15Q5 11 7 9Z" fill="#f58b8a"/><path d="M16 19v2q-4 6-8 1m8-1q4 6 8 1M2 15l4 1m-4 4 4-1m24-4-4 1m4 4-4-1"/><path stroke="white" d="m11 11 3-.5"/>',
  groom:
    '<g fill="#fff3db"><rect x="7" y="12" width="17" height="17" rx="8"/><ellipse cx="6" cy="12" rx="3.1" ry="4"/><ellipse cx="12" cy="8" rx="3.1" ry="4"/><ellipse cx="19" cy="8" rx="3.1" ry="4"/><ellipse cx="25" cy="13" rx="3" ry="4"/></g><path fill="#ec8e85" d="M11 20q4-8 9 0t-5 3q-9 2-4-3Z"/><path d="M27 2v5m-2.5-2.5h5"/>',
  paw: '<g fill="currentColor" stroke="none"><ellipse cx="5" cy="14" rx="3.4" ry="4.6" transform="rotate(-25 5 14)"/><ellipse cx="12" cy="8" rx="3.5" ry="4.8" transform="rotate(-9 12 8)"/><ellipse cx="21" cy="8" rx="3.5" ry="4.8" transform="rotate(10 21 8)"/><ellipse cx="27" cy="14" rx="3.4" ry="4.6" transform="rotate(25 27 14)"/><path d="M7 22Q16 8 25 22Q30 32 19 28Q16 27 13 28Q2 32 7 22Z"/></g>',
  leaf: '<path fill="#85c99a" d="M5 24Q-2 9 27 3Q32 29 9 26Z"/><path d="M3 29 21 12m-7 7h7"/>',
  bolt: '<path d="M17 2 6 17h8l-1 13 13-17h-9l4-11Z" fill="#ffcf4c"/>',
  drop: '<path d="M16 2Q5 15 6 20a10 10 0 0 0 20 0Q27 15 16 2Z" fill="#8ad2ee"/><path stroke="white" d="M11 19q0 3 3 4"/>',
  redBall: '<circle cx="16" cy="16" r="14" fill="#f34a43" stroke="#832933"/><path d="M3 13Q18 27 29 12M6 26L18 20Q17 10 22 4" stroke="#ae2936" stroke-width="1.5"/><path d="M7 11Q9 7 13 7" stroke="#ffe8be" stroke-width="3"/>',
  ball: '<circle cx="14" cy="15" r="11.5" fill="#f6a0a9"/><path d="M7 7q8 1 10 7m-13-3q6 0 9 6m-10-2q3 0 7 5m10-15Q3 25 13 26m12-16Q14 15 14 26m11-10q-8 3-7 10 3 4 11 0"/>',
  fish: '<path fill="#ffae6d" d="M9 13Q21 0 30 16Q21 31 9 19l-7 5 2-8-2-8Z"/><path d="M20 9q-5 7 0 14m3-8h.6" stroke-width="2.7"/>',
  heart: '<path d="M16 28C-12 11 11-2 16 11 21-2 44 11 16 28Z" fill="#f28a85"/>',
  star: '<path fill="#ffd46c" d="m16 2 4.5 9 10 1.5-7.3 7 1.7 10-9-4.8-9 4.8 1.8-10-7.2-7L12 11Z"/>',
  book: '<path fill="#76af98" d="M7 25V6q0-2 3-2h16v19H10q-6 1-1 5h17l-1-5"/><path d="M11 4v19m6-11h5m-5 4h3m-7 10v5l2-1 2 1v-5"/>',
  volume:
    '<path d="M4 12h5l7-6v20l-7-6H4Z" fill="currentColor"/><path d="M20 11q5 5 0 10m4-14q9 9 0 18" stroke-width="2.7"/>',
  muted:
    '<path d="M4 12h5l7-6v20l-7-6H4Z" fill="currentColor"/><path d="m22 13 6 6m0-6-6 6" stroke-width="2.6"/>',
  settings:
    '<g stroke-width="2.7"><path d="M4 8h24M4 16h24M4 24h24"/><g fill="#fff7df"><circle cx="12" cy="8" r="3.3"/><circle cx="21" cy="16" r="3.3"/><circle cx="10" cy="24" r="3.3"/></g></g>',
  pause: '<path d="M11 8v16M21 8v16" stroke-width="5"/>',
  play: '<path fill="currentColor" d="M9 6v20l16-10Z"/>',
  fast: '<path fill="currentColor" d="M3 7v18l12-9Zm13 0v18l12-9Z"/>',
  faster: '<path fill="currentColor" d="M2 8v16l9-8Zm10 0v16l9-8Zm10 0v16l9-8Z" stroke-width="1.3"/>',
  out: '<path d="M7 25 25 7M10 7h15v15" stroke-width="3.4"/>',
  in: '<path d="M5 11h15q14 0 4 12H11M12 4l-7 7 7 7" stroke-width="3"/>',
  check: '<path d="m6 16 7 7L27 8" stroke-width="4"/>',
  cross: '<path d="m8 8 16 16M8 24 24 8" stroke-width="3.2"/>',
  up: '<path d="m6 24 10-9 10 9M6 14l10-9 10 9" stroke-width="3.5"/>',
  swap: '<path d="M4 11h23l-6-6m7 16H5l6 6" stroke-width="3"/>',
  feather:
    '<path d="M8 23 10 11Q16 2 29 3q-1 18-21 20Z" fill="#b3c9e6"/><path d="M3 29 21 11m-6 6v-6m2 4h5"/>',
  claw: '<path d="M12 5Q4 14 4 26M20 5Q12 14 12 26M28 5Q20 14 20 26" stroke-width="3.5"/>',
  house: '<path d="M3 15 16 4l13 11M6 13v14h20V13M13 26v-8h6v8"/>',
  box: '<path d="M5 10 16 5l11 5v13l-11 5-11-5Z" fill="#e1a966"/><path d="M5 10l11 5 11-5M16 15v13"/><path d="m5 10-4 4 11 5 4-4 4 4 11-5-4-4-11 5Z" fill="#ffd196"/>',
  bird: '<path d="M3 24q6-4 12-15 6-9 11 2l4 3-5 1Q25 27 7 23Z" fill="#dea16e"/><path d="M21 11h.5m-3 4-5 4m4 6v3m4-5v5"/>',
  help: '<path d="M9 10a7 6 0 1 1 10 5q-3 1-3 5m0 6v.4" stroke-width="3.5"/>',
  expand: '<path d="M4 12V5h8m8 0h8v7m0 8v7h-8m-8 0H4v-7" stroke-width="3"/>',
};
function icon(name) {
  return (
    '<svg viewBox="0 0 32 32" width="32" height="32" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    glyphs[name] +
    '</svg>'
  );
}
