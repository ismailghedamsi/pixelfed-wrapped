/* Pixelfed Wrapped PWA: standalone port of the Pixelfed Wrapped Space.
   Same deck, same slides, same sharing model. Data is the embedded
   snapshot in data.js (no backend, no API keys). */
"use strict";

/* Build version, stamped into asset URLs (index.html, the ffmpeg
   paths, the service worker registration) and into the page-load
   version guard at the bottom of this file. Bump it, and the service
   worker's APP_VERSION, on every deploy. */
const BUILD_VERSION = "9";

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
  /* Two-step sharing: files are fully rendered/encoded BEFORE the share
     tap, because navigator.share() only works inside the tap's transient
     user activation, which a long async render or encode outlives.
     prep: pre-rendered slide PNGs for the current selection.
     zipAsset: the prepared slides ZIP, ready to share or save.
     videoAsset: the encoded deck video, ready to share or save. */
  prep: null,
  zipAsset: null,
  videoAsset: null,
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
    state.prep = null; state.zipAsset = null; state.videoAsset = null; // new deck: stale shares go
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
  const prep = state.prep;
  const prepReady = !!prep && prep.key === prepKey() && prep.status === "ready";
  const prepWorking = !!prep && prep.key === prepKey() && prep.status === "working";
  const va = state.videoAsset;
  const za = state.zipAsset && state.zipAsset.key === prepKey() ? state.zipAsset : null;
  return `<div class="finale-panel">
    <h3>Share your Wrapped</h3>
    <p class="fin-sub">Tap thumbnails to pick the slides. Share sends the picked slides together as image files, in deck order, to the app you choose: Facebook or any similar target gets the images themselves, never a link. Prepare ZIP packs the picked slides into one zip file, one slide at a time; once it is ready, Share ZIP or Save ZIP sends it from a fresh tap. The video is made first; once it is ready, Share video sends the video file itself.</p>
    <div class="thumb-grid" role="group" aria-label="Slides to share together">${thumbs}</div>
    <div class="fin-btn-row">
      <button class="fin-btn" type="button" id="shareBtn" ${state.busy || prepWorking || n === 0 ? "disabled" : ""} style="background:${accent};color:var(--on-accent)">${icon("share", 16)} ${prepWorking ? "Preparing images…" : `Share ${n} slide${n === 1 ? "" : "s"} together`}</button>
    </div>
    ${za ? `
    <div class="fin-btn-row">
      <button class="fin-btn" type="button" id="shareZipBtn" ${state.busy || !za.canShare ? "disabled" : ""} style="background:${accent};color:var(--on-accent)">${icon("share", 16)} Share ZIP</button>
      <button class="fin-btn secondary" type="button" id="saveZipBtn" ${state.busy ? "disabled" : ""}>${icon("download", 16)} Save ZIP</button>
    </div>` : `
    <div class="fin-btn-row">
      <button class="fin-btn secondary" type="button" id="zipBtn" ${state.busy || n === 0 ? "disabled" : ""}>${icon("download", 16)} ${state.busy === "zip" ? "Building ZIP…" : "Prepare ZIP"}</button>
    </div>`}
    ${va ? `
    <div class="fin-btn-row">
      <button class="fin-btn" type="button" id="shareVideoBtn" ${state.busy || !va.canShare ? "disabled" : ""} style="background:${accent};color:var(--on-accent)">${icon("share", 16)} Share video</button>
      <button class="fin-btn secondary" type="button" id="saveVideoBtn" ${state.busy ? "disabled" : ""}>${icon("download", 16)} Save video</button>
    </div>` : `
    <div class="fin-btn-row">
      <button class="fin-btn secondary" type="button" id="videoBtn" ${state.busy ? "disabled" : ""}>${icon("video", 16)} ${state.busy === "video" ? "Recording…" : "Share animated video"}</button>
    </div>`}
    <button class="fin-text-btn" type="button" id="savePngBtn" ${state.busy || prepWorking || n === 0 ? "disabled" : ""}>${state.busy === "save" ? "Saving…" : "or save the PNGs one by one"}</button>
    ${va ? `<button class="fin-text-btn" type="button" id="remakeVideoBtn" ${state.busy ? "disabled" : ""}>remake the video</button>` : ""}
  </div>`;
}
function wireFinale() {
  $app.querySelectorAll("[data-thumb]").forEach((b) => b.addEventListener("click", () => {
    const j = parseInt(b.getAttribute("data-thumb"), 10);
    if (state.selected.has(j)) state.selected.delete(j); else state.selected.add(j);
    state.zipAsset = null; // the prepared ZIP no longer matches the selection
    renderDeck();
  }));
  document.getElementById("shareBtn").addEventListener("click", shareSelectedImages);
  const zb = document.getElementById("zipBtn");
  if (zb) zb.addEventListener("click", prepareZip);
  const szb = document.getElementById("shareZipBtn");
  if (szb) szb.addEventListener("click", shareReadyZip);
  const dzb = document.getElementById("saveZipBtn");
  if (dzb) dzb.addEventListener("click", saveReadyZip);
  document.getElementById("savePngBtn").addEventListener("click", saveSelectedImages);
  const vb = document.getElementById("videoBtn");
  if (vb) vb.addEventListener("click", generateVideo);
  const svb = document.getElementById("shareVideoBtn");
  if (svb) svb.addEventListener("click", shareReadyVideo);
  const dvb = document.getElementById("saveVideoBtn");
  if (dvb) dvb.addEventListener("click", saveReadyVideo);
  const rvb = document.getElementById("remakeVideoBtn");
  if (rvb) rvb.addEventListener("click", () => { state.videoAsset = null; generateVideo(); });
  ensurePrep();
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
    // Bounded wait: a hung fetch (dead network, a stuck service worker)
    // must not stall the share prep or the video build forever; the
    // slide simply renders without the photo.
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 10000);
    let resp;
    try {
      resp = await fetch(url, { mode: "cors", signal: ctl.signal });
    } finally {
      clearTimeout(timer);
    }
    if (!resp.ok) return null;
    const blob = await resp.blob();
    const objUrl = URL.createObjectURL(blob);
    const img = new Image();
    await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; img.src = objUrl; });
    return img;
  } catch { return null; }
}
/* The small floating motif icons (paw prints, discs, leaves, feathers and
   the rest of each deck's set) are DOM SVGs on screen. For canvas exports
   they are rasterised once per name and colour into images and drawn by
   paintSlide, so the exported images and video keep them too. */
