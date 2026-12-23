// Drags on the ruler that are held at the edge of the view scroll it.
import { CLIP, appUrl, box, check, click, clickOn, ev, key, mouse, send, sleep, text } from "../browser.mjs";

await send("Page.navigate", { url: appUrl });
await sleep(2000);
const undo = () => key("z", "KeyZ", 4),
  tip = () => ev("document.querySelector('.toolbar [aria-label=\"Undo\"]').title");
/** One of the two views: how it is scrolled, and what its ruler shows, in beats. */
const viewOf = (sel, inset) => {
  const at = () =>
    ev(
      `(()=>{const v=document.querySelector('${sel}'),b=v.getBoundingClientRect(),r=v.querySelector('.ruler').getBoundingClientRect(),beat=r.width/64,l=v.querySelector('.ruler .loop'),n=(e,k)=>parseFloat(e.style[k])/beat;return{sl:v.scrollLeft,left:b.left+${inset},right:b.left+v.clientWidth,zero:r.left,y:r.top+r.height*0.7,beat,loop:l&&{start:n(l,'left'),end:n(l,'left')+n(l,'width')},markers:Object.fromEntries([...v.querySelectorAll('.marker')].map(m=>[m.getAttribute('aria-label').slice(7),n(m,'left')]))}})()`,
    );
  const scrollTo = async (x) => {
    await ev(`document.querySelector('${sel}').scrollLeft=${x}`);
    await sleep(120);
  };
  return { at, scrollTo, sel };
};
const go = async (from, to, y) => {
  await mouse("mousePressed", from, y);
  for (let i = 1; i <= 4; i++) await mouse("mouseMoved", from + ((to - from) * i) / 4, y);
};
const near = (a, b, by = 0.51) => Math.abs(a - b) <= by;
const f = (v) => (typeof v === "number" ? v.toFixed(2) : JSON.stringify(v));
/** Whether the view stands still now. */
const still = async (v) => {
  const a = (await v.at()).sl;
  await sleep(200);
  return (await v.at()).sl === a;
};

const arr = viewOf(".arrangement", 248);
for (let i = 0; i < 3; i++) await clickOn('.bar [aria-label="Zoom in"]');
await arr.scrollTo(0);

// The loop, to the right.
{
  const s = await arr.at(),
    x = s.right - 4;
  await go(s.left + 300, x, s.y);
  await sleep(700);
  const m = await arr.at();
  check("a loop drag held at the right edge scrolls the view", m.sl > s.sl + 60, `${s.sl} -> ${m.sl}`);
  await mouse("mouseReleased", x, s.y);
  await sleep(80);
  const e = await arr.at();
  check("...and ends under the pointer", near(e.loop.end, (x - e.zero) / e.beat), `${f(e.loop.end)}, pointer ${f((x - e.zero) / e.beat)}`);
  check("...from where it began", near(e.loop.start, 300 / s.beat), f(e.loop.start));
  check("releasing stops the scrolling", await still(arr));
  // Its left edge, to the left.
  await arr.scrollTo(400);
  const a = await arr.at();
  await go(a.zero + a.loop.end * a.beat, a.left + 4, a.y);
  await sleep(700);
  await mouse("mouseReleased", a.left + 4, a.y);
  await sleep(80);
  const b = await arr.at();
  check("a loop edge held at the left scrolls back", b.sl < a.sl - 60, `${a.sl} -> ${b.sl}`);
  check(
    "...and lands under the pointer",
    [b.loop.start, b.loop.end].some((v) => near(v, (a.left + 4 - b.zero) / b.beat)),
    f(b.loop),
  );
}
// To the very end.
{
  await arr.scrollTo(1e6);
  const s = await arr.at();
  await arr.scrollTo(s.sl - 60);
  await go(s.right - 200, s.right + 60, s.y);
  await sleep(500);
  const e = await arr.at();
  check("it stops at the end of the timeline", e.sl === s.sl && e.loop.end === 64, `${e.sl}, ${f(e.loop.end)}`);
  await mouse("mouseReleased", s.right + 60, s.y);
  await arr.scrollTo(0);
}
// An unmoving press at the edge.
{
  const s = await arr.at();
  await mouse("mousePressed", s.right - 4, s.y);
  await sleep(400);
  check("a press at the edge without a drag does not scroll", (await arr.at()).sl === s.sl);
  await mouse("mouseReleased", s.right - 4, s.y);
  await key("Home", "Home");
}

