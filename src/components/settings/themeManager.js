import {
  updateAllSettings,
  saveSettings,
  getSettings,
  defaultSettings,
  updateSetting,
} from "../../services/state.js"
import { showAlert, showConfirm } from "../../utils/dialog.js"
import { showToast } from "../../utils/toast.js"
import { renderBookmarks } from "../bookmarks.js?v=autohide-v5"
import { geti18n } from "../../services/i18n.js"
import { escapeHtml } from "../../utils/strings.js"
import { INTERFACE_STYLE_KEYS as INTERFACE_STYLE_KEY_SET } from "./stylePresets.js?v=b5"

export const INTERFACE_STYLE_KEYS = [...INTERFACE_STYLE_KEY_SET]

const DEFAULT_VISIBLE_THEMES = 6

const sanitizeFaIcon = (icon, fallback = "fa-palette") => {
  if (typeof icon !== "string") return fallback
  const trimmed = icon.trim()
  return /^fa-[a-z0-9-]+$/i.test(trimmed) ? trimmed : fallback
}

const getThemeDataByKey = (themeKey) => {
  if (!themeKey) return null
  if (THEMES[themeKey]) return THEMES[themeKey]
  if (themeKey.startsWith("user-")) {
    const userThemes = getSettings().userThemes || []
    const userTheme = userThemes.find((t) => t.id === themeKey)
    return userTheme?.snapshot || null
  }
  return null
}

const getActiveThemeFilter = () => {
  const activePill = document.querySelector(
    "#theme-category-filter-bar .theme-filter-pill.active",
  )
  return activePill?.getAttribute("data-theme-filter") || "all"
}

const syncThemesEmptyState = (DOM, filterCategory, visibleMatchCount) => {
  if (!DOM.themesGrid) return
  let emptyEl = DOM.themesGrid.querySelector(".themes-empty-state")

  if (visibleMatchCount > 0) {
    if (emptyEl) emptyEl.remove()
    return
  }

  const i18n = geti18n()
  if (!emptyEl) {
    emptyEl = document.createElement("div")
    emptyEl.className = "themes-empty-state"
    DOM.themesGrid.appendChild(emptyEl)
  }

  if (filterCategory === "custom") {
    emptyEl.innerHTML = `
      <span class="themes-empty-icon"><i class="fa-solid fa-wand-magic-sparkles"></i></span>
      <span class="themes-empty-title">${escapeHtml(i18n.themes_custom_empty_title || "No custom themes yet")}</span>
      <span class="themes-empty-hint">${escapeHtml(i18n.themes_custom_empty_hint || "Save your current colors, effects, clock and background as a reusable theme.")}</span>
      <button type="button" class="secondary-btn themes-empty-cta" data-action="create-theme">
        <i class="fa-solid fa-plus"></i> <span>${escapeHtml(i18n.save_current_theme || "Create Theme")}</span>
      </button>
    `
  } else {
    emptyEl.innerHTML = `
      <span class="themes-empty-icon"><i class="fa-solid fa-palette"></i></span>
      <span class="themes-empty-title">${escapeHtml(i18n.themes_empty_filter || "No themes match this category")}</span>
    `
  }
}

const syncShowAllThemesButton = (DOM, matchingCount) => {
  const showAllThemesBtn = document.getElementById("themes-show-all-btn")
  if (!showAllThemesBtn || !DOM.themesGrid) return

  const filterCategory = getActiveThemeFilter()
  const needsToggle =
    filterCategory === "all" && matchingCount > DEFAULT_VISIBLE_THEMES
  showAllThemesBtn.hidden = !needsToggle

  if (!needsToggle) return

  const isExpanded = DOM.themesGrid.classList.contains("show-all")
  const icon = showAllThemesBtn.querySelector("i")
  const textSpan = showAllThemesBtn.querySelector("span")
  const i18n = geti18n()

  if (icon) {
    icon.className = isExpanded
      ? "fa-solid fa-chevron-up"
      : "fa-solid fa-chevron-down"
  }

  if (textSpan) {
    if (isExpanded) {
      textSpan.setAttribute("data-i18n", "themes_show_less")
      textSpan.textContent = i18n.themes_show_less || "Show less"
    } else {
      textSpan.setAttribute("data-i18n", "themes_show_all")
      const template = i18n.themes_show_all || "Show all ({count})"
      textSpan.textContent = template.replace("{count}", matchingCount)
    }
  }
}

const syncThemesView = (DOM, filterCategory = getActiveThemeFilter()) => {
  if (!DOM.themesGrid) return

  const themeItems = DOM.themesGrid.querySelectorAll(".theme-item")
  let matchingCount = 0

  themeItems.forEach((item) => {
    let matches = true
    if (filterCategory === "custom") {
      matches = Boolean(item.dataset.theme?.startsWith("user-"))
    } else if (filterCategory !== "all") {
      const itemCategories = (item.getAttribute("data-category") || "")
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean)
      matches = itemCategories.includes(filterCategory)
    }

    item.classList.toggle("theme-filter-hidden", !matches)
    if (matches) matchingCount++
  })

  if (filterCategory !== "all") {
    DOM.themesGrid.classList.add("show-all")
  }

  syncThemesEmptyState(DOM, filterCategory, matchingCount)
  syncShowAllThemesButton(DOM, matchingCount)
}

