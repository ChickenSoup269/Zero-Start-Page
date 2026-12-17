import { saveComponentPosition, getSettings } from "../services/state.js"
import { showContextMenu } from "../components/contextMenu.js"

const VIEWPORT_PADDING = 0

function parsePixelValue(value) {
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : null
}

let clampQueue = new Map()
let isClampQueued = false

function processClampQueue() {
  const queue = Array.from(clampQueue.entries())
  clampQueue.clear()
  isClampQueued = false

  const reads = []
  const vw = document.documentElement.clientWidth
  const vh = document.documentElement.clientHeight

  // --- READ PHASE ---
  for (const [element, data] of queue) {
    if (!element || element.classList.contains("dragging")) continue
    if (
      data.componentId === "todo" &&
      element.classList.contains("todo-fullscreen")
    )
      continue

    const style = window.getComputedStyle(element)
    if (style.position !== "fixed" && style.position !== "absolute") continue

    const rect = element.getBoundingClientRect()
    if (!rect.width || !rect.height || !vw || !vh) continue

    let parentOffsetLeft = 0
    let parentOffsetTop = 0
    if (style.position !== "fixed") {
      const parentRect = element.offsetParent?.getBoundingClientRect()
      parentOffsetLeft = parentRect?.left || 0
      parentOffsetTop = parentRect?.top || 0
    }

    reads.push({
      element,
      data,
      style,
      rect,
      parentOffsetLeft,
      parentOffsetTop,
    })
  }

  // --- WRITE PHASE ---
  for (const read of reads) {
    const { element, data, style, rect, parentOffsetLeft, parentOffsetTop } =
      read

    const minLeft = 0
    const maxLeft = Math.max(0, vw - rect.width)
    const minTop = 0
    const maxTop = Math.max(0, vh - rect.height)

    const clampedLeft = Math.max(minLeft, Math.min(rect.left, maxLeft))
    const clampedTop = Math.max(minTop, Math.min(rect.top, maxTop))

    const zoom = Number.parseFloat(style.zoom) || 1
    const deltaX = (clampedLeft - rect.left) / zoom
    const deltaY = (clampedTop - rect.top) / zoom

    if (Math.abs(deltaX) < 0.5 && Math.abs(deltaY) < 0.5) continue

    if (
      element.style.right &&
      element.style.right !== "auto" &&
      (!element.style.left || element.style.left === "auto")
    ) {
      const inlineRight = element.style.right
      const computedRight = style.right
      const parsedRight = parsePixelValue(inlineRight || computedRight)
      let finalRight =
        parsedRight !== null
          ? parsedRight - deltaX
          : vw - clampedLeft - rect.width
      element.style.right = `${finalRight}px`
      element.style.left = "auto"
    } else {
      const inlineLeft = element.style.left
      const computedLeft = style.left
      const parsedLeft = parsePixelValue(inlineLeft || computedLeft)
      let finalLeft =
        parsedLeft !== null
          ? parsedLeft + deltaX
          : style.position === "fixed"
            ? clampedLeft
            : clampedLeft - parentOffsetLeft
      element.style.left = `${finalLeft}px`
      element.style.right = "auto"
    }

    const inlineTop = element.style.top
    const computedTop = style.top
    const parsedTop = parsePixelValue(inlineTop || computedTop)
    let finalTop =
      parsedTop !== null
        ? parsedTop + deltaY
        : style.position === "fixed"
          ? clampedTop
          : clampedTop - parentOffsetTop

    element.style.top = `${finalTop}px`
    element.style.bottom = "auto"
    element.style.margin = "0"
    element.classList.add("has-position")

    if (data.persist) {
      saveComponentPosition(data.componentId, {
        top: element.style.top,
        left: element.style.left,
        right: element.style.right,
        transform: element.style.transform || "none",
      })
    }
  }
}

function clampElementIntoViewport(element, componentId, persist = false) {
  clampQueue.set(element, { componentId, persist })

  if (!isClampQueued) {
    isClampQueued = true
    requestAnimationFrame(processClampQueue)
  }
}

const ALIGN_SNAP_THRESHOLD = 6
const registeredDraggables = new Set()
let dragPreviewOverlay = null

