const studioURL = new URL("./", import.meta.url);
const standaloneURL = new URL("./lab.html", import.meta.url);

function el(tag, cls = "", text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

function makeButton(label, cls = "") {
  const button = el("button", cls, label);
  button.type = "button";
  return button;
}

function linkedFrames(preset) {
  const values = preset === "empty" ? [] : preset === "single" ? ["apple"] : ["apple", "banana", "grape"];
  const frames = [];
  const frame = (line, index, count, note) => frames.push({line, index, count, values, note});
  frame(1, -1, null, "Start with a reference named head. Each node has a link to its successor.");
  frame(2, values.length ? 0 : -1, null, values.length ? "current now refers to the first node." : "An empty input has head set to None.");
  frame(3, values.length ? 0 : -1, 0, "Set the running count to zero before visiting any nodes.");
  for (let index = 0; index < values.length; index++) {
    frame(4, index, index, "current refers to " + values[index] + ", so the loop body can run.");
    frame(5, index, index + 1, "Count " + values[index] + ". The cursor still refers to this node.");
    frame(6, index + 1 < values.length ? index + 1 : -1, index + 1,
      index + 1 < values.length ? "Follow next to " + values[index + 1] + ". The links stay in place." : "The last node has next set to None. The cursor has reached the end.");
  }
  frame(4, -1, values.length, "current is None. The loop exits.");
  frame(7, -1, values.length, "Return " + values.length + ", the number of nodes visited.");
  return frames;
}

function sortFrames(preset) {
  const values = preset === "equal" ? [3, 1, 3, 2] : preset === "ordered" ? [1, 2, 3, 4] : [6, 2, 5, 1];
  const frames = [];
  const frame = (line, end, index, note) => frames.push({line, values: [...values], end, index, note});
  frame(1, values.length - 1, null, "Start with four values. One pass moves the largest remaining value to the end of the active region.");
  for (let end = values.length - 1; end > 0; end--) {
    frame(2, end, null, "This pass compares adjacent values through index " + end + ".");
    for (let index = 0; index < end; index++) {
      const left = values[index], right = values[index + 1];
      frame(3, end, index, "Choose adjacent indexes " + index + " and " + (index + 1) + ".");
      frame(4, end, index, left + " > " + right + " is " + (left > right ? "True. Swap this pair next." : "False. Keep their order."));
      if (left > right) {
        [values[index], values[index + 1]] = [right, left];
        frame(5, end, index, "Assign both values together. " + right + " now precedes " + left + ".");
      }
    }
  }
  frame(6, -1, null, "Every pass is complete. Return the values in ascending order.");
  return frames;
}

function bitFrames(options) {
  const {left, right, op} = options;
  const frames = [];
  let result = 0;
  const frame = (line, bit, processed, note) => frames.push({line, bit, processed, left, right, op, result, note});
  frame(1, null, 0, "Start with four-bit operands. Bit zero is the rightmost column.");
  frame(2, null, 0, "Set the accumulator to zero. Each loop iteration fills one bit.");
  for (let bit = 0; bit < 4; bit++) {
    const a = (left >> bit) & 1, b = (right >> bit) & 1;
    const combined = op === "&" ? a & b : op === "|" ? a | b : a ^ b;
    frame(3, bit, bit, "Select bit " + bit + ", whose place value is " + (1 << bit) + ".");
    frame(4, bit, bit, "Shift both inputs right by " + bit + " and mask with 1 to read " + a + " and " + b + ".");
    frame(5, bit, bit, a + " " + op + " " + b + " gives the bit " + combined + ".");
    result |= combined << bit;
    frame(6, bit, bit + 1, "Shift that bit back into column " + bit + ". The accumulator now holds " + result + ".");
  }
  frame(7, null, 4, "The four columns give " + left + " " + op + " " + right + " = " + result + ".");
  return frames;
}

function chip(label, text) {
  const box = el("div", "lab-chip");
  box.append(el("span", "", label), el("strong", "", text));
  return box;
}

function drawLinked(frame) {
  const view = el("div", "lab-state-view");
  const row = el("div", "lab-chain");
  frame.values.forEach((value, index) => {
    const card = el("div", "lab-node" + (index === frame.index ? " is-current" : ""));
    card.append(el("small", "", "Node " + (index + 1)), el("strong", "", value),
      el("span", "", "next · " + (frame.values[index + 1] || "None")));
    row.append(card);
    const arrow = el("span", "lab-link", "→");
    arrow.setAttribute("aria-hidden", "true");
    row.append(arrow);
  });
  row.append(el("div", "lab-null" + (frame.index === -1 && frame.line > 1 ? " is-current" : ""), "None"));
  const vars = el("div", "lab-vars");
  vars.append(chip("current", frame.line === 1 ? "unassigned" : frame.values[frame.index] || "None"),
    chip("count", frame.count == null ? "unassigned" : String(frame.count)));
  view.append(row, vars);
  return view;
}

function drawSort(frame) {
  const view = el("div", "lab-state-view");
  const chart = el("div", "sort-chart");
  frame.values.forEach((value, index) => {
    const selected = frame.index != null && [frame.index, frame.index + 1].includes(index);
    const item = el("div", "sort-col" + (selected ? " is-current" : "") + (index > frame.end ? " is-placed" : ""));
    item.append(el("span", "sort-value", String(value)));
    const bar = el("div", "sort-bar");
    bar.style.height = (20 + 9 * value) + "px";
    item.append(bar, el("small", "", "[" + index + "]"));
    chart.append(item);
  });
  const vars = el("div", "lab-vars");
  vars.append(chip("i", frame.index == null ? "—" : String(frame.index)), chip("end", frame.end < 0 ? "finished" : String(frame.end)));
  view.append(chart, vars);
  return view;
}

function drawBits(frame) {
  const view = el("div", "lab-state-view");
  const grid = el("div", "bits-board");
  for (const [title, number, isOutput] of [["left", frame.left, false], ["right", frame.right, false], ["result", frame.result, true]]) {
    grid.append(el("span", "bits-label", title));
    for (let bit = 3; bit >= 0; bit--) {
      const pending = isOutput && bit >= frame.processed;
      const cell = el("span", "bits-cell" + (bit === frame.bit ? " is-current" : ""), pending ? "·" : String((number >> bit) & 1));
      cell.setAttribute("aria-label", title + " bit " + bit + (pending ? " pending" : " is " + cell.textContent));
      grid.append(cell);
    }
  }
  const vars = el("div", "lab-vars");
  vars.append(chip("operator", frame.op), chip("result", String(frame.result)));
  view.append(grid, vars);
  return view;
}

const LABS = {
  "linked-list": {
    title: "Linked lists", heading: "Count the nodes", session: 25,
    description: "Trace a cursor through a chain and watch the count change.",
    presets: [["three", "Three nodes"], ["single", "One node"], ["empty", "Empty list"]],
    code: () => ["def count_nodes(head):", "    current = head", "    count = 0", "    while current is not None:", "        count += 1", "        current = current.next", "    return count"],
    frames: linkedFrames, draw: drawLinked,
  },
  sorting: {
    title: "Sorting", heading: "Compare adjacent values", session: 19,
    description: "Step through bubble sort and track the indexes on each pass.",
    presets: [["mixed", "Mixed order"], ["ordered", "Already sorted"], ["equal", "Repeated values"]],
    code: () => ["def bubble_sort(values):", "    for end in range(len(values) - 1, 0, -1):", "        for i in range(end):", "            if values[i] > values[i + 1]:", "                values[i], values[i + 1] = values[i + 1], values[i]", "    return values"],
    frames: sortFrames, draw: drawSort,
  },
  bitwise: {
    title: "Bitwise operations", heading: "Build a four-bit result", session: 27,
    description: "Read each pair of bits and place the result back into its column.",
    code: ({op}) => ["def combine(left, right):", "    result = 0", "    for bit in range(4):", "        a, b = (left >> bit) & 1, (right >> bit) & 1", "        value = a " + op + " b", "        result |= value << bit", "    return result"],
    frames: bitFrames, draw: drawBits,
  },
};

function labeledSelect(text, choices, value, onChange) {
  const label = el("label", "lab-field");
  label.append(el("span", "", text));
  const select = el("select");
  select.setAttribute("aria-label", text);
  for (const [id, name] of choices) select.add(new Option(name, id));
  select.value = value;
  select.addEventListener("change", () => onChange(select.value));
  label.append(select);
  return label;
}

export function renderLab(container, params = {}) {
  const read = key => typeof params?.get === "function" ? params.get(key) : params[key];
  let current = Object.hasOwn(LABS, read("demo")) ? read("demo") : "linked-list";
  const panel = el("section", "studio-lab");
  const nav = el("div", "lab-selector");
  nav.setAttribute("role", "group");
  nav.setAttribute("aria-label", "Demonstration");
  const content = el("div", "lab-content");
  if (!read("standalone") && !read("embed")) panel.append(el("h1", "lab-page-title", "Visual learning lab"));
  panel.append(nav, content);
  container.replaceChildren(panel);
  const navButtons = {};
  for (const [id, definition] of Object.entries(LABS)) {
    const button = makeButton(definition.title);
    navButtons[id] = button;
    button.addEventListener("click", () => {
      if (id !== current) { current = id; mount(); }
    });
    nav.append(button);
  }
  const dialog = el("dialog", "lab-dialog");
  dialog.setAttribute("aria-label", "Expanded visual laboratory");
  let expanded = false;
  dialog.addEventListener("close", () => {
    expanded = false;
    container.append(panel);
    const trigger = panel.querySelector(".lab-modes button");
    if (trigger) {
      trigger.textContent = "Expand lab";
      trigger.setAttribute("aria-pressed", "false");
      trigger.focus();
    }
    dialog.remove();
  });
  function mount() {
    const lab = LABS[current];
    for (const [id, button] of Object.entries(navButtons)) button.setAttribute("aria-pressed", String(id === current));
    const header = el("div", "lab-head");
    const heading = el("div");
    heading.append(el("p", "lab-kicker", "Original studio simulation · Session " + lab.session),
      el("h2", "", lab.heading), el("p", "tool-hint", lab.description));
    const modes = el("div", "tool-controls lab-modes");
    const expand = makeButton(expanded ? "Exit expanded view" : "Expand lab");
    expand.setAttribute("aria-pressed", String(expanded));
    expand.addEventListener("click", () => {
      if (expanded) { dialog.close(); return; }
      expanded = true;
      document.body.append(dialog);
      dialog.append(panel);
      dialog.showModal();
      expand.textContent = "Exit expanded view";
      expand.setAttribute("aria-pressed", "true");
      expand.focus();
    });
    const popout = el("a", "", "Standalone view");
    const url = new URL(standaloneURL);
    url.searchParams.set("demo", current);
    popout.href = url.href;
    popout.target = "_blank";
    popout.rel = "noopener";
    if (!read("standalone")) modes.append(expand, popout);
    header.append(heading, modes);

    const fields = el("div", "lab-fields");
    let settings = lab.presets ? lab.presets[0][0] : {left: 10, right: 6, op: "&"};
    if (lab.presets) {
      fields.append(labeledSelect("Input", lab.presets, settings, value => { settings = value; restart(); }));
    } else {
      for (const name of ["left", "right"]) {
        const choices = Array.from({length: 16}, (_, i) => [String(i), String(i)]);
        fields.append(labeledSelect(name === "left" ? "Left operand" : "Right operand", choices, String(settings[name]), value => {settings[name] = Number(value); restart();}));
      }
      fields.append(labeledSelect("Operator", [["&", "AND (&)"], ["|", "OR (|)"], ["^", "XOR (^)"]], settings.op, value => { settings.op = value; restart(); }));
    }

    const board = el("div", "lab-board");
    const figure = el("figure", "lab-figure");
    const caption = el("figcaption", "", "Program state");
    const state = el("div");
    figure.append(caption, state);
    const listing = el("div", "lab-listing");
    listing.append(el("h3", "", "Corresponding Python"));
    const lines = el("ol");
    listing.append(lines);
    board.append(figure, listing);
    const note = el("p", "lab-note");
    note.setAttribute("aria-live", "polite");
    const step = el("span", "lab-step");
    const previous = makeButton("Previous");
    const next = makeButton("Next step", "tool-primary");
    const reset = makeButton("Reset");
    const controls = el("div", "lab-controls");
    const actions = el("div", "tool-controls");
    actions.append(previous, next, reset);
    controls.append(step, actions);
    const source = el("a", "lab-source", "Read the Session " + lab.session + " guide");
    source.href = new URL("#workspace?guide=s" + lab.session + "-comprehensive", studioURL).href;
    if (read("embed")) { source.target = "_blank"; source.rel = "noopener"; }
    content.replaceChildren(header, fields, board, note, controls, source);

    let frames;
    let index;
    function renderFrame() {
      const frame = frames[index];
      step.textContent = "Step " + (index + 1) + " of " + frames.length;
      previous.disabled = index === 0;
      next.disabled = index === frames.length - 1;
      reset.disabled = index === 0;
      state.replaceChildren(lab.draw(frame));
      note.textContent = frame.note;
      [...lines.children].forEach((line, i) => {
        const active = i + 1 === frame.line;
        line.classList.toggle("is-line", active);
        if (active) line.setAttribute("aria-current", "step");
        else line.removeAttribute("aria-current");
      });
    }
    function restart() {
      frames = lab.frames(settings);
      index = 0;
      lines.replaceChildren(...lab.code(settings).map(text => {
        const line = el("li");
        line.append(el("code", "", text));
        return line;
      }));
      renderFrame();
    }
    previous.addEventListener("click", () => { if (index > 0) { index--; renderFrame(); } });
    next.addEventListener("click", () => { if (index < frames.length - 1) { index++; renderFrame(); } });
    reset.addEventListener("click", () => { index = 0; renderFrame(); });
    restart();
  }
  mount();
  return () => {
    dialog.remove();
    panel.remove();
  };
}