const THEMES = {
  default: {
    accentColor: "#00ff73",
    sidebarBg: "rgba(20, 20, 25, 0.85)",
    panelBg: "rgba(26, 46, 31, 0.7)",
    glassBg: "rgba(255, 255, 255, 0.05)",
    glassBorder: "rgba(255, 255, 255, 0.08)",
    glassEdge: "rgba(255, 255, 255, 0.2)",
    effect: "none",
    hueTextMode: "off",
    font: "'Space Grotesk', sans-serif",
    clockFont: "'Space Grotesk', sans-serif",
    dateClockStyle: "default",
    clockColor: "#ffffff",
    dateColor: "#ffffff",
  },
  christmas: {
    accentColor: "#00d4ff",
    sidebarBg: "rgba(5, 15, 25, 0.9)",
    panelBg: "rgba(10, 25, 45, 0.75)",
    glassBg: "rgba(0, 212, 255, 0.05)",
    glassBorder: "rgba(0, 212, 255, 0.15)",
    glassEdge: "rgba(0, 212, 255, 0.2)",
    effect: "snowfallHD",
    hueTextMode: "off",
    font: "'Space Grotesk', sans-serif",
    clockFont: "'Space Grotesk', sans-serif",
    dateClockStyle: "glow",
    clockColor: "#ffffff",
    dateColor: "#e0f7fa",
  },
  cyberpunk: {
    accentColor: "#ffff00",
    sidebarBg: "rgba(10, 10, 0, 0.95)",
    panelBg: "rgba(20, 20, 0, 0.8)",
    glassBg: "rgba(255, 255, 0, 0.03)",
    glassBorder: "rgba(255, 255, 0, 0.15)",
    glassEdge: "rgba(255, 255, 0, 0.25)",
    effect: "hacker",
    hackerColor: "#ffff00",
    hueTextMode: "off",
    font: "'GohuFont', monospace",
    clockFont: "'SAIBA-45', sans-serif",
    clockFontTarget: "weekday",
    dateClockStyle: "cool",
    clockColor: "#ffffff",
    dateColor: "#ffffff",
  },
  ocean: {
    accentColor: "#00d4ff",
    sidebarBg: "rgba(5, 15, 25, 0.9)",
    panelBg: "rgba(10, 25, 45, 0.75)",
    glassBg: "rgba(0, 212, 255, 0.05)",
    glassBorder: "rgba(0, 212, 255, 0.15)",
    glassEdge: "rgba(0, 212, 255, 0.2)",
    effect: "oceanWave",
    oceanWaveColor: "#ffffff",
    hueTextMode: "off",
    font: "'Space Grotesk', sans-serif",
    clockFont: "'Space Grotesk', sans-serif",
    dateClockStyle: "sidestyle",
    sidestyleAlign: "center",
    clockColor: "#ffffff",
    dateColor: "#e0f7fa",
  },
  sakura: {
    accentColor: "#ffb7c5",
    sidebarBg: "rgba(30, 20, 25, 0.85)",
    panelBg: "rgba(45, 30, 35, 0.7)",
    glassBg: "rgba(255, 183, 197, 0.08)",
    glassBorder: "rgba(255, 183, 197, 0.2)",
    glassEdge: "rgba(255, 183, 197, 0.3)",
    effect: "sakura",
    hueTextMode: "off",
    font: "'Space Grotesk', sans-serif",
    clockFont: "'Electroharmonix', sans-serif",
    clockFontTarget: "weekday",
    dateClockStyle: "jp-style",
    clockColor: "#ffffff",
    dateColor: "#ffebf0",
  },
  space: {
    accentColor: "#ffffff",
    sidebarBg: "rgba(10, 10, 20, 0.95)",
    panelBg: "rgba(20, 20, 40, 0.8)",
    glassBg: "rgba(255, 255, 255, 0.05)",
    glassBorder: "rgba(255, 255, 255, 0.15)",
    glassEdge: "rgba(255, 255, 255, 0.25)",
    effect: "meteor",
    hueTextMode: "off",
    font: "'Space Grotesk', sans-serif",
    clockFont: "'Anurati', sans-serif",
    clockFontTarget: "weekday",
    dateClockStyle: "sidestyle",
    sidestyleAlign: "center",
    clockColor: "#ffffff",
    dateColor: "#ffffff",
  },
  bubbles: {
    accentColor: "#ffffff",
    sidebarBg: "rgba(20, 25, 30, 0.85)",
    panelBg: "rgba(30, 35, 45, 0.7)",
    glassBg: "rgba(255, 255, 255, 0.05)",
    glassBorder: "rgba(255, 255, 255, 0.15)",
    glassEdge: "rgba(255, 255, 255, 0.25)",
    effect: "bubbles",
    bubbleColor: "#ffffff",
    hueTextMode: "off",
    font: "'Space Grotesk', sans-serif",
    clockFont: "'Space Grotesk', sans-serif",
    dateClockStyle: "glow",
    clockColor: "#ffffff",
    dateColor: "#ffffff",
  },
  rainbow: {
    accentColor: "#ff00ff",
    sidebarBg: "rgba(15, 10, 20, 0.9)",
    panelBg: "rgba(25, 15, 30, 0.75)",
    glassBg: "rgba(255, 255, 255, 0.05)",
    glassBorder: "rgba(255, 255, 255, 0.15)",
    glassEdge: "rgba(255, 255, 255, 0.25)",
    effect: "rainbow",
    hueTextMode: "both",
    font: "'Space Grotesk', sans-serif",
    clockFont: "'Space Grotesk', sans-serif",
    dateClockStyle: "glow",
    clockColor: "#ffffff",
    dateColor: "#ffffff",
  },
  monochrome: {
    accentColor: "#ffffff",
    sidebarBg: "rgba(0, 0, 0, 0.95)",
    panelBg: "rgba(10, 10, 10, 0.85)",
    glassBg: "rgba(255, 255, 255, 0.05)",
    glassBorder: "rgba(255, 255, 255, 0.1)",
    glassEdge: "rgba(255, 255, 255, 0.15)",
    effect: "lightPillars",
    lightPillarsColor: "#ffffff",
    hueTextMode: "off",
    font: "'Space Grotesk', sans-serif",
    clockFont: "'Space Grotesk', sans-serif",
    dateClockStyle: "analog",
    analogMarkerMode: "full",
    clockColor: "#ffffff",
    dateColor: "#ffffff",
  },
  nature: {
    accentColor: "#ccff00",
    sidebarBg: "rgba(20, 30, 20, 0.85)",
    panelBg: "rgba(25, 40, 25, 0.7)",
    glassBg: "rgba(204, 255, 0, 0.05)",
    glassBorder: "rgba(204, 255, 0, 0.15)",
    glassEdge: "rgba(204, 255, 0, 0.25)",
    effect: "plantGrowth",
    plantGrowthColor: "#ccff00",
    hueTextMode: "off",
    font: "'Space Grotesk', sans-serif",
    clockFont: "'Anurati', sans-serif",
    dateClockStyle: "sidebar",
    clockColor: "#ffffff",
    dateColor: "#ccff00",
  },
  aurora: {
    accentColor: "#ccff00",
    sidebarBg: "rgba(10, 20, 15, 0.9)",
    panelBg: "rgba(15, 30, 25, 0.75)",
    glassBg: "rgba(204, 255, 0, 0.03)",
    glassBorder: "rgba(204, 255, 0, 0.12)",
    glassEdge: "rgba(204, 255, 0, 0.2)",
    effect: "northernLights",
    northernLightsColor: "#ccff00",
    northernLightsStyle: "hd",
    northernLightsBrightness: 0.9,
    hueTextMode: "off",
    font: "'Space Grotesk', sans-serif",
    clockFont: "'Space Grotesk', sans-serif",
    dateClockStyle: "round",
    clockColor: "#ffffff",
    dateColor: "#ffffff",
  },
  arctic: {
    accentColor: "#ffffff",
    sidebarBg: "rgba(10, 10, 15, 0.9)",
    panelBg: "rgba(255, 255, 255, 0.85)",
    glassBg: "rgba(255, 255, 255, 0.15)",
    glassBorder: "rgba(255, 255, 255, 0.3)",
    glassEdge: "rgba(255, 255, 255, 0.4)",
    effect: "galaxy",
    hueTextMode: "off",
    font: "'Space Grotesk', sans-serif",
    clockFont: "'Space Grotesk', sans-serif",
    dateClockStyle: "fliqlo",
    fliqloTheme: "dark",
    clockColor: "#ffffff",
    dateColor: "#ffffff",
    contextMenuStyle: "light",
  },
  catppuccin: {
    accentColor: "#cba6f7",
    sidebarBg: "rgba(24, 24, 37, 0.85)",
    panelBg: "rgba(30, 30, 46, 0.75)",
    glassBg: "rgba(255, 255, 255, 0.05)",
    glassBorder: "rgba(255, 255, 255, 0.1)",
    glassEdge: "rgba(255, 255, 255, 0.15)",
    effect: "none",
    hueTextMode: "off",
    font: "'Space Grotesk', sans-serif",
    clockFont: "'Space Grotesk', sans-serif",
    dateClockStyle: "default",
    clockColor: "#cdd6f4",
    dateColor: "#bac2de",
  },
  nord: {
    accentColor: "#88c0d0",
    sidebarBg: "rgba(46, 52, 64, 0.85)",
    panelBg: "rgba(59, 66, 82, 0.75)",
    glassBg: "rgba(216, 222, 233, 0.05)",
    glassBorder: "rgba(216, 222, 233, 0.1)",
    glassEdge: "rgba(216, 222, 233, 0.15)",
    effect: "none",
    hueTextMode: "off",
    font: "'Space Grotesk', sans-serif",
    clockFont: "'Space Grotesk', sans-serif",
    dateClockStyle: "default",
    clockColor: "#eceff4",
    dateColor: "#e5e9f0",
  },
  night_owl: {
    accentColor: "#82aaff",
    sidebarBg: "rgba(1, 22, 39, 0.85)",
    panelBg: "rgba(1, 22, 39, 0.75)",
    glassBg: "rgba(255, 255, 255, 0.05)",
    glassBorder: "rgba(255, 255, 255, 0.1)",
    glassEdge: "rgba(255, 255, 255, 0.15)",
    effect: "none",
    hueTextMode: "off",
    font: "'Space Grotesk', sans-serif",
    clockFont: "'Space Grotesk', sans-serif",
    dateClockStyle: "default",
    clockColor: "#d6deeb",
    dateColor: "#d6deeb",
  },
  monokai: {
    accentColor: "#a6e22e",
    sidebarBg: "rgba(39, 40, 34, 0.85)",
    panelBg: "rgba(45, 46, 39, 0.75)",
    glassBg: "rgba(255, 255, 255, 0.05)",
    glassBorder: "rgba(255, 255, 255, 0.1)",
    glassEdge: "rgba(255, 255, 255, 0.15)",
    effect: "none",
    hueTextMode: "off",
    font: "'Space Grotesk', sans-serif",
    clockFont: "'Space Grotesk', sans-serif",
    dateClockStyle: "default",
    clockColor: "#f8f8f2",
    dateColor: "#f8f8f2",
  },
  tokyo_night: {
    accentColor: "#7aa2f7",
    sidebarBg: "rgba(22, 22, 30, 0.85)",
    panelBg: "rgba(26, 27, 38, 0.75)",
    glassBg: "rgba(255, 255, 255, 0.05)",
    glassBorder: "rgba(255, 255, 255, 0.1)",
    glassEdge: "rgba(255, 255, 255, 0.15)",
    effect: "none",
    hueTextMode: "off",
    font: "'Space Grotesk', sans-serif",
    clockFont: "'Space Grotesk', sans-serif",
    dateClockStyle: "default",
    clockColor: "#c0caf5",
    dateColor: "#a9b1d6",
  },
  one_dark: {
    accentColor: "#61afef",
    sidebarBg: "rgba(33, 37, 43, 0.85)",
    panelBg: "rgba(40, 44, 52, 0.75)",
    glassBg: "rgba(255, 255, 255, 0.05)",
    glassBorder: "rgba(255, 255, 255, 0.1)",
    glassEdge: "rgba(255, 255, 255, 0.15)",
    effect: "none",
    hueTextMode: "off",
    font: "'Space Grotesk', sans-serif",
    clockFont: "'Space Grotesk', sans-serif",
    dateClockStyle: "default",
    clockColor: "#abb2bf",
    dateColor: "#abb2bf",
  },
  darcula: {
    accentColor: "#cc7832",
    sidebarBg: "rgba(43, 43, 43, 0.85)",
    panelBg: "rgba(60, 63, 65, 0.75)",
    glassBg: "rgba(255, 255, 255, 0.05)",
    glassBorder: "rgba(255, 255, 255, 0.1)",
    glassEdge: "rgba(255, 255, 255, 0.15)",
    effect: "none",
    hueTextMode: "off",
    font: "'Space Grotesk', sans-serif",
    clockFont: "'Space Grotesk', sans-serif",
    dateClockStyle: "default",
    clockColor: "#a9b7c6",
    dateColor: "#a9b7c6",
  },
  winter_is_coming: {
    accentColor: "#569cd6",
    sidebarBg: "rgba(1, 22, 39, 0.85)",
    panelBg: "rgba(1, 22, 39, 0.75)",
    glassBg: "rgba(255, 255, 255, 0.05)",
    glassBorder: "rgba(255, 255, 255, 0.1)",
    glassEdge: "rgba(255, 255, 255, 0.15)",
    effect: "none",
    hueTextMode: "off",
    font: "'Space Grotesk', sans-serif",
    clockFont: "'Space Grotesk', sans-serif",
    dateClockStyle: "default",
    clockColor: "#d6deeb",
    dateColor: "#d6deeb",
  },
  github_dark: {
    accentColor: "#58a6ff",
    sidebarBg: "rgba(13, 17, 23, 0.85)",
    panelBg: "rgba(22, 27, 34, 0.75)",
    glassBg: "rgba(255, 255, 255, 0.05)",
    glassBorder: "rgba(255, 255, 255, 0.1)",
    glassEdge: "rgba(255, 255, 255, 0.15)",
    effect: "none",
    hueTextMode: "off",
    font: "'Space Grotesk', sans-serif",
    clockFont: "'Space Grotesk', sans-serif",
    dateClockStyle: "default",
    clockColor: "#c9d1d9",
    dateColor: "#c9d1d9",
  },
  dracula: {
    accentColor: "#bd93f9",
    sidebarBg: "rgba(40, 42, 54, 0.85)",
    panelBg: "rgba(68, 71, 90, 0.75)",
    glassBg: "rgba(255, 255, 255, 0.05)",
    glassBorder: "rgba(255, 255, 255, 0.1)",
    glassEdge: "rgba(255, 255, 255, 0.15)",
    effect: "none",
    hueTextMode: "off",
    font: "'Space Grotesk', sans-serif",
    clockFont: "'Space Grotesk', sans-serif",
    dateClockStyle: "default",
    clockColor: "#f8f8f2",
    dateColor: "#6272a4",
  },
  ayu_dark: {
    accentColor: "#ffb454",
    sidebarBg: "rgba(10, 14, 20, 0.85)",
    panelBg: "rgba(15, 20, 25, 0.75)",
    glassBg: "rgba(255, 255, 255, 0.05)",
    glassBorder: "rgba(255, 255, 255, 0.1)",
    glassEdge: "rgba(255, 255, 255, 0.15)",
    effect: "none",
    hueTextMode: "off",
    font: "'Space Grotesk', sans-serif",
    clockFont: "'Space Grotesk', sans-serif",
    dateClockStyle: "default",
    clockColor: "#bfbdb6",
    dateColor: "#5c6773",
  },
  synthwave84: {
    accentColor: "#f92aad",
    sidebarBg: "rgba(38, 35, 53, 0.85)",
    panelBg: "rgba(43, 33, 58, 0.75)",
    glassBg: "rgba(255, 255, 255, 0.05)",
    glassBorder: "rgba(255, 255, 255, 0.1)",
    glassEdge: "rgba(255, 255, 255, 0.15)",
    effect: "none",
    hueTextMode: "off",
    font: "'Space Grotesk', sans-serif",
    clockFont: "'Space Grotesk', sans-serif",
    dateClockStyle: "default",
    clockColor: "#ffffff",
    dateColor: "#848bbd",
  },
  gruvbox_dark: {
    accentColor: "#fe8019",
    sidebarBg: "rgba(40, 40, 40, 0.85)",
    panelBg: "rgba(60, 56, 54, 0.75)",
    glassBg: "rgba(255, 255, 255, 0.05)",
    glassBorder: "rgba(255, 255, 255, 0.1)",
    glassEdge: "rgba(255, 255, 255, 0.15)",
    effect: "none",
    hueTextMode: "off",
    font: "'Space Grotesk', sans-serif",
    clockFont: "'Space Grotesk', sans-serif",
    dateClockStyle: "default",
    clockColor: "#ebdbb2",
    dateColor: "#928374",
  },
  palenight: {
    accentColor: "#c792ea",
    sidebarBg: "rgba(41, 45, 62, 0.85)",
    panelBg: "rgba(50, 55, 77, 0.75)",
    glassBg: "rgba(255, 255, 255, 0.05)",
    glassBorder: "rgba(255, 255, 255, 0.1)",
    glassEdge: "rgba(255, 255, 255, 0.15)",
    effect: "none",
    hueTextMode: "off",
    font: "'Space Grotesk', sans-serif",
    clockFont: "'Space Grotesk', sans-serif",
    dateClockStyle: "default",
    clockColor: "#bfc7d5",
    dateColor: "#676e95",
  },
  cobalt2: {
    accentColor: "#ffc600",
    sidebarBg: "rgba(25, 53, 73, 0.85)",
    panelBg: "rgba(30, 60, 82, 0.75)",
    glassBg: "rgba(255, 255, 255, 0.05)",
    glassBorder: "rgba(255, 255, 255, 0.1)",
    glassEdge: "rgba(255, 255, 255, 0.15)",
    effect: "none",
    hueTextMode: "off",
    font: "'Space Grotesk', sans-serif",
    clockFont: "'Space Grotesk', sans-serif",
    dateClockStyle: "default",
    clockColor: "#ffffff",
    dateColor: "#0088ff",
  },
  solarized_dark: {
    accentColor: "#268bd2",
    sidebarBg: "rgba(0, 43, 54, 0.85)",
    panelBg: "rgba(7, 54, 66, 0.75)",
    glassBg: "rgba(255, 255, 255, 0.05)",
    glassBorder: "rgba(255, 255, 255, 0.1)",
    glassEdge: "rgba(255, 255, 255, 0.15)",
    effect: "none",
    hueTextMode: "off",
    font: "'Space Grotesk', sans-serif",
    clockFont: "'Space Grotesk', sans-serif",
    dateClockStyle: "default",
    clockColor: "#839496",
    dateColor: "#586e75",
  },
}

