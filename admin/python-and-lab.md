# Python execution and visual laboratory

## Runtime

The Code Explorer offers an editable working copy for Python listings. **Run Python** starts a fresh dedicated Web Worker with CPython 3.13.2 compiled to WebAssembly by Pyodide 0.29.5. The JavaScript, WebAssembly, standard library and package metadata are served from the same GitHub Pages project. The five runtime assets total 12,285,652 uncompressed bytes and load on explicit execution.

The console accepts one input response per line, captures standard output and standard error, and displays Python exceptions. The variable table summarizes up to 40 names after a run. Equal identity numbers within that table refer to the same Python object. Each worker has a fresh temporary filesystem. Editing and reset operate on the student's working copy. The source guide remains available in the reader.

The page starts an eight-second deadline when the interpreter is ready, with a separate 90-second limit for startup. Cancel, timeout and leaving the workspace terminate the worker. The UI limits console output to 64 KiB. Worker isolation keeps ordinary computation off the UI thread. Browser resource limits still apply, including available memory. A new run discards imports, variables and temporary files from a previous run.

Desktop GUI stacks such as Kivy, native subprocesses, local classroom modules and files on the student's computer may be unavailable. The distribution includes the core interpreter and bundled standard library. Individual teaching fragments may require other class definitions, an enclosing function or a separate driver. Tracebacks remain visible for incomplete and intentionally erroneous examples.

## Runtime maintenance

The loader is `docs/python.js`. Its exported `mountRunner(container, sourceString)` mounts a working copy and returns a cleanup function. The owning view calls cleanup on navigation or a listing change. `docs/python-worker.js` sets up standard streams, executes one explicit request and extracts a bounded summary of actual Python variables.

The checked-in runtime requires no package installation for deployment. To restore the exact upstream distribution, run this command from the repository root.

```sh
python tools/fetch_pyodide.py
```

The script verifies the npm tarball's pinned SHA-512, extracts the named files, and installs upstream license notices. To intentionally upgrade, update the version and integrity in the script, check the release's lockfile for Python and Emscripten versions, update their license references, and repeat browser QA. [Pyodide release](https://github.com/pyodide/pyodide/releases/tag/0.29.5) · [Pyodide Web Worker documentation](https://pyodide.org/en/0.29.5/usage/webworker.html) · [Python license](https://github.com/python/cpython/blob/v3.13.2/LICENSE) · [Emscripten license](https://github.com/emscripten-core/emscripten/blob/4.0.9/LICENSE)

## Original instructional simulations

| Demonstration | Guide connection | Adjustable input | Concept shown |
| --- | --- | --- | --- |
| Count the nodes | Session 25 | Three nodes, one node or an empty list | A cursor follows successor references and counts visits. The simplified model represents the empty list with a null head. |
| Compare adjacent values | Session 19 | Mixed order, sorted input or repeated values | An adjacent pair is compared and swapped when necessary. Each pass shortens the active region. |
| Build a four-bit result | Session 27 | Two integers from 0 through 15 and AND, OR or XOR | Each input bit is isolated, combined and placed into the accumulated result. |

Each simulation names the source session, identifies itself as original studio work and links to its guide. It calculates a deterministic sequence of states in JavaScript for the chosen input. The highlighted Python line shows which operation the frame illustrates. The separate Code Explorer runs actual Python.

The `LABS` registry in `docs/lab.js` connects a demonstration identifier with its title, session, Python listing, frame generator and DOM renderer. `renderLab(container, params)` mounts this renderer and returns cleanup. The studio, native expanded dialog and standalone page share these definitions.

* Studio deep link — `./#lab?demo=linked-list`
* Standalone view — `./lab.html?demo=sorting`
* Embedded view — an iframe with `src="./lab.html?demo=bitwise&embed=1"` and a descriptive `title`

External animation integration awaits the owner's selection of a specific repository. Once authorized, review its provenance, redistribution terms, runtime dependencies, accessibility and embedding behavior. An approved simulation can be supplied through a registry entry or a standalone asset with an accessible iframe. Verify its state, controls, keyboard use and loading behavior in all three views.

## Reproduce the browser checks

Use Node.js, Playwright and a Chromium-family browser. If using existing Playwright or Chrome installations, set `NODE_PATH` to the containing node_modules directory and `CHROMIUM_PATH` to the browser executable. Run from the project root.

```sh
node tools/test_learning_tools.cjs
```

By default the test serves the current `docs/` tree on an ephemeral loopback port and closes the server and browser afterward. Set `STUDIO_LIVE_BASE` to the published project URL, including its trailing slash, to use the same tests against GitHub Pages. Set `STUDIO_EVIDENCE` to a repository-relative output filename to save the JSON. The report lists actual console values, run limits, object identity, temporary file behavior, step results, mobile layout, dialog keyboard behavior and uncaught errors. [Local browser evidence](runtime-lab-qa.json)

