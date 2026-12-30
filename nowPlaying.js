const LASTFM_API_KEY = "aabdc53ab61c11e53516983b0ecd3a5d"
const LASTFM_USER = "leandru77"
const UPDATE_INTERVAL_MS = 10_000

const inset = document.querySelector("#now-playing")
const toggle = document.querySelector("#now-playing-toggle")
const minimize = document.querySelector("#now-playing-minimize")
const content = document.querySelector("#now-playing-content")
const heading = document.querySelector(".now-playing-heading")

let activeDrag = null
let suppressToggleClick = false
let suppressClickTimeout
let firstRender = true
let trackPlaying = false
let isMinimized = true
let isWaveformAnimationRunning = false

/**
 * Sets the inset's minimized state and synchronizes its accessibility attributes.
 *
 * @param {boolean} minimized Whether the inset should be minimized.
 */
function setMinimized(minimized) {
  if (minimized) {
    isWaveformAnimationRunning = false
  }
  isMinimized = minimized
  inset.classList.toggle("minimized", minimized)
  content.hidden = minimized
  toggle.setAttribute("aria-expanded", String(!minimized))
  toggle.setAttribute("aria-label", minimized ? "Expand Now Playing" : "Minimize Now Playing")

  // Keep the inset within the viewport
  if (inset.getBoundingClientRect().top < 0) {
    inset.style.top = "0px"
    inset.style.bottom = "auto"
  }
  if (inset.getBoundingClientRect().left < 0) {
    inset.style.left = "0px"
    inset.style.right = "auto"
  }
}

/**
 * Expands the inset when its bubble is activated.
 */
function handleExpand() {
  setMinimized(false)
  minimize.focus()
  startWaveformAnimation()
}

/**
 * Minimizes the inset when its minimize button is activated.
 */
function handleMinimize() {
  setMinimized(true)
  toggle.focus()
}

toggle.addEventListener("click", handleExpand)
minimize.addEventListener("click", handleMinimize)

/**
 * Returns whether a pointer target is a valid drag handle in the current view.
 *
 * @param {EventTarget} target The target of the pointer event.
 * @returns {boolean} Whether dragging can begin from the target.
 */
function isDragHandle(target) {
  if (!(target instanceof Element)) {
    return false
  }

  if (inset.classList.contains("minimized")) {
    return inset.contains(target)
  }

  return heading.contains(target) && !minimize.contains(target)
}

/**
 * Begins tracking a drag from the minimized inset or expanded heading.
 *
 * @param {PointerEvent} event The initiating pointer event.
 */
function handlePointerDown(event) {
  if (!event.isPrimary || (event.pointerType !== "touch" && event.button !== 0)) {
    return
  }

  startDrag(event.target, event, event.pointerId)
}

/**
 * Starts dragging from a valid touch handle.
 *
 * @param {TouchEvent} event The touch-start event.
 */
function handleTouchStart(event) {
  if (event.touches.length !== 1) {
    return
  }

  const touch = event.changedTouches[0]
  startDrag(event.target, touch, null, touch.identifier)
}

/**
 * Initializes drag state from the selected input's starting point.
 *
 * @param {EventTarget} target The event target where dragging began.
 * @param {PointerEvent|Touch} point The starting input coordinates.
 * @param {?number} pointerId The pointer ID, or null for touch events.
 * @param {?number} touchId The touch identifier, or null for pointer events.
 */
function startDrag(target, point, pointerId, touchId = null) {
  if (!isDragHandle(target)) {
    return
  }

  const bounds = inset.getBoundingClientRect()
  activeDrag = {
    pointerId,
    touchId,
    startX: point.clientX,
    startY: point.clientY,
    startRight: window.innerWidth - bounds.right,
    startBottom: window.innerHeight - bounds.bottom,
    minimized: inset.classList.contains("minimized"),
    moved: false
  }
}

/**
 * Moves the inset with the active pointer while keeping it in the viewport.
 *
 * @param {PointerEvent} event The active pointer event.
 */