// List of settings that themes are allowed to modify.
export const THEMEABLE_KEYS = [
  "background",
  "activeBgUid",
  "unsplashLastCredit",
  "accentColor",
  "sidebarBg",
  "panelBg",
  "glassBg",
  "glassBorder",
  "glassEdge",
  "effect",
  "hueTextMode",
  "font",
  "clockFont",
  "clockFontTarget",
  "dateClockStyle",
  "clockColor",
  "dateColor",
  "analogMarkerMode",
  "sidestyleAlign",
  "hackerColor",
  "oceanWaveColor",
  "sakuraColor",
  "bubbleColor",
  "lightPillarsColor",
  "plantGrowthColor",
  "starColor",
  "meteorColor",
  "auraColor",
  "northernLightsColor",
  "pixelCubesColor",
  "snowfallColor",
  "sunbeamColor",
  "sunbeamMode",
  "rainHDColor",
  "musicBarsColor",
  "wavyLinesColor",
  "wavyLinesMode",
  "cloudDriftMood",
  "shinyColor",
  "lineShinyColor",
  "lineShinyMode",
  "nintendoPixelMode",
  "nintendoPixelColor",
  "northernLightsStyle",
  "northernLightsBrightness",
  "fliqloTheme",
  "contextMenuStyle",
  "sidebarClockFlip",
  "analogBlurBackground",
]