const iconImgCache = new Map();
function iconImage(name, color) {
  const key = name + "|" + color;
  if (iconImgCache.has(key)) return iconImgCache.get(key);
  const paths = (P[name] || "").split("currentColor").join(color);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  const img = new Image();
  const promise = new Promise((resolve) => { img.onload = () => resolve(img); img.onerror = () => resolve(null); img.src = url; });
  iconImgCache.set(key, promise);
  return promise;
}
const floatIconMaps = new Map(); // "username|slideId" -> Map(name -> Image)
async function preloadFloatIcons(slide) {
  const key = state.username + "|" + slide.id;
  if (floatIconMaps.has(key)) return floatIconMaps.get(key);
  const set = (accountData().kind === "animals" ? FLOAT_ANIMALS : FLOAT_ALBUMS)[slide.id] || ["sparkles"];
  const map = new Map();
  await Promise.all([...new Set(set)].map(async (name) => {
    const im = await iconImage(name, accountData().accent);
    if (im) map.set(name, im);
  }));
  floatIconMaps.set(key, map);
  return map;
}
const easeOutCubic = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
const clamp01 = (t) => Math.min(1, Math.max(0, t));
/** Paints one slide onto a 1080x1350 canvas context. Synchronous: the top
   post image must be preloaded and passed in as anim.img.
   anim = { p, time }: p is the slide's own progress 0..1 (entrance,
   count-up, bar growth, tag stagger), time is a running clock in ms that
   drives the drifting glow background. With p = 1 the frame is the final
   state, which is what the static share PNGs use. */
