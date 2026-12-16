// crest.js — a knight's crest drawn from one journey's virtues, as an SVG
// string (no DOM, so Node can test it and the charter can reuse it).
//
// The strongest virtue picks the field colour and the charge in the middle;
// the second strongest, if the journey showed one, picks the band across it
// (heraldry calls it an ordinary). Metal goes on colour, as in real heraldry:
// gold on a coloured field, red on the silver one.

import { VIRTUES } from "./virtues.js";

const GOLD = "#d9b26a";
const RED = "#8e2a20";
const FIELD = {
  courage: { fill: RED, name: "red" },
  wisdom: { fill: "#2c4a7e", name: "blue" },
  loyalty: { fill: "#3a6339", name: "green" },
  kindness: { fill: "#6a3d6e", name: "purple" },
  humility: { fill: "#3b2c20", name: "dark brown" },
  honesty: { fill: "#ece3cc", name: "silver" },
  none: { fill: "#5b4a6b", name: "plum" },
};

// The bands, keyed by the second virtue. Drawn inside the shield's clip.
const ORDINARY = {
  courage: { name: "a diagonal band", svg: c => `<rect x="-40" y="96" width="280" height="34" fill="${c}" transform="rotate(40 100 113)"/>` },
  wisdom: { name: "a band across the top", svg: c => `<rect x="0" y="0" width="200" height="62" fill="${c}"/>` },
  loyalty: { name: "a cross", svg: c => `<rect x="84" y="0" width="32" height="240" fill="${c}"/><rect x="0" y="86" width="200" height="32" fill="${c}"/>` },
  kindness: { name: "a chevron", svg: c => `<path d="M-10 214 L100 118 L210 214" fill="none" stroke="${c}" stroke-width="30"/>` },
  humility: { name: "a border", svg: c => `<path d="${SHIELD}" fill="none" stroke="${c}" stroke-width="26"/>` },
  honesty: { name: "an upright band", svg: c => `<rect x="80" y="0" width="40" height="240" fill="${c}"/>` },
};

const star = (cx, cy, r1, r2) => Array.from({ length: 10 }, (_, i) => {
  const a = -Math.PI / 2 + i * Math.PI / 5;
  const r = i % 2 ? r2 : r1;
  return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
}).join(" ");
const rays = (cx, cy) => Array.from({ length: 12 }, (_, i) => {
  const a = i * Math.PI / 6;
  const p = (r, d) => `${(cx + r * Math.cos(a + d)).toFixed(1)},${(cy + r * Math.sin(a + d)).toFixed(1)}`;
  return `<polygon points="${p(28, -0.14)} ${p(46, 0)} ${p(28, 0.14)}"/>`;
}).join("");

// The charges, keyed by the strongest virtue, centred near (100, 118).
const CHARGE = {
  courage: { name: "a sword", svg: `<path d="M100 58 L109 72 L109 150 L91 150 L91 72 Z"/><rect x="74" y="150" width="52" height="10" rx="2"/><rect x="95.5" y="160" width="9" height="22"/><circle cx="100" cy="188" r="7.5"/>` },
  wisdom: { name: "a star", svg: `<polygon points="${star(100, 120, 46, 19)}"/>` },
  loyalty: { name: "a tower", svg: `<path d="M70 178 V100 H78 V86 H90 V100 H95 V86 H105 V100 H110 V86 H122 V100 H130 V178 Z"/><path d="M92 178 V156 a8 8 0 0 1 16 0 V178 Z" fill="rgba(0,0,0,.45)" stroke="none"/><rect x="95" y="116" width="10" height="16" rx="5" fill="rgba(0,0,0,.45)" stroke="none"/>` },
  kindness: { name: "a heart", svg: `<path d="M100 178 C52 146 54 86 84 86 C95 86 100 96 100 104 C100 96 105 86 116 86 C146 86 148 146 100 178 Z"/>` },
  humility: { name: "a crescent moon", svg: `<path d="M62.6 98.9 A42 42 0 1 0 137.4 98.9 A38 38 0 0 1 62.6 98.9 Z"/>` },
  honesty: { name: "a sun", svg: `<g>${rays(100, 118)}</g><circle cx="100" cy="118" r="24"/>` },
  none: { name: "a tower", svg: "" },
};
CHARGE.none.svg = CHARGE.loyalty.svg;

const SHIELD = "M10 10 H190 V110 C190 172 142 214 100 232 C58 214 10 172 10 110 Z";

// tallied: the output of virtues.tally(path). id: unique within the page,
// for the clip path. Returns the svg plus words for it: the knight's epithet,
// the motto and a plain description for screen readers.
export function crest(tallied, { id = "crest" } = {}) {
  const shown = tallied.filter(v => v.count > 0);
  const top = shown[0]?.id ?? "none";
  const second = shown[1]?.id ?? null;
  const field = FIELD[top];
  const metal = top === "honesty" ? RED : GOLD;
  const ord = second ? ORDINARY[second] : null;
  const charge = CHARGE[top];
  const svg = `<svg class="crest-svg" viewBox="0 0 200 240" role="img" aria-labelledby="${id}-t">
  <title id="${id}-t">${describe()}</title>
  <defs><clipPath id="${id}-clip"><path d="${SHIELD}"/></clipPath></defs>
  <g clip-path="url(#${id}-clip)">
    <rect width="200" height="240" fill="${field.fill}"/>
    ${ord ? ord.svg(metal) : ""}
  </g>
  <g fill="${metal}" stroke="#1c140e" stroke-width="2.5" stroke-linejoin="round">${charge.svg}</g>
  <path d="${SHIELD}" fill="none" stroke="#1c140e" stroke-width="5"/>
  <path d="${SHIELD}" fill="none" stroke="${GOLD}" stroke-width="2" transform="translate(100 121) scale(.955) translate(-100 -121)"/>
</svg>`;
  function describe() {
    const metalName = metal === GOLD ? "gold" : "red";
    return `A ${field.name} shield${ord ? ` with ${ord.name} in ${metalName}` : ""}, bearing ${charge.name} in ${metalName}.`;
  }
  return {
    svg,
    top,
    second,
    epithet: top === "none" ? "the Squire" : VIRTUES[top].epithet,
    motto: top === "none" ? "Every road begins somewhere" : VIRTUES[top].motto,
    alt: describe(),
  };
}
