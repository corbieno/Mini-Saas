import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.join(import.meta.dirname, "..", "public", "samples");

const palette = {
  ink: "#e7fff8",
  blue: "#8fe8d8",
  mist: "#2a6b60",
  paper: "#050807",
  card: "#0b1412",
  apricot: "#2dffc6",
  peach: "#7dffe0",
  blush: "#164840",
  sage: "#19c6a8",
};

function cover(scene) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 600" role="img">
  <rect width="960" height="600" fill="${palette.paper}"/>
  <circle cx="860" cy="40" r="180" fill="#0d2a26"/>
  <circle cx="40" cy="560" r="170" fill="#0a1c22"/>
  <rect x="18" y="18" width="924" height="564" rx="36" fill="none" stroke="#2dffc6" stroke-width="4"/>
  ${scene}
</svg>
`;
}

function panel(x, y, w, h, fill = palette.card) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="28" fill="${fill}" stroke="#2dffc6" stroke-width="3"/>`;
}

const covers = {
  "finance-sitter": cover(`
    ${panel(90, 110, 520, 380)}
    <rect x="140" y="170" width="180" height="18" rx="9" fill="${palette.mist}"/>
    <rect x="140" y="210" width="280" height="14" rx="7" fill="${palette.blush}"/>
    <path d="M150 400 C 230 340, 280 360, 340 300 S 470 250, 540 220" fill="none" stroke="${palette.apricot}" stroke-width="10" stroke-linecap="round"/>
    <circle cx="540" cy="220" r="12" fill="${palette.apricot}"/>
    ${panel(650, 180, 220, 250, "#071512")}
    <rect x="690" y="230" width="140" height="16" rx="8" fill="${palette.peach}"/>
    <rect x="690" y="270" width="100" height="12" rx="6" fill="${palette.mist}"/>
    <rect x="690" y="310" width="120" height="12" rx="6" fill="${palette.blue}"/>
  `),
  "pipeline-pulse": cover(`
    ${panel(80, 140, 250, 320)}
    ${panel(355, 140, 250, 320)}
    ${panel(630, 140, 250, 320)}
    <rect x="115" y="190" width="180" height="70" rx="16" fill="${palette.blush}"/>
    <rect x="115" y="280" width="180" height="70" rx="16" fill="${palette.mist}"/>
    <rect x="390" y="190" width="180" height="110" rx="16" fill="${palette.peach}"/>
    <rect x="390" y="320" width="180" height="70" rx="16" fill="${palette.blush}"/>
    <rect x="665" y="190" width="180" height="70" rx="16" fill="${palette.sage}"/>
    <rect x="665" y="280" width="180" height="110" rx="16" fill="${palette.mist}"/>
  `),
  "inbox-relay": cover(`
    ${panel(120, 90, 720, 420)}
    <rect x="170" y="150" width="280" height="300" rx="20" fill="${palette.paper}"/>
    <rect x="480" y="150" width="310" height="70" rx="16" fill="${palette.blush}"/>
    <rect x="480" y="240" width="310" height="70" rx="16" fill="${palette.mist}"/>
    <rect x="480" y="330" width="240" height="70" rx="16" fill="${palette.peach}"/>
    <circle cx="230" cy="230" r="28" fill="${palette.apricot}"/>
    <rect x="280" y="214" width="130" height="14" rx="7" fill="${palette.ink}"/>
    <rect x="280" y="242" width="90" height="12" rx="6" fill="${palette.blue}"/>
  `),
  "corbin-email-guru": cover(`
    ${panel(140, 120, 420, 300)}
    <path d="M180 180 H520 L350 300 Z" fill="${palette.blush}"/>
    <path d="M180 180 L350 300 L520 180" fill="none" stroke="${palette.apricot}" stroke-width="8"/>
    ${panel(500, 220, 320, 260, "#071512")}
    <rect x="545" y="270" width="220" height="16" rx="8" fill="${palette.peach}"/>
    <rect x="545" y="310" width="180" height="12" rx="6" fill="${palette.mist}"/>
    <rect x="545" y="345" width="150" height="12" rx="6" fill="${palette.blue}"/>
    <rect x="545" y="390" width="120" height="36" rx="18" fill="${palette.apricot}"/>
  `),
  stageboard: cover(`
    ${panel(100, 100, 760, 400)}
    <rect x="150" y="160" width="200" height="280" rx="20" fill="#071512" stroke="#2dffc6" stroke-width="3"/>
    <rect x="380" y="160" width="200" height="280" rx="20" fill="#071512" stroke="#2dffc6" stroke-width="3"/>
    <rect x="610" y="160" width="200" height="280" rx="20" fill="#071512" stroke="#2dffc6" stroke-width="3"/>
    <rect x="175" y="195" width="150" height="54" rx="12" fill="${palette.blush}"/>
    <rect x="175" y="265" width="150" height="54" rx="12" fill="${palette.mist}"/>
    <rect x="405" y="195" width="150" height="54" rx="12" fill="${palette.peach}"/>
    <rect x="635" y="195" width="150" height="90" rx="12" fill="${palette.sage}"/>
    <circle cx="760" cy="400" r="18" fill="${palette.apricot}"/>
  `),
  "launch-checklist": cover(`
    ${panel(180, 80, 600, 440)}
    ${[0, 1, 2, 3].map((i) => {
      const y = 140 + i * 85;
      const done = i < 3;
      return `<rect x="230" y="${y}" width="46" height="46" rx="12" fill="${done ? palette.apricot : palette.mist}"/>
      ${done ? `<path d="M242 ${y + 24} l10 10 20-22" fill="none" stroke="${palette.card}" stroke-width="6" stroke-linecap="round"/>` : ""}
      <rect x="300" y="${y + 14}" width="${280 - i * 30}" height="16" rx="8" fill="${palette.ink}"/>`;
    }).join("")}
  `),
  "campaign-copilot": cover(`
    ${panel(90, 130, 480, 340)}
    <rect x="140" y="190" width="360" height="22" rx="11" fill="${palette.ink}"/>
    <rect x="140" y="235" width="300" height="14" rx="7" fill="${palette.blue}"/>
    <rect x="140" y="270" width="330" height="14" rx="7" fill="${palette.mist}"/>
    <rect x="140" y="330" width="140" height="48" rx="24" fill="${palette.apricot}"/>
    ${panel(610, 160, 250, 280, palette.blush)}
    <circle cx="735" cy="270" r="54" fill="${palette.apricot}"/>
    <rect x="670" y="350" width="130" height="14" rx="7" fill="${palette.ink}"/>
  `),
  "grok-desk-runner": cover(`
    ${panel(110, 120, 740, 360, "#071512")}
    <rect x="160" y="170" width="280" height="18" rx="9" fill="${palette.peach}"/>
    <rect x="160" y="215" width="420" height="12" rx="6" fill="${palette.blue}"/>
    <rect x="160" y="250" width="360" height="12" rx="6" fill="${palette.mist}"/>
    <rect x="160" y="320" width="160" height="90" rx="18" fill="${palette.apricot}"/>
    <rect x="350" y="320" width="160" height="90" rx="18" fill="${palette.blush}"/>
    <rect x="540" y="320" width="160" height="90" rx="18" fill="${palette.sage}"/>
  `),
  "timeline-scout": cover(`
    <path d="M120 420 C 260 180, 420 460, 560 240 S 780 180, 860 300" fill="none" stroke="${palette.apricot}" stroke-width="12" stroke-linecap="round"/>
    <circle cx="260" cy="250" r="16" fill="${palette.ink}"/>
    <circle cx="560" cy="240" r="16" fill="${palette.apricot}"/>
    <circle cx="760" cy="250" r="16" fill="${palette.sage}"/>
    ${panel(150, 360, 280, 120)}
    <rect x="180" y="395" width="180" height="14" rx="7" fill="${palette.ink}"/>
    <rect x="180" y="425" width="120" height="12" rx="6" fill="${palette.blue}"/>
  `),
  "fleet-click": cover(`
    ${panel(100, 150, 220, 300)}
    ${panel(370, 150, 220, 300)}
    ${panel(640, 150, 220, 300)}
    <circle cx="210" cy="250" r="36" fill="${palette.apricot}"/>
    <circle cx="480" cy="250" r="36" fill="${palette.peach}"/>
    <circle cx="750" cy="250" r="36" fill="${palette.sage}"/>
    <path d="M250 250 H430" stroke="${palette.ink}" stroke-width="8"/>
    <path d="M520 250 H700" stroke="${palette.ink}" stroke-width="8"/>
    <rect x="150" y="340" width="120" height="14" rx="7" fill="${palette.mist}"/>
    <rect x="420" y="340" width="120" height="14" rx="7" fill="${palette.mist}"/>
    <rect x="690" y="340" width="120" height="14" rx="7" fill="${palette.mist}"/>
  `),
  "claude-research-desk": cover(`
    ${panel(130, 90, 300, 420)}
    ${panel(470, 90, 360, 420)}
    <rect x="175" y="150" width="210" height="16" rx="8" fill="${palette.ink}"/>
    <rect x="175" y="190" width="180" height="12" rx="6" fill="${palette.blue}"/>
    <rect x="175" y="220" width="200" height="12" rx="6" fill="${palette.mist}"/>
    <rect x="175" y="280" width="160" height="160" rx="16" fill="${palette.blush}"/>
    <rect x="520" y="150" width="260" height="18" rx="9" fill="${palette.apricot}"/>
    <rect x="520" y="200" width="220" height="12" rx="6" fill="${palette.ink}"/>
    <rect x="520" y="235" width="250" height="12" rx="6" fill="${palette.blue}"/>
    <rect x="520" y="270" width="180" height="12" rx="6" fill="${palette.mist}"/>
  `),
  "longform-hearth": cover(`
    ${panel(160, 100, 640, 400)}
    <rect x="220" y="160" width="240" height="28" rx="8" fill="${palette.apricot}"/>
    <rect x="220" y="220" width="500" height="14" rx="7" fill="${palette.ink}"/>
    <rect x="220" y="255" width="460" height="14" rx="7" fill="${palette.blue}"/>
    <rect x="220" y="290" width="490" height="14" rx="7" fill="${palette.mist}"/>
    <rect x="220" y="325" width="300" height="14" rx="7" fill="${palette.blush}"/>
    <rect x="220" y="390" width="150" height="44" rx="22" fill="${palette.apricot}"/>
  `),
  "claude-code-steward": cover(`
    ${panel(100, 110, 760, 380, "#071512")}
    <circle cx="150" cy="155" r="10" fill="${palette.apricot}"/>
    <circle cx="180" cy="155" r="10" fill="${palette.peach}"/>
    <circle cx="210" cy="155" r="10" fill="${palette.sage}"/>
    <rect x="150" y="210" width="280" height="14" rx="7" fill="${palette.peach}"/>
    <rect x="150" y="250" width="420" height="12" rx="6" fill="${palette.mist}"/>
    <rect x="150" y="285" width="360" height="12" rx="6" fill="${palette.blue}"/>
    <rect x="150" y="340" width="200" height="80" rx="16" fill="${palette.apricot}"/>
    <rect x="380" y="340" width="200" height="80" rx="16" fill="#0e2420" stroke="#2dffc6" stroke-width="3"/>
  `),
  "assistants-switchboard": cover(`
    <circle cx="480" cy="300" r="70" fill="${palette.apricot}"/>
    <circle cx="250" cy="180" r="48" fill="#0e3a44" stroke="#5ce1ff" stroke-width="3"/>
    <circle cx="710" cy="180" r="48" fill="${palette.sage}"/>
    <circle cx="250" cy="430" r="48" fill="${palette.peach}"/>
    <circle cx="710" cy="430" r="48" fill="${palette.blue}"/>
    <path d="M430 260 L290 200 M530 260 L670 200 M430 340 L290 410 M530 340 L670 410" stroke="${palette.ink}" stroke-width="8"/>
  `),
  "gpt-workflow-kit": cover(`
    ${panel(80, 180, 200, 140)}
    ${panel(380, 120, 200, 140)}
    ${panel(380, 340, 200, 140)}
    ${panel(680, 180, 200, 140)}
    <path d="M280 250 H380 M580 190 H680 M480 260 V340" stroke="${palette.apricot}" stroke-width="8"/>
    <circle cx="180" cy="250" r="22" fill="${palette.blush}"/>
    <circle cx="480" cy="190" r="22" fill="${palette.peach}"/>
    <circle cx="480" cy="410" r="22" fill="${palette.sage}"/>
    <circle cx="780" cy="250" r="22" fill="${palette.apricot}"/>
  `),
  threadsmith: cover(`
    ${panel(140, 100, 680, 400)}
    <rect x="190" y="160" width="420" height="70" rx="20" fill="${palette.blush}"/>
    <rect x="280" y="260" width="480" height="70" rx="20" fill="${palette.mist}"/>
    <rect x="190" y="360" width="360" height="70" rx="20" fill="${palette.peach}"/>
    <circle cx="230" cy="195" r="16" fill="${palette.apricot}"/>
    <circle cx="320" cy="295" r="16" fill="${palette.ink}"/>
  `),
  "category-finance": cover(`
    ${panel(180, 140, 600, 320)}
    <rect x="240" y="340" width="70" height="70" rx="12" fill="${palette.blush}"/>
    <rect x="340" y="280" width="70" height="130" rx="12" fill="${palette.peach}"/>
    <rect x="440" y="220" width="70" height="190" rx="12" fill="${palette.apricot}"/>
    <rect x="540" y="260" width="70" height="150" rx="12" fill="${palette.sage}"/>
  `),
  "category-sales-ops": cover(`
    ${panel(120, 150, 720, 300)}
    <path d="M180 360 L320 280 L460 310 L620 200 L780 240" fill="none" stroke="${palette.apricot}" stroke-width="12" stroke-linecap="round"/>
    <circle cx="620" cy="200" r="14" fill="${palette.ink}"/>
  `),
  "category-marketing": cover(`
    ${panel(150, 120, 400, 360)}
    <rect x="200" y="180" width="280" height="24" rx="12" fill="${palette.apricot}"/>
    <rect x="200" y="230" width="220" height="14" rx="7" fill="${palette.ink}"/>
    <rect x="200" y="265" width="250" height="14" rx="7" fill="${palette.blue}"/>
    <circle cx="700" cy="300" r="110" fill="${palette.blush}"/>
    <circle cx="700" cy="300" r="48" fill="${palette.apricot}"/>
  `),
  "category-operations": cover(`
    ${panel(140, 140, 280, 320)}
    ${panel(460, 140, 360, 140)}
    ${panel(460, 320, 360, 140)}
    <rect x="190" y="200" width="180" height="16" rx="8" fill="${palette.apricot}"/>
    <rect x="190" y="240" width="140" height="12" rx="6" fill="${palette.mist}"/>
    <rect x="510" y="190" width="200" height="16" rx="8" fill="${palette.ink}"/>
    <rect x="510" y="370" width="160" height="16" rx="8" fill="${palette.sage}"/>
  `),
  "category-inbox": cover(`
    ${panel(160, 130, 640, 340)}
    <rect x="210" y="190" width="540" height="64" rx="18" fill="${palette.blush}"/>
    <rect x="210" y="275" width="540" height="64" rx="18" fill="${palette.mist}"/>
    <rect x="210" y="360" width="360" height="64" rx="18" fill="${palette.peach}"/>
  `),
  "category-general": cover(`
    ${panel(200, 140, 560, 320)}
    <circle cx="360" cy="300" r="70" fill="${palette.blush}"/>
    <rect x="470" y="250" width="220" height="18" rx="9" fill="${palette.ink}"/>
    <rect x="470" y="290" width="160" height="14" rx="7" fill="${palette.apricot}"/>
    <rect x="470" y="325" width="190" height="14" rx="7" fill="${palette.mist}"/>
  `),
};