export const THEME_KEY_GROUPS = {
  background: [
    "background",
    "activeBgUid",
    "unsplashLastCredit",
  ],
  colors: [
    "accentColor",
    "sidebarBg",
    "panelBg",
    "glassBg",
    "glassBorder",
    "glassEdge",
    "hueTextMode",
    "contextMenuStyle",
    "analogBlurBackground",
  ],
  fonts: [
    "font",
    "clockFont",
    "clockFontTarget",
  ],
  clock: [
    "dateClockStyle",
    "clockColor",
    "dateColor",
    "analogMarkerMode",
    "sidestyleAlign",
    "sidebarClockFlip",
    "fliqloTheme",
  ],
  effects: [
    "effect",
    "hackerColor",
    "oceanWaveColor",
    "sakuraColor",
    "bubbleColor",
    "lightPillarsColor",
    "plantGrowthColor",
    "starColor",
    "meteorColor",
    "auraColor",
    "northernLightsColor",
    "pixelCubesColor",
    "snowfallColor",
    "sunbeamColor",
    "sunbeamMode",
    "rainHDColor",
    "musicBarsColor",
    "wavyLinesColor",
    "wavyLinesMode",
    "cloudDriftMood",
    "shinyColor",
    "lineShinyColor",
    "lineShinyMode",
    "nintendoPixelMode",
    "nintendoPixelColor",
    "northernLightsStyle",
    "northernLightsBrightness",
  ],
}

