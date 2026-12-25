const LASTFM_API_KEY = "aabdc53ab61c11e53516983b0ecd3a5d"
const LASTFM_USER = "leandru77"
const UPDATE_INTERVAL_MS = 20_000

const inset = document.querySelector("#now-playing")
const toggle = document.querySelector("#now-playing-toggle")
const minimize = document.querySelector("#now-playing-minimize")
const content = document.querySelector("#now-playing-content")

/**
 * Sets the inset's minimized state and synchronizes its accessibility attributes.
 *
 * @param {boolean} minimized Whether the inset should be minimized.
 */
function setMinimized(minimized) {
  inset.classList.toggle("minimized", minimized)
  content.hidden = minimized
  toggle.setAttribute("aria-expanded", String(!minimized))
  toggle.setAttribute("aria-label", minimized ? "Expand Now Playing" : "Minimize Now Playing")
}

/**
 * Expands the inset when its bubble is activated.
 */
function handleExpand() {
  setMinimized(false)
}

/**
 * Minimizes the inset when its minimize button is activated.
 */
function handleMinimize() {
  setMinimized(true)
}

toggle.addEventListener("click", handleExpand)
minimize.addEventListener("click", handleMinimize)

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
  message.textContent = "No tracks currently being played."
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

  content.replaceChildren(document.querySelector(".now-playing-heading"), details)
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
      renderTrack(track)
    } else {
      renderNoTrack()
    }
  } catch (error) {
    console.error(error)
    renderNoTrack()
  }
}

setMinimized(true)
updateNowPlaying()
window.setInterval(updateNowPlaying, UPDATE_INTERVAL_MS)