function paintSlide(g, slide, W, H, anim) {
  const p = anim && anim.p !== undefined ? anim.p : 1;
  const time = anim && anim.time ? anim.time : 0;
  const img = anim ? anim.img : null;
  const accentHex = accountData().accent;
  g.fillStyle = "#121016"; g.fillRect(0, 0, W, H);
  const glow = (x, y, r, alpha) => {
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, accentHex); grad.addColorStop(1, "rgba(18,16,22,0)");
    g.save(); g.globalAlpha = alpha; g.fillStyle = grad; g.fillRect(0, 0, W, H); g.restore();
  };
  // Animated background: the two glows drift and breathe with the clock.
  const driftX = Math.sin(time / 2600) * 90, driftY = Math.cos(time / 3100) * 70;
  const breathe = 0.5 + 0.08 * Math.sin(time / 1700);
  glow(140 + driftX, 180 + driftY, 620, breathe);
  glow(980 - driftX, 1180 - driftY, 700, 0.36 + 0.07 * Math.cos(time / 2100));
  // A slow light sweep crosses the frame while the slide plays.
  const sweepX = ((time % 7000) / 7000) * (W + 700) - 350;
  const sweep = g.createLinearGradient(sweepX - 260, 0, sweepX + 260, H * 0.4);
  sweep.addColorStop(0, "rgba(255,255,255,0)");
  sweep.addColorStop(0.5, "rgba(255,255,255,0.05)");
  sweep.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = sweep; g.fillRect(0, 0, W, H);
  // The deck's small floating motifs, drawn on canvas with the same sets,
  // seeded layout and float-up motion as the on-screen slides, so the
  // exported images and video keep them (paw prints in the animals deck,
  // art, music and photography motifs in the album deck).
  const floatMap = floatIconMaps.get(state.username + "|" + slide.id);
  if (floatMap && floatMap.size) {
    const set = (accountData().kind === "animals" ? FLOAT_ANIMALS : FLOAT_ALBUMS)[slide.id] || ["sparkles"];
    let hash = 0; for (const ch of slide.id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
    const fseed = hash % 997;
    const tSec = (time || 0) / 1000;
    for (let i = 0; i < 9; i++) {
      const im = floatMap.get(set[i % set.length]);
      if (!im) continue;
      const size = (16 + seeded(fseed + 101, i) * 18) * (W / 390);
      const x = ((5 + seeded(fseed + 83, i) * 88) / 100) * W;
      const dur = 5 + seeded(fseed + 89, i) * 3.5;
      const delay = seeded(fseed + 97, i) * 5;
      const q = (((tSec + delay) % dur) + dur) % dur / dur;
      const op = q < 0.14 ? (q / 0.14) * 0.85 : q < 0.82 ? 0.85 - ((q - 0.14) / 0.68) * 0.15 : 0.7 * (1 - (q - 0.82) / 0.18);
      if (op <= 0.01) continue;
      const yTop = H * 1.06 - size + (0.14 - 0.62 * q) * H;
      const scaleF = 0.55 + 0.53 * q;
      g.save();
      g.globalAlpha = op * 0.9;
      g.translate(x + size / 2, yTop + size / 2);
      g.rotate(((-14 + 52 * q) * Math.PI) / 180);
      g.scale(scaleF, scaleF);
      g.drawImage(im, -size / 2, -size / 2, size, size);
      g.restore();
    }
  }
  const pad = 90;
  // Content eases in: fade plus a small rise, driven by p.
  const enter = easeOutCubic(p * 2.2);
  g.save();
  g.globalAlpha = enter;
  g.translate(0, (1 - enter) * 36);
  g.fillStyle = accentHex;
  g.font = "700 40px Archivo, system-ui, sans-serif";
  g.fillText(slide.kicker.toUpperCase(), pad, 190);
  let y = 430;
  if (slide.post && slide.post.media_url && img) {
    const size = 560, x = (W - size) / 2;
    const zoom = 1 + 0.1 * easeOutCubic(p); // Ken Burns style slow zoom
    g.save(); g.beginPath(); g.roundRect(x, 250, size, size, 36); g.clip();
    const scale = Math.max(size / img.width, size / img.height) * zoom;
    const dw = img.width * scale, dh = img.height * scale;
    g.drawImage(img, x + (size - dw) / 2, 250 + (size - dh) / 2, dw, dh);
    g.restore(); y = 920;
  }
  g.fillStyle = "#f4f1ea";
  if (slide.value !== undefined) {
    const shown = Math.round(slide.value * easeOutCubic(p * 1.5)); // count-up
    const text = fmt(shown) + (slide.valueSuffix || "");
    let size = 250;
    g.font = `900 ${size}px Archivo, system-ui, sans-serif`;
    if (g.measureText(text).width > W - pad * 2) { size = 170; g.font = `900 ${size}px Archivo, system-ui, sans-serif`; }
    g.fillText(text, pad, y + 160); y += 250;
  } else if (slide.headline) {
    const hSize = slide.tags ? 116 : 150;
    const hStep = slide.tags ? 136 : 165;
    g.font = `900 ${hSize}px Archivo, system-ui, sans-serif`;
    const lines = wrapText(g, slide.headline, W - pad * 2).slice(0, 3);
    for (const line of lines) { g.fillText(line, pad, y + (slide.tags ? 50 : 60)); y += hStep; }
    y += 20;
  }
  if (slide.label) {
    g.save(); g.globalAlpha = enter * clamp01(p * 2.5 - 0.5);
    g.font = "600 52px Archivo, system-ui, sans-serif"; g.fillStyle = "#f4f1ea";
    const maxLabelLines = slide.post ? (img ? 3 : 6) : 3;
    const labelLines = wrapText(g, slide.label, W - pad * 2).slice(0, maxLabelLines);
    for (const line of labelLines) { g.fillText(line, pad, y); y += 68; }
    g.restore();
  }
  if (slide.monthly && slide.monthly.length > 0) {
    // Bars sit BELOW the headline and label, ending above the footer zone:
    // nothing on this slide may reach the handle at H - 120.
    const max = Math.max(1, ...slide.monthly.map((mm) => mm.count));
    const chartW = W - pad * 2;
    const slot = chartW / slide.monthly.length;
    const barW = Math.min(64, slot * 0.62);
    const base = H - 210;
    const maxH = Math.max(60, base - (y + 30));
    slide.monthly.forEach((mm, i) => {
      const grow = easeOutCubic(p * 1.7 - i * 0.045);
      const h = Math.max(8, (mm.count / max) * maxH) * grow;
      if (h <= 0) return;
      g.fillStyle = accentHex; g.globalAlpha = enter * (0.45 + 0.55 * (mm.count / max));
      g.beginPath(); g.roundRect(pad + i * slot + (slot - barW) / 2, base - h, barW, h, 10); g.fill();
      g.globalAlpha = enter;
    });
    y = base;
  }
  if (slide.tags) {
    let ty = y + 24;
    slide.tags.slice(0, 6).forEach((t, i) => {
      g.save(); g.globalAlpha = enter * clamp01(p * 2.2 - i * 0.22);
      g.font = "700 48px Archivo, system-ui, sans-serif"; g.fillStyle = accentHex;
      g.fillText(`#${t[0]}`, pad, ty);
      const w = g.measureText(`#${t[0]}`).width;
      g.fillStyle = "#9a93a3"; g.font = "600 40px Archivo, system-ui, sans-serif";
      g.fillText(`  ${fmt(t[1])}`, pad + w, ty);
      g.restore();
      ty += 62;
    });
    y = ty;
  }
  if (slide.sub) {
    g.save(); g.globalAlpha = enter * clamp01(p * 2.5 - 0.9);
    g.fillStyle = "#9a93a3"; g.font = "500 42px Archivo, system-ui, sans-serif";
    const subLines = wrapText(g, slide.sub, W - pad * 2).slice(0, 2);
    let sy = Math.max(y + 30, H - 260);
    for (const line of subLines) { g.fillText(line, pad, sy); sy += 56; }
    g.restore();
  }
  g.restore();
  g.fillStyle = "#f4f1ea"; g.font = "800 44px Archivo, system-ui, sans-serif";
  g.fillText(meta().handle, pad, H - 120);
  g.fillStyle = "#9a93a3"; g.font = "500 36px Archivo, system-ui, sans-serif";
  g.fillText(`Pixelfed Wrapped · ${periodLabel()}`, pad, H - 64);
}
/** Draws one slide onto a fresh 1080x1350 canvas (the share image format). */
async function renderSlideCanvas(slide) {
  const W = 1080, H = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext("2d");
  if (!g) return null;
  const img = slide.post && slide.post.media_url ? await loadShareImage(slide.post.media_url) : null;
  await preloadFloatIcons(slide);
  paintSlide(g, slide, W, H, { p: 1, time: 3000, img });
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

/* ------------------------- zip writer (store only) ------------------------ */
/* Minimal in-app ZIP builder: entries are stored uncompressed, so no
   library is needed and it works fully offline. */
const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();
function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function dosDateTime(d) {
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
  const date = (((d.getFullYear() - 1980) & 0x7f) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { time, date };
}
/* Streaming ZIP writer: entries are added ONE at a time and each
   entry's bytes become part of the archive immediately, so the caller
   can render a slide, add it, and release the canvas and blob before
   rendering the next. Peak memory is one slide plus the growing
   archive, never the whole slide set plus the archive. */
function createZipWriter() {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  let count = 0;
  const now = dosDateTime(new Date());
  return {
    async add(name, blob) {
      const nameBytes = encoder.encode(name);
      const data = new Uint8Array(await blob.arrayBuffer());
      const crc = crc32(data);
      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true);
      local.setUint16(4, 20, true);            // version needed
      local.setUint16(6, 0x0800, true);        // UTF-8 filename flag
      local.setUint16(8, 0, true);             // method: store
      local.setUint16(10, now.time, true);
      local.setUint16(12, now.date, true);
      local.setUint32(14, crc, true);
      local.setUint32(18, data.length, true);  // compressed size
      local.setUint32(22, data.length, true);  // uncompressed size
      local.setUint16(26, nameBytes.length, true);
      local.setUint16(28, 0, true);            // extra field length
      localParts.push(new Uint8Array(local.buffer), nameBytes, data);
      const central = new DataView(new ArrayBuffer(46));
      central.setUint32(0, 0x02014b50, true);
      central.setUint16(4, 20, true);          // version made by
      central.setUint16(6, 20, true);          // version needed
      central.setUint16(8, 0x0800, true);
      central.setUint16(10, 0, true);
      central.setUint16(12, now.time, true);
      central.setUint16(14, now.date, true);
      central.setUint32(16, crc, true);
      central.setUint32(20, data.length, true);
      central.setUint32(24, data.length, true);
      central.setUint16(28, nameBytes.length, true);
      central.setUint32(42, offset, true);     // local header offset
      centralParts.push(new Uint8Array(central.buffer), nameBytes);
      offset += 30 + nameBytes.length + data.length;
      count++;
    },
    finish() {
      const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
      const end = new DataView(new ArrayBuffer(22));
      end.setUint32(0, 0x06054b50, true);
      end.setUint16(8, count, true);
      end.setUint16(10, count, true);
      end.setUint32(12, centralSize, true);
      end.setUint32(16, offset, true);
      return new Blob([...localParts, ...centralParts, new Uint8Array(end.buffer)], { type: "application/zip" });
    },
  };
}

/* --------------------------------- sharing -------------------------------- */
/* navigator.share() requires transient user activation: it must be called
   synchronously inside a tap handler. Any await before it (rendering
   slides, encoding a video) lets the activation expire and share()
   rejects. So every shareable file is prepared ahead of the tap (the
   prep render below for the images, prepareZip for the ZIP,
   generateVideo for the video), and
   the tap handlers call share() as their first real action. */
function errText(err) {
  if (!err) return "unknown error";
  const name = err.name || "Error";
  const msg = err.message || String(err);
  return msg && msg !== name ? `${name}: ${msg}` : name;
}
function isAbort(err) { return !!err && err.name === "AbortError"; }
function canShareFiles(files) {
  if (!files.length || !navigator.share || !navigator.canShare) return false;
  try { return navigator.canShare({ files }); } catch { return false; }
}
/* Calls navigator.share() immediately (no await before it) with a
   files-only payload. Resolves "shared", or "unavailable" when this
   browser cannot share files at all. Rejects with the share error. */
function shareFilesNow(files) {
  if (!canShareFiles(files)) return Promise.resolve("unavailable");
  return navigator.share({ files }).then(() => "shared");
}

function slideFileName(slide, i) {
  return `pixelfed-wrapped-${meta().key}-${state.period === "all" ? "all-time" : state.period}-${String(i + 1).padStart(2, "0")}-${slide.id}.png`;
}
async function renderSelectedFiles() {
  const indices = slidesCache.map((_, i) => i).filter((i) => state.selected.has(i));
  const files = [];
  for (const i of indices) {
    const s = slidesCache[i];
    const canvas = await renderSlideCanvas(s);
    const blob = canvas ? await canvasToBlob(canvas) : null;
    if (!blob) continue;
    files.push(new File([blob], slideFileName(s, i), { type: "image/png" }));
  }
  return files;
}
function setBusy(b, note) { state.busy = b; if (note !== undefined) state.shareNote = note; renderDeck(); }

/* Pre-render for the image share: runs as soon as the finale shows and
   whenever the selection changes, so the PNG files are already built
   when the user taps Share and share() can fire synchronously inside
   that tap. Keyed by account, period and selection; a stale render
   never overwrites a newer one. (The ZIP is NOT built here: it has its
   own prepare step below, streaming one slide at a time, because
   holding every PNG plus the ZIP at once spiked memory on phones.) */
function prepKey() {
  const sel = [...state.selected].sort((a, b) => a - b).join(",");
  return `${meta().key}|${state.period}|${sel}`;
}
function ensurePrep() {
  if (state.selected.size === 0) { state.prep = null; return; }
  const key = prepKey();
  if (state.prep && state.prep.key === key) return;
  const prep = { key, status: "working", files: [], error: null };
  state.prep = prep;
  (async () => {
    try {
      const files = await renderSelectedFiles();
      if (state.prep !== prep) return; // superseded by a newer selection
      prep.files = files; prep.status = "ready";
    } catch (err) {
      if (state.prep !== prep) return;
      prep.status = "error"; prep.error = err;
    }
    // Refresh the finale buttons (Preparing… -> ready), unless a video
    // encode owns the panel right now; its own re-render will pick this up.
    if (state.playing && !state.busy && slidesCache.length && state.slideIndex === slidesCache.length - 1) renderDeck();
  })();
}
function readyPrep() {
  const prep = state.prep;
  return prep && prep.key === prepKey() && prep.status === "ready" ? prep : null;
}
/* Gate for the image/PNG taps: returns the pre-rendered prep, or
   explains in the note why the tap cannot share yet and returns null. */
function prepForTap() {
  const prep = readyPrep();
  if (prep) return prep;
  const cur = state.prep;
  if (cur && cur.key === prepKey() && cur.status === "error") {
    state.prep = null; ensurePrep();
    state.shareNote = `Preparing the images hit a snag (${errText(cur.error)}). Preparing again, try in a moment.`;
  } else {
    ensurePrep();
    state.shareNote = "Still preparing the slide images, one moment, then tap again.";
  }
  renderDeck();
  return null;
}

function shareSelectedImages() {
  if (state.busy) return;
  if (state.selected.size === 0) { state.shareNote = "Select at least one slide from the thumbnails to share."; renderDeck(); return; }
  const prep = prepForTap();
  if (!prep) return;
  if (prep.files.length === 0) { state.shareNote = "Couldn't render the selected slides as images."; renderDeck(); return; }
  // share() fires now, synchronously inside the tap, with files that were
  // rendered ahead of time: the tap's user activation is still alive.
  shareFilesNow(prep.files).then((result) => {
    state.shareNote = result === "unavailable"
      ? "File sharing isn't available here, so the slide images were saved to this device instead. In Facebook, start a new post, tap Photo/Video and pick them: the post is the images themselves, no link attached."
      : "";
    if (result === "unavailable") for (const f of prep.files) downloadBlob(f, f.name);
    renderDeck();
  }).catch((err) => {
    state.shareNote = isAbort(err) ? "Share cancelled." : `Sharing didn't go through (${errText(err)}). Try Save slides as ZIP instead, then attach the saved files in the app.`;
    renderDeck();
  });
}
/* Updates the finale status line in place during a long build, without
   a full re-render (which would lose the panel's scroll position). */
function liveNote(text) {
  state.shareNote = text;
  const noteEl = document.querySelector(".share-note");
  if (noteEl) noteEl.textContent = text;
}
/* ZIP step 1: prepare. Builds the archive streaming, one slide at a
   time: render a slide, write its PNG bytes into the ZIP, release the
   canvas and blob, then move to the next. Peak memory is one slide's
   canvas and PNG plus the growing archive. The finished Blob is held in
   state.zipAsset; sharing and saving are separate fresh taps, because a
   programmatic download or share() fired after this long async build is
   unreliable in an installed standalone app (the tap's activation is
   gone by then). */
async function prepareZip() {
  if (state.busy) return;
  if (state.selected.size === 0) { state.shareNote = "Select at least one slide from the thumbnails to save."; renderDeck(); return; }
  setBusy("zip", "Building the ZIP, one slide at a time…");
  let stage = "starting the ZIP";
  try {
    const indices = slidesCache.map((_, i) => i).filter((i) => state.selected.has(i));
    const writer = createZipWriter();
    let done = 0;
    for (const i of indices) {
      liveNote(`Adding slide ${done + 1} of ${indices.length} to the ZIP…`);
      stage = `rendering slide ${done + 1} of ${indices.length} for the ZIP`;
      const canvas = await renderSlideCanvas(slidesCache[i]);
      if (!canvas) continue;
      const blob = await canvasToBlob(canvas);
      canvas.width = 0; canvas.height = 0; // release the slide's pixels before the next render
      if (!blob) continue;
      stage = `adding slide ${done + 1} of ${indices.length} to the ZIP`;
      await writer.add(slideFileName(slidesCache[i], i), blob);
      done++;
    }
    if (done === 0) { setBusy(null, "Couldn't render the selected slides as images."); return; }
    stage = "finishing the ZIP";
    const blob = writer.finish();
    const name = "pixelfed-wrapped-slides.zip";
    const sizeMB = blob.size / (1024 * 1024);
    const sizeText = `${sizeMB >= 10 ? sizeMB.toFixed(0) : sizeMB.toFixed(1)} MB`;
    const probe = new File([blob], name, { type: "application/zip" });
    const canShare = canShareFiles([probe]);
    state.zipAsset = { blob, name, sizeText, canShare, count: done, key: prepKey() };
    setBusy(null, canShare
      ? `Your ZIP is ready (${sizeText}, ${done} slide image${done === 1 ? "" : "s"} inside, in deck order). Tap Share ZIP to send it, or Save ZIP to keep it on this device.`
      : `Your ZIP is ready (${sizeText}, ${done} slide image${done === 1 ? "" : "s"} inside, in deck order), but this browser can't share files from a web page. Tap Save ZIP to keep it on this device.`);
  } catch (err) {
    setBusy(null, `Building the ZIP didn't go through at ${stage} (${errText(err)}).`);
  }
}
/* ZIP step 2: share. The File is built synchronously from the prepared
   Blob as the first action of the tap, and share() is called before any
   await, inside this tap's user activation. */
function shareReadyZip() {
  const za = state.zipAsset;
  if (!za || state.busy) return;
  const file = new File([za.blob], za.name, { type: "application/zip" });
  if (!canShareFiles([file])) {
    state.shareNote = "This browser can't share files from a web page. Use Save ZIP instead, then attach the saved file from the app's own file picker.";
    renderDeck();
    return;
  }
  navigator.share({ files: [file] }).then(() => {
    state.shareNote = `Shared ${za.name} with ${za.count} slide image${za.count === 1 ? "" : "s"} inside, in deck order.`;
    renderDeck();
  }).catch((err) => {
    state.shareNote = isAbort(err) ? "Share cancelled." : `Sharing the ZIP didn't go through (${errText(err)}). Try Save ZIP instead.`;
    renderDeck();
  });
}
/* ZIP step 2 (other half): save, from its own fresh tap. */
function saveReadyZip() {
  const za = state.zipAsset;
  if (!za || state.busy) return;
  try {
    downloadBlob(za.blob, za.name);
    state.shareNote = `Saved ${za.name} (${za.sizeText}) with ${za.count} slide image${za.count === 1 ? "" : "s"} inside, in deck order. Unzip it and attach the images from the app's own Photo/Video picker: the post is the images themselves, no link attached.`;
  } catch (err) {
    state.shareNote = `Saving the ZIP didn't go through (${errText(err)}).`;
  }
  renderDeck();
}
async function saveSelectedImages() {
  if (state.busy) return;
  if (state.selected.size === 0) { state.shareNote = "Select at least one slide from the thumbnails to save."; renderDeck(); return; }
  const prep = prepForTap();
  if (!prep) return;
  if (prep.files.length === 0) { state.shareNote = "Couldn't render the selected slides as images."; renderDeck(); return; }
  setBusy("save", "");
  try {
    for (let n = 0; n < prep.files.length; n++) {
      downloadBlob(prep.files[n], prep.files[n].name);
      if (n < prep.files.length - 1) await sleep(450);
    }
    setBusy(null, `Saved ${prep.files.length} slide image${prep.files.length === 1 ? "" : "s"} to this device. In Facebook, start a new post, tap Photo/Video and pick ${prep.files.length === 1 ? "it" : "them"}: the post is the image${prep.files.length === 1 ? "" : "s"} themselves, no link attached. Same in any other app.`);
  } catch (err) {
    setBusy(null, `Saving the images didn't go through (${errText(err)}).`);
  }
}

/* ------------------------------ animated video ---------------------------- */
/* The whole Wrapped as an animated video: slides are painted onto an
   offscreen canvas over time (paintSlide with a running clock: drifting
   glow background, slides crossfading and easing in, Ken Burns zoom on
   the top post photo, count-up numbers, growing month bars). The primary
   path encodes those frames with ffmpeg.wasm into an MP4 (see below);
   this captureStream + MediaRecorder recorder is the fallback. It
   returns null only when the browser has no MediaRecorder or canvas
   capture at all. */
const VIDEO_SLIDE_MS = 3000; // per slide in the share video; the deck itself never advances on its own
const VIDEO_TRANS_MS = 500;  // crossfade between slides in the video
const VIDEO_FPS = 30;
async function preloadVideoImages(slides) {
  const images = new Map();
  for (const slide of slides) {
    if (slide.post && slide.post.media_url) images.set(slide.id, await loadShareImage(slide.post.media_url));
    await preloadFloatIcons(slide);
  }
  return images;
}
/* Paints the video frame for a moment in time onto g, using fg as the
   scratch canvas for the incoming slide during crossfades. Shared by the
   ffmpeg frame exporter and the MediaRecorder fallback. */
function paintVideoFrame(g, fg, slides, images, elapsedMs, segMs, crossfade) {
  const W = 1080, H = 1350;
  const totalMs = slides.length * segMs;
  const segFloat = Math.min(Math.max(elapsedMs, 0) / segMs, slides.length - 0.0001);
  const seg = Math.floor(segFloat);
  const segP = segFloat - seg;
  const slide = slides[seg];
  paintSlide(fg, slide, W, H, { p: segP, time: elapsedMs, img: images.get(slide.id) || null });
  if (crossfade && seg > 0 && segP * segMs < VIDEO_TRANS_MS) {
    // Crossfade: previous slide's final frame underneath, this one fading in.
    const prev = slides[seg - 1];
    paintSlide(g, prev, W, H, { p: 1, time: elapsedMs, img: images.get(prev.id) || null });
    g.save();
    g.globalAlpha = easeOutCubic((segP * segMs) / VIDEO_TRANS_MS);
    g.drawImage(fg.canvas, 0, 0);
    g.restore();
  } else {
    g.drawImage(fg.canvas, 0, 0);
  }
  // Overall progress bar advancing across the whole video.
  g.fillStyle = "rgba(244,241,234,0.25)";
  g.fillRect(0, H - 14, W, 14);
  g.fillStyle = accountData().accent;
  g.fillRect(0, H - 14, W * Math.min(1, elapsedMs / totalMs), 14);
}
async function recordAnimatedDeck(slides, onProgress) {
  if (typeof MediaRecorder === "undefined") return null;
  const W = 1080, H = 1350;
  const stage = document.createElement("canvas");
  stage.width = W; stage.height = H;
  const g = stage.getContext("2d");
  if (!g || typeof stage.captureStream !== "function") return null;
  const frame = document.createElement("canvas");
  frame.width = W; frame.height = H;
  const fg = frame.getContext("2d");
  if (!fg) return null;
  // WebM first: some Chromium builds claim MP4 support but record VP9
  // into an MP4 container with a broken timeline.
  const mimeType = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"]
    .find((t) => { try { return MediaRecorder.isTypeSupported(t); } catch { return false; } });
  if (!mimeType) return null;
  // Preload the top post photos once; frames are painted synchronously.
  const images = await preloadVideoImages(slides);
  const stream = stage.captureStream(VIDEO_FPS);
  const chunks = [];
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 6000000 });
  recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
  const stopped = new Promise((resolve) => { recorder.onstop = resolve; });
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const segMs = reduced ? 1200 : VIDEO_SLIDE_MS;
  const totalMs = slides.length * segMs;
  const drawFrame = (now) => {
    paintVideoFrame(g, fg, slides, images, now - startTime, segMs, !reduced);
  };
  let startTime = performance.now();
  let rafId = 0;
  const loop = (now) => {
    drawFrame(now);
    if (now - startTime < totalMs) rafId = requestAnimationFrame(loop);
  };
  // Paint the first frame before starting so the stream opens on content.
  paintSlide(g, slides[0], W, H, { p: 0, time: 0, img: images.get(slides[0].id) || null });
  recorder.start(250);
  startTime = performance.now();
  rafId = requestAnimationFrame(loop);
  let lastSeg = -1;
  const progressTimer = setInterval(() => {
    const seg = Math.min(slides.length, Math.floor((performance.now() - startTime) / segMs) + 1);
    if (seg !== lastSeg) { lastSeg = seg; onProgress(seg, slides.length); }
  }, 300);
  await sleep(totalMs + 120);
  cancelAnimationFrame(rafId);
  clearInterval(progressTimer);
  drawFrame(performance.now()); // settle on the finale's final frame
  recorder.stop();
  await stopped;
  if (chunks.length === 0) return null;
  return new Blob(chunks, { type: mimeType });
}
/* --------------------- ffmpeg.wasm MP4 encoding -------------------------- */
/* Primary video path: the deck's animated frames are painted on a canvas
   (same paintVideoFrame as the recorder fallback), exported as JPEG
   frames, and encoded with ffmpeg.wasm into a real MP4 (H.264, yuv420p,
   faststart) that Facebook and other targets accept. The single-thread
   @ffmpeg/core build is used, so no SharedArrayBuffer and no COOP/COEP
   headers are needed (works on GitHub Pages). All packages are pinned;
   the core is downloaded once on first use and then served from the
   service worker cache for later offline use. Any failure here falls
   back to the captureStream + MediaRecorder path.
   SEGMENTED, LOW MEMORY: the encode never holds the whole deck's frames
   in the wasm filesystem at once. Each slide is rendered, encoded to a
   small part MP4 and its frames deleted before the next slide starts;
   the parts are then joined with the concat demuxer and a stream copy.
   Peak frame memory is one slide's frames (36 at 12 fps x 3 s). A part
   that fails is retried once as-is, then once more in a lighter pass
   (half the frames, lower JPEG quality, output still 1080x1350 at
   12 fps); only a part that fails all three tries fails the video, and
   the thrown error names the part and quotes the ffmpeg log. */
