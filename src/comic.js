const CLAY = '#c26b4a';
const CLAY_DARK = '#9a4f34';
const INK = '#5c4033';
const ACCENT = '#e0a44c';
const ARROW = '#d17c58';

function frame(inner) {
  return `<svg viewBox="0 0 120 92" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <rect x="2" y="2" width="116" height="88" rx="10" fill="#fff7ec" stroke="#e4cbb0" stroke-width="1.5"/>
    ${inner}
  </svg>`;
}

function clayPot(cx, baseY, scale = 1, path = null) {
  const d = path || 'M -16 0 C -20 -10 -20 -34 -11 -42 C -7 -46 -7 -50 -7 -52 L 7 -52 C 7 -50 7 -46 11 -42 C 20 -34 20 -10 16 0 Z';
  return `<g transform="translate(${cx} ${baseY}) scale(${scale})">
    <ellipse cx="0" cy="2" rx="20" ry="4" fill="#e6d3be"/>
    <path d="${d}" fill="${CLAY}" stroke="${CLAY_DARK}" stroke-width="1.5"/>
    <path d="M -13 -14 Q 0 -11 13 -14 M -12 -26 Q 0 -23 12 -26" fill="none" stroke="rgba(255,240,220,0.45)" stroke-width="1.2"/>
  </g>`;
}

function handPinch(cx, cy) {
  const fingers = [
    [2, 4, 3, -15],
    [7, 4, 10, -12],
    [12, 6, 16, -6],
  ];
  const outline = fingers.map(([x1, y1, x2, y2]) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`).join('');
  return `<g transform="translate(${cx} ${cy})" stroke-linecap="round" stroke-linejoin="round">
    <g stroke="${INK}" stroke-width="6.5" fill="none">${outline}</g>
    <g stroke="#f3d9bd" stroke-width="3.5" fill="none">${outline}</g>
    <path d="M -9 20 C -11 12 -10 5 -6 2 L 10 2 C 13 6 13 14 11 20 Z" fill="#f3d9bd" stroke="${INK}" stroke-width="2"/>
    <circle cx="-7" cy="-4" r="6.2" fill="none" stroke="${INK}" stroke-width="6.5"/>
    <circle cx="-7" cy="-4" r="6.2" fill="none" stroke="#f3d9bd" stroke-width="3.6"/>
    <circle cx="-3" cy="-9" r="2.3" fill="${ACCENT}"/>
  </g>`;
}

function handFist(cx, cy) {
  return `<g transform="translate(${cx} ${cy})" stroke="${INK}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="#f3d9bd">
    <rect x="-11" y="-6" width="22" height="20" rx="7"/>
    <path d="M -11 0 L -15 2 M -11 6 L -15 8 M 11 0 L 15 2"/>
    <path d="M -6 -6 L -6 2 M 0 -6 L 0 2 M 6 -6 L 6 2" fill="none" stroke-width="1.4"/>
  </g>`;
}

function handOpen(cx, cy) {
  return `<g transform="translate(${cx} ${cy})" stroke="${INK}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="#f3d9bd">
    <path d="M -10 20 L -10 4 L -13 -4 M -5 4 L -5 -9 M 0 4 L 0 -11 M 5 4 L 5 -9 M 10 4 L 13 -3 L 10 20 Z"/>
  </g>`;
}

function arrow(x1, y1, x2, y2) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const h = 5;
  const p1 = `${x2 - h * Math.cos(a - 0.5)},${y2 - h * Math.sin(a - 0.5)}`;
  const p2 = `${x2 - h * Math.cos(a + 0.5)},${y2 - h * Math.sin(a + 0.5)}`;
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${ARROW}" stroke-width="2.5" stroke-linecap="round"/>
    <polygon points="${x2},${y2} ${p1} ${p2}" fill="${ARROW}"/>`;
}

export const COMIC_PANELS = [
  {
    title: 'OK 手势抓握',
    desc: '拇指食指圈成 OK，锁定陶坯上的作用点',
    svg: frame(`
      ${clayPot(60, 80, 0.88)}
      <ellipse cx="60" cy="48" rx="15" ry="4" fill="none" stroke="${ACCENT}" stroke-width="2" stroke-dasharray="3 2"/>
      ${handPinch(46, 24)}
      <rect x="78" y="8" width="32" height="17" rx="8" fill="${ACCENT}"/>
      <text x="94" y="20" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">OK</text>
      <path d="M 80 22 Q 68 34 64 44" fill="none" stroke="${ARROW}" stroke-width="1.6" stroke-dasharray="2 2"/>
    `),
  },
  {
    title: '内外推拉',
    desc: '往内推压缩变细，往外拉撑开变宽',
    svg: frame(`
      ${clayPot(60, 78, 1, 'M -13 0 C -15 -12 -15 -34 -8 -42 L 8 -42 C 15 -34 15 -12 13 0 Z')}
      ${arrow(46, 30, 26, 30)}
      ${arrow(74, 30, 94, 30)}
      <path d="M 18 22 Q 22 30 18 38" fill="none" stroke="${ARROW}" stroke-width="1.6" stroke-dasharray="2 2"/>
      <path d="M 102 22 Q 98 30 102 38" fill="none" stroke="${ARROW}" stroke-width="1.6" stroke-dasharray="2 2"/>
    `),
  },
  {
    title: '上下拽',
    desc: '往上拽拉出细长瓶颈，往下拽压矮',
    svg: frame(`
      ${clayPot(60, 82, 1, 'M -20 0 C -22 -12 -21 -30 -10 -40 C -6 -44 -4 -60 -3 -72 L 3 -72 C 4 -60 6 -44 10 -40 C 21 -30 22 -12 20 0 Z')}
      ${arrow(92, 62, 92, 22)}
      ${arrow(28, 22, 28, 62)}
      <ellipse cx="60" cy="42" rx="12" ry="3.5" fill="none" stroke="${ACCENT}" stroke-width="2" stroke-dasharray="3 2"/>
    `),
  },
  {
    title: '握拳涂色',
    desc: '下方选好颜色或颗粒笔，握拳开始画、松手停笔',
    svg: frame(`
      ${clayPot(60, 78)}
      <path d="M 44 46 Q 56 40 70 48" fill="none" stroke="${ACCENT}" stroke-width="5" stroke-linecap="round" opacity="0.85"/>
      <circle cx="48" cy="45" r="2" fill="#4f6885"/><circle cx="66" cy="49" r="2" fill="#4f6885"/>
      ${handFist(60, 18)}
    `),
  },
  {
    title: '张开手掌切换',
    desc: '换手势前先张开手掌，避免误触',
    svg: frame(`
      ${handOpen(42, 46)}
      ${arrow(62, 46, 78, 46)}
      ${clayPot(96, 78, 0.62)}
      <circle cx="94" cy="56" r="2.5" fill="${ACCENT}"/>
    `),
  },
];

export function comicMarkup() {
  return COMIC_PANELS.map(({ title, desc, svg }, i) => `
    <li class="comic-panel">
      <div class="comic-fig">${svg}</div>
      <div class="comic-text"><span class="comic-num">${i + 1}</span><div><strong>${title}</strong><small>${desc}</small></div></div>
    </li>`).join('');
}