function handlePointerMove(event) {
  if (!activeDrag || event.pointerId !== activeDrag.pointerId) {
    return
  }

  moveDrag(event, event.pointerId)
}

/**
 * Routes the active touch coordinates through the shared drag movement logic.
 *
 * @param {TouchEvent} event The touch-move event.
 */
function handleTouchMove(event) {
  if (!activeDrag || activeDrag.touchId === undefined) {
    return
  }

  const touch = Array.from(event.changedTouches).find((entry) => entry.identifier === activeDrag.touchId)
  if (!touch) {
    return
  }

  moveDrag(touch)
}

/**
 * Applies movement once the input has crossed the drag threshold.
 *
 * @param {PointerEvent|Touch} point The active input coordinates.
 * @param {?number} pointerId The pointer ID, or null for touch events.
 */
function moveDrag(point, pointerId = null) {
  if (!activeDrag.moved) {
    if (Math.hypot(point.clientX - activeDrag.startX, point.clientY - activeDrag.startY) < 4) {
      return
    }

    activeDrag.moved = true
    if (pointerId !== null) {
      inset.setPointerCapture(pointerId)
    }
  }

  inset.classList.add("dragging")
  moveInset(point.clientX, point.clientY)
}

/**
 * Updates the inset position using the active drag's starting coordinates.
 *
 * @param {number} clientX The current horizontal pointer coordinate.
 * @param {number} clientY The current vertical pointer coordinate.
 */
function moveInset(clientX, clientY) {
  const maxRight = Math.max(0, window.innerWidth - inset.offsetWidth)
  const maxBottom = Math.max(0, window.innerHeight - inset.offsetHeight)
  const right = Math.min(maxRight, Math.max(0, activeDrag.startRight - (clientX - activeDrag.startX)))
  const bottom = Math.min(maxBottom, Math.max(0, activeDrag.startBottom - (clientY - activeDrag.startY)))

  inset.style.left = "auto"
  inset.style.top = "auto"
  inset.style.right = `${right}px`
  inset.style.bottom = `${bottom}px`
}

/**
 * Ends the current drag and optionally suppresses its follow-up click.
 *
 * @param {PointerEvent} event The pointer event ending the drag.
 * @param {boolean} suppressClick Whether to prevent a click from expanding the bubble.
 */
function finishPointerDrag(event, suppressClick) {
  if (!activeDrag || event.pointerId !== activeDrag.pointerId) {
    return
  }

  if (inset.hasPointerCapture(event.pointerId)) {
    inset.releasePointerCapture(event.pointerId)
  }

  finishDrag(suppressClick)
}

/**
 * Ends a touch drag and optionally suppresses its follow-up click.
 *
 * @param {TouchEvent} event The touch event ending the drag.
 * @param {boolean} suppressClick Whether to prevent a click from expanding the bubble.
 */
function finishTouchDrag(event, suppressClick) {
  if (!activeDrag || activeDrag.touchId === undefined) {
    return
  }

  const touch = Array.from(event.changedTouches).find((entry) => entry.identifier === activeDrag.touchId)
  if (!touch) {
    return
  }

  finishDrag(suppressClick)
}

/**
 * Clears active drag state and suppresses a click after a completed bubble drag.
 *
 * @param {boolean} suppressClick Whether the completed drag should suppress a click.
 */
function finishDrag(suppressClick) {
  const shouldSuppressClick = suppressClick && activeDrag.minimized && activeDrag.moved
  activeDrag = null
  inset.classList.remove("dragging")

  if (shouldSuppressClick) {
    suppressClickAfterDrag()
  }
}

/**
 * Schedules suppression for the click generated after dragging the minimized bubble.
 */
function suppressClickAfterDrag() {
  suppressToggleClick = true
  window.clearTimeout(suppressClickTimeout)
  suppressClickTimeout = window.setTimeout(clearClickSuppression)
}

/**
 * Clears a pending suppression when no drag-generated click arrives.
 */
function clearClickSuppression() {
  suppressToggleClick = false
}

/**
 * Completes dragging when the active pointer is released.
 *
 * @param {PointerEvent} event The pointer release event.
 */
