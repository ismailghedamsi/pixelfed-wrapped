/* Pixelfed Wrapped PWA: standalone port of the Pixelfed Wrapped Space.
   Same deck, same slides, same sharing model. Data is the embedded
   snapshot in data.js (no backend, no API keys). */
"use strict";

const DATA = window.WRAPPED_DATA;
const ACCOUNTS = {
  ismailghedamsi: { key: "albums", label: "Album Artwork", handle: "@ismailghedamsi", profileUrl: "https://pixelfed.social/ismailghedamsi" },
  animalsheaven: { key: "animals", label: "Rare Animals", handle: "@animalsheaven", profileUrl: "https://pixelfed.social/animalsheaven" },
};

const state = {
  username: "ismailghedamsi",
  period: null, // year string or "all"
  playing: false,
  slideIndex: 0,
  direction: 1,
  selected: new Set(),
  busy: null,
  shareNote: "",
  installPrompt: null,
};

const $app = document.getElementById("app");
const fmt = (n) => n.toLocaleString("en-CA");
const fmtDate = (iso) => new Date(iso + (iso.length === 10 ? "T12:00:00" : "")).toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric" });
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function seeded(seed, i) { const x = Math.sin(seed * 997.13 + i * 131.71) * 43758.5453; return x - Math.floor(x); }

/* ------------------------------ icons (SVG) ------------------------------ */
function svgIcon(paths, size) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}
const P = {
  sparkles: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  disc: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/>',
  camera: '<path d="M4 8h2.5l2-2.5h7L17.5 8H20a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>',
  aperture: '<circle cx="12" cy="12" r="9"/><path d="M12 3v5M20 8l-4.5 2.5M19.5 16.5L15 14M12 21v-5M4 16l4.5-2.5M4.5 7.5L9 10"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  heart: '<path d="M12 20.5C7 16.5 3.5 13.3 3.5 9.6 3.5 7 5.4 5 7.9 5c1.6 0 3.2.9 4.1 2.3C12.9 5.9 14.5 5 16.1 5c2.5 0 4.4 2 4.4 4.6 0 3.7-3.5 6.9-8.5 10.9z"/>',
  message: '<path d="M21 12a8 8 0 0 1-8 8c-1.3 0-2.6-.3-3.7-.8L4 20l.9-4.1A8 8 0 1 1 21 12z"/>',
  flame: '<path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-2.5 1.4-4.4 2.7-6.1.4 1 1.1 1.8 2 2.2C10 8.6 11 5.6 13.5 3.5c-.2 2.3.6 3.9 1.7 5.4 1 1.3 1.8 2.8 1.8 4.9 0 3.6-2.6 7.2-5 7.2z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.5 4.5l1.5 1.5M18 18l1.5 1.5M19.5 4.5L18 6M6 18l-1.5 1.5"/>',
  cassette: '<rect x="3" y="6" width="18" height="13" rx="2"/><circle cx="8.5" cy="12" r="2"/><circle cx="15.5" cy="12" r="2"/><path d="M10.5 12h3M6 19l2.5-4M18 19l-2.5-4"/>',
  hash: '<path d="M9 4L7 20M17 4l-2 16M4 9h17M3 15h17"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-.9 2-1.9 0-1.2-1-1.7-1-2.8 0-1 .8-1.8 2-1.8h2.3A3.7 3.7 0 0 0 21 10.7C20.6 6.4 16.7 3 12 3z"/><circle cx="7.5" cy="10.5" r="1" fill="currentColor"/><circle cx="11" cy="7.5" r="1" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1" fill="currentColor"/>',
  paw: '<circle cx="6" cy="7.5" r="1.8" fill="currentColor" stroke="none"/><circle cx="10" cy="4.8" r="1.8" fill="currentColor" stroke="none"/><circle cx="14.5" cy="4.8" r="1.8" fill="currentColor" stroke="none"/><circle cx="18.5" cy="7.5" r="1.8" fill="currentColor" stroke="none"/><path d="M12.2 10.5c3 .8 5.3 3.6 5.3 6.3 0 1.9-1.4 3-3.2 2.7-1-.2-1.7-.2-2.6 0-1.9.4-3.7-.7-3.7-2.8 0-2.7 1.8-5.2 4.2-5.9z" fill="currentColor" stroke="none"/>',
  leaf: '<path d="M5 20C5 11 11 4.5 20 4c.5 9-6 15-15 16z"/><path d="M5 20C7 15 10 11 15 8"/>',
  feather: '<path d="M20 4c-5 0-11 4.5-12.5 11L4 20l1-3.5C10.5 15 20 10 20 4z"/><path d="M8 15L17 6"/>',
  bird: '<path d="M4 15c4 1 7-.5 8.5-3.5L14 6l2 3.5c1.8-.3 3.2-1.2 4-2.5-.3 2.3-1.2 4-2.6 5.2.3 3.4-2 6.8-6.4 6.8-1.7 0-3-.5-4-1.3L4 19l1.3-3.2C4.6 15.6 4.2 15.3 4 15z"/>',
  waves: '<path d="M2 9c2.5 0 2.5 2.5 5 2.5S9.5 9 12 9s2.5 2.5 5 2.5S19.5 9 22 9M2 15c2.5 0 2.5 2.5 5 2.5S9.5 15 12 15s2.5 2.5 5 2.5S19.5 15 22 15"/>',
  audiolines: '<path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 10v4"/>',
  brush: '<path d="M19 3l2 2L10.5 15.5a3.2 3.2 0 0 1-4.5 0L4.5 14a3.2 3.2 0 0 1 0-4.5z"/><path d="M6 15c-1.5 1.8-2 4-2 6 2 0 4.2-.5 6-2"/>',
  play: '<path d="M7 4.5v15l13-7.5z" fill="currentColor" stroke="none"/>',
  share: '<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.2 10.8l7.6-3.6M8.2 13.2l7.6 3.6"/>',
  download: '<path d="M12 3v11M7 10l5 5 5-5M4 21h16"/>',
  video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10.5l5-3v9l-5-3"/>',
  check: '<path d="M4 12.5l5 5L20 6.5"/>',
  chevL: '<path d="M14.5 5.5L8 12l6.5 6.5"/>',
  chevR: '<path d="M9.5 5.5L16 12l-6.5 6.5"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  shapes: '<circle cx="8" cy="8" r="4"/><rect x="13" y="13" width="8" height="8" rx="1"/><path d="M16 4l4 7H12z"/>',
  focus: '<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16"/><circle cx="12" cy="12" r="3"/>',
  users: '<circle cx="9" cy="8.5" r="3.5"/><path d="M3.5 20c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5M16 5.5a3.5 3.5 0 0 1 0 6.5M17.5 15.3c1.7.7 2.7 2.3 3 4.7"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="16" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  repeat: '<path d="M17 3l3.5 3.5L17 10M20.5 6.5H9a4.5 4.5 0 0 0-4.5 4.5M7 21l-3.5-3.5L7 14M3.5 17.5H15a4.5 4.5 0 0 0 4.5-4.5"/>',
};
function icon(name, size) { return `<span class="icon">${svgIcon(P[name] || P.sparkles, size || 24)}</span>`; }