function getDragPreviewOverlay() {
  if (dragPreviewOverlay && dragPreviewOverlay.layer.isConnected) {
    return dragPreviewOverlay
  }
  const layer = document.createElement("div")
  layer.id = "widget-drag-preview-layer"
  layer.className = "widget-drag-preview-layer"
  layer.setAttribute("aria-hidden", "true")

  const originGhost = document.createElement("div")
  originGhost.className = "widget-drag-origin-ghost"

  const targetPreview = document.createElement("div")
  targetPreview.className = "widget-drag-target-preview"

  const coordBadge = document.createElement("span")
  coordBadge.className = "widget-drag-coord-badge"
  targetPreview.appendChild(coordBadge)

  const guideV = document.createElement("div")
  guideV.className = "widget-drag-guide-v"

  const guideH = document.createElement("div")
  guideH.className = "widget-drag-guide-h"

  layer.append(originGhost, targetPreview, guideV, guideH)
  document.body.appendChild(layer)

  dragPreviewOverlay = {
    layer,
    originGhost,
    targetPreview,
    coordBadge,
    guideV,
    guideH,
  }
  return dragPreviewOverlay
}

function collectAlignmentAnchors(draggedElement, vw, vh) {
  const xAnchors = [vw / 2]
  const yAnchors = [vh / 2]

  for (const el of registeredDraggables) {
    if (!el || el === draggedElement) continue
    if (!el.isConnected) {
      registeredDraggables.delete(el)
      continue
    }
    const rect = el.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) continue
    xAnchors.push(rect.left, rect.left + rect.width / 2, rect.right)
    yAnchors.push(rect.top, rect.top + rect.height / 2, rect.bottom)
  }

  return { xAnchors, yAnchors }
}

function clampAxis(value, size, viewportSize) {
  if (size <= viewportSize) {
    return Math.max(0, Math.min(value, viewportSize - size))
  }
  return Math.max(viewportSize - size, Math.min(value, 0))
}

function findAxisSnap(rawStart, size, anchors, threshold) {
  let bestDelta = threshold + 1
  let snappedStart = rawStart
  let guidePos = null

  const edges = [0, size / 2, size]
  for (const anchor of anchors) {
    for (const offset of edges) {
      const delta = anchor - (rawStart + offset)
      const absDelta = Math.abs(delta)
      if (absDelta < bestDelta) {
        bestDelta = absDelta
        snappedStart = rawStart + delta
        guidePos = anchor
      }
    }
  }

  return { snappedStart, guidePos }
}