function handlePointerUp(event) {
  finishPointerDrag(event, true)
}

/**
 * Cancels dragging when the browser cancels the active pointer.
 *
 * @param {PointerEvent} event The pointer cancellation event.
 */
function handlePointerCancel(event) {
  finishPointerDrag(event, false)
}

/**
 * Completes dragging when the active touch ends.
 *
 * @param {TouchEvent} event The touch-end event.
 */
function handleTouchEnd(event) {
  finishTouchDrag(event, true)
}

/**
 * Cancels dragging when the browser cancels the active touch.
 *
 * @param {TouchEvent} event The touch-cancel event.
 */
function handleTouchCancel(event) {
  finishTouchDrag(event, false)
}

/**
 * Clears drag state if pointer capture is lost unexpectedly.
 *
 * @param {PointerEvent} event The pointer capture loss event.
 */
function handleLostPointerCapture(event) {
  finishPointerDrag(event, false)
}

/**
 * Prevents a drag-release click from expanding the minimized inset.
 *
 * @param {MouseEvent} event The click event to suppress when it follows a drag.
 */
function handleSuppressedClick(event) {
  if (!suppressToggleClick) {
    return
  }

  suppressToggleClick = false
  window.clearTimeout(suppressClickTimeout)
  event.preventDefault()
  event.stopPropagation()
}

inset.addEventListener("pointerdown", handlePointerDown)
inset.addEventListener("lostpointercapture", handleLostPointerCapture)
inset.addEventListener("click", handleSuppressedClick, true)
inset.addEventListener("touchstart", handleTouchStart, {passive: true})
window.addEventListener("pointermove", handlePointerMove)
window.addEventListener("pointerup", handlePointerUp)
window.addEventListener("pointercancel", handlePointerCancel)
window.addEventListener("touchmove", handleTouchMove, {passive: false})
window.addEventListener("touchend", handleTouchEnd)
window.addEventListener("touchcancel", handleTouchCancel)

/**
 * Returns the largest available Last.fm image URL for a track.
 *
 * @param {Object} track Last.fm track data containing image entries.
 * @param {"mega"|"extralarge"|"large"|"medium"|"small"} [maxSize="extralarge"] The largest image size to consider.
 * @returns {string} The largest available image URL, or an empty string.
 */
function getLargestImage(track, maxSize = "extralarge") {
  const preferredSizes = ["mega", "extralarge", "large", "medium", "small"]
  const maxSizeIndex = preferredSizes.indexOf(maxSize)
  if (maxSizeIndex === -1) {
    throw new RangeError(`Unsupported Last.fm image size: ${maxSize}`)
  }

  if (!Array.isArray(track.image)) {
    return ""
  }

  for (const size of preferredSizes.slice(maxSizeIndex)) {
    const image = track.image.find((entry) => entry.size === size)
    if (image?.["#text"]) {
      return image["#text"]
    }
  }

  return ""
}

/**
 * Renders the empty state and minimizes the inset unless the user expanded it.
 */
function renderNoTrack() {
  const message = document.createElement("p")
  message.id = "now-playing-status"
  message.setAttribute("role", "status")
  message.setAttribute("aria-live", "polite")
  message.textContent = "I'm not currently listening to any music."
  content.replaceChildren(document.querySelector(".now-playing-heading"))
  content.appendChild(message)
}

/**
 * Renders track metadata and album art inside the inset.
 *
 * @param {Object} track Last.fm track data to display.
 */
function renderTrack(track) {
  const details = document.createElement("div")
  details.className = "now-playing-details"

  const imageUrl = getLargestImage(track, "large")
  if (imageUrl) {
    const albumArt = document.createElement("img")
    albumArt.className = "now-playing-art"
    albumArt.src = imageUrl
    albumArt.alt = `${track.album?.["#text"] || "Album"} cover`
    details.appendChild(albumArt)
  }

  const trackDetails = document.createElement("div")
  trackDetails.className = "now-playing-track"

  const title = document.createElement("strong")
  title.textContent = track.name || "Unknown track"
  trackDetails.appendChild(title)

  const artist = document.createElement("span")
  artist.className = "now-playing-artist"
  artist.textContent = "🧑 " + (track.artist?.name || track.artist?.["#text"] || "Unknown artist")
  trackDetails.appendChild(artist)

  const album = document.createElement("span")
  album.className = "now-playing-album"
  album.textContent = "💿 " + (track.album?.["#text"] || "Unknown album")
  trackDetails.appendChild(album)

  if (!imageUrl) {
    details.classList.add("no-art")
  }

  details.appendChild(trackDetails)

  for (const child of Array.from(content.children)) {
    if (child !== heading) {
      child.remove()
    }
  }
  content.appendChild(details)
}

