// Android's XMLHttpRequest reports progressive text when onprogress is registered.
export function decoder(update) {
  let pending = "",
    answer = "",
    result;
  function read(chunk, final = false) {
    pending += chunk;
    const lines = pending.split("\n");
    pending = final ? "" : lines.pop();
    let changed = false;
    for (const line of lines) {
      if (!line.trim()) continue;
      const event = JSON.parse(line);
      if (event.type === "error")
        throw Error(event.detail || "Could not finish the response.");
      if (event.type === "delta") {
        answer += event.text;
        changed = true;
      }
      if (event.type === "done") result = event.data;
      else if (event.assistant_message) result = event;
    }
    if (changed) update(answer);
    if (final && !result)
      throw Error("The connection ended early. Check History before retrying.");
    return result;
  }
  return read;
}
export function streamRequest(update) {
  return (url, options) =>
    new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const read = decoder(update);
      let offset = 0;
      xhr.open("POST", url);
      xhr.withCredentials = true;
      xhr.setRequestHeader("Accept", "application/x-ndjson");
      xhr.setRequestHeader("Content-Type", "application/json");
      function consume(final) {
        const text = xhr.responseText || "";
        const part = text.slice(offset);
        offset = text.length;
        return read(part, final);
      }
      xhr.onprogress = () => {
        if (xhr.status === 200)
          try {
            consume(false);
          } catch (e) {
            reject(e);
            xhr.abort();
          }
      };
      xhr.onload = () => {
        try {
          const ok = xhr.status === 200;
          const data = ok
            ? consume(true)
            : JSON.parse(xhr.responseText || "{}");
          resolve({ ok, status: xhr.status, json: async () => data });
        } catch (e) {
          reject(e);
        }
      };
      xhr.onerror = () =>
        reject(Error("Connection interrupted. Check History before retrying."));
      xhr.onabort = () =>
        reject(
          Object.assign(Error("Request cancelled"), { name: "AbortError" }),
        );
      options.signal.addEventListener("abort", () => xhr.abort(), {
        once: true,
      });
      xhr.send(options.body);
    });
}