// A marker.
const addAt = async (v, beat) => {
  const s = await v.at();
  await click(s.zero + beat * s.beat, s.y);
  await key("M", "KeyM", 8);
};
await addAt(arr, 6);
const marker = (v) => box(`${v.sel} .marker[aria-label^="Marker 1"]`);
{
  const s = await arr.at(),
    m = await marker(arr),
    x = s.right - 4,
    grab = m.x - m.l;
  await go(m.x, x, m.y);
  await sleep(700);
  const h = await arr.at();
  check("a marker held at the right edge scrolls the view", h.sl > s.sl + 60, `${s.sl} -> ${h.sl}`);
  check("...and has moved with it", near(h.markers[1], (x - grab - h.zero) / h.beat, 0.8), f(h.markers));
  const r = await box(".arrangement .readout");
  check("...with its position in sight", r.l > h.left && r.l + r.w <= h.right, `${r.l} + ${r.w}, up to ${h.right}`);
  await mouse("mouseReleased", x, m.y);
  await sleep(80);
  const e = await arr.at();
  check("...and lands under the pointer", near(e.markers[1], (x - grab - e.zero) / e.beat), `${f(e.markers)}, pointer ${f((x - grab - e.zero) / e.beat)}`);
  check("...as one step", (await tip()).startsWith("Undo Move marker") && (await still(arr)), await tip());
  await undo();
  check("one undo puts it back", near((await arr.at()).markers[1], 6, 0.01));
}
{
  await arr.scrollTo(0);
  const s = await arr.at(),
    m = await marker(arr),
    x = s.right - 4;
  await go(m.x, x, m.y);
  await sleep(400);
  await key("Escape");
  check("Escape while it scrolls puts the marker back", near((await arr.at()).markers[1], 6, 0.01));
  check("...and stops the scrolling", await still(arr));
  await mouse("mouseReleased", x, m.y);
}
// The playhead, by its handle.
{
  await arr.scrollTo(0);
  const s = await arr.at();
  const beats = async () => {
    const [b, q, t] = (await text(".pos b")).split(".").map(Number);
    return (b - 1) * 4 + q - 1 + t / 480;
  };
  await click(s.zero + 10 * s.beat, s.y);
  await go(s.zero + 10 * s.beat, s.right - 4, s.y);
  await sleep(500);
  await mouse("mouseReleased", s.right - 4, s.y);
  await sleep(80);
  const e = await arr.at();
  check("the playhead scrolls it as well", e.sl > s.sl + 40, `${s.sl} -> ${e.sl}`);
  check("...and is under the pointer", near(await beats(), (s.right - 4 - e.zero) / e.beat, 0.1), await text(".pos b"));
}
// While playing, the view follows the drag and not the playhead.
{
  await arr.scrollTo(0);
  const s = await arr.at();
  await click(s.zero + 1 * s.beat, s.y);
  await arr.scrollTo(600);
  await mouse("mousePressed", s.left + 200, s.y);
  await mouse("mouseMoved", s.left + 300, s.y);
  await key(" ", "Space");
  await sleep(400);
  const e = await arr.at();
  check("playing does not page away from a loop drag", near(e.sl, 600, 1), e.sl);
  await mouse("mouseReleased", s.left + 300, s.y);
  await key(" ", "Space");
}

// The piano roll's ruler.
await clickOn(CLIP("bass", 0));
await clickOn(".tabs button:nth-child(2)");
await sleep(200);
{
  const roll = viewOf(".roll", 64);
  await roll.scrollTo(0);
  const s = await roll.at(),
    x = s.right - 4;
  await go(s.left + 500, x, s.y);
  await sleep(600);
  await mouse("mouseReleased", x, s.y);
  await sleep(80);
  const e = await roll.at();
  check("the piano roll's ruler scrolls the roll", e.sl > s.sl + 60, `${s.sl} -> ${e.sl}`);
  check("...and the loop ends under the pointer", near(e.loop.end, (x - e.zero) / e.beat), f(e.loop));
  await roll.scrollTo(0);
  const m = await marker(roll),
    t = await roll.at();
  await go(m.x, x, m.y);
  await sleep(600);
  await mouse("mouseReleased", x, m.y);
  await sleep(80);
  const g = await roll.at();
  check("...so does a marker there", g.sl > t.sl + 60 && near(g.markers[1], (x - g.zero) / g.beat), `${g.sl}, ${f(g.markers)}`);
}