/**
 * Fetches the user's latest track and refreshes the inset when it changes.
 *
 * @returns {Promise<void>}
 */
async function updateNowPlaying() {
  const params = new URLSearchParams({
    method: "user.getrecenttracks",
    user: LASTFM_USER,
    api_key: LASTFM_API_KEY,
    format: "json",
    limit: "1",
    extended: "1"
  })

  try {
    const response = await fetch(`https://ws.audioscrobbler.com/2.0/?${params}`)
    if (!response.ok) {
      throw new Error(`Last.fm request failed: ${response.status}`)
    }

    const data = await response.json()
    const track = data.recenttracks?.track?.[0]
    if (track?.["@attr"]?.nowplaying === "true") {
      trackPlaying = true
      renderTrack(track)
      if (firstRender) {
        setMinimized(false)
      }
      startWaveformAnimation()
    } else {
      trackPlaying = false
      isWaveformAnimationRunning = false
      renderNoTrack()
    }
  } catch (error) {
    console.error(error)
    trackPlaying = false
    isWaveformAnimationRunning = false
    renderNoTrack()
  }

  firstRender = false
}

/**
 * Draws a simple waveform animation on the canvas based on the current timestamp.
 * @param timestamp The current timestamp provided by requestAnimationFrame.
 */
function drawWaveform(timestamp) {
  let canvas = document.getElementById("waveform-canvas")
  let ctx = canvas.getContext("2d")

  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.lineWidth = 4
  ctx.strokeStyle = "snow"
  ctx.lineCap = "round"

  ctx.beginPath()
  let canvasCenterY = canvas.height / 2

  let amplitude = Math.sin(timestamp / 100) * (2.5) + 5
  ctx.moveTo(5, canvasCenterY - amplitude)
  ctx.lineTo(5, canvasCenterY + amplitude)

  amplitude = Math.sin(timestamp / 100 - 1) * 5 + 8
  ctx.moveTo(15, canvasCenterY - amplitude)
  ctx.lineTo(15, canvasCenterY + amplitude)

  amplitude = Math.sin(timestamp / 100 - 2) * (2.5) + 5
  ctx.moveTo(25, canvasCenterY - amplitude)
  ctx.lineTo(25, canvasCenterY + amplitude)

  ctx.stroke()

  if (
    trackPlaying &&
    !isMinimized &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    window.requestAnimationFrame(drawWaveform)
  } else {
    isWaveformAnimationRunning = false
  }
}

/**
 * Starts the waveform animation if all necessary conditions are met.
 */
function startWaveformAnimation() {
  if (
    trackPlaying &&
    !isMinimized &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches &&
    !isWaveformAnimationRunning
  ) {
    isWaveformAnimationRunning = true
    window.requestAnimationFrame(drawWaveform)
  }
}

/**
 * Shows the inset when the user scrolls past the first viewport height.
 */
function showInsetWhenScrolled() {
  if (window.scrollY >= window.innerHeight) {
    inset.classList.add("is-visible")
    window.removeEventListener("scroll", showInsetWhenScrolled)
  }
}

setMinimized(true)
drawWaveform(250) // Initial draw to show the waveform in its default state
updateNowPlaying()
if (window.scrollY < window.innerHeight) {
  window.addEventListener("scroll", showInsetWhenScrolled)
} else {
  inset.classList.add("is-visible")
}
window.setInterval(updateNowPlaying, UPDATE_INTERVAL_MS)