/* Everything ffmpeg is vendored into this app and loaded SAME-ORIGIN;
   nothing comes from a CDN at runtime. Cross-origin blob-URL core loads
   were the fragile step in Edge (blob workers plus tracking prevention),
   so the pinned packages live beside the app, unmodified:
   ffmpeg/ is @ffmpeg/ffmpeg 0.12.15 (dist/esm), ffmpeg-core/ is the
   single-thread @ffmpeg/core (dist/esm), and ffmpeg-worker/ holds the
   same library's class worker files. One matched set: the worker's
   const.js declares CORE_VERSION 0.12.9, and the vendored core files
   are that exact set (the 0.12.9 and 0.12.10 core tags ship
   byte-identical esm files; these are the worker's declared version). */
const FFMPEG_URLS = {
  lib: new URL(`ffmpeg/index.js?v=${BUILD_VERSION}`, window.location.href).href,
  classWorker: new URL(`ffmpeg-worker/worker.js?v=${BUILD_VERSION}`, window.location.href).href,
  coreJS: new URL(`ffmpeg-core/ffmpeg-core.js?v=${BUILD_VERSION}`, window.location.href).href,
  coreWasm: new URL(`ffmpeg-core/ffmpeg-core.wasm?v=${BUILD_VERSION}`, window.location.href).href,
};
const VIDEO_FPS_OUT = 12;
const VIDEO_JPEG_QUALITY = 0.82;
let ffmpegPromise = null;
/* Last ffmpeg log lines, kept so encode failures can quote the real
   encoder output instead of a generic message. */