export function isThemeKeyInScope(key, settings) {
  if (THEME_KEY_GROUPS.background.includes(key)) {
    return settings.themeScopeBackground !== false
  }
  if (THEME_KEY_GROUPS.colors.includes(key)) {
    return settings.themeScopeColors !== false
  }
  if (THEME_KEY_GROUPS.fonts.includes(key)) {
    return settings.themeScopeFonts !== false
  }
  if (THEME_KEY_GROUPS.clock.includes(key)) {
    return settings.themeScopeClock !== false
  }
  if (THEME_KEY_GROUPS.effects.includes(key)) {
    return settings.themeScopeEffects !== false
  }
  return true
}

// Variable to store user's manual settings before a theme was applied
let preThemeSnapshot = null

export function initThemeManager(
  DOM,
  handleSettingUpdate,
  updateSettingsInputs,
) {
  if (!DOM.themesGrid) return

  // Load and render user themes
  renderUserThemes(DOM, handleSettingUpdate, updateSettingsInputs)

  // Load and render user styles
  renderUserStyles(DOM, handleSettingUpdate, updateSettingsInputs)

  const currentTheme = getSettings().theme

  const updateActiveUI = (selectedTheme) => {
    // Refresh items as they might have changed after rendering user themes
    const allItems = DOM.themesGrid.querySelectorAll(".theme-item")
    allItems.forEach((item) => {
      item.classList.toggle("active", item.dataset.theme === selectedTheme)
    })
  }

  // Set initial active UI based on saved theme setting
  if (currentTheme) {
    updateActiveUI(currentTheme)
  }

  // Use event delegation for themes grid to handle dynamic user themes and empty-state CTA
  DOM.themesGrid.addEventListener("click", (e) => {
    e.stopPropagation()

    if (e.target.closest("[data-action='create-theme']")) {
      if (DOM.saveThemeModal) {
        DOM.saveThemeModal.classList.add("open")
        DOM.customThemeNameInput?.focus()
      }
      return
    }

    const themeItem = e.target.closest(".theme-item")
    if (!themeItem) return

    // Handle delete button
    if (e.target.closest(".delete-theme-btn")) {
      const themeKey = themeItem.dataset.theme
      if (themeKey?.startsWith("user-")) {
        deleteUserTheme(
          themeKey,
          DOM,
          handleSettingUpdate,
          updateSettingsInputs,
        )
      }
      return
    }

    const themeKey = themeItem.dataset.theme

    // If clicking the ALREADY active theme, treat it as "deselect" and restore original
    if (themeItem.classList.contains("active")) {
      updateActiveUI(null)
      updateSetting("theme", null)
      restoreUserOriginalSettings(updateSettingsInputs)
      return
    }

    const themeData = getThemeDataByKey(themeKey)

    if (themeData) {
      // Before applying the very first theme in a sequence, take a snapshot of current settings
      captureUserSnapshot()
      const prevThemeKey = getSettings().theme
      const prevSnapshot = preThemeSnapshot ? { ...preThemeSnapshot } : null

      updateActiveUI(themeKey)
      updateSetting("theme", themeKey)
      applyTheme(themeData, updateSettingsInputs)

      const themeName =
        themeItem.querySelector(".theme-name")?.textContent || themeKey
      const i18n = geti18n()
      showToast((i18n.toast_applied_theme || 'Theme applied: {name}').replace('{name}', themeName), {
        undoFn: () => {
          updateActiveUI(prevThemeKey || null)
          updateSetting("theme", prevThemeKey || null)
          if (prevSnapshot) {
            updateAllSettings(prevSnapshot)
            preThemeSnapshot = null
          } else {
            restoreUserOriginalSettings(updateSettingsInputs)
          }
          if (updateSettingsInputs) updateSettingsInputs()
          saveSettings(true)
          if (window.appApplySettings) window.appApplySettings()
        },
      })
    }
  })

  // Theme Application Scope Controls
  const scopeKeys = [
    { id: "theme-scope-colors", key: "themeScopeColors" },
    { id: "theme-scope-effects", key: "themeScopeEffects" },
    { id: "theme-scope-clock", key: "themeScopeClock" },
    { id: "theme-scope-fonts", key: "themeScopeFonts" },
    { id: "theme-scope-background", key: "themeScopeBackground" },
  ]

  const reapplyActiveThemeIfAny = () => {
    const themeData = getThemeDataByKey(getSettings().theme)
    if (themeData) {
      applyTheme(themeData, updateSettingsInputs)
    }
  }

  const updateScopeBadge = () => {
    const badge = document.getElementById("theme-scope-badge")
    if (!badge) return
    const activeCount = scopeKeys.filter(({ id }) => {
      const el = document.getElementById(id)
      return el && el.checked
    }).length
    badge.textContent = `${activeCount}/${scopeKeys.length}`
  }

  scopeKeys.forEach(({ id, key }) => {
    const el = document.getElementById(id)
    if (el) {
      el.checked = getSettings()[key] !== false
      el.addEventListener("change", () => {
        updateSetting(key, el.checked)
        saveSettings(true)
        updateScopeBadge()
        reapplyActiveThemeIfAny()
      })
    }
  })
  updateScopeBadge()

  // Show All / Show Less Themes toggle button
  const showAllThemesBtn = document.getElementById("themes-show-all-btn")

  // Theme Category Filter Pills (Appearance 2.0)
  const categoryFilterBar = document.getElementById("theme-category-filter-bar")
  if (categoryFilterBar && DOM.themesGrid) {
    // Enable horizontal scrolling via mouse wheel
    categoryFilterBar.addEventListener(
      "wheel",
      (e) => {
        if (e.deltaY !== 0) {
          e.preventDefault()
          categoryFilterBar.scrollLeft += e.deltaY
        }
      },
      { passive: false },
    )

    // Enable drag-to-scroll (mouse drag & swipe)
    let isDown = false
    let startX = 0
    let scrollLeft = 0
    let hasDragged = false

    categoryFilterBar.addEventListener("mousedown", (e) => {
      isDown = true
      hasDragged = false
      startX = e.pageX - categoryFilterBar.offsetLeft
      scrollLeft = categoryFilterBar.scrollLeft
    })

    categoryFilterBar.addEventListener("mouseleave", () => {
      isDown = false
    })

    categoryFilterBar.addEventListener("mouseup", () => {
      isDown = false
    })

    categoryFilterBar.addEventListener("mousemove", (e) => {
      if (!isDown) return
      const x = e.pageX - categoryFilterBar.offsetLeft
      const walk = (x - startX) * 1.5
      if (Math.abs(walk) > 5) {
        hasDragged = true
      }
      categoryFilterBar.scrollLeft = scrollLeft - walk
    })

    categoryFilterBar.addEventListener("click", (e) => {
      if (hasDragged) {
        hasDragged = false
        return
      }

      const pill = e.target.closest(".theme-filter-pill")
      if (!pill) return

      categoryFilterBar
        .querySelectorAll(".theme-filter-pill")
        .forEach((p) => p.classList.remove("active"))
      pill.classList.add("active")

      // Center clicked pill smoothly in the scroll container
      pill.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "center",
      })

      const filterCategory = pill.getAttribute("data-theme-filter") || "all"
      syncThemesView(DOM, filterCategory)
    })
  }

  if (showAllThemesBtn) {
    syncThemesView(DOM)
    showAllThemesBtn.addEventListener("click", () => {
      DOM.themesGrid.classList.toggle("show-all")
      syncThemesView(DOM)
    })
  } else {
    syncThemesView(DOM)
  }

  const openModal = (modal, input) => {
    if (!modal) return
    modal.classList.add("open")
    if (input) {
      requestAnimationFrame(() => input.focus())
    }
  }

  const closeModal = (modal) => {
    if (!modal) return
    modal.classList.remove("open")
  }

  // Save current theme button
  if (DOM.saveCurrentThemeBtn) {
    DOM.saveCurrentThemeBtn.addEventListener("click", () => {
      openModal(DOM.saveThemeModal, DOM.customThemeNameInput)
    })
  }

  // Save current style button
  if (DOM.saveCurrentStyleBtn) {
    DOM.saveCurrentStyleBtn.addEventListener("click", () => {
      openModal(DOM.saveStyleModal, DOM.customStyleNameInput)
    })
  }

  // Icon selection in theme modal
  if (DOM.themeIconGrid) {
    const icons = DOM.themeIconGrid.querySelectorAll(".icon-option")
    icons.forEach((icon) => {
      icon.addEventListener("click", () => {
        icons.forEach((i) => i.classList.remove("active"))
        icon.classList.add("active")
      })
    })
  }

  // Icon selection in style modal
  if (DOM.styleIconGrid) {
    const icons = DOM.styleIconGrid.querySelectorAll(".icon-option")
    icons.forEach((icon) => {
      icon.addEventListener("click", () => {
        icons.forEach((i) => i.classList.remove("active"))
        icon.classList.add("active")
      })
    })
  }

  // Close theme modal
  if (DOM.closeSaveThemeModalBtn) {
    DOM.closeSaveThemeModalBtn.addEventListener("click", () => {
      closeModal(DOM.saveThemeModal)
    })
  }

  // Close style modal
  if (DOM.closeSaveStyleModalBtn) {
    DOM.closeSaveStyleModalBtn.addEventListener("click", () => {
      closeModal(DOM.saveStyleModal)
    })
  }

  // Escape key support for closing open save modals
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return
    if (DOM.saveThemeModal?.classList.contains("open")) {
      closeModal(DOM.saveThemeModal)
    }
    if (DOM.saveStyleModal?.classList.contains("open")) {
      closeModal(DOM.saveStyleModal)
    }
  })

  // Confirm save theme logic
  const handleConfirmSave = () => {
    if (!DOM.customThemeNameInput) return
    const name = DOM.customThemeNameInput.value.trim() || "My Theme"
    const activeIcon = DOM.themeIconGrid?.querySelector(".icon-option.active")
    const icon = sanitizeFaIcon(activeIcon?.dataset.icon, "fa-palette")

    const success = saveUserTheme(
      name,
      icon,
      DOM,
      handleSettingUpdate,
      updateSettingsInputs,
    )

    if (success) {
      closeModal(DOM.saveThemeModal)
      DOM.customThemeNameInput.value = ""
    }
  }

  if (DOM.confirmSaveThemeBtn) {
    DOM.confirmSaveThemeBtn.addEventListener("click", handleConfirmSave)
  }

  // Confirm save style logic
  const handleConfirmSaveStyle = () => {
    try {
      if (!DOM.customStyleNameInput) {
        throw new Error("customStyleNameInput is not defined in DOM")
      }
      const name = DOM.customStyleNameInput.value.trim() || "My Style"
      const activeIcon = DOM.styleIconGrid?.querySelector(".icon-option.active")
      const icon = sanitizeFaIcon(activeIcon?.dataset.icon, "fa-bookmark")

      const success = saveUserStyle(
        name,
        icon,
        DOM,
        handleSettingUpdate,
        updateSettingsInputs,
      )

      if (success) {
        closeModal(DOM.saveStyleModal)
        DOM.customStyleNameInput.value = ""
      }
    } catch (err) {
      console.error("Error in handleConfirmSaveStyle:", err)
      const i18n = geti18n()
      showAlert(
        `${i18n.error_save_style || "Failed to save style"}: ${err.message}`,
      )
    }
  }

  if (DOM.confirmSaveStyleBtn) {
    DOM.confirmSaveStyleBtn.addEventListener("click", handleConfirmSaveStyle)
  }

  // Enter key support for theme name
  if (DOM.customThemeNameInput) {
    DOM.customThemeNameInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        handleConfirmSave()
      }
    })
  }

  // Enter key support for style name
  if (DOM.customStyleNameInput) {
    DOM.customStyleNameInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        handleConfirmSaveStyle()
      }
    })
  }

  // Click outside theme modal to close
  if (DOM.saveThemeModal) {
    DOM.saveThemeModal.addEventListener("click", (e) => {
      if (e.target === DOM.saveThemeModal) {
        closeModal(DOM.saveThemeModal)
      }
    })
  }

  // Click outside style modal to close
  if (DOM.saveStyleModal) {
    DOM.saveStyleModal.addEventListener("click", (e) => {
      if (e.target === DOM.saveStyleModal) {
        closeModal(DOM.saveStyleModal)
      }
    })
  }

  // Handle delete style button clicks & keyboard activation (event delegation)
  const triggerDeleteStyle = (deleteBtn) => {
    const styleBtn = deleteBtn.closest(".style-preset-btn")
    const styleId = styleBtn?.dataset.stylePreset
    if (styleId && styleId.startsWith("user-style-")) {
      deleteUserStyle(styleId, DOM, handleSettingUpdate, updateSettingsInputs)
    }
  }

  if (DOM.stylePresetGrid) {
    DOM.stylePresetGrid.addEventListener("click", (e) => {
      const deleteBtn = e.target.closest(".delete-style-btn")
      if (!deleteBtn) return
      e.stopPropagation()
      e.preventDefault()
      triggerDeleteStyle(deleteBtn)
    })

    DOM.stylePresetGrid.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return
      const deleteBtn = e.target.closest(".delete-style-btn")
      if (!deleteBtn) return
      e.stopPropagation()
      e.preventDefault()
      triggerDeleteStyle(deleteBtn)
    })
  }
}