/* ------------------------------- slide model ------------------------------ */
function accountData() { return DATA.accounts[state.username]; }
function meta() { return ACCOUNTS[state.username]; }
function periodLabel() { return state.period === "all" ? "All time" : state.period; }
function stats() { return accountData().periods[state.period]; }

function buildSlides() {
  const s = stats();
  const a = accountData();
  const period = periodLabel();
  const slides = [
    { id: "intro", kicker: "Pixelfed Wrapped", headline: period, label: `${a.display} on Pixelfed`,
      sub: `On Pixelfed since ${fmtDate(a.account_created)} · ${fmt(a.followers)} followers` },
    { id: "posts", kicker: "You showed up", value: s.posts, label: "posts published",
      sub: s.best_month ? `Biggest month: ${s.best_month.label} with ${fmt(s.best_month.count)} posts` : undefined },
    { id: "likes", kicker: "The love", value: s.likes, label: "likes received",
      sub: `That is ${s.avg_likes.toFixed(1)} likes per post on average` },
    { id: "talk", kicker: "The conversation", value: s.comments + s.shares, label: "replies and shares",
      sub: `${fmt(s.comments)} replies · ${fmt(s.shares)} shares` },
    { id: "streak", kicker: "Consistency", value: s.streak.days, valueSuffix: s.streak.days === 1 ? " day" : " days",
      label: "longest daily posting streak",
      sub: s.busiest_weekday ? `Most active weekday: ${s.busiest_weekday}` : undefined },
  ];
  if (s.months && s.months.length > 1) {
    slides.push({ id: "rhythm", kicker: "The rhythm", headline: "Month by month", label: "posts per month", monthly: s.months });
  }
  if (s.top_post) {
    const t = s.top_post;
    slides.push({ id: "top-post", kicker: "Most loved post", label: t.title,
      sub: `${fmt(t.likes)} likes · ${fmt(t.comments)} replies · ${fmt(t.shares)} shares · ${fmtDate(t.date)}`, post: t });
  }
  if (s.top_tags && s.top_tags.length > 0) {
    slides.push({ id: "tags", kicker: "Your tags", headline: "Top hashtags", label: "the tags that carried the year", tags: s.top_tags });
  }
  slides.push({ id: "finale", kicker: "That is a wrap", headline: period,
    label: `${fmt(s.posts)} posts · ${fmt(s.likes)} likes` });
  return slides;
}

/* --------------------------- animated background -------------------------- */
function animatedBackground(accent, seed, slideId) {
  const flip = seed % 2 === 1;
  let dots = "";
  for (let i = 0; i < 14; i++) {
    const sz = 3 + seeded(seed + 7, i) * 5;
    dots += `<span class="wrapped-twinkle" style="width:${sz}px;height:${sz}px;left:${seeded(seed + 11, i) * 96}%;top:${seeded(seed + 23, i) * 92}%;background:${accent};animation-duration:${2.2 + seeded(seed + 31, i) * 2.6}s;animation-delay:${seeded(seed + 41, i) * 2.4}s"></span>`;
  }
  let confetti = "";
  if (slideId === "finale") {
    for (let i = 0; i < 26; i++) {
      const round = seeded(seed + 53, i) > 0.5;
      const w = 7 + seeded(seed + 59, i) * 6;
      const h = round ? w : 12 + seeded(seed + 61, i) * 8;
      confetti += `<span class="wrapped-confetti" style="width:${w}px;height:${h}px;left:${seeded(seed + 67, i) * 97}%;top:-4%;border-radius:${round ? "50%" : "2px"};background:${i % 3 === 0 ? "var(--text)" : i % 3 === 1 ? accent : "var(--dim)"};opacity:.9;animation-duration:${3.4 + seeded(seed + 71, i) * 2.4}s;animation-delay:${seeded(seed + 73, i) * 3.2}s"></span>`;
    }
  }
  return `<div class="bg-layer" aria-hidden="true">
    <div class="bg-blob wrapped-blob-a" style="width:70vmin;height:70vmin;left:${flip ? "45%" : "-15%"};top:-18%;background:${accent};opacity:.32;filter:blur(70px)"></div>
    <div class="bg-blob wrapped-blob-b" style="width:60vmin;height:60vmin;right:${flip ? "40%" : "-12%"};bottom:-16%;background:${accent};opacity:.22;filter:blur(80px)"></div>
    <div class="wrapped-blob-c" style="position:absolute;width:34vmin;height:34vmin;left:${flip ? "8%" : "58%"};top:46%;background:${accent};opacity:.14;filter:blur(46px);border-radius:38% 62% 55% 45% / 48% 40% 60% 52%"></div>
    <div class="wrapped-spin-slow" style="position:absolute;width:88vmin;height:88vmin;left:${flip ? "38%" : "-24%"};top:${flip ? "30%" : "-26%"};border:2px dashed ${accent};border-radius:50%;opacity:.28"></div>
    ${[0, 1].map((i) => `<div class="wrapped-ring-pulse" style="position:absolute;width:52vmin;height:52vmin;left:50%;top:50%;margin-left:-26vmin;margin-top:-26vmin;border:2px solid ${accent};border-radius:50%;animation-delay:${i * 1.8}s"></div>`).join("")}
    ${dots}${confetti}
    <div class="bg-vignette"></div>
  </div>`;
}

/* ------------------------------ floating icons ---------------------------- */
/* Motif separation: the albums (music) sets use only art, music and
   photography motifs; paw prints and nature motifs appear only in the
   animals sets. */
