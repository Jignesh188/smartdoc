// Match the website's 32 ms reveal cadence even if the network buffers deltas.
export function reveal(signal, reduced = () => false) {
  let visible = "",
    target = "",
    timer,
    step = 0,
    finish;
  const listeners = new Set();
  function close() {
    clearTimeout(timer);
    timer = undefined;
    signal.removeEventListener("abort", close);
    finish?.();
    finish = undefined;
  }
  function tick() {
    timer = undefined;
    if (signal.aborted) return close();
    const remaining = target.length - visible.length;
    let end = reduced()
      ? target.length
      : visible.length + (step || Math.max(4, Math.ceil(remaining / 16)));
    if (end < target.length && /[\uD800-\uDBFF]/.test(target[end - 1])) end++;
    visible = target.slice(0, end);
    listeners.forEach((fn) => fn());
    if (visible.length < target.length) timer = setTimeout(tick, 32);
    else if (finish) close();
  }
  function update(text) {
    if (signal.aborted) return;
    target = text;
    if (timer === undefined) timer = setTimeout(tick, 0);
  }
  signal.addEventListener("abort", close, { once: true });
  return {
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    snapshot: () => visible,
    update,
    close,
    async complete(text) {
      if (
        signal.aborted ||
        !text?.startsWith(target) ||
        text.length <= visible.length ||
        reduced()
      )
        return;
      step = Math.max(4, Math.ceil((text.length - visible.length) / 45));
      await new Promise((resolve) => {
        finish = resolve;
        update(text);
      });
    },
  };
}