const ffmpegLogBuf = [];
function ffmpegLogTail(n) {
  return ffmpegLogBuf.slice(-n).join(" ").replace(/\s+/g, " ").trim().slice(-300);
}
let ffmpegInstance = null;
function getFFmpeg(onNote) {
  if (!ffmpegPromise) {
    ffmpegPromise = (async () => {
      onNote("Downloading the video encoder, one time only (about 31 MB)… later runs use the cached copy.");
      const mod = await import(/* @vite-ignore */ FFMPEG_URLS.lib);
      const FFmpegCtor = mod && mod.FFmpeg;
      if (!FFmpegCtor) throw new Error("ffmpeg.wasm did not initialise");
      const ffmpeg = new FFmpegCtor();
      ffmpegInstance = ffmpeg;
      ffmpeg.on("log", ({ message }) => {
        if (message) { ffmpegLogBuf.push(String(message)); if (ffmpegLogBuf.length > 80) ffmpegLogBuf.shift(); }
      });
      await ffmpeg.load({
        classWorkerURL: FFMPEG_URLS.classWorker,
        coreURL: FFMPEG_URLS.coreJS,
        wasmURL: FFMPEG_URLS.coreWasm,
      });
      return ffmpeg;
    })().catch((err) => { ffmpegPromise = null; ffmpegInstance = null; throw err; });
  }
  return ffmpegPromise;
}
/* Tears the encoder instance down after a failure, so the next attempt
   (retry or a later tap) starts from a fresh worker with an empty
   virtual filesystem and clean memory: leftover frames and parts from
   a failed attempt can never stack up and poison the next one. */