const FLOAT_ALBUMS = {
  intro: ["sparkles", "aperture", "disc", "music"],
  posts: ["disc", "camera", "music"],
  likes: ["heart", "audiolines", "waves"],
  talk: ["message", "music", "audiolines"],
  streak: ["flame", "brush", "sun"],
  rhythm: ["cassette", "music", "disc"],
  "top-post": ["camera", "focus", "disc"],
  tags: ["disc", "palette", "hash"],
  finale: ["sparkles", "disc", "camera", "aperture"],
};
const FLOAT_ANIMALS = {
  intro: ["sparkles", "aperture", "leaf", "disc"],
  posts: ["disc", "paw", "camera"],
  likes: ["heart", "audiolines", "waves"],
  talk: ["message", "feather", "music"],
  streak: ["flame", "brush", "sun"],
  rhythm: ["cassette", "music", "bird"],
  "top-post": ["camera", "focus", "disc"],
  tags: ["disc", "palette", "hash"],
  finale: ["sparkles", "disc", "paw", "leaf"],
};
function floatingIcons(slideId, accent, seed, kind) {
  const set = (kind === "animals" ? FLOAT_ANIMALS : FLOAT_ALBUMS)[slideId] || ["sparkles"];
  let out = "";
  for (let i = 0; i < 9; i++) {
    const name = set[i % set.length];
    const size = 16 + Math.round(seeded(seed + 101, i) * 18);
    out += `<span class="float-icon wrapped-float" style="left:${5 + seeded(seed + 83, i) * 88}%;color:${accent};animation-duration:${5 + seeded(seed + 89, i) * 3.5}s;animation-delay:${seeded(seed + 97, i) * 5}s">${svgIcon(P[name], size)}</span>`;
  }
  return `<div class="scene-layer" aria-hidden="true">${out}</div>`;
}

/* -------------------------------- slide scenes ---------------------------- */
/* Themed scene layer per slide. Paw prints, leaves, feathers and birds run
   only in the animals deck; the music deck keeps art, music and photography
   motifs only (vinyl, equalizer, brush strokes, camera, piano keys,
   cassette reels, record labels). */
