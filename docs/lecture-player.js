import { clock, icon } from "./common.js";
let apiRequest;
function loadAPI() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!apiRequest)
    apiRequest = new Promise((resolve, reject) => {
      const tag = document.createElement("script");
      const fail = () => {
        clearTimeout(timer);
        apiRequest = null;
        tag.remove();
        reject(new Error("The YouTube player could not connect."));
      };
      const timer = setTimeout(fail, 12500);
      window.onYouTubeIframeAPIReady = () => {
        clearTimeout(timer);
        resolve(window.YT);
      };
      tag.onerror = fail;
      tag.src = "https://www.youtube.com/iframe_api";
      document.head.append(tag);
    });
  return apiRequest;
}
export function lecturePlayer(host, video, initial, onPosition) {
  let seconds = initial || 0,
    player,
    loading = false,
    ready = false,
    closed = false,
    pending = null,
    retryTarget = initial || null,
    suppressUntil = 0,
    timer,
    watchdog,
    lastActual = null,
    failed = false;
  host.innerHTML = `<div class="video-stage"><button class="play-load" aria-label="Load lecture player">${icon("play", 32)}<span>Load lecture player</span></button></div><p class="player-status" role="status">Video loads on request.</p><a class="original-video" target="_blank" rel="noopener">Watch on YouTube</a>`;
  const stage = host.querySelector(".video-stage"),
    status = host.querySelector(".player-status"),
    outbound = host.querySelector("a");
  function updateLink() {
    outbound.href =
      "https://youtu.be/" +
      encodeURIComponent(video) +
      "?t=" +
      Math.floor(seconds);
    outbound.textContent = "Open on YouTube at " + clock(seconds);
  }
  function tick() {
    if (!ready || closed || failed) return;
    const time = player.getCurrentTime?.(),
      state = player.getPlayerState?.();
    if (!Number.isFinite(time) || ![0, 1, 2].includes(state)) return;
    // An iframe can briefly report zero or the requested time just before a decoder failure.
    // Keep the requested destination available for retry until playback advances there.
    if (
      retryTarget !== null &&
      state === 1 &&
      time > retryTarget + 0.15 &&
      time < retryTarget + 5
    ) {
      retryTarget = null;
    }
    if (
      pending !== null &&
      Math.abs(time - pending) > 3 &&
      performance.now() < suppressUntil
    )
      return;
    pending = null;
    seconds = time;
    if (lastActual === time) return;
    if (lastActual === null || Math.floor(lastActual) !== Math.floor(time))
      updateLink();
    lastActual = time;
    onPosition(time);
  }
  function error(message) {
    ready = false;
    failed = true;
    loading = false;
    clearTimeout(watchdog);
    clearInterval(timer);
    if (retryTarget !== null) {
      seconds = retryTarget;
      pending = retryTarget;
      updateLink();
    }
    status.textContent = message + " Use the timestamped YouTube link below. ";
    const retry = document.createElement("button");
    retry.type = "button";
    retry.textContent = "Retry embed";
    retry.onclick = () => {
      player?.destroy?.();
      player = null;
      failed = false;
      pending = retryTarget ?? seconds;
      lastActual = null;
      start();
    };
    status.append(retry);
  }
  async function start() {
    if (closed || loading || ready) return;
    loading = true;
    status.textContent = "Connecting to YouTube…";
    try {
      const YT = await loadAPI();
      if (closed) return;
      stage.replaceChildren(document.createElement("div"));
      watchdog = setTimeout(() => {
        if (!ready && !closed) error("Embedded playback did not respond.");
      }, 14000);
      const initialSeek = Math.floor(pending ?? seconds);
      player = new YT.Player(stage.firstChild, {
        host: "https://www.youtube-nocookie.com",
        width: "100%",
        height: "100%",
        videoId: video,
        playerVars: {
          origin: location.origin,
          playsinline: 1,
          start: initialSeek,
          rel: 0,
        },
        events: {
          onReady: (e) => {
            if (closed) return;
            clearTimeout(watchdog);
            ready = true;
            failed = false;
            loading = false;
            e.target.getIframe().title = "Lecture recording " + video;
            status.textContent = "Embedded lecture connected.";
            suppressUntil = performance.now() + 1200;
            if (pending !== null && pending !== initialSeek)
              e.target.seekTo(pending, true);
            e.target.playVideo();
            timer = setInterval(tick, 350);
          },
          onStateChange: tick,
          onError: (e) => {
            if (!closed)
              error(
                "Embedded playback is unavailable (YouTube " + e.data + ").",
              );
          },
        },
      });
    } catch (e) {
      if (!closed) error(e.message);
    } finally {
      if (!player) loading = false;
    }
  }
  function seek(to) {
    seconds = to;
    pending = to;
    retryTarget = to;
    lastActual = null;
    updateLink();
    if (ready) {
      suppressUntil = performance.now() + 1200;
      player.seekTo(to, true);
      player.playVideo();
    } else if (!failed) start();
    return seconds;
  }
  stage.querySelector("button").onclick = start;
  updateLink();
  return {
    seek,
    start,
    getSeconds: () => {
      const t = ready && !failed ? player?.getCurrentTime?.() : null;
      return Number.isFinite(t) ? t : null;
    },
    destroy: () => {
      closed = true;
      clearInterval(timer);
      clearTimeout(watchdog);
      player?.destroy?.();
    },
  };
}
