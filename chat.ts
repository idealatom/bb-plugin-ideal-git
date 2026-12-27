import { shaPattern } from "./git";

const message = "[data-message-column] [data-markdown-preview]";
const hash = /(?<![\p{L}\p{N}_/#-])[a-f0-9]{7,40}(?![\p{L}\p{N}_/-])/giu;

export function hashRanges(node: Text): Range[] {
  const parent = node.parentElement;
  if (!parent || parent.closest("a,button,pre,textarea,[contenteditable=true],[role=button]"))
    return [];
  const code = parent.closest("code");
  if (code && !shaPattern.test(code.textContent)) return [];
  const ranges: Range[] = [];
  for (const m of node.data.matchAll(hash)) {
    if (!code && m[0].length < 40 && !/[a-f]/i.test(m[0])) continue;
    const range = new Range();
    range.setStart(node, m.index);
    range.setEnd(node, m.index + m[0].length);
    ranges.push(range);
  }
  return ranges;
}

// Leave React's text nodes intact, including while a reply is streaming.
export function watchChat(pane: Element, open: (sha: string) => void) {
  const highlight = CSS.highlights.get("gp-commit") ?? new Highlight();
  CSS.highlights.set("gp-commit", highlight);
  const marked = new Map<Text, Range[]>();
  function scan(root: Node) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n: Node | null = root; n; n = walker.nextNode()) {
      if (!(n instanceof Text) || n.length < 7 || !n.parentElement?.closest(message)) continue;
      if (marked.has(n)) continue;
      const ranges = hashRanges(n);
      if (ranges.length) {
        marked.set(n, ranges);
        ranges.forEach((r) => highlight.add(r));
      }
    }
  }
  function forget(node: Text) {
    marked.get(node)?.forEach((r) => highlight.delete(r));
    marked.delete(node);
  }
  const observer = new MutationObserver((records) => {
    for (const n of marked.keys()) if (!pane.contains(n)) forget(n);
    for (const record of records) {
      if (record.target instanceof Text) {
        forget(record.target);
        scan(record.target);
      } else {
        record.addedNodes.forEach(scan);
      }
    }
  });
  pane.querySelectorAll(message).forEach(scan);
  observer.observe(pane, { childList: true, characterData: true, subtree: true });

  function hit(event: MouseEvent) {
    if (!(event.target instanceof Element) || !event.target.closest(message)) return;
    const { clientX: x, clientY: y } = event;
    const pos = document.caretPositionFromPoint(x, y);
    if (!(pos?.offsetNode instanceof Text)) return;
    return marked
      .get(pos.offsetNode)
      ?.find(
        (r) =>
          pos.offset >= r.startOffset &&
          pos.offset <= r.endOffset &&
          [...r.getClientRects()].some(
            (box) => x >= box.left && x <= box.right && y >= box.top && y <= box.bottom,
          ),
      );
  }

  const controller = new AbortController();
  let pointing: Element | null = null;
  function point(next: Element | null) {
    if (next === pointing) return;
    pointing?.classList.remove("gp-pointing");
    pointing = next;
    pointing?.classList.add("gp-pointing");
  }
  pane.addEventListener(
    "pointermove",
    (e) => {
      point(e instanceof MouseEvent && e.target instanceof Element && hit(e) ? e.target : null);
    },
    { signal: controller.signal },
  );
  pane.addEventListener(
    "click",
    (e) => {
      if (!(e instanceof MouseEvent) || e.defaultPrevented || !document.getSelection()?.isCollapsed)
        return;
      const sha = hit(e)?.toString();
      if (sha && shaPattern.test(sha)) open(sha.toLowerCase());
    },
    { signal: controller.signal },
  );
  return () => {
    controller.abort();
    observer.disconnect();
    point(null);
    marked.forEach((_, n) => forget(n));
    if (!highlight.size) CSS.highlights.delete("gp-commit");
  };
}