function slideScene(slideId, accent, seed, kind) {
  const isAnimals = kind === "animals";
  const ic = (name, size, style, cls) => `<span class="${cls || ""}" style="color:${accent};${style || ""}">${svgIcon(P[name], size)}</span>`;
  switch (slideId) {
    case "intro":
      return `<span class="wrapped-breathe" style="left:50%;top:50%;margin-left:-23vmin;margin-top:-23vmin;opacity:.16;color:${accent}">${svgIcon(P.aperture, Math.round(window.innerHeight * 0.46))}</span>`
        + `<span class="wrapped-spin" style="position:absolute;right:8%;top:7%;opacity:.4;color:${accent}">${svgIcon(P.disc, 54)}</span>`
        + (isAnimals ? `<span class="wrapped-drift-down" style="left:10%;color:${accent};animation-duration:9s">${svgIcon(P.leaf, 26)}</span>` : "");
    case "posts": {
      let paws = "";
      if (isAnimals) {
        for (let i = 0; i < 6; i++) {
          paws += `<span class="wrapped-paw" style="left:${4 + i * 15.5}%;bottom:${3 + (i % 2) * 4.5}%;color:${accent};animation-duration:5.4s;animation-delay:${i * 0.55}s;--paw-rot:${i % 2 === 0 ? "-18deg" : "22deg"}">${svgIcon(P.paw, 30)}</span>`;
        }
      }
      return `<div style="position:absolute;right:5%;top:6%;width:140px;height:140px">
          <div class="wrapped-vinyl-out" style="position:absolute;left:5px;top:5px;width:130px;height:130px">
            <div class="wrapped-spin" style="position:relative;width:100%;height:100%;border-radius:50%;box-shadow:0 20px 40px rgba(0,0,0,.45);background:repeating-radial-gradient(circle,#17141d 0px,#17141d 2px,#262130 2px,#262130 4px)">
              <span style="position:absolute;left:50%;top:50%;width:42px;height:42px;transform:translate(-50%,-50%);border-radius:50%;background:${accent}"></span>
              <span style="position:absolute;left:50%;top:50%;width:8px;height:8px;transform:translate(-50%,-50%);border-radius:50%;background:var(--bg)"></span>
            </div>
          </div>
          <div style="position:absolute;inset:0;border-radius:8px;border:1px solid var(--border);box-shadow:0 20px 40px rgba(0,0,0,.4);background:linear-gradient(140deg,${accent} 0%,var(--surface-2) 78%)"></div>
          <div class="wrapped-tonearm" style="right:-8px;top:-8px;z-index:10;transform-origin:50% 10px">
            <div style="margin:0 auto;width:20px;height:20px;border-radius:50%;border:2px solid ${accent};background:var(--surface)"></div>
            <div style="margin:-4px auto 0;width:5px;height:84px;border-radius:999px;background:${accent}"></div>
            <div style="margin:0 auto;width:10px;height:16px;border-radius:2px;background:var(--text);transform:rotate(18deg)"></div>
          </div>
        </div>` + paws;
    }
    case "likes": {
      let eq = "";
      for (let i = 0; i < 12; i++) {
        eq += `<span class="wrapped-eq" style="display:block;width:10px;border-radius:4px 4px 0 0;height:${30 + seeded(seed + 211, i) * 62}px;background:${accent};animation-duration:${0.55 + seeded(seed + 223, i) * 0.55}s;animation-delay:${i * 0.07}s"></span>`;
      }
      return [0, 1].map((i) => `<div class="wrapped-ripple" style="width:34vmin;height:34vmin;left:50%;top:46%;margin-left:-17vmin;margin-top:-17vmin;border:2px solid ${accent};animation-delay:${i * 1.4}s"></div>`).join("")
        + `<div style="position:absolute;bottom:6%;left:50%;transform:translateX(-50%);display:flex;align-items:flex-end;gap:6px;opacity:.5">${eq}</div>`;
    }
    case "talk": {
      let wave = "";
      for (let i = 0; i < 22; i++) {
        wave += `<span class="wrapped-eq" style="display:block;width:6px;border-radius:999px;height:${14 + Math.abs(Math.sin(i * 0.85)) * 52 + seeded(seed + 227, i) * 14}px;background:${accent};animation-duration:${0.5 + seeded(seed + 229, i) * 0.6}s;animation-delay:${i * 0.05}s"></span>`;
      }
      return `<div style="position:absolute;left:50%;top:13%;transform:translateX(-50%);display:flex;align-items:center;gap:4px;opacity:.5">${wave}</div>`
        + (isAnimals ? [0, 1].map((i) => `<span class="wrapped-drift-down" style="left:${i === 0 ? "7%" : "86%"};color:${accent};animation-duration:${8.5 + i * 1.7}s;animation-delay:${i * 2.6}s">${svgIcon(P.feather, 26)}</span>`).join("") : "");
    }
    case "streak":
      return `<div class="wrapped-brush" style="left:-15%;top:30%;height:74px;width:130%;opacity:.45;filter:blur(3px);background:linear-gradient(90deg,transparent,${accent},transparent)"></div>`
        + `<div class="wrapped-brush" style="left:-15%;top:43%;height:46px;width:130%;opacity:.25;filter:blur(3px);background:linear-gradient(90deg,transparent,var(--text),transparent);animation-delay:1.5s"></div>`
        + `<div class="wrapped-sun-arc" style="bottom:9%;left:50%;height:230px;width:40px;margin-left:-20px;transform-origin:50% 100%"><span style="position:absolute;left:50%;top:0;transform:translateX(-50%);color:${accent}">${svgIcon(P.sun, 38)}</span></div>`
        + (isAnimals ? `<div class="wrapped-fly" style="top:9%;opacity:.7;color:${accent}"><div class="wrapped-bob"><span style="display:block;transform:scaleX(-1)">${svgIcon(P.bird, 30)}</span></div></div>` : "");
    case "rhythm": {
      let keys = "", black = "";
      for (let i = 0; i < 14; i++) keys += `<span style="display:block;height:44px;flex:1;border-radius:0 0 3px 3px;border-right:1px solid rgba(0,0,0,.4);background:rgba(255,255,255,.8)"></span>`;
      for (let i = 0; i < 14; i++) if ([0, 1, 3, 4, 5].includes(i % 7)) black += `<span style="position:absolute;top:0;height:24px;border-radius:0 0 3px 3px;background:#17141d;left:${((i + 0.7) * 100) / 14}%;width:3.6%"></span>`;
      return `<div class="wrapped-daynight" style="opacity:.16;background:linear-gradient(120deg,#f7b267 0%,#7ec8e3 30%,#35507a 58%,#121016 82%,#f7b267 100%)"></div>`
        + `<div style="position:absolute;left:50%;top:4%;transform:translateX(-50%);display:flex;align-items:center;gap:8px;opacity:.6;color:${accent}"><span class="wrapped-spin" style="display:block">${svgIcon(P.disc, 42)}</span><span style="display:block;width:56px;border-top:2px dashed ${accent}"></span><span class="wrapped-spin-rev" style="display:block">${svgIcon(P.disc, 42)}</span></div>`
        + `<div style="position:absolute;left:0;right:0;bottom:0;opacity:.7"><div style="position:relative;display:flex">${keys}</div>${black}</div>`;
    }
    case "top-post":
      return `<div class="wrapped-flash"></div>`
        + `<span class="wrapped-spin-slow" style="position:absolute;left:50%;top:30%;margin-left:-25vmin;margin-top:-25vmin;opacity:.14;color:${accent}">${svgIcon(P.aperture, Math.round(window.innerHeight * 0.5))}</span>`
        + `<div style="position:absolute;inset:20px;opacity:.08" aria-hidden="true"><span style="position:absolute;top:0;bottom:0;left:33.3%;width:1px;background:#fff"></span><span style="position:absolute;top:0;bottom:0;left:66.6%;width:1px;background:#fff"></span><span style="position:absolute;left:0;right:0;top:33.3%;height:1px;background:#fff"></span><span style="position:absolute;left:0;right:0;top:66.6%;height:1px;background:#fff"></span></div>`;
    case "tags":
      return `<span class="wrapped-spin-slow" style="position:absolute;right:-32px;top:5%;opacity:.15;color:${accent}">${svgIcon(P.disc, 190)}</span>`
        + `<span class="wrapped-spin-rev" style="position:absolute;left:-24px;bottom:8%;opacity:.12;color:${accent}">${svgIcon(P.disc, 120)}</span>`
        + `<span class="wrapped-drift-down" style="left:14%;color:${accent};animation-duration:10s;animation-delay:1.2s">${svgIcon(P.palette, 24)}</span>`;
    case "finale":
      return `<span class="wrapped-spin" style="position:absolute;bottom:-96px;left:50%;margin-left:-95px;opacity:.45;color:${accent}">${svgIcon(P.disc, 190)}</span>`
        + (isAnimals ? `<span class="wrapped-drift-down" style="left:78%;color:${accent};animation-duration:9.5s;animation-delay:.8s">${svgIcon(P.leaf, 26)}</span>` : "");
    default:
      return "";
  }
}