function renderUserThemes(DOM, handleSettingUpdate, updateSettingsInputs) {
  if (!DOM.themesGrid) return

  // Clear existing user themes (keep default themes)
  DOM.themesGrid
    .querySelectorAll(".theme-item[data-theme^='user-']")
    .forEach((el) => el.remove())

  const i18n = geti18n()
  const currentTheme = getSettings().theme
  const userThemes = getSettings().userThemes || []
  const deleteTitle = escapeHtml(i18n.delete_theme_title || "Delete Theme")

  userThemes.forEach((theme) => {
    const item = document.createElement("div")
    item.className = "theme-item"
    item.dataset.theme = theme.id
    item.dataset.category = "custom"
    if (theme.id === currentTheme) {
      item.classList.add("active")
    }

    const previewColor = theme.snapshot?.accentColor || "#a8c0ff"
    const safeIcon = sanitizeFaIcon(theme.icon, "fa-palette")
    const safeName = escapeHtml(theme.name || "My Theme")
    item.style.setProperty("--theme-card-accent", previewColor)

    item.innerHTML = `
      <div class="theme-preview">
        <i class="fa-solid ${safeIcon} preview-icon"></i>
      </div>
      <span class="theme-name">${safeName}</span>
      <div class="active-indicator"><i class="fa-solid fa-check"></i></div>
      <button type="button" class="delete-theme-btn" title="${deleteTitle}" aria-label="${deleteTitle}"><i class="fa-solid fa-trash-can"></i></button>
    `

    DOM.themesGrid.appendChild(item)
  })

  syncThemesView(DOM)
}

