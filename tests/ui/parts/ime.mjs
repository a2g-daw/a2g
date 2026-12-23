/* Names typed through an input method. No real one can be driven from here. The first
   half has the browser compose for real (`Input.imeSetComposition`), so its events and
   `isComposing` are its own. The second half sends made-up events in the order in which
   WebKit, the web view on macOS, is known to report them. */
import { appUrl, box, check, click, ev, key, mouse, send, sleep } from "../browser.mjs";

await send("Page.navigate", { url: appUrl });
await sleep(2000);
await ev(
  "for (const t of ['compositionstart','compositionend','keydown']) addEventListener(t,e=>(window.seen??=[]).push(t+(e.key?':'+e.key+':'+e.isComposing:'')),true)",
);
const seen = () => ev("(window.seen??[]).splice(0).join(' ')"),
  compose = (t) => send("Input.imeSetComposition", { text: t, selectionStart: t.length, selectionEnd: t.length }),
  // An ordinary key code, so that only `isComposing` can tell.
  imeKey = async (k) => {
    for (const type of ["rawKeyDown", "keyUp"])
      await send("Input.dispatchKeyEvent", { type, key: k, code: k, windowsVirtualKeyCode: { Enter: 13, Escape: 27 }[k] });
    await sleep(60);
  };
{
  const r = await box(".arrangement .ruler");
  await click(r.l + (8 * r.w) / 64, r.y);
  await key("M", "KeyM", 8);
}
for (const { what, input, label, before, undoes } of [
  { what: "track", input: "input.tname", label: "[data-track=piano] .tname", before: "Piano", undoes: "Rename track" },
  { what: "marker", input: "input.marker", label: ".arrangement .marker", before: "1", undoes: "Rename marker" },
]) {
  const name = () => ev(`document.querySelector('${label}').textContent`),
    value = () => ev(`document.querySelector('${input}')?.value ?? null`),
    undo = () => key("z", "KeyZ", 4),
    undoTip = () => ev("document.querySelector('.toolbar [aria-label=\"Undo\"]').title"),
    open = async () => {
      const b = await box(label);
      for (const clickCount of [1, 2]) {
        await mouse("mousePressed", b.x, b.y, { clickCount });
        await mouse("mouseReleased", b.x, b.y, { clickCount });
      }
      await sleep(100);
      await seen();
    };

  // Composed by the browser.
  await open();
  await compose("さび");
  await imeKey("Enter");
  const events = await seen();
  check(`${what}: the Enter comes while composing`, events.includes("compositionstart") && events.includes("keydown:Enter:true"), events);
  check(`${what}: ...and leaves the field open`, (await value()) === "さび", await value());
  check(`${what}: ...with nothing renamed`, !(await undoTip()).startsWith(`Undo ${undoes}`), await undoTip());
  await imeKey("Escape");
  check(`${what}: Escape while composing leaves it open too`, (await value()) !== null, await seen());
  await send("Input.insertText", { text: "サビ" });
  check(`${what}: accepting the text is not confirming the name`, (await value()) === "サビ" && (await seen()).includes("compositionend"));
  await key("Enter");
  check(`${what}: the next plain Enter confirms`, (await value()) === null && (await name()) === "サビ", await name());
  check(`${what}: ...in one step`, (await undoTip()).startsWith(`Undo ${undoes}`), await undoTip());
  await undo();
  check(`${what}: ...that one undo takes back`, (await name()) === before, await name());

  await open();
  await compose("さび");
  await imeKey("Escape");
  await compose("");
  await key("Escape");
  check(`${what}: Escape after composing cancels the rename`, (await value()) === null && (await name()) === before, await name());

  // As WebKit does: the composition has ended when the Enter arrives, with key code 229.
  await open();
  const fire = (init) => ev(`document.querySelector('${input}').dispatchEvent(new ${init})`);
  const enter = (extra) => fire(`KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true,${extra}})`);
  await fire("CompositionEvent('compositionstart',{bubbles:true})");
  await enter("isComposing:true");
  check(`${what}: a made-up Enter with isComposing is ignored`, (await value()) !== null);
  await ev(`document.querySelector('${input}').value='歌'`);
  await fire("CompositionEvent('compositionend',{bubbles:true,data:'歌'})");
  await enter("isComposing:false,keyCode:229");
  check(`${what}: so is WebKit's, after the end, with key code 229`, (await value()) === "歌", await value());
  await enter("isComposing:false,keyCode:13");
  await sleep(60);
  check(`${what}: ...and the plain one after it confirms`, (await value()) === null && (await name()) === "歌", await name());
  await undo();
}