async function resetFFmpeg() {
  const inst = ffmpegInstance;
  ffmpegPromise = null;
  ffmpegInstance = null;
  if (inst) { try { inst.terminate(); } catch { /* already dead */ } }
}
/* Runs one ffmpeg command for a named stage. A nonzero exit becomes an
   error carrying the stage, the exit code and the tail of the encoder
   log produced by that command: nothing is swallowed. */
async function execFFmpeg(ffmpeg, args, stage) {
  const logMark = ffmpegLogBuf.length;
  const code = await ffmpeg.exec(args);
  if (code !== 0) {
    const tail = ffmpegLogBuf.slice(logMark).slice(-4).join(" ").replace(/\s+/g, " ").trim().slice(-300) || ffmpegLogTail(4);
    throw new Error(`${stage}: ffmpeg exited with code ${code}${tail ? ` — ${tail}` : ""}`);
  }
}
/* Reads an output file back from the encoder filesystem for a named
   stage, verifying it exists and is non-empty BEFORE the caller relies
   on it: a missing or empty output is an error naming the stage. */
async function requireFsFile(ffmpeg, name, stage) {
  let data = null;
  try { data = await ffmpeg.readFile(name); } catch { data = null; }
  if (!data || !data.length) throw new Error(`${stage}: ${name} is missing or empty in the encoder filesystem`);
  return data;
}
const frameName = (f) => `frame_${String(f).padStart(4, "0")}.jpg`;
async function deleteFrameFiles(ffmpeg, count) {
  for (let f = 0; f < count; f++) { try { await ffmpeg.deleteFile(frameName(f)); } catch { /* already gone */ } }
}
/* Renders one slide's frames into the wasm FS and encodes them to a
   small part MP4, then deletes the frames: the FS never holds more than
   this one slide's frames. In "light" mode it paints half as many
   frames at a lower input rate (the output rate conversion duplicates
   them back, so the part keeps the same duration, size and frame rate)
   with a lower JPEG quality: half the frame memory for a part that
   already failed at full load. */