/* ------------------------------- count-up --------------------------------- */
function countUp(el, target, suffix) {
  if (!el) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { el.textContent = fmt(target) + (suffix || ""); return; }
  const start = performance.now(), duration = 1100;
  const tick = () => {
    const t = Math.min(1, Math.max(0, (performance.now() - start) / duration));
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = fmt(Math.round(target * eased)) + (suffix || "");
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/* ------------------------------ slide content ----------------------------- */
function slideContent(slide, index, direction) {
  const accent = accountData().accent;
  const kind = accountData().kind;
  let mid = "";
  if (slide.post && slide.post.media_url) {
    mid += `<div class="slide-photo wrapped-pop-in" style="animation-delay:80ms">
      <div class="frame"><img class="wrapped-kenburns" src="${esc(slide.post.media_url)}" alt="" crossorigin="anonymous"></div>
      <div class="focus-frame wrapped-focus" style="color:${accent}"><span class="tl" style="border-color:${accent}"></span><span class="tr" style="border-color:${accent}"></span><span class="bl" style="border-color:${accent}"></span><span class="br" style="border-color:${accent}"></span></div>
    </div>`;
  }
  if (slide.value !== undefined) {
    mid += `<p class="slide-big wrapped-pop-in" style="animation-delay:110ms" data-countup="${slide.value}" data-suffix="${esc(slide.valueSuffix || "")}">0</p>`;
  } else if (slide.headline) {
    mid += `<p class="slide-headline wrapped-pop-in" style="animation-delay:110ms">${esc(slide.headline)}</p>`;
  }
  if (slide.monthly) {
    const max = Math.max(1, ...slide.monthly.map((m) => m.count));
    const wide = slide.monthly.length > 12;
    mid += `<div class="months${wide ? " wide" : ""}" aria-hidden="true">${slide.monthly.map((m, i) => `
      <div class="mcol"><span class="mcount">${m.count > 0 ? m.count : ""}</span>
      <div class="mbar wrapped-bar" style="height:${Math.max(4, (m.count / max) * 120)}px;background:${accent};opacity:${0.45 + 0.55 * (m.count / max)};animation-delay:${i * 85}ms"></div>
      <span class="mlab">${esc(m.label)}</span></div>`).join("")}</div>`;
  }
  let label = "";
  if (slide.label) label = `<p class="slide-label wrapped-pop-in" style="animation-delay:230ms">${esc(slide.label)}</p>`;
  let tags = "";
  if (slide.tags) {
    tags = `<div class="tags">${slide.tags.slice(0, 8).map((t, i) => `<span class="tag-chip wrapped-peel" style="animation-delay:${200 + i * 110}ms"><span style="color:${accent}">#${esc(t[0])}</span> <span class="cnt">${fmt(t[1])}</span></span>`).join("")}</div>`;
  }
  let sub = "";
  if (slide.sub) sub = `<p class="slide-sub wrapped-pop-in" style="animation-delay:350ms">${esc(slide.sub)}</p>`;
  let postLink = "";
  if (slide.post) postLink = `<a class="post-link" href="${esc(slide.post.url)}" target="_blank" rel="noreferrer">Open the post on Pixelfed ↗</a>`;
  return `<div class="slide-content ${direction >= 0 ? "wrapped-enter-right" : "wrapped-enter-left"}" data-slide="${index}">
    <div class="scene-layer" aria-hidden="true">${slideScene(slide.id, accent, index, kind)}</div>
    ${floatingIcons(slide.id, accent, index, kind)}
    <p class="slide-kicker wrapped-pop-in" style="color:${accent}">${esc(slide.kicker)}</p>
    ${mid}${label}${tags}${sub}${postLink}
  </div>`;
}

/* ------------------------------- start screen ----------------------------- */
function renderStart() {
  const a = accountData();
  const m = meta();
  const s = stats();
  const accent = a.accent;
  const years = [...a.years].sort().reverse();
  const slides = buildSlides();
  const tiles = [
    ["message", "Replies received", fmt(s.comments)],
    ["repeat", "Shares", fmt(s.shares)],
    ["heart", "Average likes per post", s.avg_likes.toFixed(1)],
    ["flame", "Longest daily streak", `${fmt(s.streak.days)} days`],
    ["calendar", "Biggest month", s.best_month ? s.best_month.label : "None", s.best_month ? `${fmt(s.best_month.count)} posts` : undefined],
    ["users", "Most active weekday", s.busiest_weekday || "None"],
  ];
  $app.innerHTML = `<div class="start-main">
    <div class="account-tabs" role="tablist" aria-label="Pixelfed account">
      ${Object.keys(ACCOUNTS).map((u) => {
        const mm = ACCOUNTS[u]; const aa = DATA.accounts[u]; const active = u === state.username;
        return `<button class="account-tab" role="tab" aria-selected="${active}" type="button" data-account="${u}"
          style="${active ? `background:${aa.accent};color:var(--on-accent)` : ""}">
          <span class="tab-label">${esc(mm.label)}</span>
          <span class="tab-handle" style="color:${active ? "var(--on-accent)" : "var(--dim)"};${active ? "opacity:.75" : ""}">${esc(mm.handle)}</span>
        </button>`;
      }).join("")}
    </div>
    <div class="year-row" role="tablist" aria-label="Year">
      ${[...years, "all"].map((y) => `<button class="year-chip ${y === state.period ? "active" : ""}" role="tab" aria-selected="${y === state.period}" type="button" data-year="${y}">${y === "all" ? "All time" : y}</button>`).join("")}
      <span class="year-note">Snapshot · ${esc(DATA.generated_from)}</span>
    </div>
    <section class="play-panel">
      ${animatedBackground(accent, state.period === "all" ? 0 : parseInt(state.period, 10), undefined)}
      <div class="play-inner">
        <p class="play-kicker" style="color:${accent}">${esc(periodLabel())} on Pixelfed</p>
        <p class="play-headline">${fmt(s.posts)} posts. ${fmt(s.likes)} likes. One story.</p>
        <p class="play-sub">Move through it slide by slide, clicking left and right, over an animated background. At the end, pick slides from thumbnails to share together as one image set, or share the whole animated deck as a video. Facebook and every similar target receive the files themselves, the selected images or the video, not a link.</p>
        <button class="play-btn" type="button" id="playBtn" style="background:${accent};color:var(--on-accent)">${icon("play", 19)} View my Wrapped</button>
        <p class="play-meta">${slides.length} slides · ${esc(m.handle)}</p>
      </div>
    </section>
    <section class="tiles">
      ${tiles.map((t) => `<div class="tile"><p class="tile-label" style="margin:0">${icon(t[0], 16)} ${esc(t[1])}</p><p class="tile-value">${esc(t[2])}</p>${t[3] ? `<p class="tile-sub" style="margin:0">${esc(t[3])}</p>` : ""}</div>`).join("")}
    </section>
    <div class="start-footer">
      <button class="install-btn ${state.installPrompt ? "show" : ""}" type="button" id="installBtn">Install app</button>
      <a href="${esc(m.profileUrl)}" target="_blank" rel="noreferrer">View on Pixelfed ↗</a>
      <span>Works offline after the first load.</span>
    </div>
  </div>`;
  $app.querySelectorAll("[data-account]").forEach((b) => b.addEventListener("click", () => {
    state.username = b.getAttribute("data-account");
    const yrs = [...accountData().years].sort().reverse();
    state.period = yrs[0];
    state.slideIndex = 0;
    renderStart();
  }));
  $app.querySelectorAll("[data-year]").forEach((b) => b.addEventListener("click", () => {
    state.period = b.getAttribute("data-year");
    state.slideIndex = 0;
    renderStart();
  }));
  document.getElementById("playBtn").addEventListener("click", () => {
    state.slideIndex = 0; state.direction = 1; state.shareNote = "";
    state.selected = new Set(buildSlides().map((_, i) => i));
    state.playing = true;
    renderDeck();
  });
  const ib = document.getElementById("installBtn");
  if (ib) ib.addEventListener("click", async () => {
    if (!state.installPrompt) return;
    state.installPrompt.prompt();
    await state.installPrompt.userChoice;
    state.installPrompt = null;
    ib.classList.remove("show");
  });
}

/* ---------------------------------- deck ---------------------------------- */
let slidesCache = [];
function renderDeck() {
  slidesCache = buildSlides();
  const a = accountData();
  const m = meta();
  const accent = a.accent;
  const i = Math.min(state.slideIndex, slidesCache.length - 1);
  state.slideIndex = i;
  const slide = slidesCache[i];
  const isFinale = slide.id === "finale";
  $app.innerHTML = `<div class="deck-root">
    <div class="deck-head">
      <div class="segments" aria-hidden="true">
        ${slidesCache.map((s, j) => `<span style="background:${j <= i ? accent : "var(--surface-2)"};opacity:${j <= i ? 1 : 0.85}"></span>`).join("")}
      </div>
      <div class="deck-meta"><p>${esc(m.handle)} · ${esc(periodLabel())}</p></div>
    </div>
    <div class="deck-fill">
      <div class="deck-stage" id="deckStage">
        ${animatedBackground(accent, i, slide.id)}
        <button class="tapzone left" type="button" aria-label="Previous slide" id="tapPrev"></button>
        <button class="tapzone right" type="button" aria-label="Next slide" id="tapNext"></button>
        <div class="slide-wrap">${slideContent(slide, i, state.direction)}</div>
      </div>
    </div>
    <div class="deck-controls">
      ${isFinale ? finalePanel() : ""}
      <div class="nav-row">
        <button class="nav-btn" type="button" aria-label="Go to previous slide" id="navPrev" ${i === 0 ? "disabled" : ""}>${icon("chevL", 22)}</button>
        <span class="nav-pos">Slide ${i + 1} of ${slidesCache.length}</span>
        <button class="nav-btn" type="button" aria-label="Go to next slide" id="navNext" ${i >= slidesCache.length - 1 ? "disabled" : ""}>${icon("chevR", 22)}</button>
      </div>
      ${state.shareNote ? `<p class="share-note" role="status">${esc(state.shareNote)}</p>` : ""}
      <p class="deck-hint">Click left or right to move between slides</p>
    </div>
  </div>`;
  const big = $app.querySelector("[data-countup]");
  if (big) countUp(big, parseInt(big.getAttribute("data-countup"), 10), big.getAttribute("data-suffix") || "");
  document.getElementById("tapPrev").addEventListener("click", () => goTo(i - 1));
  document.getElementById("tapNext").addEventListener("click", () => goTo(i + 1));
  document.getElementById("navPrev").addEventListener("click", () => goTo(i - 1));
  document.getElementById("navNext").addEventListener("click", () => goTo(i + 1));
  if (isFinale) wireFinale();
}
function goTo(n) {
  const next = Math.max(0, Math.min(slidesCache.length - 1, n));
  if (next === state.slideIndex && state.playing) { renderDeck(); return; }
  state.direction = next >= state.slideIndex ? 1 : -1;
  state.slideIndex = next;
  state.shareNote = "";
  renderDeck();
}
document.addEventListener("keydown", (e) => {
  if (!state.playing) return;
  if (e.key === "ArrowRight") goTo(state.slideIndex + 1);
  if (e.key === "ArrowLeft") goTo(state.slideIndex - 1);
});

/* ------------------------------ finale panel ------------------------------ */
function finalePanel() {
  const accent = accountData().accent;
  const thumbs = slidesCache.map((s, j) => {
    const selected = state.selected.has(j);
    const mini = s.value !== undefined ? fmt(s.value) : s.headline ? s.headline : s.post ? "Top post" : s.tags ? "Top tags" : s.kicker;
    return `<button class="thumb" type="button" aria-pressed="${selected}" aria-label="${selected ? "Remove" : "Add"} slide ${j + 1}, ${esc(s.kicker)}, from the share set" data-thumb="${j}"
      style="border-color:${selected ? accent : "var(--border)"};opacity:${selected ? 1 : 0.45}">
      <span class="t-kicker" style="color:${accent}">${esc(s.kicker)}</span>
      <span class="t-mini">${esc(mini)}</span>
      <span class="t-pos">${j + 1} / ${slidesCache.length}</span>
      ${selected ? `<span class="t-check" style="background:${accent};color:var(--on-accent)">✓</span>` : ""}
    </button>`;
  }).join("");
  const n = state.selected.size;
  return `<div class="finale-panel">
    <h3>Share your Wrapped</h3>
    <p class="fin-sub">Tap thumbnails to pick the slides. Share sends the picked slides together as image files, in deck order, to the app you choose: Facebook or any similar target gets the images themselves, never a link. Save does the same job as files on this device, to attach from the app's own Photo/Video picker. The video goes out the same way, as the video file itself.</p>
    <div class="thumb-grid" role="group" aria-label="Slides to share together">${thumbs}</div>
    <div class="fin-btn-row">
      <button class="fin-btn" type="button" id="shareBtn" ${state.busy || n === 0 ? "disabled" : ""} style="background:${accent};color:var(--on-accent)">${icon("share", 16)} ${state.busy === "share" ? "Preparing images…" : `Share ${n} slide${n === 1 ? "" : "s"} together`}</button>
      <button class="fin-btn secondary" type="button" id="saveBtn" ${state.busy || n === 0 ? "disabled" : ""}>${icon("download", 16)} ${state.busy === "save" ? "Saving…" : "Save images"}</button>
    </div>
    <div class="fin-btn-row">
      <button class="fin-btn secondary" type="button" id="videoBtn" ${state.busy ? "disabled" : ""}>${icon("video", 16)} ${state.busy === "video" ? "Recording…" : "Share animated video"}</button>
    </div>
  </div>`;
}
function wireFinale() {
  $app.querySelectorAll("[data-thumb]").forEach((b) => b.addEventListener("click", () => {
    const j = parseInt(b.getAttribute("data-thumb"), 10);
    if (state.selected.has(j)) state.selected.delete(j); else state.selected.add(j);
    renderDeck();
  }));
  document.getElementById("shareBtn").addEventListener("click", shareSelectedImages);
  document.getElementById("saveBtn").addEventListener("click", saveSelectedImages);
  document.getElementById("videoBtn").addEventListener("click", shareAnimatedVideo);
}

/* ------------------------- slide rendering for share ---------------------- */
function wrapText(g, text, maxWidth) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = []; let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (g.measureText(next).width > maxWidth && line) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}
async function loadShareImage(url) {
  try {
    const resp = await fetch(url, { mode: "cors" });
    if (!resp.ok) return null;
    const blob = await resp.blob();
    const objUrl = URL.createObjectURL(blob);
    const img = new Image();
    await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; img.src = objUrl; });
    return img;
  } catch { return null; }
}
/** Draws one slide onto a fresh 1080x1350 canvas (the share image format). */
async function renderSlideCanvas(slide) {
  const W = 1080, H = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext("2d");
  if (!g) return null;
  const accentHex = accountData().accent;
  g.fillStyle = "#121016"; g.fillRect(0, 0, W, H);
  const glow = (x, y, r, alpha) => {
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, accentHex); grad.addColorStop(1, "rgba(18,16,22,0)");
    g.save(); g.globalAlpha = alpha; g.fillStyle = grad; g.fillRect(0, 0, W, H); g.restore();
  };
  glow(140, 180, 620, 0.55); glow(980, 1180, 700, 0.4);
  const pad = 90;
  g.fillStyle = accentHex;
  g.font = "700 40px Archivo, system-ui, sans-serif";
  g.fillText(slide.kicker.toUpperCase(), pad, 190);
  let y = 430;
  if (slide.post && slide.post.media_url) {
    const img = await loadShareImage(slide.post.media_url);
    if (img) {
      const size = 560, x = (W - size) / 2;
      g.save(); g.beginPath(); g.roundRect(x, 250, size, size, 36); g.clip();
      const scale = Math.max(size / img.width, size / img.height);
      const dw = img.width * scale, dh = img.height * scale;
      g.drawImage(img, x + (size - dw) / 2, 250 + (size - dh) / 2, dw, dh);
      g.restore(); y = 920;
    }
  }
  if (slide.monthly && slide.monthly.length > 0) {
    const max = Math.max(1, ...slide.monthly.map((mm) => mm.count));
    const chartW = W - pad * 2;
    const slot = chartW / slide.monthly.length;
    const barW = Math.min(64, slot * 0.62);
    const base = 800;
    slide.monthly.forEach((mm, i) => {
      const h = Math.max(8, (mm.count / max) * 300);
      g.fillStyle = accentHex; g.globalAlpha = 0.45 + 0.55 * (mm.count / max);
      g.beginPath(); g.roundRect(pad + i * slot + (slot - barW) / 2, base - h, barW, h, 10); g.fill();
      g.globalAlpha = 1;
    });
    y = base + 110;
  }
  g.fillStyle = "#f4f1ea";
  if (slide.value !== undefined) {
    const text = fmt(slide.value) + (slide.valueSuffix || "");
    let size = 250;
    g.font = `900 ${size}px Archivo, system-ui, sans-serif`;
    if (g.measureText(text).width > W - pad * 2) { size = 170; g.font = `900 ${size}px Archivo, system-ui, sans-serif`; }
    g.fillText(text, pad, y + 160); y += 250;
  } else if (slide.headline) {
    g.font = "900 150px Archivo, system-ui, sans-serif";
    const lines = wrapText(g, slide.headline, W - pad * 2).slice(0, 3);
    for (const line of lines) { g.fillText(line, pad, y + 60); y += 165; }
    y += 20;
  }
  if (slide.label) {
    g.font = "600 52px Archivo, system-ui, sans-serif"; g.fillStyle = "#f4f1ea";
    const labelLines = wrapText(g, slide.label, W - pad * 2).slice(0, 3);
    for (const line of labelLines) { g.fillText(line, pad, y); y += 68; }
  }
  if (slide.tags) {
    let ty = y + 30;
    for (const t of slide.tags.slice(0, 6)) {
      g.font = "700 54px Archivo, system-ui, sans-serif"; g.fillStyle = accentHex;
      g.fillText(`#${t[0]}`, pad, ty);
      const w = g.measureText(`#${t[0]}`).width;
      g.fillStyle = "#9a93a3"; g.font = "600 44px Archivo, system-ui, sans-serif";
      g.fillText(`  ${fmt(t[1])}`, pad + w, ty);
      ty += 84;
    }
    y = ty;
  }
  if (slide.sub) {
    g.fillStyle = "#9a93a3"; g.font = "500 42px Archivo, system-ui, sans-serif";
    const subLines = wrapText(g, slide.sub, W - pad * 2).slice(0, 2);
    let sy = Math.max(y + 30, H - 260);
    for (const line of subLines) { g.fillText(line, pad, sy); sy += 56; }
  }
  g.fillStyle = "#f4f1ea"; g.font = "800 44px Archivo, system-ui, sans-serif";
  g.fillText(meta().handle, pad, H - 120);
  g.fillStyle = "#9a93a3"; g.font = "500 36px Archivo, system-ui, sans-serif";
  g.fillText(`Pixelfed Wrapped · ${periodLabel()}`, pad, H - 64);
  return canvas;
}
function canvasToBlob(canvas) { return new Promise((resolve) => canvas.toBlob(resolve, "image/png")); }
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* --------------------------------- sharing -------------------------------- */
const SLIDE_MS = 5200; // hold per slide when recording the share video; the deck itself never advances on its own
async function shareFiles(files) {
  const payload = { files };
  if (files.length > 0 && navigator.canShare && navigator.canShare(payload) && navigator.share) {
    await navigator.share(payload);
    return "shared";
  }
  for (const file of files) downloadBlob(file, file.name);
  return "downloaded";
}
async function renderSelectedFiles() {
  const indices = slidesCache.map((_, i) => i).filter((i) => state.selected.has(i));
  const files = [];
  for (const i of indices) {
    const s = slidesCache[i];
    const canvas = await renderSlideCanvas(s);
    const blob = canvas ? await canvasToBlob(canvas) : null;
    if (!blob) continue;
    const filename = `pixelfed-wrapped-${meta().key}-${state.period === "all" ? "all-time" : state.period}-${String(i + 1).padStart(2, "0")}-${s.id}.png`;
    files.push(new File([blob], filename, { type: "image/png" }));
  }
  return files;
}
function setBusy(b, note) { state.busy = b; if (note !== undefined) state.shareNote = note; renderDeck(); }
async function shareSelectedImages() {
  if (state.busy) return;
  if (state.selected.size === 0) { state.shareNote = "Select at least one slide from the thumbnails to share."; renderDeck(); return; }
  setBusy("share", "");
  try {
    const files = await renderSelectedFiles();
    if (files.length === 0) { setBusy(null, "Couldn't render the selected slides as images."); return; }
    const result = await shareFiles(files);
    setBusy(null, result === "downloaded"
      ? "File sharing isn't available here, so the slide images were saved to this device instead. In Facebook, start a new post, tap Photo/Video and pick them: the post is the images themselves, no link attached."
      : "");
  } catch (err) {
    if (!(err instanceof DOMException && err.name === "AbortError")) {
      setBusy(null, "Sharing didn't go through. Try Save images instead, then attach the saved files in the app.");
    } else setBusy(null, "");
  }
}
async function saveSelectedImages() {
  if (state.busy) return;
  if (state.selected.size === 0) { state.shareNote = "Select at least one slide from the thumbnails to save."; renderDeck(); return; }
  setBusy("save", "");
  try {
    const files = await renderSelectedFiles();
    if (files.length === 0) { setBusy(null, "Couldn't render the selected slides as images."); return; }
    for (let n = 0; n < files.length; n++) {
      downloadBlob(files[n], files[n].name);
      if (n < files.length - 1) await sleep(450);
    }
    setBusy(null, `Saved ${files.length} slide image${files.length === 1 ? "" : "s"} to this device. In Facebook, start a new post, tap Photo/Video and pick ${files.length === 1 ? "it" : "them"}: the post is the image${files.length === 1 ? "" : "s"} themselves, no link attached. Same in any other app.`);
  } catch {
    setBusy(null, "Saving the images didn't go through. Try again.");
  }
}