function logo(mark, fill) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img">
  <rect width="64" height="64" rx="16" fill="${fill}"/>
  ${mark}
</svg>
`;
}

const logos = {
  "corbin-fields-studio": logo(`<path d="M12 42 L32 16 L52 42 Z" fill="#2dffc6"/><rect x="20" y="42" width="24" height="8" rx="2" fill="#7dffe0"/>`, "#06221c"),
  "summit-automations": logo(`<path d="M10 46 L24 22 L34 36 L44 18 L54 46 Z" fill="#7dffe0"/>`, "#041614"),
  "analog-futures": logo(`<circle cx="32" cy="32" r="16" fill="none" stroke="#5ce1ff" stroke-width="5"/><path d="M32 32 L44 24" stroke="#d7fbff" stroke-width="4" stroke-linecap="round"/>`, "#071820"),
  "northwind-studio": logo(`<path d="M32 12 L38 28 L54 28 L41 38 L46 54 L32 44 L18 54 L23 38 L10 28 L26 28 Z" fill="#b6ff4a"/>`, "#0b1a10"),
  "nightshift-agents": logo(`<path d="M38 14 A18 18 0 1 0 50 40 A14 14 0 1 1 38 14 Z" fill="#9af7ff"/>`, "#06141a"),
  "hearth-context": logo(`<path d="M16 46 V30 L32 16 L48 30 V46 Z" fill="#2dffc6"/><rect x="28" y="34" width="8" height="12" fill="#04110e"/>`, "#0c2420"),
  "prompt-foundry": logo(`<rect x="14" y="28" width="36" height="18" rx="4" fill="#3dffe0"/><path d="M22 28 V20 H42 V28" fill="none" stroke="#d9fff6" stroke-width="4"/>`, "#08201c"),
  "willow-desk": logo(`<path d="M32 12 C44 24, 44 40, 32 52 C20 40, 20 24, 32 12 Z" fill="#6dffb0"/>`, "#071810"),
  "harbor-note": logo(`<path d="M14 40 C22 28, 42 28, 50 40" fill="none" stroke="#5ce1ff" stroke-width="5"/><circle cx="32" cy="24" r="7" fill="#d7fbff"/>`, "#071820"),
  "lumen-yard": logo(`<circle cx="32" cy="32" r="10" fill="#e7fff8"/><path d="M32 12 V20 M32 44 V52 M12 32 H20 M44 32 H52" stroke="#2dffc6" stroke-width="4" stroke-linecap="round"/>`, "#0a1c18"),
};

await mkdir(path.join(root, "covers"), { recursive: true });
await mkdir(path.join(root, "logos"), { recursive: true });
for (const [name, svg] of Object.entries(covers)) {
  await writeFile(path.join(root, "covers", `${name}.svg`), svg);
}
for (const [name, svg] of Object.entries(logos)) {
  await writeFile(path.join(root, "logos", `${name}.svg`), svg);
}
console.log(`wrote ${Object.keys(covers).length} covers and ${Object.keys(logos).length} logos`);