async function encodeVideoPart(ffmpeg, ctx, seg, light) {
  const { slides, images, segMs, framesPerSlide, reduced } = ctx;
  const fpsIn = light ? VIDEO_FPS_OUT / 2 : VIDEO_FPS_OUT;
  const count = light ? Math.max(1, Math.round(framesPerSlide / 2)) : framesPerSlide;
  const quality = light ? 0.7 : VIDEO_JPEG_QUALITY;
  const partName = `part_${String(seg).padStart(2, "0")}.mp4`;
  const segStartMs = seg * segMs;
  try {
    for (let f = 0; f < count; f++) {
      paintVideoFrame(ctx.g, ctx.fg, slides, images, segStartMs + (f / fpsIn) * 1000, segMs, !reduced);
      const blob = await new Promise((resolve) => ctx.stage.toBlob(resolve, "image/jpeg", quality));
      if (!blob) throw new Error("a video frame could not be rendered");
      await ffmpeg.writeFile(frameName(f), new Uint8Array(await blob.arrayBuffer()));
      if (f % 12 === 0) await sleep(0); // let the note repaint
    }
  } catch (err) {
    await deleteFrameFiles(ffmpeg, count);
    throw new Error(`rendering frames for slide ${seg + 1} of ${slides.length}: ${errText(err)}`);
  }
  try {
    await execFFmpeg(ffmpeg, [
      "-framerate", String(fpsIn),
      "-i", "frame_%04d.jpg",
      "-c:v", "libx264",
      "-preset", "ultrafast",
      "-crf", light ? "25" : "23",
      "-pix_fmt", "yuv420p",
      "-r", String(VIDEO_FPS_OUT),
      partName,
    ], `encoding slide ${seg + 1} of ${slides.length}`);
  } finally {
    await deleteFrameFiles(ffmpeg, count);
  }
  // Verify the part is really there and non-empty before moving on.
  await requireFsFile(ffmpeg, partName, `checking the encoded slide ${seg + 1} of ${slides.length}`);
  return partName;
}
/* One slide with its retries: full pass, one retry, then the lighter
   pass. Throws only when all three fail, naming the slide and quoting
   the encoder log, so the status line can show the real cause. */
async function encodeVideoPartWithRetries(ffmpeg, ctx, seg, onNote) {
  const total = ctx.slides.length;
  let lastErr = null;
  const attempts = [
    { light: false, label: "full" },
    { light: false, label: "retry" },
    { light: true, label: "lighter" },
  ];
  for (const attempt of attempts) {
    try {
      onNote(attempt.label === "lighter"
        ? `Slide ${seg + 1} of ${total} was heavy going, encoding it in a lighter pass…`
        : `Rendering and encoding slide ${seg + 1} of ${total}…`);
      const part = await encodeVideoPart(ffmpeg, ctx, seg, attempt.light);
      if (attempt.label === "lighter") onNote(`Slide ${seg + 1} of ${total} encoded in the lighter pass; the rest keep full quality.`);
      return part;
    } catch (err) {
      lastErr = err;
      await deleteFrameFiles(ffmpeg, ctx.framesPerSlide); // no stale frames into the next attempt
    }
  }
  throw new Error(`slide ${seg + 1} of ${total} failed to encode after 3 tries: ${errText(lastErr)}`);
}
async function encodeDeckVideoMP4(slides, onNote) {
  let ffmpeg;
  try {
    ffmpeg = await getFFmpeg(onNote);
  } catch (err) {
    throw new Error(`loading the encoder: ${errText(err)}`);
  }
  const W = 1080, H = 1350;
  const stage = document.createElement("canvas");
  stage.width = W; stage.height = H;
  const g = stage.getContext("2d");
  const frame = document.createElement("canvas");
  frame.width = W; frame.height = H;
  const fg = frame.getContext("2d");
  if (!g || !fg) throw new Error("no 2d canvas context");
  const images = await preloadVideoImages(slides);
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const segMs = reduced ? 1200 : VIDEO_SLIDE_MS;
  const framesPerSlide = Math.max(1, Math.round((segMs / 1000) * VIDEO_FPS_OUT));
  const ctx = { slides, images, segMs, framesPerSlide, reduced, stage, g, fg };
  const parts = [];
  try {
    for (let seg = 0; seg < slides.length; seg++) {
      parts.push(await encodeVideoPartWithRetries(ffmpeg, ctx, seg, onNote));
    }
    onNote("Joining the slides into one MP4…");
    const list = parts.map((p) => `file '${p}'`).join("\n");
    await ffmpeg.writeFile("concat.txt", new TextEncoder().encode(list));
    await execFFmpeg(ffmpeg, [
      "-f", "concat", "-safe", "0",
      "-i", "concat.txt",
      "-c", "copy",
      "-movflags", "+faststart",
      "wrapped.mp4",
    ], "joining the slides");
    // Output retrieval is a stage of its own: the joined file must
    // exist and be non-empty before it is read into a Blob.
    const data = await requireFsFile(ffmpeg, "wrapped.mp4", "reading the joined MP4");
    const blob = new Blob([data], { type: "video/mp4" });
    if (!blob.size) throw new Error("creating the video file: the encoded MP4 came back empty");
    return blob;
  } finally {
    for (const p of parts) { try { await ffmpeg.deleteFile(p); } catch { /* already gone */ } }
    try { await ffmpeg.deleteFile("concat.txt"); } catch { /* already gone */ }
    try { await ffmpeg.deleteFile("wrapped.mp4"); } catch { /* already gone */ }
    await deleteFrameFiles(ffmpeg, framesPerSlide);
  }
}