export function makeDraggable(
  element,
  componentId,
  onDragEndCallback = null,
  handleSelector = ".drag-handle",
) {
  if (!element) return
  registeredDraggables.add(element)

  let offsetX = 0,
    offsetY = 0,
    magicOffsetX = 0,
    magicOffsetY = 0,
    initialWidth = 0,
    initialHeight = 0,
    cachedZoom = 1,
    activeDragSession = null
  const settings = getSettings()
  const savedPos = settings.componentPositions?.[componentId]

  // Apply initial position
  if (
    savedPos &&
    savedPos.top !== undefined &&
    savedPos.top !== null &&
    (savedPos.left !== undefined || savedPos.right !== undefined)
  ) {
    const isClockOrTitleOrSearch =
      componentId === "clock" ||
      componentId === "customTitle" ||
      componentId === "searchBar" ||
      componentId === "bookmarkWidget"
    const isBookmarkWidget = componentId === "bookmarkWidget"
    const isBookmarkDraggable =
      isBookmarkWidget &&
      settings.bookmarkLayout === "draggable-grid" &&
      settings.freeMoveBookmarks === true

    const isFreeMoveEnabled =
      (componentId === "clock" && settings.freeMoveClock) ||
      (componentId === "customTitle" && settings.freeMoveCustomTitle) ||
      (componentId === "searchBar" && settings.freeMoveSearchBar) ||
      isBookmarkDraggable

    if (!isClockOrTitleOrSearch || isFreeMoveEnabled) {
      element.style.position =
        window.getComputedStyle(element).position === "fixed"
          ? "fixed"
          : "absolute"
      element.style.top = savedPos.top
      if (savedPos.right && savedPos.right !== "auto") {
        element.style.right = savedPos.right
        element.style.left = "auto"
      } else if (savedPos.left && savedPos.left !== "auto") {
        element.style.left = savedPos.left
        element.style.right = "auto"
      }
      element.style.bottom = "auto"
      element.style.margin = "0"
      element.style.transform =
        savedPos.transform !== undefined ? savedPos.transform : "none"
      element.classList.add("has-position")
    }
  }

  document.fonts.ready.then(() => {
    requestAnimationFrame(() => clampElementIntoViewport(element, componentId))
  })
  window.addEventListener("load", () => {
    requestAnimationFrame(() => clampElementIntoViewport(element, componentId))
  })

  if (!element._draggableViewportClamp) {
    let resizeTimer = null
    element._draggableViewportClamp = () => {
      window.clearTimeout(resizeTimer)
      resizeTimer = window.setTimeout(() => {
        const currentSettings = getSettings()
        const isClockOrTitleOrSearch =
          componentId === "clock" ||
          componentId === "customTitle" ||
          componentId === "searchBar" ||
          componentId === "bookmarkWidget"
        const isCurrentBw = componentId === "bookmarkWidget"
        const isCurrentBwDraggable =
          isCurrentBw &&
          currentSettings.bookmarkLayout === "draggable-grid" &&
          currentSettings.freeMoveBookmarks === true

        const isFreeMoveEnabled =
          (componentId === "clock" && currentSettings.freeMoveClock) ||
          (componentId === "customTitle" &&
            currentSettings.freeMoveCustomTitle) ||
          (componentId === "searchBar" && currentSettings.freeMoveSearchBar) ||
          isCurrentBwDraggable

        if (!isClockOrTitleOrSearch || isFreeMoveEnabled) {
          const saved = currentSettings.componentPositions?.[componentId]
          if (saved && (saved.top || saved.top === "0px")) {
            element.style.top = saved.top
            if (saved.right && saved.right !== "auto") {
              element.style.right = saved.right
              element.style.left = "auto"
            } else if (saved.left) {
              element.style.left = saved.left
              element.style.right = "auto"
            }
            element.style.transform =
              saved.transform !== undefined ? saved.transform : "none"
            element.classList.add("has-position")
          }
          clampElementIntoViewport(element, componentId, false)
        }
      }, 80)
    }
    window.addEventListener("resize", element._draggableViewportClamp, {
      passive: true,
    })
    if (window.visualViewport) {
      window.visualViewport.addEventListener(
        "resize",
        element._draggableViewportClamp,
        { passive: true },
      )
    }

    if (!element._draggableLayoutUpdated) {
      element._draggableLayoutUpdated = (e) => {
        if (!element.isConnected) {
          window.removeEventListener(
            "layoutUpdated",
            element._draggableLayoutUpdated,
          )
          return
        }
        if (
          e.detail &&
          (e.detail.key === `${componentId}Mini` ||
            e.detail.key === "musicMini")
        ) {
          requestAnimationFrame(() => {
            clampElementIntoViewport(element, componentId, true)
          })
        }
      }
      window.addEventListener("layoutUpdated", element._draggableLayoutUpdated)
    }
  }

  element.classList.remove("is-locked")
  if (
    settings.lockedWidgets?.[componentId] &&
    (componentId !== "bookmarkWidget" || settings.bookmarkLayout === "draggable-grid")
  ) {
    element.classList.add("is-locked")
  }

  const bindDragHandle = (e) => {
    if (handleSelector && handleSelector !== ".drag-handle") {
      if (!e.target.closest(handleSelector)) return
    }
    dragMouseDown(e)
  }
  element.onmousedown = bindDragHandle

  const isInteractiveTarget = (target) =>
    target.closest(
      "input, button, a, select, option, textarea, label, [contenteditable='true'], [data-no-drag], .search-engine-selector, .camera-btn, .lens-btn, .ai-btn, .clear-btn, .search-submit-btn, .preview-remove-btn",
    )

  const onContextMenu = (e) => {
    if (handleSelector && handleSelector !== ".drag-handle") {
      if (!e.target.closest(handleSelector)) return
    }
    const currentSettings = getSettings()
    if (componentId === "clock" && !currentSettings.freeMoveClock) return
    if (componentId === "customTitle" && !currentSettings.freeMoveCustomTitle)
      return
    if (componentId === "searchBar" && !currentSettings.freeMoveSearchBar)
      return
    if (
      componentId === "bookmarkWidget" &&
      (!currentSettings.freeMoveBookmarks ||
        currentSettings.bookmarkLayout !== "draggable-grid")
    )
      return
    e.preventDefault()
    e.stopPropagation()
    // searchBar uses the "search" context menu type so lock/unlock logic works correctly
    if (componentId === "searchBar") {
      showContextMenu(e.clientX, e.clientY, -1, "search")
    } else {
      showContextMenu(e.clientX, e.clientY, -1, "widget", componentId)
    }
  }
  element.removeEventListener("contextmenu", element._draggableContextMenu)
  element._draggableContextMenu = onContextMenu
  element.addEventListener("contextmenu", onContextMenu)

  function canStartDrag(e) {
    const currentSettings = getSettings()
    if (
      currentSettings.lockedWidgets?.[componentId] ||
      element.classList.contains("is-locked")
    )
      return
    if (componentId === "todo" && element.classList.contains("todo-fullscreen"))
      return
    if (
      componentId === "todo" &&
      e.target.closest(".todo-item, .todo-section-header, .todo-detail-panel")
    ) {
      return
    }
    if (componentId === "clock" && !currentSettings.freeMoveClock) return
    if (componentId === "customTitle" && !currentSettings.freeMoveCustomTitle)
      return
    if (componentId === "searchBar" && !currentSettings.freeMoveSearchBar)
      return
    if (
      componentId === "bookmarkWidget" &&
      (currentSettings.bookmarkLayout !== "draggable-grid" ||
        !currentSettings.freeMoveBookmarks ||
        currentSettings.bookmarkDraggableGridLocked === true ||
        currentSettings.lockedWidgets?.bookmarkWidget === true ||
        element.classList.contains("is-locked"))
    )
      return

    if (isInteractiveTarget(e.target)) return
    return true
  }

  function dragMouseDown(e) {
    if (activeDragSession) return
    if (!canStartDrag(e)) return
    e.preventDefault()
    activeDragSession = startDragSession(e.clientX, e.clientY)

    const onMouseMove = (moveEvent) => {
      moveEvent.preventDefault()
      activeDragSession?.move(moveEvent.clientX, moveEvent.clientY)
    }
    const onMouseUp = () => {
      window.removeEventListener("mousemove", onMouseMove, { capture: true })
      window.removeEventListener("mouseup", onMouseUp, { capture: true })
      const session = activeDragSession
      activeDragSession = null
      session?.end()
    }
    window.addEventListener("mousemove", onMouseMove, {
      passive: false,
      capture: true,
    })
    window.addEventListener("mouseup", onMouseUp, { passive: true, capture: true })
  }

  function startDragSession(startClientX, startClientY) {
    // 1. Measure current visual rect & sibling anchors BEFORE altering any styles
    const currentSettings = getSettings()
    const vw = document.documentElement.clientWidth
    const vh = document.documentElement.clientHeight
    const currentRect = element.getBoundingClientRect()
    const style = window.getComputedStyle(element)
    cachedZoom = Number.parseFloat(style.zoom) || 1
    const previewRadius =
      style.borderRadius && style.borderRadius !== "0px"
        ? style.borderRadius
        : "16px"
    const { xAnchors, yAnchors } = collectAlignmentAnchors(element, vw, vh)

    offsetX = startClientX - currentRect.left
    offsetY = startClientY - currentRect.top
    initialWidth = currentRect.width
    initialHeight = currentRect.height

    // 2. Prepare element: Disable transitions & centering transforms
    element.style.transition = "none"
    element.style.transform = "none"
    element.style.margin = "0"

    // 3. Prepare for coordinate origin measurement
    const isFixed = style.position === "fixed"
    element.style.position = isFixed ? "fixed" : "absolute"
    element.style.left = "0px"
    element.style.top = "0px"
    element.style.bottom = "auto"
    element.style.right = "auto"

    // 4. Measure where absolute 0,0 lands on screen
    const zeroRect = element.getBoundingClientRect()
    magicOffsetX = zeroRect.left
    magicOffsetY = zeroRect.top

    // 5. Put it exactly where it was visually
    const baseScreenLeft = currentRect.left
    const baseScreenTop = currentRect.top
    const baseLeftCss = (baseScreenLeft - magicOffsetX) / cachedZoom
    const baseTopCss = (baseScreenTop - magicOffsetY) / cachedZoom
    element.style.left = baseLeftCss + "px"
    element.style.top = baseTopCss + "px"
    element.classList.add("has-position")
    element.classList.add("dragging")

    document.body.classList.add("is-dragging-widget")
    const isSnapEnabled = currentSettings.snapToGrid === true
    const snapGrid = parseInt(currentSettings.snapGridSize, 10) || 20

    if (isSnapEnabled) {
      document.body.classList.add("show-snap-grid")
      document.body.style.setProperty("--snap-grid-size", snapGrid + "px")
    }

    element.style.willChange = "transform"
    element.style.setProperty("transition", "none", "important")

    // 6. Activate live landing preview & alignment guide overlay
    const overlay = getDragPreviewOverlay()
    const {
      layer,
      originGhost,
      targetPreview,
      coordBadge,
      guideV,
      guideH,
    } = overlay

    originGhost.style.width = `${initialWidth}px`
    originGhost.style.height = `${initialHeight}px`
    originGhost.style.borderRadius = previewRadius
    originGhost.style.transform = `translate3d(${baseScreenLeft}px, ${baseScreenTop}px, 0)`

    targetPreview.style.width = `${initialWidth}px`
    targetPreview.style.height = `${initialHeight}px`
    targetPreview.style.borderRadius = previewRadius
    targetPreview.style.transform = `translate3d(${baseScreenLeft}px, ${baseScreenTop}px, 0)`
    targetPreview.classList.toggle(
      "badge-above",
      baseScreenTop + initialHeight + 36 > vh,
    )
    coordBadge.textContent = `${Math.round(baseScreenLeft)}, ${Math.round(baseScreenTop)}`
    guideV.classList.remove("is-visible")
    guideH.classList.remove("is-visible")
    layer.classList.add("is-active")

    let isTicking = false
    let latestClientX = startClientX
    let latestClientY = startClientY
    let rafId = null
    let lastDx = 0
    let lastDy = 0

    const updatePosition = () => {
      const rawScreenLeft = clampAxis(
        latestClientX - offsetX,
        initialWidth,
        vw,
      )
      const rawScreenTop = clampAxis(
        latestClientY - offsetY,
        initialHeight,
        vh,
      )

      let targetScreenLeft = rawScreenLeft
      let targetScreenTop = rawScreenTop
      let guideX = null
      let guideY = null

      if (isSnapEnabled) {
        targetScreenLeft = clampAxis(
          Math.round(rawScreenLeft / snapGrid) * snapGrid,
          initialWidth,
          vw,
        )
        targetScreenTop = clampAxis(
          Math.round(rawScreenTop / snapGrid) * snapGrid,
          initialHeight,
          vh,
        )
        if (Math.abs(targetScreenLeft + initialWidth / 2 - vw / 2) <= 2) {
          guideX = vw / 2
        }
        if (Math.abs(targetScreenTop + initialHeight / 2 - vh / 2) <= 2) {
          guideY = vh / 2
        }
      } else {
        const snapX = findAxisSnap(
          rawScreenLeft,
          initialWidth,
          xAnchors,
          ALIGN_SNAP_THRESHOLD,
        )
        const snapY = findAxisSnap(
          rawScreenTop,
          initialHeight,
          yAnchors,
          ALIGN_SNAP_THRESHOLD,
        )
        targetScreenLeft = clampAxis(snapX.snappedStart, initialWidth, vw)
        targetScreenTop = clampAxis(snapY.snappedStart, initialHeight, vh)
        guideX = snapX.guidePos
        guideY = snapY.guidePos
      }

      // When grid-snapping, move the dragged widget smoothly with the cursor
      // while the landing preview snaps to the exact destination grid cell.
      const visualScreenLeft = isSnapEnabled ? rawScreenLeft : targetScreenLeft
      const visualScreenTop = isSnapEnabled ? rawScreenTop : targetScreenTop

      const visualDx = (visualScreenLeft - baseScreenLeft) / cachedZoom
      const visualDy = (visualScreenTop - baseScreenTop) / cachedZoom
      element.style.transform = `translate3d(${visualDx}px, ${visualDy}px, 0)`

      lastDx = (targetScreenLeft - baseScreenLeft) / cachedZoom
      lastDy = (targetScreenTop - baseScreenTop) / cachedZoom

      targetPreview.style.transform = `translate3d(${targetScreenLeft}px, ${targetScreenTop}px, 0)`
      targetPreview.classList.toggle(
        "badge-above",
        targetScreenTop + initialHeight + 36 > vh,
      )
      coordBadge.textContent = `${Math.round(targetScreenLeft)}, ${Math.round(targetScreenTop)}`

      if (guideX !== null) {
        guideV.style.transform = `translate3d(${guideX}px, 0, 0)`
        guideV.classList.add("is-visible")
      } else {
        guideV.classList.remove("is-visible")
      }

      if (guideY !== null) {
        guideH.style.transform = `translate3d(0, ${guideY}px, 0)`
        guideH.classList.add("is-visible")
      } else {
        guideH.classList.remove("is-visible")
      }

      isTicking = false
    }

    return {
      move: (clientX, clientY) => {
        latestClientX = clientX
        latestClientY = clientY
        if (!isTicking) {
          isTicking = true
          rafId = requestAnimationFrame(updatePosition)
        }
      },
      end: () => {
        if (rafId) {
          cancelAnimationFrame(rafId)
          rafId = null
        }
        if (isTicking) {
          updatePosition()
        }

        layer.classList.remove("is-active")
        guideV.classList.remove("is-visible")
        guideH.classList.remove("is-visible")

        // Commit final GPU translation into left/top once on drop
        element.style.left = `${baseLeftCss + lastDx}px`
        element.style.top = `${baseTopCss + lastDy}px`
        element.style.transform = "none"

        element.classList.remove("dragging")
        document.body.classList.remove("is-dragging-widget")
        document.body.classList.remove("show-snap-grid")
        element.style.willChange = ""
        element.style.removeProperty("transition")
        element.style.right = "auto"
        element.style.bottom = "auto"
        element.classList.add("has-position")

        saveComponentPosition(componentId, {
          top: element.style.top,
          left: element.style.left,
          right: "auto",
          transform: "none",
        })

        if (onDragEndCallback) onDragEndCallback(element)
      },
    }
  }

  // ── Touch: long-press (~300ms) then drag. Moving before the hold engages
  // keeps native scrolling; once engaged, touchmove is prevented so the
  // widget follows the finger instead of the page scrolling. ──
  const TOUCH_HOLD_MS = 300
  const TOUCH_CANCEL_PX = 12
  let touchHoldTimer = null
  let touchId = null
  let touchStartX = 0
  let touchStartY = 0

  const onTouchMove = (e) => {
    if (!activeDragSession) return
    const touch = Array.from(e.touches).find((t) => t.identifier === touchId)
    if (!touch) return
    e.preventDefault()
    activeDragSession.move(touch.clientX, touch.clientY)
  }

  const onTouchEnd = () => {
    if (activeDragSession) {
      const session = activeDragSession
      activeDragSession = null
      session.end()
    }
    resetTouchDrag()
  }

  function resetTouchDrag() {
    if (touchHoldTimer) {
      clearTimeout(touchHoldTimer)
      touchHoldTimer = null
    }
    touchId = null
    window.removeEventListener("touchmove", onTouchMove)
    window.removeEventListener("touchend", onTouchEnd)
    window.removeEventListener("touchcancel", onTouchEnd)
  }

  const onTouchStart = (e) => {
    if (activeDragSession || touchHoldTimer) return
    if (e.touches.length !== 1) return
    if (handleSelector && handleSelector !== ".drag-handle") {
      if (!e.target.closest(handleSelector)) return
    }
    if (!canStartDrag(e)) return
    const touch = e.touches[0]
    touchId = touch.identifier
    touchStartX = touch.clientX
    touchStartY = touch.clientY
    window.addEventListener("touchmove", onTouchMove, { passive: false })
    window.addEventListener("touchend", onTouchEnd)
    window.addEventListener("touchcancel", onTouchEnd)
    touchHoldTimer = setTimeout(() => {
      touchHoldTimer = null
      activeDragSession = startDragSession(touchStartX, touchStartY)
      navigator.vibrate?.(20)
    }, TOUCH_HOLD_MS)
  }

  const onTouchMovePreDrag = (e) => {
    if (activeDragSession || !touchHoldTimer) return
    const touch = Array.from(e.touches).find((t) => t.identifier === touchId)
    if (
      touch &&
      Math.hypot(touch.clientX - touchStartX, touch.clientY - touchStartY) >
        TOUCH_CANCEL_PX
    ) {
      resetTouchDrag()
    }
  }

  if (element._draggableTouchStart) {
    element.removeEventListener("touchstart", element._draggableTouchStart)
    element.removeEventListener("touchmove", element._draggableTouchMove)
  }
  element._draggableTouchStart = onTouchStart
  element._draggableTouchMove = onTouchMovePreDrag
  element.addEventListener("touchstart", onTouchStart, { passive: true })
  element.addEventListener("touchmove", onTouchMovePreDrag, { passive: true })
}