function saveUserTheme(
  name,
  icon,
  DOM,
  handleSettingUpdate,
  updateSettingsInputs,
) {
  const i18n = geti18n()
  const currentSettings = getSettings()
  const userThemes = currentSettings.userThemes || []

  // Check for duplicates
  const isDuplicate = userThemes.some(
    (t) => String(t.name || "").toLowerCase() === name.toLowerCase(),
  )
  if (isDuplicate) {
    showAlert(
      i18n.alert_duplicate_theme ||
        "A theme with this name already exists. Please choose a different name.",
    )
    return false
  }

  const snapshot = {}
  THEMEABLE_KEYS.forEach((key) => {
    if (currentSettings[key] !== undefined) {
      snapshot[key] = currentSettings[key]
    }
  })

  const newTheme = {
    id: "user-" + Date.now(),
    name,
    icon: sanitizeFaIcon(icon, "fa-palette"),
    snapshot,
  }

  updateSetting("userThemes", [...userThemes, newTheme])
  saveSettings(true)

  renderUserThemes(DOM, handleSettingUpdate, updateSettingsInputs)

  // Show success toast
  const toastMsg = i18n.toast_saved_theme
    ? i18n.toast_saved_theme.replace("{name}", name)
    : `Theme saved: ${name}`
  showToast(toastMsg, { type: "success" })

  return true
}

async function deleteUserTheme(
  id,
  DOM,
  handleSettingUpdate,
  updateSettingsInputs,
) {
  const i18n = geti18n()
  const confirmed = await showConfirm(
    i18n.confirm_delete_theme ||
      "Are you sure you want to delete this custom theme?",
  )
  if (!confirmed) return

  const currentSettings = getSettings()
  const userThemes = currentSettings.userThemes || []
  const deletedTheme = userThemes.find((t) => t.id === id)
  if (!deletedTheme) return

  updateSetting(
    "userThemes",
    userThemes.filter((t) => t.id !== id),
  )

  // If the deleted theme was active, reset to default
  const prevActiveTheme = currentSettings.theme
  if (prevActiveTheme === id) {
    updateSetting("theme", null)
    restoreUserOriginalSettings(updateSettingsInputs)
  }

  saveSettings(true)
  renderUserThemes(DOM, handleSettingUpdate, updateSettingsInputs)

  // Show Toast with Undo
  const toastMsg = i18n.toast_deleted_theme
    ? i18n.toast_deleted_theme.replace("{name}", deletedTheme.name)
    : `Theme deleted: ${deletedTheme.name}`

  showToast(toastMsg, {
    undoFn: () => {
      const currentThemes = getSettings().userThemes || []
      updateSetting("userThemes", [...currentThemes, deletedTheme])
      if (prevActiveTheme === id) {
        updateSetting("theme", id)
        applyTheme(deletedTheme.snapshot || {}, updateSettingsInputs)
      }
      saveSettings(true)
      renderUserThemes(DOM, handleSettingUpdate, updateSettingsInputs)
    },
  })
}

function captureUserSnapshot() {
  if (preThemeSnapshot !== null) return

  const currentSettings = getSettings()
  preThemeSnapshot = {}

  THEMEABLE_KEYS.forEach((key) => {
    if (currentSettings[key] !== undefined) {
      preThemeSnapshot[key] = currentSettings[key]
    }
  })
}