/* Step 1 of the video share: generation only. Encoding takes about a
   minute, and by the time it finished the original tap's user activation
   was long gone, so the old flow's share() call rejected on phones.
   The finished Blob is kept in state.videoAsset; sharing and saving are
   separate fresh taps below. */
async function generateVideo() {
  if (state.busy) return;
  setBusy("video", "Preparing the animated video…");
  const note = (text) => {
    state.shareNote = text;
    const noteEl = document.querySelector(".share-note");
    if (noteEl) noteEl.textContent = text;
  };
  let blob = null;
  let mp4Err = null;
  let recErr = null;
  try {
    blob = await encodeDeckVideoMP4(slidesCache, note);
  } catch (err) {
    mp4Err = err;
    // The failed attempt's encoder instance is torn down before
    // anything else runs, so its leftover files and memory cannot
    // poison the recorder fallback or a later retry.
    await resetFFmpeg();
  }
  if (!blob) {
    note("The MP4 encoder didn't work here, so the browser's own recorder is making the video instead…");
    try {
      blob = await recordAnimatedDeck(slidesCache, (done, total) => note(`Recording the animated video… slide ${done} of ${total}`));
    } catch (err) { recErr = err; }
    if (!blob && !recErr) recErr = new Error("the recorder produced no video");
  }
  if (!blob) {
    const why = [mp4Err ? `MP4 encoder: ${errText(mp4Err)}` : "", recErr ? `recorder: ${errText(recErr)}` : ""].filter(Boolean).join("; ");
    setBusy(null, `The animated video couldn't be made in this browser${why ? ` (${why})` : ""}. The slides still share fine: use Share slides together, or Save slides as ZIP and attach the images from the app's own Photo/Video picker.`);
    return;
  }
  const ext = blob.type.includes("mp4") ? "mp4" : "webm";
  const name = `pixelfed-wrapped-${meta().key}-${state.period === "all" ? "all-time" : state.period}.${ext}`;
  const type = blob.type || (ext === "mp4" ? "video/mp4" : "video/webm");
  const sizeMB = blob.size / (1024 * 1024);
  const sizeText = `${sizeMB >= 10 ? sizeMB.toFixed(0) : sizeMB.toFixed(1)} MB`;
  const probe = new File([blob], name, { type });
  const canShare = canShareFiles([probe]);
  state.videoAsset = { blob, name, type, sizeText, canShare };
  const madeBy = mp4Err ? `Made with the browser's own recorder, because the MP4 encoder failed here (${errText(mp4Err).slice(0, 220)}). ` : "";
  setBusy(null, canShare
    ? `${madeBy}Your animated video is ready (${sizeText}). Tap Share video to send it as the video file itself, or Save video to keep it on this device.`
    : `${madeBy}Your animated video is ready (${sizeText}), but this browser can't share video files from a web page. Tap Save video, then attach the saved file in the app: it posts as the video itself, no link attached.`);
}
/* Step 2: share. The File is built synchronously from the stored Blob as
   the first action of the tap handler, and share() is called before any
   await, so it runs inside this tap's user activation. */
function shareReadyVideo() {
  const va = state.videoAsset;
  if (!va || state.busy) return;
  const file = new File([va.blob], va.name, { type: va.type });
  if (!canShareFiles([file])) {
    state.shareNote = `This browser can't share video files from a web page. Use Save video instead, then attach the saved file in the app: it posts as the video itself, no link attached.`;
    renderDeck();
    return;
  }
  navigator.share({ files: [file] }).then(() => {
    state.shareNote = "";
    renderDeck();
  }).catch((err) => {
    state.shareNote = isAbort(err) ? "Share cancelled." : `The video share didn't go through (${errText(err)}). Try Save video instead, then attach the saved file in the app.`;
    renderDeck();
  });
}
/* Step 2 (other half): save, also from its own fresh tap. */
function saveReadyVideo() {
  const va = state.videoAsset;
  if (!va || state.busy) return;
  try {
    downloadBlob(va.blob, va.name);
    state.shareNote = `Saved ${va.name} (${va.sizeText}) to this device. Attach the file in Facebook or any other app and it posts as the video itself, no link attached.`;
  } catch (err) {
    state.shareNote = `Saving the video didn't go through (${errText(err)}).`;
  }
  renderDeck();
}

/* ---------------------------------- init ---------------------------------- */
/* Cache-mix guard: browsers that ran an earlier build can hold a stale
   service worker and caches, and a mix of old and new files breaks the
   app (the encoder especially). If the stored build marker differs
   from this build, clear every cache, push the service worker update
   through, and hard reload once, so the page comes back entirely from
   the new build. The session flag keeps it to one reload per version. */
async function versionGuard() {
  let seen = null;
  try { seen = localStorage.getItem("pw-build"); } catch { return; }
  if (seen === BUILD_VERSION) return;
  try { localStorage.setItem("pw-build", BUILD_VERSION); } catch { /* private mode */ }
  if (seen === null) return; // first visit ever: nothing stale to clear
  try {
    if (sessionStorage.getItem("pw-reloaded") === BUILD_VERSION) return;
    sessionStorage.setItem("pw-reloaded", BUILD_VERSION);
  } catch { /* private mode: reload anyway, once per load at most */ }
  try {
    if ("caches" in window) {
      for (const k of await caches.keys()) await caches.delete(k);
    }
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.update();
        const sw = reg.installing || reg.waiting;
        if (sw && sw.state !== "activated") {
          await Promise.race([
            new Promise((r) => sw.addEventListener("statechange", () => { if (sw.state === "activated") r(); })),
            sleep(3500),
          ]);
        }
      }
    }
  } catch { /* fall through to the reload regardless */ }
  location.reload();
}
versionGuard();

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  state.installPrompt = e;
  const ib = document.getElementById("installBtn");
  if (ib) ib.classList.add("show");
});
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register(`sw.js?v=${BUILD_VERSION}`).catch(() => { /* offline support unavailable */ });
  });
}
(function init() {
  const yrs = [...accountData().years].sort().reverse();
  state.period = yrs[0];
  renderStart();
})();
