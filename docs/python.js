const STARTUP_MS = 90000;
const RUN_MS = 8000;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function button(label, className = "") {
  const node = element("button", className, label);
  node.type = "button";
  return node;
}

/** Mount an editable copy. The owner calls cleanup when leaving this view. */
export function mountRunner(container, source) {
  const original = String(source ?? "");
  const panel = element("section", "studio-python");
  panel.setAttribute("aria-label", "Python workspace");
  const title = element("h3", "", "Python working copy");
  const subtitle = element("p", "tool-hint", "Edit the listing and run it with Python in your browser. Each run starts fresh.");
  const editor = element("textarea", "py-editor");
  editor.setAttribute("aria-label", "Editable Python source");
  editor.setAttribute("autocapitalize", "off");
  editor.spellcheck = false;
  editor.wrap = "off";
  editor.value = original;
  const gutter = element("pre", "py-gutter");
  gutter.setAttribute("aria-hidden", "true");
  const editorWrap = element("div", "py-editor-wrap");
  editorWrap.append(gutter, editor);
  function lineNumbers() {
    gutter.textContent = editor.value.split("\n").map((_, i) => i + 1).join("\n");
    gutter.scrollTop = editor.scrollTop;
  }
  lineNumbers();
  editor.addEventListener("input", lineNumbers);
  editor.addEventListener("scroll", () => { gutter.scrollTop = editor.scrollTop; });

  const primary = button("Run Python", "tool-primary");
  const cancel = button("Cancel");
  const reset = button("Reset copy");
  const copy = button("Copy code");
  const controls = element("div", "tool-controls");
  controls.append(primary, cancel, reset, copy);
  const stdin = element("textarea", "py-stdin");
  stdin.setAttribute("aria-label", "Standard input, one response per line");
  stdin.setAttribute("placeholder", "One response per line");
  stdin.spellcheck = false;
  const more = element("details", "tool-details");
  more.append(element("summary", "", "Program input and runtime limits"), stdin,
    element("p", "tool-hint", "Input is delivered one line at a time. Programs can create temporary files. Desktop windows, OS processes, files from your computer, classroom project modules and optional Python packages may be unavailable. Runs stop after 8 seconds. The console displays up to 64 KiB."));
  const status = element("p", "tool-status", "Ready to run.");
  status.setAttribute("role", "status");
  const consoleTitle = element("h4", "", "Console");
  const consoleText = element("pre", "py-console", "Output appears here.");
  consoleText.tabIndex = 0;
  consoleText.setAttribute("aria-label", "Python console output");
  const stateTitle = element("h4", "", "Program state");
  const state = element("div", "py-state");
  const emptyState = () => state.replaceChildren(element("p", "tool-hint", "Run a program to inspect its named values."));
  emptyState();
  panel.append(title, subtitle, editorWrap, controls, more, status, consoleTitle, consoleText, stateTitle, state);
  container.replaceChildren(panel);

  let worker = null;
  let timer = null;
  let disposed = false;
  let outputSize = 0;
  function finish() {
    clearTimeout(timer);
    worker?.terminate();
    worker = null;
    primary.disabled = false;
    reset.disabled = false;
    cancel.disabled = true;
    editor.readOnly = false;
    stdin.readOnly = false;
  }
  cancel.disabled = true;

  function showState(rows, message) {
    state.replaceChildren();
    if (!rows.length) {
      state.append(element("p", "tool-hint", message || "No named values were available at the end of this run."));
      return;
    }
    const table = element("table");
    const header = table.createTHead().insertRow();
    for (const name of ["Name", "Type", "Value", "Identity"]) {
      const th = element("th", "", name);
      th.scope = "col";
      header.append(th);
    }
    const body = table.createTBody();
    for (const entry of rows) {
      const row = body.insertRow();
      const name = element("th", "", entry.name);
      name.scope = "row";
      row.append(name);
      row.insertCell().textContent = entry.kind;
      const value = row.insertCell();
      value.append(element("code", "", entry.summary));
      if (entry.fields.length) value.append(element("small", "", entry.fields.join(" · ")));
      row.insertCell().textContent = "Object " + entry.reference;
    }
    state.append(element("p", "tool-hint", "Up to 40 names. Matching object numbers identify references to the same Python object in this run."), table);
  }

  function appendOutput(value, channel) {
    // Bound the DOM as well as the worker's byte stream.
    const text = String(value).slice(0, Math.max(0, 81000 - outputSize));
    if (text.length === 0) return;
    outputSize += text.length;
    const node = element("span", channel === "stderr" ? "py-error" : "", text);
    consoleText.append(node);
    consoleText.scrollTop = consoleText.scrollHeight;
  }
  function fail(text) {
    finish();
    status.textContent = text;
  }
  primary.addEventListener("click", () => {
    if (worker || disposed) return;
    const start = performance.now();
    emptyState();
    consoleText.replaceChildren();
    outputSize = 0;
    status.textContent = "Loading the Python runtime…";
    primary.disabled = true;
    reset.disabled = true;
    cancel.disabled = false;
    editor.readOnly = true;
    stdin.readOnly = true;
    try {
      const current = new Worker(new URL("./python-worker.js", import.meta.url), {name: "studio-python"});
      worker = current;
      timer = setTimeout(() => fail("The runtime took too long to load. Try again."), STARTUP_MS);
      let version = "";
      let startedAt = start;
      current.onmessage = ({data}) => {
        if (worker !== current || disposed) return;
        switch (data.type) {
          case "ready":
            version = data.version;
            startedAt = performance.now();
            status.textContent = "Running Python " + version + "…";
            clearTimeout(timer);
            timer = setTimeout(() => fail("Execution stopped at the 8-second limit."), RUN_MS);
            break;
          case "stream":
            appendOutput(data.text, data.channel);
            break;
          case "truncated":
            appendOutput("\n[64 KiB console limit reached]\n", "stderr");
            break;
          case "failure":
            appendOutput(data.error, "stderr");
            fail("Python could not complete this run. See the console.");
            break;
          case "result": {
            if (data.error) appendOutput("\n" + data.error, "stderr");
            else if (!consoleText.textContent) consoleText.textContent = "Program completed without console output.";
            showState(data.variables, data.inspectError);
            const elapsed = ((performance.now() - startedAt) / 1000).toFixed(2);
            finish();
            status.textContent = data.error ? "Python reported an error. See the console." :
              "Completed in " + elapsed + " s with Python " + version + ".";
            break;
          }
        }
      };
      current.onerror = event => {
        if (worker !== current || disposed) return;
        appendOutput(event.message || "The Python worker closed unexpectedly.", "stderr");
        fail("Python could not start. Reload and try again.");
      };
      current.postMessage({source: editor.value, stdin: stdin.value});
    } catch (error) {
      appendOutput(String(error), "stderr");
      fail("This browser could not start a Python worker.");
    }
  });

  cancel.addEventListener("click", () => fail("Run cancelled."));
  reset.addEventListener("click", () => {
    editor.value = original;
    editor.scrollTop = 0;
    editor.scrollLeft = 0;
    lineNumbers();
    status.textContent = "Original listing restored.";
    consoleText.textContent = "Output appears here.";
    emptyState();
  });
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(editor.value);
      status.textContent = "Working copy copied.";
    } catch {
      editor.focus();
      editor.select();
      status.textContent = "Code selected. Use your browser’s Copy command.";
    }
  });
  return () => {
    disposed = true;
    finish();
    panel.remove();
  };
}