function restoreUserOriginalSettings(updateSettingsInputs) {
  if (!preThemeSnapshot) return

  const currentSettings = getSettings()
  const restoreData = {}

  Object.entries(preThemeSnapshot).forEach(([key, value]) => {
    if (isThemeKeyInScope(key, currentSettings)) {
      restoreData[key] = value
    }
  })

  updateAllSettings(restoreData)
  preThemeSnapshot = null // Clear so next theme click takes a fresh snapshot

  if (updateSettingsInputs) updateSettingsInputs()
  saveSettings(true)
  if (window.appApplySettings) window.appApplySettings()
}

function applyTheme(themeData, updateSettingsInputs) {
  const currentSettings = getSettings()
  const resetData = {}

  // Reset to user's original state (or default if not set) first,
  // but only for keys within the active theme application scope!
  THEMEABLE_KEYS.forEach((key) => {
    if (!isThemeKeyInScope(key, currentSettings)) return

    if (preThemeSnapshot && preThemeSnapshot[key] !== undefined) {
      resetData[key] = preThemeSnapshot[key]
    } else if (defaultSettings[key] !== undefined) {
      resetData[key] = defaultSettings[key]
    }
  })

  // Filter incoming theme data by active scope
  const filteredThemeData = {}
  Object.entries(themeData).forEach(([key, value]) => {
    if (isThemeKeyInScope(key, currentSettings)) {
      filteredThemeData[key] = value
    }
  })

  const finalData = { ...resetData, ...filteredThemeData }
  updateAllSettings(finalData)

  if (updateSettingsInputs) updateSettingsInputs()
  saveSettings(true)
  if (window.appApplySettings) window.appApplySettings()
}

export function renderUserStyles(
  DOM,
  handleSettingUpdate,
  updateSettingsInputs,
) {
  if (!DOM.stylePresetGrid) return

  // Clear existing user styles (keep default styles)
  DOM.stylePresetGrid
    .querySelectorAll(".style-preset-btn[data-style-preset^='user-style-']")
    .forEach((el) => el.remove())

  const i18n = geti18n()
  const customHint = escapeHtml(i18n.style_preset_custom || "Custom Preset")
  const deleteTitle = escapeHtml(i18n.delete_style_title || "Delete Style")
  const userStyles = getSettings().userStyles || []

  userStyles.forEach((style) => {
    const btn = document.createElement("button")
    btn.type = "button"
    btn.className = "style-preset-btn"
    btn.dataset.stylePreset = style.id

    const safeIcon = sanitizeFaIcon(style.icon, "fa-bookmark")
    const safeName = escapeHtml(style.name || "My Style")

    btn.innerHTML = `
      <span class="style-preset-icon"><i class="fa-solid ${safeIcon}"></i></span>
      <span class="style-preset-name">${safeName}</span>
      <small data-i18n="style_preset_custom">${customHint}</small>
      <span class="delete-style-btn" role="button" tabindex="0" title="${deleteTitle}" aria-label="${deleteTitle}">
        <i class="fa-solid fa-trash-can"></i>
      </span>
    `

    DOM.stylePresetGrid.appendChild(btn)
  })

  // Apply visual active status
  const currentPreset = getSettings().interfaceStylePreset
  DOM.stylePresetGrid.querySelectorAll(".style-preset-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.stylePreset === currentPreset)
  })
}

function saveUserStyle(
  name,
  icon,
  DOM,
  handleSettingUpdate,
  updateSettingsInputs,
) {
  try {
    const i18n = geti18n()
    const currentSettings = getSettings()
    const userStyles = currentSettings.userStyles || []

    // Check for duplicates
    const isDuplicate = userStyles.some(
      (s) => String(s.name || "").toLowerCase() === name.toLowerCase(),
    )
    if (isDuplicate) {
      showAlert(
        i18n.alert_duplicate_style ||
          "A style preset with this name already exists. Please choose a different name.",
      )
      return false
    }

    const snapshot = {}
    INTERFACE_STYLE_KEYS.forEach((key) => {
      if (currentSettings[key] !== undefined) {
        snapshot[key] = currentSettings[key]
      }
    })

    const newStyle = {
      id: "user-style-" + Date.now(),
      name,
      icon: sanitizeFaIcon(icon, "fa-bookmark"),
      snapshot,
    }

    updateSetting("userStyles", [...userStyles, newStyle])
    saveSettings(true)

    renderUserStyles(DOM, handleSettingUpdate, updateSettingsInputs)

    // Show success toast
    const toastMsg = i18n.toast_saved_style
      ? i18n.toast_saved_style.replace("{name}", name)
      : `Style saved: ${name}`
    showToast(toastMsg, { type: "success" })

    return true
  } catch (err) {
    console.error("Exception inside saveUserStyle:", err)
    throw err
  }
}

async function deleteUserStyle(
  id,
  DOM,
  handleSettingUpdate,
  updateSettingsInputs,
) {
  const i18n = geti18n()
  const confirmed = await showConfirm(
    i18n.confirm_delete_style ||
      "Are you sure you want to delete this custom style?",
  )
  if (!confirmed) return

  const currentSettings = getSettings()
  const userStyles = currentSettings.userStyles || []
  const deletedStyle = userStyles.find((s) => s.id === id)
  if (!deletedStyle) return

  updateSetting(
    "userStyles",
    userStyles.filter((s) => s.id !== id),
  )

  // If the deleted preset was active, reset to default (or "custom")
  const prevActivePreset = currentSettings.interfaceStylePreset
  if (prevActivePreset === id) {
    updateSetting("interfaceStylePreset", "custom")
  }

  saveSettings(true)
  renderUserStyles(DOM, handleSettingUpdate, updateSettingsInputs)

  // Show Toast with Undo
  const toastMsg = i18n.toast_deleted_style
    ? i18n.toast_deleted_style.replace("{name}", deletedStyle.name)
    : `Style deleted: ${deletedStyle.name}`

  showToast(toastMsg, {
    undoFn: () => {
      const currentStyles = getSettings().userStyles || []
      updateSetting("userStyles", [...currentStyles, deletedStyle])
      if (prevActivePreset === id) {
        updateSetting("interfaceStylePreset", id)
        const preset = deletedStyle.snapshot || {}
        Object.entries(preset).forEach(([key, value]) =>
          updateSetting(key, value),
        )
        if (updateSettingsInputs) updateSettingsInputs()
        if (window.appApplySettings) window.appApplySettings()
        renderBookmarks()
      }
      saveSettings(true)
      renderUserStyles(DOM, handleSettingUpdate, updateSettingsInputs)
    },
  })
}
