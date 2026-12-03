/* Each worker runs one explicit request and is terminated by the controller. */
const OUTPUT_LIMIT = 65536;
const INSPECT = `
def __studio_snapshot(namespace):
    import itertools, json, reprlib
    rows = []
    references = {}
    preview = reprlib.Repr()
    preview.maxlevel = 2
    preview.maxstring = preview.maxother = 100
    for name, value in namespace.items():
        if name.startswith("__"):
            continue
        kind = type(value)
        ref = references.setdefault(id(value), len(references) + 1)
        if kind in (str, int, float, bool, list, tuple, dict, set, bytes, type(None)):
            summary = preview.repr(value)
        elif kind is type:
            summary = value.__qualname__
        else:
            summary = "<" + kind.__name__ + ">"
        fields = []
        if hasattr(value, "__dict__") and kind not in (type, type(json), type(lambda: None)):
            for key, item in itertools.islice(vars(value).items(), 5):
                if type(item) in (str, int, float, bool, type(None)):
                    info = preview.repr(item)
                else:
                    link = references.setdefault(id(item), len(references) + 1)
                    info = "object " + str(link)
                fields.append(str(key)[:40] + " = " + info)
        rows.append(dict(name=name[:80], kind=kind.__name__[:80], summary=summary[:200],
                         reference=ref, fields=fields))
        if len(rows) >= 40:
            break
    return json.dumps(rows)
__studio_snapshot(__studio_namespace)
`;

self.onmessage = async ({data}) => {
  let runtime;
  let namespace;
  let remaining = OUTPUT_LIMIT;
  let truncated = false;
  const chunks = {stdout: "", stderr: ""};
  const sentFirst = {stdout: false, stderr: false};
  const decoders = {stdout: new TextDecoder(), stderr: new TextDecoder()};
  const send = (type, payload = {}) => self.postMessage({type, ...payload});
  function flush(channel) {
    if (chunks[channel]) {
      send("stream", {channel, text: chunks[channel]});
      chunks[channel] = "";
      sentFirst[channel] = true;
    }
  }
  function stream(channel) {
    return (bytes) => {
      const size = Math.min(bytes.length, remaining);
      if (size) {
        chunks[channel] += decoders[channel].decode(bytes.subarray(0, size), {stream: true});
        remaining -= size;
        if (!sentFirst[channel] || chunks[channel].length >= 1024) flush(channel);
      }
      if (size < bytes.length && !truncated) {
        truncated = true;
        flush(channel);
        send("truncated");
      }
      return bytes.length;
    };
  }
  try {
    const indexURL = new URL("./vendor/pyodide/", self.location.href).href;
    const {loadPyodide} = await import(indexURL + "pyodide.mjs");
    runtime = await loadPyodide({indexURL, fullStdLib: false});
    runtime.setStdout({write: stream("stdout")});
    runtime.setStderr({write: stream("stderr")});
    const input = data.stdin === "" ? [] : data.stdin.replace(/\r\n?/g, "\n").split("\n");
    runtime.setStdin({stdin: () => input.shift()});
    namespace = runtime.runPython("dict(__name__='__main__', __file__='studio.py')");
    runtime.globals.set("__studio_namespace", namespace);
    send("ready", {version: runtime.runPython("import sys; sys.version.split()[0]")});
    let error = "";
    try {
      const value = await runtime.runPythonAsync(data.source, {globals: namespace, filename: "studio.py"});
      value?.destroy?.();
    } catch (failure) {
      error = String(failure).slice(-12000);
    }
    let variables = [];
    let inspectError = "";
    try {
      variables = JSON.parse(runtime.runPython(INSPECT));
    } catch {
      inspectError = "Variable inspection was unavailable for this program.";
    }
    for (const channel of ["stdout", "stderr"]) {
      chunks[channel] += decoders[channel].decode();
      flush(channel);
    }
    send("result", {error, variables, inspectError});
  } catch (failure) {
    send("failure", {error: String(failure).slice(-12000)});
  } finally {
    namespace?.destroy();
    self.close();
  }
};