/* ------------------------------ animated video ---------------------------- */
/* Records the whole Wrapped as an animated video by drawing the live deck
   element into a recording canvas frame by frame (SVG foreignObject), the
   deck stepping through every slide while it records. Returns null when
   the browser blocks that capture, so the UI can say so honestly. */
async function drawDeckFrame(g, el, W, H) {
  try {
    const clone = el.cloneNode(true);
    clone.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");
    clone.style.width = `${el.clientWidth}px`;
    clone.style.height = `${el.clientHeight}px`;
    clone.style.margin = "0";
    let css = "";
    for (const sheet of Array.from(document.styleSheets)) {
      try { for (const rule of Array.from(sheet.cssRules)) css += `${rule.cssText}\n`; } catch { /* cross-origin sheets */ }
    }
    if (css) {
      const styleEl = document.createElement("style");
      styleEl.textContent = css;
      clone.insertBefore(styleEl, clone.firstChild);
    }
    const html = new XMLSerializer().serializeToString(clone);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${el.clientWidth} ${el.clientHeight}"><foreignObject width="100%" height="100%">${html}</foreignObject></svg>`;
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
    try {
      const img = new Image();
      await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; img.src = url; });
      g.drawImage(img, 0, 0, W, H);
      return true;
    } finally { URL.revokeObjectURL(url); }
  } catch { return false; }
}
async function recordAnimatedDeck(slideCount, onProgress) {
  const el = document.getElementById("deckStage");
  if (!el || typeof MediaRecorder === "undefined") return null;
  const W = 1080, H = 1350;
  const stage = document.createElement("canvas");
  stage.width = W; stage.height = H;
  const g = stage.getContext("2d");
  if (!g) return null;
  const probeOk = await drawDeckFrame(g, el, W, H);
  if (!probeOk) return null;
  if (typeof stage.captureStream !== "function") return null;
  const stream = stage.captureStream(30);
  const mimeType = ["video/mp4", "video/webm;codecs=vp9", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t));
  if (!mimeType) return null;
  const chunks = [];
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5000000 });
  recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
  const stopped = new Promise((resolve) => { recorder.onstop = resolve; });
  recorder.start(250);
  let failures = 0;
  for (let i = 0; i < slideCount; i++) {
    state.direction = 1; state.slideIndex = i; renderDeck();
    await sleep(220);
    const end = Date.now() + SLIDE_MS;
    while (Date.now() < end) {
      const node = document.getElementById("deckStage");
      if (node) {
        const ok = await drawDeckFrame(g, node, W, H);
        if (!ok) { failures += 1; if (failures > 12) { recorder.stop(); await stopped; return null; } }
      }
      await sleep(100);
    }
    onProgress(i + 1, slideCount);
  }
  recorder.stop();
  await stopped;
  if (chunks.length === 0) return null;
  return new Blob(chunks, { type: mimeType });
}
async function shareAnimatedVideo() {
  if (state.busy) return;
  setBusy("video", "Recording the animated deck… it plays through every slide, keep this screen open.");
  try {
    const blob = await recordAnimatedDeck(slidesCache.length, (done, total) => {
      state.shareNote = `Recording the animated deck… slide ${done} of ${total}`;
      const noteEl = document.querySelector(".share-note");
      if (noteEl) noteEl.textContent = state.shareNote;
    });
    if (!blob) {
      setBusy(null, "Animated video isn't available in this browser: the deck's animations can't be captured here. Share the selected slides as images instead.");
      return;
    }
    const ext = blob.type.includes("mp4") ? "mp4" : "webm";
    const filename = `pixelfed-wrapped-${meta().key}-${state.period === "all" ? "all-time" : state.period}.${ext}`;
    const file = new File([blob], filename, { type: blob.type });
    const result = await shareFiles([file]);
    setBusy(null, result === "downloaded"
      ? "File sharing isn't available here, so the video was saved to this device instead. Attach the file in Facebook or any other app and it posts as the video itself, no link attached."
      : "");
  } catch (err) {
    if (!(err instanceof DOMException && err.name === "AbortError")) {
      setBusy(null, "The video share didn't go through. Try again.");
    } else setBusy(null, "");
  }
}

/* ---------------------------------- init ---------------------------------- */
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  state.installPrompt = e;
  const ib = document.getElementById("installBtn");
  if (ib) ib.classList.add("show");
});
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => { /* offline support unavailable */ });
  });
}
(function init() {
  const yrs = [...accountData().years].sort().reverse();
  state.period = yrs[0];
  renderStart();
})();
