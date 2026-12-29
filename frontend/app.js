/* ==========================================================================
   FloraPulse — Smart Plant Monitoring System
   Frontend Application (API-connected with offline simulation fallback)
   ========================================================================== */

(() => {
  const API_BASE = window.location.protocol.startsWith("http") ? "" : "http://localhost:3000";
  const STORAGE_KEY = "florapulse_demo_state_v2";
  const THEME_KEY = "florapulse_theme";
  const USERS_KEY = "florapulse_users_v1";
  const SESSION_KEY = "florapulse_session_v1";

  let currentUser = null;
  let lastLoggedOutEmail = "admin@florapulse.io";
  let notificationsEnabled = false;
  const ruleCooldowns = {};
  const TOKEN_KEY = "florapulse_token_v1";
  const WEATHER_KEY = "florapulse_weather_city_v1";

  const KARNATAKA_DISTRICTS = [
    { name: "Bagalkot", lat: 16.1850, lon: 75.6961 },
    { name: "Ballari", lat: 15.1394, lon: 76.9214 },
    { name: "Belagavi", lat: 15.8497, lon: 74.4977 },
    { name: "Bengaluru Rural", lat: 13.2846, lon: 77.6078 },
    { name: "Bengaluru Urban", lat: 12.9716, lon: 77.5946 },
    { name: "Bidar", lat: 17.9104, lon: 77.5199 },
    { name: "Chamarajanagar", lat: 11.9261, lon: 76.9437 },
    { name: "Chikkaballapura", lat: 13.4355, lon: 77.7315 },
    { name: "Chikkamagaluru", lat: 13.3161, lon: 75.7720 },
    { name: "Chitradurga", lat: 14.2251, lon: 76.3980 },
    { name: "Dakshina Kannada", lat: 12.9141, lon: 74.8560 },
    { name: "Davanagere", lat: 14.4644, lon: 75.9218 },
    { name: "Dharwad", lat: 15.4589, lon: 75.0078 },
    { name: "Gadag", lat: 15.4315, lon: 75.6355 },
    { name: "Hassan", lat: 13.0033, lon: 76.1004 },
    { name: "Haveri", lat: 14.7951, lon: 75.3991 },
    { name: "Kalaburagi", lat: 17.3297, lon: 76.8343 },
    { name: "Kodagu", lat: 12.4244, lon: 75.7382 },
    { name: "Kolar", lat: 13.1367, lon: 78.1291 },
    { name: "Koppal", lat: 15.3547, lon: 76.1548 },
    { name: "Mandya", lat: 12.5218, lon: 76.8951 },
    { name: "Mysuru", lat: 12.2958, lon: 76.6394 },
    { name: "Raichur", lat: 16.2120, lon: 77.3439 },
    { name: "Ramanagara", lat: 12.7159, lon: 77.2814 },
    { name: "Shivamogga", lat: 13.9299, lon: 75.5681 },
    { name: "Tumakuru", lat: 13.3379, lon: 77.1173 },
    { name: "Udupi", lat: 13.3409, lon: 74.7421 },
    { name: "Uttara Kannada", lat: 14.8184, lon: 74.1240 },
    { name: "Vijayanagara", lat: 15.2689, lon: 76.3909 },
    { name: "Vijayapura", lat: 16.8302, lon: 75.7100 },
    { name: "Yadgir", lat: 16.7700, lon: 77.1376 }
  ];

  function populateDistrictSelect() {
    const sel = document.getElementById("weatherDistrictSelect");
    if (!sel) return;
    sel.innerHTML = `<option value="">Select Karnataka district (${KARNATAKA_DISTRICTS.length})</option>` +
      KARNATAKA_DISTRICTS.map((d) => `<option value="${escapeHtml(d.name)}">${escapeHtml(d.name)}</option>`).join("");
  }

  function sendBrowserNotification(title, body) {
    if (!notificationsEnabled || !("Notification" in window) || Notification.permission !== "granted") return;
    try {
      new Notification(title, { body });
    } catch (_) {}
  }

  function evaluateRules() {
    if (!state || !Array.isArray(state.rules)) return;
    const s = state.sensors;
    const now = Date.now();
    state.rules.forEach((rule) => {
      if (!rule.enabled) return;
      if (ruleCooldowns[rule.id] && now - ruleCooldowns[rule.id] < 30000) return;
      const cond = String(rule.condition || "").toLowerCase();
      let triggered = false;
      const numMatch = cond.match(/([<>]=?)\s*(-?\d+(?:\.\d+)?)/);
      if (numMatch) {
        const op = numMatch[1];
        const target = Number(numMatch[2]);
        let actual = null;
        if (cond.includes("moisture")) actual = s.moisture;
        else if (cond.includes("temp")) actual = s.temperature;
        else if (cond.includes("humid")) actual = s.humidity;
        else if (cond.includes("light") || cond.includes("lux")) actual = s.light;
        if (actual !== null) {
          if (op === "<") triggered = actual < target;
          else if (op === "<=") triggered = actual <= target;
          else if (op === ">") triggered = actual > target;
          else if (op === ">=") triggered = actual >= target;
        }
      }
      if (triggered) {
        ruleCooldowns[rule.id] = now;
        addLog("warning", `Rule triggered: ${rule.name}`, `${rule.condition} → ${rule.action}`);
        sendBrowserNotification(`FloraPulse Alert: ${rule.name}`, `${rule.condition} — ${rule.action}`);
      }
    });
  }

  async function fetchWeatherByCoords(lat, lon, cityLabel) {
    try {
      const res = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code`
      );
      if (!res.ok) throw new Error("Weather fetch failed");
      const data = await res.json();
      const cur = data.current;
      const temp = cur.temperature_2m;
      const hum = cur.relative_humidity_2m;
      const wind = cur.wind_speed_10m;
      const code = cur.weather_code;

      let icon = "☀️";
      if (code >= 61 && code <= 82) icon = "🌧️";
      else if (code >= 95) icon = "⛈️";
      else if (code >= 1 && code <= 3) icon = "⛅";
      else if (code >= 45 && code <= 48) icon = "🌫️";

      document.getElementById("weatherIcon").textContent = icon;
      document.getElementById("weatherCity").textContent = cityLabel;
      document.getElementById("weatherTemp").textContent = `${temp.toFixed(1)}°C`;
      document.getElementById("weatherHum").textContent = `${Math.round(hum)}%`;
      document.getElementById("weatherWind").textContent = `${Math.round(wind)} km/h`;
      document.getElementById("weatherSourceBadge").textContent = "Live Data";

      let tip = "Mild outdoor conditions — ideal for balcony & window plants.";
      if (code >= 61 && code <= 82) tip = "Rain detected outside — skip watering outdoor pots today.";
      else if (temp >= 33) tip = "High outdoor heat! Shade delicate leaves and check soil moisture twice.";
      else if (hum <= 35) tip = "Dry air outdoors — mist tropical plants like Monstera and Peace Lily.";
      else if (temp <= 12) tip = "Chilly weather outside — move sensitive herbs indoors tonight.";
      document.getElementById("weatherTip").textContent = tip;

      try { localStorage.setItem(WEATHER_KEY, cityLabel); } catch (_) {}
      showToast(`Live weather loaded for ${cityLabel}.`);
    } catch (_) {
      document.getElementById("weatherTip").textContent = "Unable to reach Open-Meteo right now (check internet connection).";
      document.getElementById("weatherSourceBadge").textContent = "Offline";
    }
  }

  async function fetchWeatherByCity(city) {
    if (!city) return;
    try {
      const geoRes = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`
      );
      if (!geoRes.ok) throw new Error("Geocoding failed");
      const geo = await geoRes.json();
      if (!geo.results || !geo.results.length) {
        return showToast(`Could not find city "${city}".`);
      }
      const place = geo.results[0];
      const label = `${place.name}${place.country_code ? `, ${place.country_code}` : ""}`;
      await fetchWeatherByCoords(place.latitude, place.longitude, label);
    } catch (_) {
      showToast("Weather lookup needs an active internet connection.");
    }
  }

  let apiOnline = false;
  let streamLive = true;
  let activeChartMetric = "moisture";
  let currentScenario = "normal";
  let activeFilter = "all";
  let searchQuery = "";
  let wateringInProgress = false;
  let simTickCount = 0;
  let simIntervalMs = 3500;
  let simTimerId = null;
  let activeMetricDetailKey = null;
  let dayNightEnabled = false;
  let simHour = 10;
  let state = null;
  let chartPointsCache = [];
  let sensorMode = "auto"; // "auto" | "sensor" | "simulation"
  let sensorCalib = { dryAdc: 3200, wetAdc: 1400, targetPlantId: "" };
  let lastHardwarePacketAt = 0;
  let serialPort = null;
  let serialReader = null;
  let serialKeepReading = false;
  let serialLogLines = [];

  function adcToMoistureLocal(rawAdc, dryAdc = sensorCalib.dryAdc, wetAdc = sensorCalib.wetAdc) {
    const dry = Number(dryAdc);
    const wet = Number(wetAdc);
    const raw = Number(rawAdc);
    if (!Number.isFinite(raw) || !Number.isFinite(dry) || !Number.isFinite(wet) || dry === wet) return null;
    return Math.max(0, Math.min(100, Math.round(((dry - raw) / (dry - wet)) * 100)));
  }

  function isLiveHardwareActive() {
    if (serialPort) return true;
    if (sensorMode === "sensor") return true;
    if (sensorMode === "simulation") return false;
    return lastHardwarePacketAt > 0 && Date.now() - lastHardwarePacketAt < 30000;
  }

  const PLANT_SVGS = {
    monstera: `<svg viewBox="0 0 80 80" fill="none">
      <ellipse cx="40" cy="69" rx="18" ry="4.5" fill="#143d2c" fill-opacity="0.14"/>
      <path d="M27 52h26l-3 16H30l-3-16Z" fill="#c77d58"/>
      <rect x="24" y="48" width="32" height="6" rx="3" fill="#d98f68"/>
      <path d="M40 49c0-9-1-17-2-23" stroke="#1f6f4a" stroke-width="3" stroke-linecap="round"/>
      <path d="M39 42c-10-1-17-8-18-17 10-1 17 5 18 17Z" fill="#2ea068"/>
      <path d="M40 37c11-1 19-9 19-20-11 0-19 7-19 20Z" fill="#1f6f4a"/>
      <path d="M39 27c-6-6-6-13-1-18 6 4 7 12 1 18Z" fill="#49bd80"/>
      <circle cx="49" cy="25" r="2" fill="#eef6f1" fill-opacity="0.65"/>
      <circle cx="30" cy="33" r="1.8" fill="#eef6f1" fill-opacity="0.6"/>
    </svg>`,
    snake: `<svg viewBox="0 0 80 80" fill="none">
      <ellipse cx="40" cy="69" rx="18" ry="4.5" fill="#143d2c" fill-opacity="0.14"/>
      <path d="M27 52h26l-3 16H30l-3-16Z" fill="#7c8f87"/>
      <rect x="24" y="48" width="32" height="6" rx="3" fill="#92a69e"/>
      <path d="M34 49c-3-12-4-23 1-33 4 9 5 21 3 33h-4Z" fill="#1f6f4a"/>
      <path d="M42 49c1-14 5-27 12-35-1 12-2 25-6 35h-6Z" fill="#2ea068"/>
      <path d="M38 49c-1-17 1-31 4-40 5 11 4 26 2 40h-6Z" fill="#49bd80"/>
      <path d="M42 13c2 10 2 22 0 36" stroke="#d9f99d" stroke-width="1.8" stroke-linecap="round" stroke-opacity="0.7"/>
      <path d="M35 19c1 9 2 18 1 30" stroke="#d9f99d" stroke-width="1.5" stroke-linecap="round" stroke-opacity="0.6"/>
    </svg>`,
    basil: `<svg viewBox="0 0 80 80" fill="none">
      <ellipse cx="40" cy="69" rx="18" ry="4.5" fill="#143d2c" fill-opacity="0.14"/>
      <path d="M26 52h28l-3.5 16h-21L26 52Z" fill="#b86b49"/>
      <rect x="23" y="48" width="34" height="6" rx="3" fill="#ce8260"/>
      <path d="M40 49V21" stroke="#1f6f4a" stroke-width="3" stroke-linecap="round"/>
      <path d="M40 41c-9 0-15-5-16-12 8-1 15 4 16 12Z" fill="#2ea068"/>
      <path d="M40 40c9 0 15-5 16-12-8-1-15 4-16 12Z" fill="#1f6f4a"/>
      <path d="M40 31c-7 0-12-4-13-10 7-1 12 3 13 10Z" fill="#49bd80"/>
      <path d="M40 30c7 0 12-4 13-10-7-1-12 3-13 10Z" fill="#2ea068"/>
      <path d="M40 22c-4-5-3-10 0-13 4 3 4 8 0 13Z" fill="#6ee7b7"/>
    </svg>`,
    fiddle: `<svg viewBox="0 0 80 80" fill="none">
      <ellipse cx="40" cy="69" rx="18" ry="4.5" fill="#143d2c" fill-opacity="0.14"/>
      <path d="M28 53h24l-2.5 15h-19L28 53Z" fill="#d6cbb9"/>
      <rect x="25" y="49" width="30" height="5.5" rx="2.7" fill="#e6ddce"/>
      <path d="M40 50V17" stroke="#6b4f3a" stroke-width="3.2" stroke-linecap="round"/>
      <ellipse cx="29" cy="36" rx="10" ry="7" transform="rotate(-22 29 36)" fill="#1f6f4a"/>
      <ellipse cx="51" cy="32" rx="10.5" ry="7.2" transform="rotate(18 51 32)" fill="#2ea068"/>
      <ellipse cx="32" cy="21" rx="9" ry="6.2" transform="rotate(-14 32 21)" fill="#49bd80"/>
      <ellipse cx="46" cy="17" rx="8.5" ry="6" transform="rotate(12 46 17)" fill="#1f6f4a"/>
    </svg>`,
    lily: `<svg viewBox="0 0 80 80" fill="none">
      <ellipse cx="40" cy="69" rx="18" ry="4.5" fill="#143d2c" fill-opacity="0.14"/>
      <path d="M27 52h26l-3 16H30l-3-16Z" fill="#e5e7eb"/>
      <rect x="24" y="48" width="32" height="6" rx="3" fill="#f3f4f6"/>
      <path d="M40 49c-9-3-16-10-18-19 10-1 16 7 18 19Z" fill="#1f6f4a"/>
      <path d="M40 49c9-3 16-10 18-19-10-1-16 7-18 19Z" fill="#2ea068"/>
      <path d="M40 49V23" stroke="#166534" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M40 27c-6-4-7-13 0-19 7 6 6 15 0 19Z" fill="#ffffff" stroke="#d1fae5" stroke-width="1.2"/>
      <path d="M40 25v-9" stroke="#facc15" stroke-width="2.8" stroke-linecap="round"/>
    </svg>`,
    aloe: `<svg viewBox="0 0 80 80" fill="none">
      <ellipse cx="40" cy="69" rx="18" ry="4.5" fill="#143d2c" fill-opacity="0.14"/>
      <path d="M26 52h28l-3 16H29l-3-16Z" fill="#c97a54"/>
      <rect x="23" y="48" width="34" height="6" rx="3" fill="#de936f"/>
      <path d="M36 50c-8-7-15-14-18-24 9 4 16 11 22 24h-4Z" fill="#1f6f4a"/>
      <path d="M44 50c8-7 15-14 18-24-9 4-16 11-22 24h4Z" fill="#1f6f4a"/>
      <path d="M38 50c-5-12-7-24-5-35 6 10 9 22 10 35h-5Z" fill="#2ea068"/>
      <path d="M42 50c5-12 7-24 5-35-6 10-9 22-10 35h5Z" fill="#49bd80"/>
    </svg>`,
    pothos: `<svg viewBox="0 0 80 80" fill="none">
      <ellipse cx="40" cy="69" rx="18" ry="4.5" fill="#143d2c" fill-opacity="0.14"/>
      <path d="M27 48h26l-3 17H30l-3-17Z" fill="#c77d58"/>
      <rect x="24" y="44" width="32" height="6" rx="3" fill="#d98f68"/>
      <path d="M36 45c-8 6-13 13-14 21" stroke="#1f6f4a" stroke-width="2.5" stroke-linecap="round"/>
      <path d="M46 45c7 5 11 11 13 19" stroke="#2ea068" stroke-width="2.5" stroke-linecap="round"/>
      <path d="M40 44c0-10-1-17-2-23" stroke="#1f6f4a" stroke-width="2.8" stroke-linecap="round"/>
      <ellipse cx="29" cy="37" rx="9" ry="6" transform="rotate(-24 29 37)" fill="#49bd80"/>
      <ellipse cx="50" cy="34" rx="9" ry="6" transform="rotate(20 50 34)" fill="#2ea068"/>
      <ellipse cx="39" cy="24" rx="8" ry="5.5" transform="rotate(-8 39 24)" fill="#86efac"/>
      <circle cx="23" cy="57" r="4.5" fill="#2ea068"/>
      <circle cx="57" cy="55" r="4" fill="#49bd80"/>
    </svg>`,
    lavender: `<svg viewBox="0 0 80 80" fill="none">
      <ellipse cx="40" cy="69" rx="18" ry="4.5" fill="#143d2c" fill-opacity="0.14"/>
      <path d="M27 52h26l-3 16H30l-3-16Z" fill="#c77d58"/>
      <rect x="24" y="48" width="32" height="6" rx="3" fill="#d98f68"/>
      <path d="M33 49l-4-26M40 49V19M47 49l4-26" stroke="#5c8a72" stroke-width="2.4" stroke-linecap="round"/>
      <ellipse cx="29" cy="21" rx="3.2" ry="7" transform="rotate(-10 29 21)" fill="#8b5cf6"/>
      <ellipse cx="40" cy="17" rx="3.5" ry="8" fill="#7c3aed"/>
      <ellipse cx="51" cy="21" rx="3.2" ry="7" transform="rotate(10 51 21)" fill="#a78bfa"/>
    </svg>`,
    rosemary: `<svg viewBox="0 0 80 80" fill="none">
      <ellipse cx="40" cy="69" rx="18" ry="4.5" fill="#143d2c" fill-opacity="0.14"/>
      <path d="M27 52h26l-3 16H30l-3-16Z" fill="#b86b49"/>
      <rect x="24" y="48" width="32" height="6" rx="3" fill="#ce8260"/>
      <path d="M34 49c-3-11-5-22-7-31M40 49V14M46 49c3-11 5-22 7-31" stroke="#6b4f3a" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M31 35l-6-4M32 27l-5-4M40 31l-7-4M40 23l7-4M49 35l6-4M48 27l5-4" stroke="#2ea068" stroke-width="3" stroke-linecap="round"/>
    </svg>`,
    fern: `<svg viewBox="0 0 80 80" fill="none">
      <ellipse cx="40" cy="69" rx="18" ry="4.5" fill="#143d2c" fill-opacity="0.14"/>
      <path d="M27 52h26l-3 16H30l-3-16Z" fill="#c77d58"/>
      <rect x="24" y="48" width="32" height="6" rx="3" fill="#d98f68"/>
      <path d="M40 49c-10-4-19-10-24-21 10 0 18 7 24 21Z" fill="#1f6f4a"/>
      <path d="M40 49c10-4 19-10 24-21-10 0-18 7-24 21Z" fill="#2ea068"/>
      <path d="M40 49c-7-12-10-24-8-35 7 9 10 22 8 35Z" fill="#49bd80"/>
      <path d="M40 49c7-12 10-24 8-35-7 9-10 22-8 35Z" fill="#16a34a"/>
    </svg>`,
    calathea: `<svg viewBox="0 0 80 80" fill="none">
      <ellipse cx="40" cy="69" rx="18" ry="4.5" fill="#143d2c" fill-opacity="0.14"/>
      <path d="M27 52h26l-3 16H30l-3-16Z" fill="#d6cbb9"/>
      <rect x="24" y="48" width="32" height="6" rx="3" fill="#e6ddce"/>
      <path d="M40 49L28 31M40 49l12-19M40 49V23" stroke="#1f6f4a" stroke-width="2.4" stroke-linecap="round"/>
      <ellipse cx="27" cy="29" rx="10" ry="7.5" transform="rotate(-18 27 29)" fill="#2ea068"/>
      <ellipse cx="52" cy="29" rx="10" ry="7.5" transform="rotate(18 52 29)" fill="#1f6f4a"/>
      <ellipse cx="40" cy="21" rx="9" ry="7" fill="#6ee7b7"/>
    </svg>`,
    zz: `<svg viewBox="0 0 80 80" fill="none">
      <ellipse cx="40" cy="69" rx="18" ry="4.5" fill="#143d2c" fill-opacity="0.14"/>
      <path d="M27 52h26l-3 16H30l-3-16Z" fill="#7c8f87"/>
      <rect x="24" y="48" width="32" height="6" rx="3" fill="#92a69e"/>
      <path d="M33 49L29 19M40 49V14M47 49l4-30" stroke="#14532d" stroke-width="2.8" stroke-linecap="round"/>
      <ellipse cx="28" cy="34" rx="5" ry="3.2" fill="#1f6f4a"/>
      <ellipse cx="36" cy="28" rx="5" ry="3.2" fill="#2ea068"/>
      <ellipse cx="44" cy="22" rx="5" ry="3.2" fill="#1f6f4a"/>
      <ellipse cx="51" cy="32" rx="5" ry="3.2" fill="#2ea068"/>
    </svg>`,
    spider: `<svg viewBox="0 0 80 80" fill="none">
      <ellipse cx="40" cy="69" rx="18" ry="4.5" fill="#143d2c" fill-opacity="0.14"/>
      <path d="M27 52h26l-3 16H30l-3-16Z" fill="#c77d58"/>
      <rect x="24" y="48" width="32" height="6" rx="3" fill="#d98f68"/>
      <path d="M40 49c-14-4-23-13-25-24M40 49c14-4 23-13 25-24M40 49c-8-14-8-27-1-35M40 49c8-14 8-27 1-35" stroke="#2ea068" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M40 49c-11-6-18-13-20-21M40 49c11-6 18-13 20-21" stroke="#dcfce7" stroke-width="1.6" stroke-linecap="round"/>
    </svg>`,
    areca: `<svg viewBox="0 0 80 80" fill="none">
      <ellipse cx="40" cy="69" rx="18" ry="4.5" fill="#143d2c" fill-opacity="0.14"/>
      <path d="M28 53h24l-2.5 15h-19L28 53Z" fill="#c97a54"/>
      <rect x="25" y="49" width="30" height="5.5" rx="2.7" fill="#de936f"/>
      <path d="M40 50c-12-8-20-16-23-29 10 4 18 13 23 29Z" fill="#1f6f4a"/>
      <path d="M40 50c12-8 20-16 23-29-10 4-18 13-23 29Z" fill="#2ea068"/>
      <path d="M40 50c-4-15-4-28 0-39 4 11 4 24 0 39Z" fill="#49bd80"/>
    </svg>`,
    rubber: `<svg viewBox="0 0 80 80" fill="none">
      <ellipse cx="40" cy="69" rx="18" ry="4.5" fill="#143d2c" fill-opacity="0.14"/>
      <path d="M28 53h24l-2.5 15h-19L28 53Z" fill="#7c8f87"/>
      <rect x="25" y="49" width="30" height="5.5" rx="2.7" fill="#92a69e"/>
      <path d="M40 50V17" stroke="#5c4033" stroke-width="3.2" stroke-linecap="round"/>
      <ellipse cx="29" cy="36" rx="10" ry="6.2" transform="rotate(-24 29 36)" fill="#14532d"/>
      <ellipse cx="51" cy="31" rx="10" ry="6.2" transform="rotate(20 51 31)" fill="#166534"/>
      <ellipse cx="37" cy="20" rx="8.5" ry="5.5" transform="rotate(-12 37 20)" fill="#3f6212"/>
    </svg>`,
    jade: `<svg viewBox="0 0 80 80" fill="none">
      <ellipse cx="40" cy="69" rx="18" ry="4.5" fill="#143d2c" fill-opacity="0.14"/>
      <path d="M27 52h26l-3 16H30l-3-16Z" fill="#c77d58"/>
      <rect x="24" y="48" width="32" height="6" rx="3" fill="#d98f68"/>
      <path d="M40 49V26M40 39l-10-9M40 36l10-9" stroke="#7c5b43" stroke-width="3.5" stroke-linecap="round"/>
      <ellipse cx="28" cy="28" rx="6.5" ry="4.5" fill="#2ea068"/>
      <ellipse cx="52" cy="25" rx="6.5" ry="4.5" fill="#1f6f4a"/>
      <ellipse cx="40" cy="22" rx="7" ry="5" fill="#49bd80"/>
    </svg>`,
    mint: `<svg viewBox="0 0 80 80" fill="none">
      <ellipse cx="40" cy="69" rx="18" ry="4.5" fill="#143d2c" fill-opacity="0.14"/>
      <path d="M26 52h28l-3.5 16h-21L26 52Z" fill="#b86b49"/>
      <rect x="23" y="48" width="34" height="6" rx="3" fill="#ce8260"/>
      <path d="M40 49V20" stroke="#15803d" stroke-width="2.8" stroke-linecap="round"/>
      <ellipse cx="30" cy="36" rx="9" ry="5.5" transform="rotate(-18 30 36)" fill="#22c55e"/>
      <ellipse cx="50" cy="35" rx="9" ry="5.5" transform="rotate(18 50 35)" fill="#16a34a"/>
      <ellipse cx="33" cy="25" rx="8" ry="5" transform="rotate(-16 33 25)" fill="#4ade80"/>
      <ellipse cx="47" cy="24" rx="8" ry="5" transform="rotate(16 47 24)" fill="#22c55e"/>
    </svg>`,
    orchid: `<svg viewBox="0 0 80 80" fill="none">
      <ellipse cx="40" cy="69" rx="18" ry="4.5" fill="#143d2c" fill-opacity="0.14"/>
      <path d="M27 52h26l-3 16H30l-3-16Z" fill="#e5e7eb"/>
      <rect x="24" y="48" width="32" height="6" rx="3" fill="#f3f4f6"/>
      <ellipse cx="32" cy="45" rx="9" ry="4.5" transform="rotate(-14 32 45)" fill="#1f6f4a"/>
      <ellipse cx="48" cy="45" rx="9" ry="4.5" transform="rotate(14 48 45)" fill="#2ea068"/>
      <path d="M40 46c0-14 5-26 11-31" stroke="#166534" stroke-width="2.6" stroke-linecap="round"/>
      <circle cx="48" cy="21" r="6.5" fill="#fce7f3" stroke="#ec4899" stroke-width="1.4"/>
      <circle cx="48" cy="21" r="2.2" fill="#db2777"/>
      <circle cx="42" cy="30" r="5.5" fill="#fdf2f8" stroke="#f472b6" stroke-width="1.3"/>
      <circle cx="42" cy="30" r="1.8" fill="#db2777"/>
    </svg>`
  };

  const PLANT_PROFILES = {
    monstera: {
      photo: "assets/plants/monstera.jpg",
      scientificName: "Monstera deliciosa",
      origin: "Southern Mexico & Panama",
      lightNeed: "Bright indirect light",
      soilType: "Well-draining peat, perlite & orchid bark",
      humidityNeed: "50–70% RH",
      idealPh: "5.5–7.0",
      toxicity: "Mildly toxic to pets",
      difficulty: "Easy",
      fertilizer: "Balanced liquid feed every 4 weeks (spring–summer)",
      height: "1.2–2.4 m indoors",
      benefits: "Statement tropical foliage that adds indoor humidity and softens bright living spaces.",
      careTip: "Wipe leaves monthly with a damp cloth so sunlight absorbs evenly and fenestrations stay vibrant."
    },
    snake: {
      photo: "assets/plants/snake.jpg",
      scientificName: "Dracaena trifasciata",
      origin: "West Africa (Nigeria–Congo)",
      lightNeed: "Low to bright indirect light",
      soilType: "Fast-draining cactus / succulent mix",
      humidityNeed: "30–50% RH",
      idealPh: "6.0–7.5",
      toxicity: "Mildly toxic to pets",
      difficulty: "Very Easy",
      fertilizer: "Diluted succulent feed once a season",
      height: "0.6–1.2 m indoors",
      benefits: "CAM plant that releases oxygen at night and tolerates missed waterings effortlessly.",
      careTip: "Let soil dry completely between waterings—overwatering is the #1 cause of root rot."
    },
    basil: {
      photo: "assets/plants/basil.jpg",
      scientificName: "Ocimum basilicum",
      origin: "Tropical Asia & India",
      lightNeed: "Full sun (6–8 hrs daily)",
      soilType: "Nutrient-rich loamy potting mix",
      humidityNeed: "45–65% RH",
      idealPh: "6.0–7.0",
      toxicity: "Non-toxic & edible",
      difficulty: "Easy",
      fertilizer: "Organic herb compost or fish emulsion every 3 weeks",
      height: "0.3–0.6 m indoors",
      benefits: "Aromatic culinary herb rich in antioxidants and essential oils (linalool & eugenol).",
      careTip: "Pinch off flower buds and top leaf pairs regularly to keep the plant bushy and sweet-tasting."
    },
    fiddle: {
      photo: "assets/plants/fiddle.jpg",
      scientificName: "Ficus lyrata",
      origin: "Western Africa (Cameroon)",
      lightNeed: "Bright filtered light",
      soilType: "Chunky well-aerated indoor tree mix",
      humidityNeed: "45–65% RH",
      idealPh: "6.0–7.0",
      toxicity: "Mildly toxic to pets",
      difficulty: "Moderate",
      fertilizer: "High-nitrogen foliage feed monthly in spring–summer",
      height: "1.5–3.0 m indoors",
      benefits: "Iconic architectural tree with violin-shaped glossy leaves that anchor modern interiors.",
      careTip: "Rotate the pot a quarter turn every week and avoid cold drafts to prevent leaf drop."
    },
    lily: {
      photo: "assets/plants/lily.jpg",
      scientificName: "Spathiphyllum wallisii",
      origin: "Tropical Americas",
      lightNeed: "Low to medium indirect light",
      soilType: "Moist, airy peat-based potting soil",
      humidityNeed: "55–75% RH",
      idealPh: "5.8–6.5",
      toxicity: "Mildly toxic to pets",
      difficulty: "Easy",
      fertilizer: "Balanced bloom feed every 6 weeks",
      height: "0.4–0.9 m indoors",
      benefits: "Produces elegant white spathes and gently signals thirst by slightly drooping its leaves.",
      careTip: "Use filtered or resting tap water to prevent brown leaf tips from chlorine or fluoride."
    },
    aloe: {
      photo: "assets/plants/aloe.jpg",
      scientificName: "Aloe barbadensis miller",
      origin: "Arabian Peninsula",
      lightNeed: "Bright direct to indirect sun",
      soilType: "Gritty sandy succulent soil",
      humidityNeed: "25–45% RH",
      idealPh: "7.0–8.5",
      toxicity: "Mildly toxic to pets (latex)",
      difficulty: "Very Easy",
      fertilizer: "Diluted succulent fertilizer once in spring",
      height: "0.3–0.6 m indoors",
      benefits: "Clear inner leaf gel is widely used for soothing minor burns and dry skin.",
      careTip: "Wait until soil is bone-dry 5 cm deep before watering; terracotta pots prevent soggy roots."
    },
    pothos: {
      photo: "assets/plants/pothos.jpg",
      scientificName: "Epipremnum aureum",
      origin: "Mo'orea, French Polynesia",
      lightNeed: "Low to bright indirect light",
      soilType: "Well-aerated peat & perlite potting mix",
      humidityNeed: "40–65% RH",
      idealPh: "6.1–6.5",
      toxicity: "Mildly toxic to pets",
      difficulty: "Very Easy",
      fertilizer: "Balanced liquid feed every 4–6 weeks",
      height: "1.5–3.0 m trailing",
      benefits: "Fast-growing trailing vine that thrives on shelves and tolerates varied indoor lighting.",
      careTip: "Water thoroughly when top 3–4 cm of soil feel dry and leaves begin to curl slightly."
    },
    lavender: {
      photo: "assets/plants/lavender.jpg",
      scientificName: "Lavandula angustifolia",
      origin: "Mediterranean Basin",
      lightNeed: "Full sun (6+ hrs direct)",
      soilType: "Gritty alkaline potting mix with sand",
      humidityNeed: "30–50% RH",
      idealPh: "6.5–7.5",
      toxicity: "Mildly toxic to pets",
      difficulty: "Moderate",
      fertilizer: "Light compost top-dress once in spring",
      height: "0.4–0.6 m indoors",
      benefits: "Fragrant purple blooms known for calming aroma and attracting pollinators outdoors.",
      careTip: "Avoid wetting the foliage; water deeply at the base and ensure strong airflow."
    },
    rosemary: {
      photo: "assets/plants/rosemary.jpg",
      scientificName: "Salvia rosmarinus",
      origin: "Mediterranean Region",
      lightNeed: "Full sun (6–8 hrs daily)",
      soilType: "Sandy, fast-draining herb soil",
      humidityNeed: "35–50% RH",
      idealPh: "6.0–7.0",
      toxicity: "Non-toxic & edible",
      difficulty: "Easy",
      fertilizer: "Light organic feed every 6 weeks",
      height: "0.5–1.0 m indoors",
      benefits: "Woody culinary herb prized for roasting, infused oils, and crisp evergreen scent.",
      careTip: "Never let roots sit in standing water; prune tips lightly to encourage dense branching."
    },
    fern: {
      photo: "assets/plants/fern.jpg",
      scientificName: "Nephrolepis exaltata",
      origin: "Tropical Americas & Africa",
      lightNeed: "Bright filtered or partial shade",
      soilType: "Moisture-retentive peat & leaf mold mix",
      humidityNeed: "60–80% RH",
      idealPh: "5.0–6.0",
      toxicity: "Non-toxic to pets",
      difficulty: "Moderate",
      fertilizer: "Diluted liquid foliage feed every 4 weeks",
      height: "0.6–0.9 m arching",
      benefits: "Lush feathery fronds naturally boost indoor humidity and soften bright rooms.",
      careTip: "Keep soil evenly damp like a wrung-out sponge and mist fronds on dry afternoons."
    },
    calathea: {
      photo: "assets/plants/calathea.jpg",
      scientificName: "Goeppertia orbifolia",
      origin: "Bolivia & Brazil",
      lightNeed: "Medium indirect light",
      soilType: "Rich, airy coco coir & perlite mix",
      humidityNeed: "60–75% RH",
      idealPh: "6.0–6.5",
      toxicity: "Non-toxic to pets",
      difficulty: "Moderate",
      fertilizer: "Weak balanced feed monthly in spring–summer",
      height: "0.6–1.0 m indoors",
      benefits: "Striking silvery-striped leaves that fold gently upward at dusk (nyctinasty).",
      careTip: "Use rainwater or filtered water to avoid crispy brown leaf margins."
    },
    zz: {
      photo: "assets/plants/zz.jpg",
      scientificName: "Zamioculcas zamiifolia",
      origin: "Eastern Africa",
      lightNeed: "Low to bright indirect light",
      soilType: "Fast-draining cactus or perlite-heavy mix",
      humidityNeed: "30–55% RH",
      idealPh: "6.0–7.0",
      toxicity: "Mildly toxic to pets",
      difficulty: "Very Easy",
      fertilizer: "Half-strength houseplant feed twice a year",
      height: "0.6–1.0 m indoors",
      benefits: "Ultra-resilient glossy foliage stores water in thick underground rhizomes.",
      careTip: "When in doubt, wait another week before watering—it thrives on light neglect."
    },
    spider: {
      photo: "assets/plants/spider.jpg",
      scientificName: "Chlorophytum comosum",
      origin: "Southern Africa",
      lightNeed: "Bright indirect light",
      soilType: "Standard well-draining potting soil",
      humidityNeed: "45–65% RH",
      idealPh: "6.0–6.8",
      toxicity: "Non-toxic to pets",
      difficulty: "Very Easy",
      fertilizer: "Balanced liquid feed every 3–4 weeks",
      height: "0.3–0.6 m arching",
      benefits: "Pet-safe cascading foliage that produces baby plantlets you can easily propagate.",
      careTip: "Keep slightly root-bound to encourage more trailing spiderettes and flowers."
    },
    areca: {
      photo: "assets/plants/areca.jpg",
      scientificName: "Dypsis lutescens",
      origin: "Madagascar",
      lightNeed: "Bright indirect sunlight",
      soilType: "Loamy, well-draining palm potting mix",
      humidityNeed: "50–70% RH",
      idealPh: "6.1–6.8",
      toxicity: "Non-toxic to pets",
      difficulty: "Easy",
      fertilizer: "Palm fertilizer with micronutrients monthly",
      height: "1.5–2.5 m indoors",
      benefits: "Airy tropical fronds bring resort-like greenery and gentle natural humidification.",
      careTip: "Allow the top 2 cm of soil to dry slightly before watering deeply."
    },
    rubber: {
      photo: "assets/plants/rubber.jpg",
      scientificName: "Ficus elastica",
      origin: "Northeast India & Southeast Asia",
      lightNeed: "Bright indirect light",
      soilType: "Well-draining peat, bark & perlite mix",
      humidityNeed: "40–60% RH",
      idealPh: "6.0–7.0",
      toxicity: "Mildly toxic to pets (sap)",
      difficulty: "Easy",
      fertilizer: "Balanced foliage feed every 4 weeks",
      height: "1.2–2.4 m indoors",
      benefits: "Architectural glossy burgundy-green leaves add bold contrast to bright interiors.",
      careTip: "Dust leaves regularly to keep their natural sheen and boost photosynthesis."
    },
    jade: {
      photo: "assets/plants/jade.jpg",
      scientificName: "Crassula ovata",
      origin: "South Africa & Mozambique",
      lightNeed: "Bright sun (4+ hrs direct)",
      soilType: "Fast-draining succulent & pumice mix",
      humidityNeed: "25–45% RH",
      idealPh: "6.0–7.0",
      toxicity: "Mildly toxic to pets",
      difficulty: "Very Easy",
      fertilizer: "Succulent feed every 2 months in spring–summer",
      height: "0.4–0.9 m indoors",
      benefits: "Long-lived bonsai-like succulent with plump leaves that store moisture effortlessly.",
      careTip: "Gently squeeze a leaf: if it feels slightly soft, it is ready for a thorough soak."
    },
    mint: {
      photo: "assets/plants/mint.jpg",
      scientificName: "Mentha spicata",
      origin: "Europe & Asia",
      lightNeed: "Bright morning sun to partial shade",
      soilType: "Rich, moist loamy herb mix",
      humidityNeed: "50–70% RH",
      idealPh: "6.0–7.0",
      toxicity: "Non-toxic & edible",
      difficulty: "Very Easy",
      fertilizer: "Organic herb compost monthly",
      height: "0.3–0.6 m indoors",
      benefits: "Refreshing aromatic herb ideal for herbal teas, chutneys, and cooling garnishes.",
      careTip: "Soil is currently saturated—pause watering and empty the saucer to protect roots."
    },
    orchid: {
      photo: "assets/plants/orchid.jpg",
      scientificName: "Phalaenopsis amabilis",
      origin: "Southeast Asia & Philippines",
      lightNeed: "Bright filtered indirect light",
      soilType: "Chunky fir bark & sphagnum moss",
      humidityNeed: "55–75% RH",
      idealPh: "5.5–6.5",
      toxicity: "Non-toxic to pets",
      difficulty: "Moderate",
      fertilizer: "Weak orchid feed every 2 weeks when blooming",
      height: "0.4–0.7 m indoors",
      benefits: "Long-lasting white and blush blooms add refined serenity to bright indoor spaces.",
      careTip: "Drain excess bark moisture right away so roots turn silvery-green instead of soggy."
    }
  };

  function getPlantProfile(plant) {
    const base = PLANT_PROFILES[plant.icon] || PLANT_PROFILES.monstera;
    return {
      photo: plant.photo || base.photo,
      scientificName: plant.scientificName || base.scientificName,
      origin: plant.origin || base.origin,
      lightNeed: plant.lightNeed || base.lightNeed,
      soilType: plant.soilType || base.soilType,
      humidityNeed: plant.humidityNeed || base.humidityNeed,
      idealPh: plant.idealPh || base.idealPh,
      toxicity: plant.toxicity || base.toxicity,
      difficulty: plant.difficulty || base.difficulty,
      fertilizer: plant.fertilizer || base.fertilizer,
      height: plant.height || base.height,
      benefits: plant.benefits || base.benefits,
      careTip: plant.careTip || base.careTip
    };
  }

  function getPlantMedia(plant, className = "plant-photo") {
    const profile = getPlantProfile(plant);
    const alt = escapeHtml(`${plant.name} — real plant photo`);
    return `<img src="${escapeHtml(profile.photo)}" alt="${alt}" class="${className}" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';" /><span class="plant-svg-fallback" style="display:none;width:100%;height:100%;align-items:center;justify-content:center;">${getPlantSvg(plant.icon)}</span>`;
  }

  function getPlantSvg(key) {
    return PLANT_SVGS[key] || PLANT_SVGS.monstera;
  }

  function createFallbackState() {
    const now = Date.now();
    const history = [];
    for (let i = 23; i >= 0; i--) {
      const t = new Date(now - i * 3600 * 1000);
      const hour = t.getHours();
      const sunCurve = Math.max(0, Math.sin(((hour - 6) / 12) * Math.PI));
      history.push({
        timestamp: t.toISOString(),
        label: t.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false }),
        moisture: Math.round(58 - (i % 6) * 2.2 + Math.sin(i * 0.7) * 5),
        temperature: Number((22.5 + sunCurve * 5.8 + Math.sin(i * 0.5) * 0.9).toFixed(1)),
        humidity: Math.round(64 - sunCurve * 12 + Math.cos(i * 0.6) * 4),
        light: Math.round(120 + sunCurve * 1450)
      });
    }

    return {
      sensors: {
        moisture: 54,
        temperature: 24.8,
        humidity: 58,
        light: 860,
        ph: 6.4,
        battery: 92,
        signal: -56,
        updatedAt: new Date().toISOString()
      },
      pump: {
        active: false,
        mode: "auto",
        threshold: 35,
        totalWaterLiters: 14.8,
        lastWatered: new Date(now - 6 * 3600 * 1000).toISOString()
      },
      plants: [
        { id: "monstera-1", name: "Monstera Deliciosa", species: "Swiss Cheese Plant", location: "Living Room · Window", zone: "Zone A", moisture: 62, temperature: 24.5, humidity: 60, light: 820, minMoisture: 40, maxMoisture: 75, idealTemp: "20–28°C", wateringDays: 4, lastWatered: "2 days ago", health: 94, icon: "monstera", status: "Optimal", ...PLANT_PROFILES.monstera },
        { id: "snake-1", name: "Snake Plant", species: "Dracaena trifasciata", location: "Study Desk · Corner", zone: "Zone B", moisture: 31, temperature: 25.1, humidity: 48, light: 440, minMoisture: 20, maxMoisture: 55, idealTemp: "18–30°C", wateringDays: 10, lastWatered: "6 days ago", health: 89, icon: "snake", status: "Optimal", ...PLANT_PROFILES.snake },
        { id: "basil-1", name: "Sweet Basil", species: "Ocimum basilicum", location: "Kitchen · Balcony", zone: "Zone C", moisture: 32, temperature: 26.8, humidity: 54, light: 1280, minMoisture: 45, maxMoisture: 80, idealTemp: "18–29°C", wateringDays: 2, lastWatered: "1 day ago", health: 68, icon: "basil", status: "Needs Water", ...PLANT_PROFILES.basil },
        { id: "fiddle-1", name: "Fiddle Leaf Fig", species: "Ficus lyrata", location: "Lounge · East Wall", zone: "Zone A", moisture: 56, temperature: 24.2, humidity: 59, light: 960, minMoisture: 38, maxMoisture: 70, idealTemp: "19–27°C", wateringDays: 5, lastWatered: "3 days ago", health: 91, icon: "fiddle", status: "Optimal", ...PLANT_PROFILES.fiddle },
        { id: "lily-1", name: "Peace Lily", species: "Spathiphyllum", location: "Bedroom · Shelf", zone: "Zone D", moisture: 68, temperature: 22.9, humidity: 66, light: 390, minMoisture: 45, maxMoisture: 80, idealTemp: "18–26°C", wateringDays: 3, lastWatered: "Today", health: 97, icon: "lily", status: "Thriving", ...PLANT_PROFILES.lily },
        { id: "aloe-1", name: "Aloe Vera", species: "Aloe barbadensis", location: "Terrace · Sill", zone: "Zone C", moisture: 41, temperature: 27.4, humidity: 44, light: 1410, minMoisture: 18, maxMoisture: 50, idealTemp: "18–32°C", wateringDays: 12, lastWatered: "5 days ago", health: 92, icon: "aloe", status: "Optimal", ...PLANT_PROFILES.aloe },
        { id: "pothos-1", name: "Golden Pothos", species: "Epipremnum aureum", location: "Living Room · Bookshelf", zone: "Zone A", moisture: 28, temperature: 24.9, humidity: 52, light: 510, minMoisture: 40, maxMoisture: 72, idealTemp: "18–29°C", wateringDays: 5, lastWatered: "6 days ago", health: 64, icon: "pothos", status: "Needs Water", ...PLANT_PROFILES.pothos },
        { id: "lavender-1", name: "English Lavender", species: "Lavandula angustifolia", location: "Balcony · South Rail", zone: "Zone C", moisture: 22, temperature: 27.9, humidity: 41, light: 1580, minMoisture: 35, maxMoisture: 60, idealTemp: "16–30°C", wateringDays: 4, lastWatered: "5 days ago", health: 61, icon: "lavender", status: "Needs Water", ...PLANT_PROFILES.lavender },
        { id: "rosemary-1", name: "Rosemary", species: "Salvia rosmarinus", location: "Kitchen · Sunny Sill", zone: "Zone C", moisture: 20, temperature: 26.5, humidity: 45, light: 1460, minMoisture: 32, maxMoisture: 58, idealTemp: "15–29°C", wateringDays: 4, lastWatered: "5 days ago", health: 62, icon: "rosemary", status: "Needs Water", ...PLANT_PROFILES.rosemary },
        { id: "fern-1", name: "Boston Fern", species: "Nephrolepis exaltata", location: "Bathroom · Hanging Basket", zone: "Zone D", moisture: 36, temperature: 23.4, humidity: 68, light: 470, minMoisture: 55, maxMoisture: 80, idealTemp: "18–26°C", wateringDays: 2, lastWatered: "3 days ago", health: 66, icon: "fern", status: "Needs Water", ...PLANT_PROFILES.fern },
        { id: "calathea-1", name: "Calathea Orbifolia", species: "Prayer Plant", location: "Bedroom · East Table", zone: "Zone D", moisture: 34, temperature: 23.1, humidity: 64, light: 420, minMoisture: 50, maxMoisture: 78, idealTemp: "18–26°C", wateringDays: 3, lastWatered: "4 days ago", health: 65, icon: "calathea", status: "Needs Water", ...PLANT_PROFILES.calathea },
        { id: "zz-1", name: "ZZ Plant", species: "Zamioculcas zamiifolia", location: "Office · Hallway Console", zone: "Zone B", moisture: 38, temperature: 24.6, humidity: 49, light: 320, minMoisture: 20, maxMoisture: 52, idealTemp: "18–29°C", wateringDays: 14, lastWatered: "8 days ago", health: 95, icon: "zz", status: "Thriving", ...PLANT_PROFILES.zz },
        { id: "spider-1", name: "Spider Plant", species: "Chlorophytum comosum", location: "Study · Top Shelf", zone: "Zone B", moisture: 58, temperature: 23.8, humidity: 55, light: 740, minMoisture: 38, maxMoisture: 72, idealTemp: "16–27°C", wateringDays: 4, lastWatered: "1 day ago", health: 96, icon: "spider", status: "Thriving", ...PLANT_PROFILES.spider },
        { id: "areca-1", name: "Areca Palm", species: "Butterfly Palm", location: "Living Room · Patio Door", zone: "Zone A", moisture: 64, temperature: 25.0, humidity: 61, light: 1020, minMoisture: 42, maxMoisture: 76, idealTemp: "19–28°C", wateringDays: 4, lastWatered: "1 day ago", health: 94, icon: "areca", status: "Thriving", ...PLANT_PROFILES.areca },
        { id: "rubber-1", name: "Rubber Plant", species: "Ficus elastica", location: "Lounge · North Window", zone: "Zone A", moisture: 46, temperature: 24.1, humidity: 54, light: 890, minMoisture: 38, maxMoisture: 68, idealTemp: "18–29°C", wateringDays: 6, lastWatered: "3 days ago", health: 90, icon: "rubber", status: "Optimal", ...PLANT_PROFILES.rubber },
        { id: "jade-1", name: "Jade Plant", species: "Money Tree Succulent", location: "Study · Sunny Sill", zone: "Zone B", moisture: 28, temperature: 25.4, humidity: 42, light: 1320, minMoisture: 20, maxMoisture: 50, idealTemp: "16–28°C", wateringDays: 10, lastWatered: "5 days ago", health: 91, icon: "jade", status: "Optimal", ...PLANT_PROFILES.jade },
        { id: "mint-1", name: "Garden Mint", species: "Mentha spicata", location: "Kitchen · Counter Pot", zone: "Zone C", moisture: 86, temperature: 24.4, humidity: 67, light: 1110, minMoisture: 50, maxMoisture: 80, idealTemp: "15–26°C", wateringDays: 2, lastWatered: "Today", health: 70, icon: "mint", status: "Overwatered", ...PLANT_PROFILES.mint },
        { id: "orchid-1", name: "Moth Orchid", species: "Phalaenopsis", location: "Bedroom · Dressing Table", zone: "Zone D", moisture: 84, temperature: 22.8, humidity: 70, light: 620, minMoisture: 40, maxMoisture: 70, idealTemp: "18–26°C", wateringDays: 7, lastWatered: "Today", health: 72, icon: "orchid", status: "Overwatered", ...PLANT_PROFILES.orchid }
      ],
      rules: [
        { id: "rule-1", name: "Auto-Irrigate Dry Soil", condition: "Soil Moisture < 35%", action: "Activate Water Pump for 12s", enabled: true, category: "irrigation" },
        { id: "rule-2", name: "Heat Wave Alert", condition: "Temperature > 32°C", action: "Send Push & Dashboard Warning", enabled: true, category: "climate" },
        { id: "rule-3", name: "Low Sunlight Reminder", condition: "Light Intensity < 250 lux (day)", action: "Suggest Moving to Sunny Spot", enabled: true, category: "light" },
        { id: "rule-4", name: "Humidity Misting Prompt", condition: "Humidity < 38%", action: "Notify to Mist Tropical Leaves", enabled: false, category: "climate" }
      ],
      logs: [
        { id: "log-1", type: "warning", title: "6 plants need watering", detail: "Sweet Basil, Golden Pothos, Lavender, Rosemary, Boston Fern & Calathea are below target moisture.", time: "2 min ago" },
        { id: "log-2", type: "warning", title: "Garden Mint overwatered (86%)", detail: "Soil exceeds 82% safe limit. Pause irrigation and check saucer drainage.", time: "18 min ago" },
        { id: "log-3", type: "water", title: "Peace Lily watered automatically", detail: "Pump ran for 10s · Moisture rose from 41% to 68%.", time: "1 hr ago" },
        { id: "log-4", type: "sensor", title: "Peak sunlight detected", detail: "Zone C balcony reached 1,580 lux ambient intensity.", time: "3 hr ago" },
        { id: "log-5", type: "system", title: "ESP32 telemetry synced", detail: "Node #01 online · Signal -56 dBm · Battery 92%.", time: "6 hr ago" }
      ],
      history
    };
  }

  function saveLocal() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function loadLocal() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return createFallbackState();
  }

  function computeStatus(moisture, minMoisture) {
    if (moisture < minMoisture) return "Needs Water";
    if (moisture > 82) return "Overwatered";
    if (moisture >= minMoisture + 12) return "Thriving";
    return "Optimal";
  }

  function computeHealth(plant) {
    const idealMid = (plant.minMoisture + plant.maxMoisture) / 2;
    const dist = Math.abs(plant.moisture - idealMid);
    const moistureScore = Math.max(45, 100 - dist * 1.25);
    const tempScore = plant.temperature >= 18 && plant.temperature <= 30 ? 96 : 72;
    return Math.round(moistureScore * 0.7 + tempScore * 0.3);
  }

  function addLog(type, title, detail) {
    state.logs.unshift({
      id: `log-${Date.now()}`,
      type,
      title,
      detail,
      time: "Just now"
    });
    state.logs = state.logs.slice(0, 24);
  }

  function formatRelativeTime(iso) {
    if (!iso) return "—";
    const diffMs = Date.now() - new Date(iso).getTime();
    const min = Math.floor(diffMs / 60000);
    if (min < 1) return "Just now";
    if (min < 60) return `${min} min ago`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr} hr ago`;
    return `${Math.floor(hr / 24)} d ago`;
  }

  function showToast(message) {
    const stack = document.getElementById("toastStack");
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transform = "translateY(8px)";
      setTimeout(() => el.remove(), 220);
    }, 3200);
  }

  async function initData() {
    try {
      const res = await fetch(`${API_BASE}/api/state`, { cache: "no-store" });
      if (res.ok) {
        state = await res.json();
        apiOnline = true;
      } else {
        throw new Error("API unavailable");
      }
    } catch (_) {
      state = loadLocal();
      apiOnline = false;
    }

    const label = document.getElementById("connectionModeLabel");
    label.textContent = apiOnline ? "Connected · REST API" : "Demo Mode · Local Sim";
    renderAll();
  }

  // Theme
  const THEME_LABELS = {
    light: "Emerald",
    dark: "Dark",
    terracotta: "Terracotta",
    ocean: "Ocean"
  };

  function applyTheme(theme) {
    const valid = Object.prototype.hasOwnProperty.call(THEME_LABELS, theme) ? theme : "light";
    document.documentElement.setAttribute("data-theme", valid);
    localStorage.setItem(THEME_KEY, valid);
    const labelEl = document.getElementById("themePickerLabel");
    if (labelEl) labelEl.textContent = THEME_LABELS[valid];
    document.querySelectorAll("[data-set-theme]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.setTheme === valid);
    });
    if (typeof drawTelemetryChart === "function") drawTelemetryChart();
    if (typeof drawComparisonChart === "function") drawComparisonChart();
  }

  function initTheme() {
    const saved = localStorage.getItem(THEME_KEY) || "light";
    applyTheme(saved);

    const toggleBtn = document.getElementById("themeToggle");
    if (toggleBtn) {
      toggleBtn.addEventListener("click", () => {
        const current = document.documentElement.getAttribute("data-theme");
        applyTheme(current === "dark" ? "light" : "dark");
      });
    }

    const pickerBtn = document.getElementById("themePickerBtn");
    const menu = document.getElementById("themeMenu");
    if (pickerBtn && menu) {
      pickerBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const isOpen = menu.classList.toggle("open");
        pickerBtn.setAttribute("aria-expanded", String(isOpen));
      });
      menu.querySelectorAll("[data-set-theme]").forEach((opt) => {
        opt.addEventListener("click", () => {
          applyTheme(opt.dataset.setTheme);
          menu.classList.remove("open");
          pickerBtn.setAttribute("aria-expanded", "false");
          showToast(`Theme switched to ${opt.textContent.trim()}.`);
        });
      });
      document.addEventListener("click", (e) => {
        if (!menu.contains(e.target) && !pickerBtn.contains(e.target)) {
          menu.classList.remove("open");
          pickerBtn.setAttribute("aria-expanded", "false");
        }
      });
    }
  }

  // Navigation
  const PAGE_META = {
    overview: ["Greenhouse Overview", "Live telemetry from your smart garden sensors"],
    plants: ["My Plants", "Monitor health, soil moisture, and care schedules"],
    analytics: ["Environmental Analytics", "Historical sensor trends and health diagnostics"],
    automation: ["Automation Rules", "Smart triggers for watering pumps and climate alerts"],
    hardware: ["ESP32 Hardware & API", "Connect physical sensors to the FloraPulse dashboard"]
  };

  function switchView(viewName) {
    document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
    const target = document.getElementById(`view-${viewName}`);
    if (target) target.classList.add("active");

    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === viewName);
    });

    const [title, sub] = PAGE_META[viewName] || PAGE_META.overview;
    document.getElementById("pageTitle").textContent = title;
    document.getElementById("pageSubtitle").textContent = sub;

    // Show upper topbar ONLY on Overview; disable/hide on all other views
    document.getElementById("sidebar").classList.remove("open");
    document.getElementById("sidebarBackdrop").classList.remove("open");
    const topbarEl = document.getElementById("topbar");
    if (topbarEl) {
      topbarEl.classList.remove("is-hidden");
      topbarEl.classList.toggle("view-disabled", viewName !== "overview");
    }
    window.scrollTo({ top: 0, behavior: "smooth" });

    if (viewName === "overview") requestAnimationFrame(drawTelemetryChart);
    if (viewName === "analytics") {
      renderAnalytics();
      requestAnimationFrame(drawComparisonChart);
    }
    if (viewName === "hardware") {
      updateLiveJsonPreview();
      syncHardwareDiagram();
    }
  }

  function updateLiveClock() {
    const el = document.getElementById("liveClockBar");
    if (!el) return;
    const now = new Date();
    const hour = now.getHours();
    const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
    const dateStr = now.toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short" });
    const timeStr = now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    el.textContent = `${greeting} · ${dateStr} · ${timeStr}`;
  }

  function renderWateringTasks() {
    const listEl = document.getElementById("wateringTasksList");
    const pillEl = document.getElementById("tasksDuePill");
    if (!listEl || !state) return;

    const tasks = state.plants.map((p) => {
      const daysSince = p.lastWatered === "Today" || p.lastWatered === "Just now"
        ? 0
        : (parseInt(p.lastWatered, 10) || 1);
      const dueIn = (p.wateringDays || 4) - daysSince;
      let status = "ok";
      let badge = `In ${dueIn}d`;
      if (p.moisture < p.minMoisture || p.status === "Needs Water" || dueIn < 0) {
        status = "overdue";
        badge = p.moisture < p.minMoisture ? "Dry · Water Now" : `Overdue ${Math.abs(dueIn)}d`;
      } else if (dueIn === 0) {
        status = "due";
        badge = "Due Today";
      }
      return { plant: p, dueIn, status, badge, priority: status === "overdue" ? 0 : status === "due" ? 1 : 2 };
    }).sort((a, b) => a.priority - b.priority || a.dueIn - b.dueIn);

    const needWater = tasks.filter((t) => t.status !== "ok");
    const noWater = tasks.filter((t) => t.status === "ok");

    pillEl.textContent = needWater.length > 0 ? `${needWater.length} need water` : "All caught up";

    const renderRow = ({ plant, status, badge }) => `
      <div class="task-row">
        <div class="task-main">
          <div class="task-title">${escapeHtml(plant.name)}</div>
          <div class="task-meta">${escapeHtml(plant.location)} · Moisture ${plant.moisture}%</div>
        </div>
        <span class="task-status ${status}">${escapeHtml(badge)}</span>
        <button class="task-btn" data-water-plant="${plant.id}">${status === "ok" ? "Water" : "Water Now"}</button>
      </div>
    `;

    listEl.innerHTML = `
      <div class="sub-block-group">
        <div class="sub-block needs-water">
          <div class="sub-block-head">
            <span>💧 Water Required Now</span>
            <span>${needWater.length}</span>
          </div>
          ${needWater.length
            ? needWater.slice(0, 4).map(renderRow).join("")
            : `<div class="block-empty">No plants urgently need water right now.</div>`}
        </div>
        <div class="sub-block no-water">
          <div class="sub-block-head">
            <span>✅ No Water Needed Yet</span>
            <span>${noWater.length}</span>
          </div>
          ${noWater.length
            ? noWater.slice(0, 3).map(renderRow).join("")
            : `<div class="block-empty">All plants are currently scheduled for watering.</div>`}
        </div>
      </div>
    `;
  }

  function updateWaterCalculator() {
    const typeEl = document.getElementById("calcType");
    const potEl = document.getElementById("calcPot");
    const tempEl = document.getElementById("calcTemp");
    if (!typeEl || !potEl || !tempEl) return;

    const baseAmount = { small: 180, medium: 350, large: 650 }[potEl.value] || 350;
    const typeFactor = { tropical: 1.0, herb: 0.9, succulent: 0.45, flowering: 1.1 }[typeEl.value] || 1.0;
    const baseDays = { tropical: 4, herb: 2, succulent: 10, flowering: 3 }[typeEl.value] || 4;
    const temp = Number(tempEl.value) || 25;
    const tempFactor = temp >= 30 ? 1.25 : temp <= 17 ? 0.8 : 1.0;
    const freqDays = Math.max(1, Math.round(baseDays / (temp >= 30 ? 1.35 : temp <= 17 ? 0.75 : 1)));
    const ml = Math.round((baseAmount * typeFactor * tempFactor) / 10) * 10;

    document.getElementById("calcAmount").textContent = `${ml} mL`;
    document.getElementById("calcFreq").textContent = `Every ${freqDays} day${freqDays > 1 ? "s" : ""}`;
  }

  // Render Functions
  function renderAll() {
    if (!state) return;
    // Evaluate enabled automation rules
    evaluateRules();

    renderOverviewKPIs();
    renderPumpPanel();
    renderWateringTasks();
    renderOverviewPlants();
    renderActivityFeed();
    renderFullPlants();
    renderRules();
    renderAnalytics();
    updateWaterCalculator();
    updateLiveJsonPreview();
    document.getElementById("navPlantCount").textContent = state.plants.length;
    requestAnimationFrame(() => {
      drawTelemetryChart();
      drawComparisonChart();
    });
  }

  function renderOverviewKPIs() {
    const s = state.sensors;
    const avgHealth = state.plants.length
      ? Math.round(state.plants.reduce((sum, p) => sum + p.health, 0) / state.plants.length)
      : 90;
    const thirstyCount = state.plants.filter((p) => p.status === "Needs Water").length;

    // Hero
    document.getElementById("heroHealthScore").textContent = avgHealth;
    const ring = document.getElementById("heroHealthRing");
    const circ = 364.42;
    ring.style.strokeDashoffset = circ * (1 - avgHealth / 100);
    ring.style.stroke = avgHealth >= 80 ? "#6ee7b7" : avgHealth >= 60 ? "#fcd34d" : "#fca5a5";

    document.getElementById("heroWaterTotal").textContent = `${state.pump.totalWaterLiters.toFixed(1)} L`;
    document.getElementById("heroPhVal").textContent = s.ph.toFixed(1);
    document.getElementById("lastUpdatedText").textContent = `Updated ${formatRelativeTime(s.updatedAt)}`;

    const chip = document.getElementById("overallHealthChip");
    const mood = document.getElementById("heroMood");
    const desc = document.getElementById("heroSummary");

    if (s.moisture < state.pump.threshold || s.temperature > 32) {
      chip.textContent = "Attention Needed";
      chip.className = "status-chip warning";
      mood.textContent = "asking for care";
      desc.textContent = s.temperature > 32
        ? `High ambient temperature (${s.temperature}°C) detected. Consider misting leaves and checking shade.`
        : `Soil moisture dropped to ${s.moisture}%, below your ${state.pump.threshold}% irrigation threshold.`;
    } else if (thirstyCount > 0) {
      chip.textContent = `${thirstyCount} Needs Water`;
      chip.className = "status-chip healthy";
      mood.textContent = "mostly thriving";
      desc.textContent = `Automated drip irrigation is monitoring ${state.plants.length} active plants across 4 indoor zones. ${thirstyCount} ${thirstyCount === 1 ? "plant needs" : "plants need"} watering soon.`;
    } else {
      chip.textContent = "Garden Healthy";
      chip.className = "status-chip healthy";
      mood.textContent = "thriving today";
      desc.textContent = `All ${state.plants.length} monitored plants are inside their ideal moisture and climate zones.`;
    }

    // Sidebar stats
    document.getElementById("sidebarBattery").textContent = `${s.battery}%`;
    document.getElementById("sidebarSignal").textContent = `${s.signal} dBm`;

    // KPI values
    document.getElementById("valMoisture").textContent = s.moisture;
    document.getElementById("barMoisture").style.width = `${Math.min(100, s.moisture)}%`;
    const mBadge = document.getElementById("moistureBadge");
    if (s.moisture < 35) { mBadge.textContent = "Low"; mBadge.className = "kpi-badge warn"; }
    else if (s.moisture > 82) { mBadge.textContent = "Wet"; mBadge.className = "kpi-badge warn"; }
    else { mBadge.textContent = "Optimal"; mBadge.className = "kpi-badge"; }

    document.getElementById("valTemp").textContent = s.temperature.toFixed(1);
    document.getElementById("barTemp").style.width = `${Math.max(5, Math.min(100, (s.temperature / 44) * 100))}%`;
    const tBadge = document.getElementById("tempBadge");
    if (s.temperature > 31) { tBadge.textContent = "Hot"; tBadge.className = "kpi-badge danger"; }
    else if (s.temperature < 16) { tBadge.textContent = "Cool"; tBadge.className = "kpi-badge warn"; }
    else { tBadge.textContent = "Ideal"; tBadge.className = "kpi-badge"; }

    document.getElementById("valHumidity").textContent = s.humidity;
    document.getElementById("barHumidity").style.width = `${Math.min(100, s.humidity)}%`;
    const hBadge = document.getElementById("humidityBadge");
    if (s.humidity < 38) { hBadge.textContent = "Dry"; hBadge.className = "kpi-badge warn"; }
    else { hBadge.textContent = "Balanced"; hBadge.className = "kpi-badge"; }

    document.getElementById("valLight").textContent = s.light;
    document.getElementById("barLight").style.width = `${Math.min(100, (s.light / 1600) * 100)}%`;
    const lBadge = document.getElementById("lightBadge");
    lBadge.textContent = s.light > 1200 ? "Intense" : s.light > 350 ? "Bright" : "Low";
    lBadge.className = s.light < 250 ? "kpi-badge warn" : "kpi-badge";
  }

  function renderPumpPanel() {
    const p = state.pump;
    document.getElementById("modeAutoBtn").classList.toggle("active", p.mode === "auto");
    document.getElementById("modeManualBtn").classList.toggle("active", p.mode === "manual");
    document.getElementById("thresholdSlider").value = p.threshold;
    document.getElementById("thresholdVal").textContent = `${p.threshold}%`;
    document.getElementById("pumpLastWatered").textContent = formatRelativeTime(p.lastWatered);
    document.getElementById("pumpTotalWater").textContent = `${p.totalWaterLiters.toFixed(1)} L`;

    const pill = document.getElementById("pumpStatePill");
    if (wateringInProgress) {
      pill.textContent = "Watering…";
      pill.classList.add("active");
    } else {
      pill.textContent = p.mode === "auto" ? "Auto Standby" : "Manual Ready";
      pill.classList.remove("active");
    }

    // Water Reservoir Tank Gauge
    if (typeof p.tankLevel !== "number") p.tankLevel = 82;
    const tankLvl = Math.max(0, Math.min(100, Math.round(p.tankLevel)));
    const tankCard = document.getElementById("tankGaugeCard");
    const tankValEl = document.getElementById("tankLevelVal");
    const tankBarEl = document.getElementById("tankLevelBar");
    const tankTextEl = document.getElementById("tankStatusText");
    if (tankValEl) tankValEl.textContent = `${tankLvl}%`;
    if (tankBarEl) tankBarEl.style.width = `${tankLvl}%`;
    if (tankCard) tankCard.classList.toggle("low", tankLvl <= 20);
    if (tankTextEl) {
      const litersLeft = ((tankLvl / 100) * 5.0).toFixed(1);
      tankTextEl.textContent = tankLvl < 10
        ? `Empty — Refill Required (${litersLeft} L)`
        : tankLvl <= 20
          ? `Low Tank Warning (${litersLeft} L left)`
          : `Ready (${litersLeft} L remaining)`;
    }
  }

  function renderOverviewPlants() {
    const container = document.getElementById("overviewPlantsGrid");
    if (!container) return;

    const needsWater = state.plants.filter((p) => p.status === "Needs Water" || p.moisture < p.minMoisture);
    const noWater = state.plants.filter((p) => p.status !== "Needs Water" && p.moisture >= p.minMoisture);

    const renderMini = (plant, isLow) => `
      <div class="mini-plant-card" data-inspect="${plant.id}">
        <div class="plant-avatar has-photo">${getPlantMedia(plant, "plant-avatar-photo")}</div>
        <div class="mini-plant-info">
          <div class="mini-plant-name">${escapeHtml(plant.name)}</div>
          <div class="mini-plant-loc">${escapeHtml(plant.location)} · ${escapeHtml(plant.status)}</div>
          <div class="mini-bar-row">
            <div class="mini-bar ${isLow ? "low" : ""}"><span style="width:${Math.min(100, plant.moisture)}%"></span></div>
            <span class="mini-pct">${plant.moisture}%</span>
          </div>
          ${isLow ? `<button type="button" class="mini-water-quick" data-water-plant="${plant.id}">Water Now</button>` : ""}
        </div>
      </div>
    `;

    container.innerHTML = `
      <div class="status-block needs-water">
        <div class="status-block-header">
          <div class="status-block-title-wrap">
            <div class="status-block-icon" aria-hidden="true">💧</div>
            <div>
              <h4 class="status-block-title">Needs Water</h4>
              <p class="status-block-sub">Below minimum moisture threshold</p>
            </div>
          </div>
          <div class="status-block-actions">
            <span class="block-count-pill">${needsWater.length} ${needsWater.length === 1 ? "plant" : "plants"}</span>
          </div>
        </div>
        <div class="mini-plant-grid">
          ${needsWater.length
            ? needsWater.slice(0, 4).map((p) => renderMini(p, true)).join("")
            : `<div class="block-empty">🎉 Every plant is hydrated — none need water right now!</div>`}
        </div>
      </div>

      <div class="status-block no-water">
        <div class="status-block-header">
          <div class="status-block-title-wrap">
            <div class="status-block-icon" aria-hidden="true">✅</div>
            <div>
              <h4 class="status-block-title">Don't Need Water</h4>
              <p class="status-block-sub">Healthy moisture — no watering needed</p>
            </div>
          </div>
          <div class="status-block-actions">
            <span class="block-count-pill">${noWater.length} ${noWater.length === 1 ? "plant" : "plants"}</span>
          </div>
        </div>
        <div class="mini-plant-grid">
          ${noWater.length
            ? noWater.slice(0, 4).map((p) => renderMini(p, false)).join("")
            : `<div class="block-empty">All monitored plants currently need water.</div>`}
        </div>
      </div>
    `;
  }

  function renderActivityFeed() {
    const feed = document.getElementById("activityFeed");
    document.getElementById("alertCountPill").textContent = `${state.logs.length} events`;

    const icons = {
      warning: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/><path d="M12 9v4M12 17h.01"/></svg>`,
      water: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>`,
      sensor: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2"/></svg>`,
      system: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`
    };

    feed.innerHTML = state.logs.slice(0, 8).map((log) => `
      <div class="activity-item">
        <div class="act-icon ${log.type}">${icons[log.type] || icons.system}</div>
        <div class="act-body">
          <div class="act-title">${escapeHtml(log.title)}</div>
          <div class="act-detail">${escapeHtml(log.detail)}</div>
        </div>
        <div class="act-time">${escapeHtml(log.time)}</div>
      </div>
    `).join("");
  }

  function renderFullPlants() {
    const container = document.getElementById("fullPlantsGrid");
    if (!container) return;
    const counts = {
      all: state.plants.length,
      "Needs Water": state.plants.filter((p) => p.status === "Needs Water").length,
      Optimal: state.plants.filter((p) => p.status === "Optimal").length,
      Thriving: state.plants.filter((p) => p.status === "Thriving").length,
      Overwatered: state.plants.filter((p) => p.status === "Overwatered").length
    };
    const setText = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    setText("countAll", counts.all);
    setText("countNeedsWater", counts["Needs Water"]);
    setText("countOptimal", counts.Optimal);
    setText("countThriving", counts.Thriving);
    setText("countOverwatered", counts.Overwatered);
    const waterAllBtn = document.getElementById("waterAllThirstyBtn");
    if (waterAllBtn) {
      waterAllBtn.disabled = counts["Needs Water"] === 0;
      waterAllBtn.textContent = counts["Needs Water"] > 0
        ? `Water All Thirsty (${counts["Needs Water"]})`
        : "All Plants Hydrated";
    }

    const filtered = state.plants.filter((p) => {
      const matchFilter = activeFilter === "all" || p.status === activeFilter;
      const q = searchQuery.toLowerCase();
      const matchQuery = !q || p.name.toLowerCase().includes(q) || p.location.toLowerCase().includes(q) || p.species.toLowerCase().includes(q);
      return matchFilter && matchQuery;
    });

    if (!filtered.length) {
      container.innerHTML = `<div class="panel" style="text-align:center;padding:42px;">No plants match your current filter.</div>`;
      return;
    }

    const renderPlantCard = (p) => {
      const profile = getPlantProfile(p);
      const pIdx = Math.max(0, state.plants.indexOf(p));
      const probeId = `CH-${String(pIdx + 1).padStart(2, "0")}`;
      const adcVal = Math.round(3200 - (Math.max(0, Math.min(100, p.moisture)) / 100) * 1800);
      const isDry = p.status === "Needs Water" || p.moisture < p.minMoisture;
      return `
      <article class="plant-card" data-plant-card="${p.id}">
        <div class="plant-card-art has-photo" data-inspect="${p.id}" style="cursor:pointer;">
          ${getPlantMedia(p, "plant-card-photo")}
          <span class="plant-photo-scrim"></span>
          <span class="plant-status-tag ${p.status === "Needs Water" ? "warn" : p.status === "Overwatered" ? "over" : p.status === "Thriving" ? "thriving" : ""}">${escapeHtml(p.status)}</span>
          <span class="plant-origin-pill">${escapeHtml(profile.origin)}</span>
        </div>
        <div class="plant-card-body">
          <div class="plant-card-head">
            <div>
              <h3 class="plant-card-title">${escapeHtml(p.name)}</h3>
              <div class="plant-card-species">${escapeHtml(profile.scientificName)} · ${escapeHtml(p.zone)}</div>
            </div>
            <span class="health-chip">${p.health}%</span>
          </div>
          <div class="plant-real-tags">
            <span class="real-tag">${escapeHtml(profile.difficulty)} Care</span>
            <span class="real-tag">${escapeHtml(profile.lightNeed)}</span>
          </div>
          <div class="plant-metrics-row">
            <div class="pm-item"><span>Moisture</span><strong>${p.moisture}%</strong></div>
            <div class="pm-item"><span>Temp</span><strong>${p.temperature}°C</strong></div>
            <div class="pm-item"><span>Light</span><strong>${p.light} lux</strong></div>
          </div>
          <div class="plant-sensor-strip ${isDry ? "dry" : ""}" id="sensorStrip-${p.id}">
            <div class="sensor-strip-info">
              <span class="sensor-dot-mini"></span>
              <span>Probe ${probeId} · ADC ${adcVal}</span>
            </div>
            <button type="button" class="sensor-scan-btn" data-scan-plant="${p.id}">Scan Sensor</button>
          </div>
          <div class="plant-card-actions">
            <button class="btn-water-sm" data-water-plant="${p.id}">${p.status === "Needs Water" ? "Water Now" : "Water Plant"}</button>
            <button class="btn-inspect-sm" data-inspect="${p.id}">Real-Life Details</button>
          </div>
        </div>
      </article>
      `;
    };

    if (activeFilter !== "all") {
      const blockClass = activeFilter === "Needs Water" ? "needs-water" : activeFilter === "Overwatered" ? "overwatered" : "no-water";
      const icon = activeFilter === "Needs Water" ? "💧" : activeFilter === "Overwatered" ? "💦" : "✅";
      container.innerHTML = `
        <section class="status-block ${blockClass}">
          <div class="status-block-header">
            <div class="status-block-title-wrap">
              <div class="status-block-icon" aria-hidden="true">${icon}</div>
              <div>
                <h3 class="status-block-title">${escapeHtml(activeFilter)}</h3>
                <p class="status-block-sub">Filtered plant group</p>
              </div>
            </div>
            <span class="block-count-pill">${filtered.length} ${filtered.length === 1 ? "plant" : "plants"}</span>
          </div>
          <div class="plants-grid">${filtered.map(renderPlantCard).join("")}</div>
        </section>
      `;
      return;
    }

    const needsWater = filtered.filter((p) => p.status === "Needs Water");
    const wellWatered = filtered.filter((p) => p.status === "Optimal" || p.status === "Thriving");
    const overwatered = filtered.filter((p) => p.status === "Overwatered");

    let html = `
      <section class="status-block needs-water">
        <div class="status-block-header">
          <div class="status-block-title-wrap">
            <div class="status-block-icon" aria-hidden="true">💧</div>
            <div>
              <h3 class="status-block-title">Needs Water</h3>
              <p class="status-block-sub">Soil moisture is low — water these plants soon</p>
            </div>
          </div>
          <div class="status-block-actions">
            <span class="block-count-pill">${needsWater.length} ${needsWater.length === 1 ? "plant" : "plants"}</span>
            ${needsWater.length ? `<button type="button" class="block-water-btn" id="blockWaterAllBtn">Water All (${needsWater.length})</button>` : ""}
          </div>
        </div>
        ${needsWater.length
          ? `<div class="plants-grid">${needsWater.map(renderPlantCard).join("")}</div>`
          : `<div class="block-empty">🎉 All plants are well hydrated! Nothing needs water right now.</div>`}
      </section>

      <section class="status-block no-water">
        <div class="status-block-header">
          <div class="status-block-title-wrap">
            <div class="status-block-icon" aria-hidden="true">✅</div>
            <div>
              <h3 class="status-block-title">Don't Need Water (Well Watered)</h3>
              <p class="status-block-sub">Optimal &amp; thriving plants — skip watering for now</p>
            </div>
          </div>
          <span class="block-count-pill">${wellWatered.length} ${wellWatered.length === 1 ? "plant" : "plants"}</span>
        </div>
        ${wellWatered.length
          ? `<div class="plants-grid">${wellWatered.map(renderPlantCard).join("")}</div>`
          : `<div class="block-empty">No plants are currently in the optimal/thriving range.</div>`}
      </section>
    `;

    if (overwatered.length) {
      html += `
        <section class="status-block overwatered">
          <div class="status-block-header">
            <div class="status-block-title-wrap">
              <div class="status-block-icon" aria-hidden="true">💦</div>
              <div>
                <h3 class="status-block-title">Hold Water (Overwatered)</h3>
                <p class="status-block-sub">Allow soil to drain and dry before next watering</p>
              </div>
            </div>
            <span class="block-count-pill">${overwatered.length} ${overwatered.length === 1 ? "plant" : "plants"}</span>
          </div>
          <div class="plants-grid">${overwatered.map(renderPlantCard).join("")}</div>
        </section>
      `;
    }

    container.innerHTML = html;
    const blockBtn = document.getElementById("blockWaterAllBtn");
    if (blockBtn) {
      blockBtn.addEventListener("click", () => {
        const mainBtn = document.getElementById("waterAllThirstyBtn");
        if (mainBtn && !mainBtn.disabled) mainBtn.click();
      });
    }
  }

  function renderAnalytics() {
    const hist = state.history;
    const avgM = Math.round(hist.reduce((s, d) => s + d.moisture, 0) / hist.length);
    const avgT = (hist.reduce((s, d) => s + d.temperature, 0) / hist.length).toFixed(1);
    const avgH = Math.round(hist.reduce((s, d) => s + d.humidity, 0) / hist.length);
    const maxL = Math.max(...hist.map((d) => d.light));

    document.getElementById("analyticsSummary").innerHTML = `
      <div class="summary-tile clickable-summary" data-metric-detail="moisture" role="button" tabindex="0"><span>24h Avg Moisture</span><strong>${avgM}%</strong><small>Click for details →</small></div>
      <div class="summary-tile clickable-summary" data-metric-detail="temperature" role="button" tabindex="0"><span>24h Avg Temperature</span><strong>${avgT}°C</strong><small>Click for details →</small></div>
      <div class="summary-tile clickable-summary" data-metric-detail="humidity" role="button" tabindex="0"><span>24h Avg Humidity</span><strong>${avgH}%</strong><small>Click for details →</small></div>
      <div class="summary-tile clickable-summary" data-metric-detail="light" role="button" tabindex="0"><span>Peak Sunlight</span><strong>${maxL} lux</strong><small>Click for details →</small></div>
    `;

    const needsWater = state.plants.filter((p) => p.status === "Needs Water" || p.health < 75);
    const healthy = state.plants.filter((p) => p.status !== "Needs Water" && p.health >= 75);

    const renderBar = (p, warn) => `
      <div class="hb-row" data-inspect="${p.id}" style="cursor:pointer;">
        <div class="hb-head">
          <span>${escapeHtml(p.name)}</span>
          <span>${p.health}/100</span>
        </div>
        <div class="hb-track">
          <div class="hb-fill" style="width:${p.health}%;${warn ? "background:linear-gradient(90deg,#f59e0b,#fbbf24)" : ""}"></div>
        </div>
      </div>
    `;

    document.getElementById("healthBreakdownList").innerHTML = `
      <div class="sub-block-group">
        <div class="sub-block needs-water">
          <div class="sub-block-head">
            <span>💧 Needs Water / Attention</span>
            <span>${needsWater.length}</span>
          </div>
          ${needsWater.length ? needsWater.map((p) => renderBar(p, true)).join("") : `<div class="block-empty">All plants are healthy!</div>`}
        </div>
        <div class="sub-block no-water">
          <div class="sub-block-head">
            <span>✅ Hydrated / Healthy</span>
            <span>${healthy.length}</span>
          </div>
          ${healthy.length ? healthy.slice(0, 6).map((p) => renderBar(p, false)).join("") : `<div class="block-empty">No plants currently in healthy range.</div>`}
        </div>
      </div>
    `;

    renderZoneComparison();
  }

  function renderZoneComparison() {
    const grid = document.getElementById("zoneCompareGrid");
    if (!grid || !state) return;
    const zones = ["Zone A", "Zone B", "Zone C", "Zone D"];
    grid.innerHTML = zones.map((zone) => {
      const list = state.plants.filter((p) => p.zone === zone);
      const avgM = list.length ? Math.round(list.reduce((s, p) => s + p.moisture, 0) / list.length) : 0;
      const needCount = list.filter((p) => p.status === "Needs Water" || p.moisture < p.minMoisture).length;
      const okCount = list.length - needCount;
      return `
        <article class="zone-card ${needCount > 0 ? "needs-attention" : ""}">
          <div class="zone-card-head">
            <h4>${zone}</h4>
            <span class="count-pill">${list.length} ${list.length === 1 ? "plant" : "plants"}</span>
          </div>
          <div class="zone-moisture-big">${avgM}%</div>
          <div class="zone-bar-track"><div class="zone-bar-fill" style="width:${Math.min(100, avgM)}%"></div></div>
          <div class="zone-split-row">
            <span class="z-need">💧 ${needCount} need</span>
            <span class="z-ok">✅ ${okCount} ok</span>
          </div>
        </article>
      `;
    }).join("");
  }

  function renderRules() {
    const container = document.getElementById("rulesGrid");
    if (!container) return;

    const waterRules = state.rules.filter((r) => (r.category || "").toLowerCase() === "irrigation" || /water|moist|pump/i.test(`${r.name} ${r.condition} ${r.action}`));
    const otherRules = state.rules.filter((r) => !waterRules.includes(r));

    const renderCard = (r) => `
      <div class="rule-card">
        <div>
          <span class="rule-cat">${escapeHtml(r.category)}</span>
          <h4>${escapeHtml(r.name)}</h4>
          <div class="rule-logic">
            If <strong>${escapeHtml(r.condition)}</strong><br/>
            Then <strong>${escapeHtml(r.action)}</strong>
          </div>
        </div>
        <label class="switch" aria-label="Toggle ${escapeHtml(r.name)}">
          <input type="checkbox" ${r.enabled ? "checked" : ""} data-rule-toggle="${r.id}" />
          <span class="slider"></span>
        </label>
      </div>
    `;

    container.innerHTML = `
      <section class="status-block needs-water">
        <div class="status-block-header">
          <div class="status-block-title-wrap">
            <div class="status-block-icon" aria-hidden="true">💧</div>
            <div>
              <h3 class="status-block-title">Watering &amp; Irrigation Rules</h3>
              <p class="status-block-sub">Automatic rules that trigger water pumps or moisture alerts</p>
            </div>
          </div>
          <span class="block-count-pill">${waterRules.length} ${waterRules.length === 1 ? "rule" : "rules"}</span>
        </div>
        <div class="rules-grid">
          ${waterRules.length ? waterRules.map(renderCard).join("") : `<div class="block-empty">No irrigation rules yet. Click New Rule to add one.</div>`}
        </div>
      </section>

      <section class="status-block no-water">
        <div class="status-block-header">
          <div class="status-block-title-wrap">
            <div class="status-block-icon" aria-hidden="true">🌤</div>
            <div>
              <h3 class="status-block-title">Climate &amp; Light Rules</h3>
              <p class="status-block-sub">Temperature, humidity &amp; sunlight rules (no direct watering)</p>
            </div>
          </div>
          <span class="block-count-pill">${otherRules.length} ${otherRules.length === 1 ? "rule" : "rules"}</span>
        </div>
        <div class="rules-grid">
          ${otherRules.length ? otherRules.map(renderCard).join("") : `<div class="block-empty">No climate or light rules yet.</div>`}
        </div>
      </section>
    `;
  }

  function updateLiveJsonPreview() {
    const preview = document.getElementById("liveJsonPreview");
    if (!preview || !state) return;
    const payload = {
      deviceId: "ESP32_NODE_01",
      moisture: state.sensors.moisture,
      temperature: state.sensors.temperature,
      humidity: state.sensors.humidity,
      light: state.sensors.light,
      ph: state.sensors.ph,
      pumpActive: wateringInProgress,
      timestamp: state.sensors.updatedAt
    };
    preview.textContent = JSON.stringify(payload, null, 2);
  }

  // Canvas Charts
  function drawTelemetryChart() {
    const canvas = document.getElementById("telemetryCanvas");
    if (!canvas || !state) return;
    const rect = canvas.parentElement.getBoundingClientRect();
    if (rect.width < 10) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);

    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    const meta = {
      moisture: { color: isDark ? "#38bdf8" : "#0284c7", unit: "%", max: 100, min: 0 },
      temperature: { color: isDark ? "#fb923c" : "#ea580c", unit: "°C", max: 40, min: 10 },
      humidity: { color: isDark ? "#818cf8" : "#4f46e5", unit: "%", max: 100, min: 0 },
      light: { color: isDark ? "#facc15" : "#ca8a04", unit: " lux", max: 1800, min: 0 }
    }[activeChartMetric];

    const data = state.history.slice(-18);
    const pad = { top: 20, right: 18, bottom: 32, left: 46 };
    const w = rect.width - pad.left - pad.right;
    const h = rect.height - pad.top - pad.bottom;

    ctx.clearRect(0, 0, rect.width, rect.height);

    // Grid lines
    ctx.strokeStyle = isDark ? "rgba(163,217,186,0.1)" : "rgba(20,61,44,0.08)";
    ctx.fillStyle = isDark ? "#7fa090" : "#6b8277";
    ctx.font = "600 11px Plus Jakarta Sans, sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";

    for (let i = 0; i <= 4; i++) {
      const y = pad.top + (h / 4) * i;
      const val = Math.round(meta.max - ((meta.max - meta.min) / 4) * i);
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(pad.left + w, y);
      ctx.stroke();
      ctx.fillText(val, pad.left - 10, y);
    }

    // X labels
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    const step = Math.max(1, Math.floor(data.length / 6));
    data.forEach((d, idx) => {
      if (idx % step === 0 || idx === data.length - 1) {
        const x = pad.left + (w / Math.max(1, data.length - 1)) * idx;
        ctx.fillText(d.label, x, pad.top + h + 10);
      }
    });

    // Points
    const pts = data.map((d, idx) => {
      const raw = d[activeChartMetric];
      const norm = Math.max(0, Math.min(1, (raw - meta.min) / (meta.max - meta.min)));
      return {
        x: pad.left + (w / Math.max(1, data.length - 1)) * idx,
        y: pad.top + h - norm * h,
        value: raw,
        label: d.label,
        unit: meta.unit
      };
    });
    chartPointsCache = pts;

    // Area fill
    const grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + h);
    grad.addColorStop(0, meta.color + "44");
    grad.addColorStop(1, meta.color + "03");

    ctx.beginPath();
    ctx.moveTo(pts[0].x, pad.top + h);
    pts.forEach((pt, i) => {
      if (i === 0) ctx.lineTo(pt.x, pt.y);
      else {
        const prev = pts[i - 1];
        const cx = (prev.x + pt.x) / 2;
        ctx.bezierCurveTo(cx, prev.y, cx, pt.y, pt.x, pt.y);
      }
    });
    ctx.lineTo(pts[pts.length - 1].x, pad.top + h);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Line stroke
    ctx.beginPath();
    pts.forEach((pt, i) => {
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else {
        const prev = pts[i - 1];
        const cx = (prev.x + pt.x) / 2;
        ctx.bezierCurveTo(cx, prev.y, cx, pt.y, pt.x, pt.y);
      }
    });
    ctx.strokeStyle = meta.color;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Highlight last point
    const last = pts[pts.length - 1];
    ctx.beginPath();
    ctx.arc(last.x, last.y, 5, 0, Math.PI * 2);
    ctx.fillStyle = "#fff";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = meta.color;
    ctx.stroke();
  }

  function drawComparisonChart() {
    const canvas = document.getElementById("comparisonCanvas");
    if (!canvas || !state) return;
    const rect = canvas.parentElement.getBoundingClientRect();
    if (rect.width < 10) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);

    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    const data = state.history.slice(-18);
    const pad = { top: 20, right: 18, bottom: 32, left: 42 };
    const w = rect.width - pad.left - pad.right;
    const h = rect.height - pad.top - pad.bottom;

    ctx.clearRect(0, 0, rect.width, rect.height);
    ctx.strokeStyle = isDark ? "rgba(163,217,186,0.1)" : "rgba(20,61,44,0.08)";
    ctx.fillStyle = isDark ? "#7fa090" : "#6b8277";
    ctx.font = "600 11px Plus Jakarta Sans, sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";

    for (let i = 0; i <= 4; i++) {
      const y = pad.top + (h / 4) * i;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(pad.left + w, y);
      ctx.stroke();
      ctx.fillText(`${100 - i * 25}%`, pad.left - 8, y);
    }

    function drawLine(key, color) {
      ctx.beginPath();
      data.forEach((d, idx) => {
        const x = pad.left + (w / Math.max(1, data.length - 1)) * idx;
        const y = pad.top + h - (Math.min(100, Math.max(0, d[key])) / 100) * h;
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }

    drawLine("moisture", isDark ? "#38bdf8" : "#0284c7");
    drawLine("humidity", isDark ? "#818cf8" : "#4f46e5");
  }

  // Watering action
  async function triggerWatering(plantId = null) {
    if (wateringInProgress) return;
    if (state && typeof state.pump.tankLevel !== "number") state.pump.tankLevel = 82;
    if (state && state.pump.tankLevel < 8) {
      addLog("warning", "Water tank empty!", "Auto/manual watering paused. Please refill the reservoir.");
      showToast("Water tank is empty! Click Refill Tank before watering.");
      renderPumpPanel();
      renderActivityFeed();
      return;
    }
    wateringInProgress = true;

    const btn = document.getElementById("pumpTriggerBtn");
    const btnText = document.getElementById("pumpBtnText");
    const progressWrap = document.getElementById("wateringProgress");
    const progressBar = document.getElementById("wateringProgressBar");

    btn.classList.add("running");
    btnText.textContent = "Pump Running…";
    progressWrap.classList.add("visible");
    progressBar.style.width = "0%";
    renderPumpPanel();

    let pct = 0;
    const timer = setInterval(() => {
      pct += 10;
      progressBar.style.width = `${Math.min(100, pct)}%`;
      if (pct >= 100) clearInterval(timer);
    }, 180);

    setTimeout(async () => {
      if (apiOnline) {
        try {
          const res = await fetch(`${API_BASE}/api/pump`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ active: true, plantId })
          });
          const data = await res.json();
          if (data.ok) {
            state.pump = data.pump;
            state.sensors = data.sensors;
            state.plants = data.plants;
          }
        } catch (_) {}
      } else {
        state.pump.lastWatered = new Date().toISOString();
        state.pump.totalWaterLiters = Number((state.pump.totalWaterLiters + 0.35).toFixed(2));
        state.pump.tankLevel = Math.max(0, Math.round((state.pump.tankLevel ?? 82) - 7));
        state.sensors.moisture = Math.min(92, state.sensors.moisture + 16);
        state.plants.forEach((p) => {
          if (!plantId || p.id === plantId) {
            p.moisture = Math.min(90, p.moisture + 18);
            p.lastWatered = "Just now";
            p.status = computeStatus(p.moisture, p.minMoisture);
            p.health = computeHealth(p);
          }
        });
        addLog("water", plantId ? "Plant irrigated successfully" : "Garden irrigation completed", `Soil moisture raised to ${state.sensors.moisture}%.`);
        saveLocal();
      }

      wateringInProgress = false;
      btn.classList.remove("running");
      btnText.textContent = "Start Watering";
      setTimeout(() => {
        progressWrap.classList.remove("visible");
        progressBar.style.width = "0%";
      }, 600);

      showToast(plantId ? "Plant watered! Soil moisture updated." : "Irrigation cycle complete (+0.35L dispensed).");
      renderAll();
    }, 2000);
  }

  // Live telemetry simulation tick (physics-coupled realistic model)
  function syncSimBarUI() {
    const tickEl = document.getElementById("simTickCount");
    const statusEl = document.getElementById("simStatusLabel");
    const pillEl = document.getElementById("simLivePill");
    const dotEl = document.getElementById("simPulseDot");
    const playBtn = document.getElementById("simPlayPauseBtn");
    const evapEl = document.getElementById("simEvapRate");
    const streamLabel = document.getElementById("streamLabel");
    const streamDot = document.getElementById("streamDot");

    if (tickEl) tickEl.textContent = String(simTickCount);
    if (statusEl) statusEl.textContent = streamLive ? "Live Simulation Running" : "Simulation Paused";
    if (pillEl) pillEl.classList.toggle("paused", !streamLive);
    if (dotEl) dotEl.className = `pulse-dot ${streamLive ? "online" : "paused"}`;
    if (playBtn) playBtn.textContent = streamLive ? "Pause" : "Resume";
    if (streamLabel) streamLabel.textContent = streamLive ? "Live" : "Paused";
    if (streamDot) streamDot.className = `pulse-dot ${streamLive ? "online" : "paused"}`;
    if (evapEl && state) {
      const s = state.sensors;
      const evapScore = ((s.temperature - 18) * 0.08 + (s.light / 1000) * 0.6 + ((75 - s.humidity) * 0.02));
      evapEl.textContent = evapScore > 1.35 ? "Evap: high" : evapScore > 0.7 ? "Evap: moderate" : "Evap: low";
    }
  }

  function restartSimLoop(intervalMs = simIntervalMs) {
    simIntervalMs = intervalMs;
    if (simTimerId) clearInterval(simTimerId);
    simTimerId = setInterval(() => tickTelemetry(false), simIntervalMs);
    document.querySelectorAll(".sim-speed-btn").forEach((b) => {
      b.classList.toggle("active", Number(b.dataset.simSpeed) === simIntervalMs);
    });
  }

  function tickTelemetry(forceStep = false) {
    if ((!streamLive && !forceStep) || !state) return;
    if (!forceStep && isLiveHardwareActive()) return;
    simTickCount += 1;
    const s = state.sensors;

    // Evaporation coupling: higher temp + brighter sun + drier air pulls moisture down faster
    const evapFactor = Math.max(0.15, (s.temperature - 15) * 0.06 + (s.light / 1200) * 0.55 + Math.max(0, 65 - s.humidity) * 0.015);

    if (currentScenario === "dry") {
      s.moisture = Math.max(12, Math.round(s.moisture - (1.8 + evapFactor)));
      s.temperature = Number(Math.min(34.5, s.temperature + 0.35).toFixed(1));
      s.humidity = Math.max(26, Math.round(s.humidity - 1.5));
      s.light = Math.min(1850, Math.round(s.light + 35));
    } else if (currentScenario === "heat") {
      s.temperature = Number(Math.min(39.0, s.temperature + 0.65).toFixed(1));
      s.humidity = Math.max(22, Math.round(s.humidity - 2.2));
      s.light = Math.min(1980, Math.round(s.light + 85));
      s.moisture = Math.max(16, Math.round(s.moisture - (1.2 + evapFactor * 0.7)));
    } else if (currentScenario === "rain") {
      s.moisture = Math.min(89, Math.round(s.moisture + 3));
      s.humidity = Math.min(92, Math.round(s.humidity + 2));
      s.temperature = Number(Math.max(19.0, s.temperature - 0.35).toFixed(1));
      s.light = Math.max(160, Math.round(s.light - 45));
    } else {
      const drift = -evapFactor * 0.65 + (Math.random() - 0.48) * 1.4;
      s.moisture = Math.max(20, Math.min(82, Math.round(s.moisture + drift)));
      s.temperature = Number(Math.max(19.5, Math.min(31.5, s.temperature + (Math.random() - 0.5) * 0.45)).toFixed(1));
      s.humidity = Math.max(36, Math.min(78, Math.round(s.humidity + (Math.random() - 0.5) * 2.2)));
      s.light = Math.max(180, Math.min(1720, Math.round(s.light + (Math.random() - 0.48) * 65)));
    }

    // Optional 24-Hour Day/Night Cycle curve
    if (dayNightEnabled) {
      simHour = (simHour + 1) % 24;
      const rad = ((simHour - 6) / 12) * Math.PI;
      const sunFactor = simHour >= 6 && simHour <= 18 ? Math.max(0, Math.sin(rad)) : 0;
      s.light = Math.round(60 + sunFactor * 1790 + (Math.random() - 0.5) * 40);
      s.light = Math.max(20, Math.min(1980, s.light));
      s.temperature = Number((19.5 + sunFactor * 11.2 + (Math.random() - 0.5) * 0.4).toFixed(1));
      s.humidity = Math.round(Math.max(36, Math.min(82, 76 - sunFactor * 28 + (Math.random() - 0.5) * 2)));
      const dnBtn = document.getElementById("simDayNightBtn");
      if (dnBtn) {
        const icon = simHour >= 6 && simHour < 9 ? "🌅" : simHour >= 9 && simHour < 17 ? "☀️" : simHour >= 17 && simHour < 20 ? "🌇" : "🌙";
        const hh = String(simHour).padStart(2, "0");
        dnBtn.textContent = `${icon} ${hh}:00 Cycle`;
      }
    }

    // Subtle realistic drift for Soil pH, Battery & Wi-Fi RSSI
    s.ph = Number(Math.max(5.6, Math.min(7.5, s.ph + (Math.random() - 0.5) * 0.04)).toFixed(2));
    s.signal = Math.max(-72, Math.min(-48, Math.round(s.signal + (Math.random() - 0.5) * 2)));
    if (Math.random() < 0.15) {
      s.battery = Math.max(20, Math.min(100, s.battery + (s.light > 900 ? 1 : -1)));
    }
    s.updatedAt = new Date().toISOString();

    // Update individual plants with slight per-plant evaporation variation
    state.plants.forEach((p, idx) => {
      const plantSensitivity = 0.55 + ((idx % 3) * 0.28);
      if (currentScenario === "dry") {
        p.moisture = Math.max(12, Math.round(p.moisture - (1.2 + evapFactor * 0.45) * plantSensitivity));
      } else if (currentScenario === "heat") {
        p.moisture = Math.max(14, Math.round(p.moisture - (0.9 + evapFactor * 0.35) * plantSensitivity));
      } else if (currentScenario === "rain") {
        p.moisture = Math.min(91, Math.round(p.moisture + 2.2));
      } else {
        const plantDelta = Math.random() < 0.32 ? -Math.ceil(evapFactor * 0.5) : 0;
        p.moisture = Math.max(16, Math.min(88, p.moisture + plantDelta));
      }
      p.temperature = Number((s.temperature + ((idx % 5) - 2) * 0.18 + (Math.random() - 0.5) * 0.25).toFixed(1));
      p.light = Math.max(120, Math.min(2000, Math.round(s.light + ((idx % 4) - 1.5) * 45)));
      p.status = computeStatus(p.moisture, p.minMoisture);
      p.health = computeHealth(p);
    });

    // Append to chart history
    state.history.push({
      timestamp: s.updatedAt,
      label: new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).slice(0, 5),
      moisture: s.moisture,
      temperature: s.temperature,
      humidity: s.humidity,
      light: s.light
    });
    if (state.history.length > 36) state.history.shift();

    // Auto-irrigation trigger
    if (state.pump.mode === "auto" && s.moisture < state.pump.threshold && !wateringInProgress) {
      addLog("warning", `Auto-irrigation triggered (${s.moisture}%)`, `Below threshold ${state.pump.threshold}%. Starting relay pump.`);
      showToast(`Moisture ${s.moisture}% below threshold — auto-watering started!`);
      triggerWatering();
    }

    // Evaluate enabled automation rules
    evaluateRules();

    syncSimBarUI();
    renderOverviewKPIs();
    renderWateringTasks();
    renderOverviewPlants();
    renderActivityFeed();
    if (document.getElementById("view-plants").classList.contains("active")) renderFullPlants();
    if (document.getElementById("view-analytics").classList.contains("active")) renderAnalytics();
    if (document.getElementById("view-hardware").classList.contains("active")) {
      updateLiveJsonPreview();
      syncHardwareDiagram();
    }
    const metricModal = document.getElementById("metricDetailModal");
    if (metricModal && metricModal.classList.contains("open") && activeMetricDetailKey) {
      openMetricDetail(activeMetricDetailKey);
    }
    drawTelemetryChart();
    if (document.getElementById("view-analytics").classList.contains("active")) drawComparisonChart();
  }

  // Modals
  function openModal(id) {
    const el = document.getElementById(id);
    el.classList.add("open");
    el.setAttribute("aria-hidden", "false");
  }

  function closeModal(id) {
    if (!id) return;
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove("open");
    el.setAttribute("aria-hidden", "true");
  }

  function openPlantDetail(plantId) {
    const p = state.plants.find((x) => x.id === plantId);
    if (!p) return;
    if (!state.notes || typeof state.notes !== "object") state.notes = {};
    const notes = state.notes[p.id] || [];
    const notesHtml = notes.length
      ? notes.map((n) => `<div class="note-item"><span>${escapeHtml(n.text)}</span><small>${formatRelativeTime(n.createdAt)}</small></div>`).join("")
      : `<div class="note-item" style="color:var(--text-soft);">No care notes yet. Log pruning, fertilizing, or repotting below.</div>`;

    const profile = getPlantProfile(p);
    const isSafe = profile.toxicity.toLowerCase().includes("non-toxic");

    document.getElementById("plantDetailContent").innerHTML = `
      <div class="modal-header">
        <h3>${escapeHtml(p.name)}</h3>
        <button class="icon-btn" data-close-modal="plantDetailModal" aria-label="Close">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18M6 6l12 12"/></svg>
        </button>
      </div>
      <div class="detail-hero">
        <div class="detail-art has-photo">${getPlantMedia(p, "detail-photo")}</div>
        <div class="detail-hero-info">
          <div class="detail-badges">
            <span class="status-chip healthy" style="background:var(--emerald-soft);color:var(--emerald);">${escapeHtml(p.status)} · ${p.health}% Health</span>
            <span class="real-tag">${escapeHtml(profile.difficulty)}</span>
            <span class="real-tag ${isSafe ? "safe" : "caution"}">${escapeHtml(profile.toxicity)}</span>
          </div>
          <p class="detail-sci">${escapeHtml(profile.scientificName)} <span style="font-style:normal;color:var(--text-soft);">(${escapeHtml(p.species)})</span></p>
          <p class="detail-loc">${escapeHtml(p.location)} · ${escapeHtml(p.zone)} · Native to ${escapeHtml(profile.origin)}</p>
        </div>
      </div>
      <div class="detail-grid">
        <div class="detail-cell"><span>Soil Moisture</span><strong>${p.moisture}% (Min ${p.minMoisture}%)</strong></div>
        <div class="detail-cell"><span>Temperature</span><strong>${p.temperature}°C (${escapeHtml(p.idealTemp)})</strong></div>
        <div class="detail-cell"><span>Sunlight</span><strong>${p.light} lux · ${escapeHtml(profile.lightNeed)}</strong></div>
        <div class="detail-cell"><span>Watering Cycle</span><strong>Every ${p.wateringDays} days</strong></div>
      </div>
      <div class="botanical-card">
        <h4>Real-Life Botanical Profile</h4>
        <div class="botanical-grid">
          <div class="bio-item"><span>Soil Mix</span><strong>${escapeHtml(profile.soilType)}</strong></div>
          <div class="bio-item"><span>Ideal Humidity</span><strong>${escapeHtml(profile.humidityNeed)}</strong></div>
          <div class="bio-item"><span>Ideal Soil pH</span><strong>${escapeHtml(profile.idealPh)}</strong></div>
          <div class="bio-item"><span>Mature Indoor Size</span><strong>${escapeHtml(profile.height)}</strong></div>
          <div class="bio-item bio-wide"><span>Fertilizer Schedule</span><strong>${escapeHtml(profile.fertilizer)}</strong></div>
          <div class="bio-item bio-wide"><span>Real-Life Benefits</span><strong>${escapeHtml(profile.benefits)}</strong></div>
        </div>
        <div class="care-tip-box">
          <strong>Care Tip:</strong> ${escapeHtml(profile.careTip)}
        </div>
      </div>
      <div class="notes-section">
        <h4>Care Journal</h4>
        <form class="note-form" id="careNoteForm" data-plant-id="${p.id}">
          <input type="text" id="careNoteInput" placeholder="Add a care note (e.g. Fertilized with NPK)..." required />
          <button type="submit" class="secondary-btn">Add</button>
        </form>
        <div class="notes-list" id="careNotesList">${notesHtml}</div>
      </div>
      <div class="plant-probe-panel">
        <div class="probe-head">
          <h4>📡 Soil Moisture Sensor Probe (${`SOIL-${String(Math.max(1, state.plants.indexOf(p) + 1)).padStart(2, "0")}`})</h4>
          <button type="button" class="sensor-scan-btn" id="detailRescanBtn">Re-Scan Sensor</button>
        </div>
        <div class="probe-stats-grid">
          <div class="probe-stat"><span>Raw 12-bit ADC</span><strong id="detailAdcVal">${Math.round(3200 - (Math.max(0, Math.min(100, p.moisture)) / 100) * 1800)}</strong></div>
          <div class="probe-stat"><span>Probe Voltage</span><strong id="detailVoltVal">${((Math.round(3200 - (Math.max(0, Math.min(100, p.moisture)) / 100) * 1800) / 4095) * 3.3).toFixed(2)} V</strong></div>
          <div class="probe-stat"><span>Detected Moisture</span><strong id="detailMoistVal">${p.moisture}%</strong></div>
        </div>
        <label class="probe-slider-row">
          <span>Simulate Soil Sensor Probe Reading (Drag to test live detection)</span>
          <input type="range" id="detailProbeSlider" min="5" max="95" value="${p.moisture}" />
        </label>
      </div>
      <div class="qr-tag-card hidden" id="plantQrTagCard">
        <div class="qr-svg-box">${generatePlantQrSvg(`${p.id}|${p.name}|${p.zone}`)}</div>
        <div class="qr-meta">
          <strong>${escapeHtml(p.name)} · ${escapeHtml(p.zone)}</strong>
          <span>${escapeHtml(profile.scientificName)}</span>
          <span>Target ≥ ${p.minMoisture}% moisture · Water every ${p.wateringDays || 4} days</span>
        </div>
        <button type="button" class="secondary-btn" id="printQrTagBtn">Print Tag</button>
      </div>
      <div class="modal-actions" style="justify-content:space-between;">
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="secondary-btn" style="color:var(--danger);" data-delete-plant="${p.id}">Remove Plant</button>
          <button type="button" class="secondary-btn" id="toggleQrTagBtn">QR Tag</button>
        </div>
        <div style="display:flex;gap:10px;">
          <button class="secondary-btn" data-close-modal="plantDetailModal">Close</button>
          <button class="primary-btn" data-water-detail="${p.id}">Water Now</button>
        </div>
      </div>
    `;
    const toggleQrBtn = document.getElementById("toggleQrTagBtn");
    const qrCard = document.getElementById("plantQrTagCard");
    if (toggleQrBtn && qrCard) {
      toggleQrBtn.addEventListener("click", () => {
        const hidden = qrCard.classList.toggle("hidden");
        toggleQrBtn.textContent = hidden ? "QR Tag" : "Hide QR";
      });
    }
    const printQrBtn = document.getElementById("printQrTagBtn");
    if (printQrBtn) {
      printQrBtn.addEventListener("click", () => window.print());
    }
    const probeSlider = document.getElementById("detailProbeSlider");
    if (probeSlider) {
      probeSlider.addEventListener("input", () => {
        const m = Number(probeSlider.value);
        const adc = Math.round(3200 - (m / 100) * 1800);
        const volt = ((adc / 4095) * 3.3).toFixed(2);
        document.getElementById("detailAdcVal").textContent = String(adc);
        document.getElementById("detailVoltVal").textContent = `${volt} V`;
        document.getElementById("detailMoistVal").textContent = `${m}%`;
        p.moisture = m;
        p.status = computeStatus(p.moisture, p.minMoisture);
        p.health = computeHealth(p);
      });
      probeSlider.addEventListener("change", () => {
        addLog("sensor", `Probe reading: ${p.name} (${p.moisture}%)`, `Status detected: ${p.status}.`);
        saveLocal();
        renderAll();
        showToast(`${p.name} sensor detected ${p.moisture}% → ${p.status}`);
      });
    }
    const rescanBtn = document.getElementById("detailRescanBtn");
    if (rescanBtn) {
      rescanBtn.addEventListener("click", () => {
        rescanBtn.textContent = "Scanning…";
        setTimeout(() => {
          const jitter = Math.round((Math.random() - 0.5) * 6);
          p.moisture = Math.max(8, Math.min(94, p.moisture + jitter));
          p.status = computeStatus(p.moisture, p.minMoisture);
          p.health = computeHealth(p);
          addLog("sensor", `Sensor scanned: ${p.name}`, `Detected ${p.moisture}% moisture (${p.status}).`);
          saveLocal();
          renderAll();
          openPlantDetail(p.id);
          showToast(`Probe scanned ${p.name}: ${p.moisture}% (${p.status})`);
        }, 650);
      });
    }
    const noteForm = document.getElementById("careNoteForm");
    noteForm.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const text = document.getElementById("careNoteInput").value.trim();
      if (!text) return;
      if (apiOnline) {
        try {
          const res = await fetch(`${API_BASE}/api/plants/${p.id}/notes`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text })
          });
          const data = await res.json();
          if (data.ok) state.notes[p.id] = data.notes;
        } catch (_) {}
      } else {
        if (!Array.isArray(state.notes[p.id])) state.notes[p.id] = [];
        state.notes[p.id].unshift({ id: `note-${Date.now()}`, text, createdAt: new Date().toISOString() });
        addLog("system", `Care note added for ${p.name}`, text.slice(0, 80));
        saveLocal();
      }
      showToast("Care note saved.");
      openPlantDetail(p.id);
      renderActivityFeed();
    });
    openModal("plantDetailModal");
  }

  function generatePlantQrSvg(seedText) {
    const size = 15;
    let hash = 2166136261;
    for (let i = 0; i < seedText.length; i++) {
      hash ^= seedText.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    let rects = "";
    const inFinder = (r, c) =>
      (r < 5 && c < 5) || (r < 5 && c >= size - 5) || (r >= size - 5 && c < 5);
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (inFinder(r, c)) {
          const lr = r >= size - 5 ? r - (size - 5) : r;
          const lc = c >= size - 5 ? c - (size - 5) : c;
          const border = lr === 0 || lr === 4 || lc === 0 || lc === 4;
          const center = lr === 2 && lc === 2;
          if (border || center) rects += `<rect x="${c}" y="${r}" width="1" height="1" fill="#0b3326"/>`;
        } else {
          hash ^= (r * 31 + c * 17);
          hash = Math.imul(hash, 16777619);
          if ((Math.abs(hash) % 10) < 5) rects += `<rect x="${c}" y="${r}" width="1" height="1" fill="#0b3326"/>`;
        }
      }
    }
    return `<svg viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/>${rects}</svg>`;
  }

  function renderDiagnosis(symptom) {
    const box = document.getElementById("diagnosisResult");
    if (!box) return;
    const s = state ? state.sensors : { moisture: 54, humidity: 58, light: 860, temperature: 24.8 };
    const db = {
      yellow: {
        title: "Possible Overwatering or Low Nitrogen",
        severity: "medium",
        sevLabel: "Medium Priority",
        causes: [
          "Soil staying soggy too long — roots lack oxygen",
          "Poor drainage or blocked pot saucer",
          "Mild nitrogen deficiency in older leaves"
        ],
        actions: [
          "Hold watering until soil moisture drops below 45%",
          "Ensure drainage holes are clear and empty standing water",
          "Feed a balanced diluted liquid fertilizer if soil is not wet"
        ],
        tip: `Live Check: Current soil moisture is ${s.moisture}%. ${s.moisture > 70 ? "Hold watering right now!" : "Moisture looks balanced — check drainage & light."}`
      },
      crispy: {
        title: "Dry Air, Underwatering, or Mineral Buildup",
        severity: "low",
        sevLabel: "Low Priority",
        causes: [
          "Low indoor humidity affecting delicate leaf edges",
          "Inconsistent watering cycles or dry heat drafts",
          "Hard tap water salt buildup at leaf tips"
        ],
        actions: [
          "Raise humidity above 50% by grouping plants or misting lightly",
          "Water thoroughly until slight drainage occurs",
          "Flush soil occasionally with filtered or rainwater"
        ],
        tip: `Live Check: Current air humidity is ${s.humidity}%. ${s.humidity < 45 ? "Air is dry — mist foliage today." : "Humidity is healthy right now."}`
      },
      droop: {
        title: "Severe Thirst or Heat Stress",
        severity: "high",
        sevLabel: "Act Soon",
        causes: [
          "Dry root ball unable to support leaf turgor",
          "High room temperature speeding up evaporation",
          "Sudden transplant shock or cold draft"
        ],
        actions: [
          "Check top 2 inches of soil — water immediately if dry",
          "Move plant out of harsh direct midday sun",
          "Monitor recovery over the next 4–8 hours"
        ],
        tip: `Live Check: Moisture ${s.moisture}% · Temp ${s.temperature}°C. ${s.moisture < 38 ? "Soil is low — click Water Now!" : "Avoid overwatering if soil is already damp."}`
      },
      spots: {
        title: "Powdery Mildew or Fungal Leaf Spots",
        severity: "high",
        sevLabel: "Isolate Plant",
        causes: [
          "High humidity with poor air circulation",
          "Water sitting on leaves overnight",
          "Fungal spores spreading from nearby plants"
        ],
        actions: [
          "Move affected plant slightly away from neighbors",
          "Trim heavily affected leaves with clean scissors",
          "Water soil directly (avoid wetting foliage) and improve airflow"
        ],
        tip: `Live Check: Humidity is ${s.humidity}%. Keep gentle airflow moving across leaves.`
      },
      slow: {
        title: "Insufficient Sunlight",
        severity: "low",
        sevLabel: "Light Adjustment",
        causes: [
          "Low ambient lux slowing photosynthesis",
          "Stems stretching toward the nearest window",
          "Root-bound pot or exhausted soil nutrients"
        ],
        actions: [
          "Move closer to an east/south window with bright indirect light",
          "Rotate pot 90° every week for even growth",
          "Clean dust off leaves so they absorb more light"
        ],
        tip: `Live Check: Sunlight is currently ${s.light} lux. ${s.light < 350 ? "Consider brighter placement." : "Light intensity looks solid!"}`
      },
      soft: {
        title: "Early Root or Stem Rot",
        severity: "high",
        sevLabel: "Urgent",
        causes: [
          "Prolonged waterlogged soil causing anaerobic rot",
          "Fungal pathogens attacking weakened roots",
          "Dense potting mix without perlite or bark"
        ],
        actions: [
          "Stop watering immediately and inspect roots for black/mushy sections",
          "Trim soft tissue with sterilized shears",
          "Repot into fresh, well-draining airy soil mix"
        ],
        tip: `Live Check: Moisture is ${s.moisture}%. Pause irrigation for this pot until soil dries.`
      }
    };
    const d = db[symptom] || db.yellow;
    box.innerHTML = `
      <div class="diag-card">
        <div class="diag-head">
          <h4>${escapeHtml(d.title)}</h4>
          <span class="diag-severity ${d.severity}">${escapeHtml(d.sevLabel)}</span>
        </div>
        <div>
          <strong style="font-size:0.8rem;">Likely Causes</strong>
          <ul class="diag-list">${d.causes.map((c) => `<li>${escapeHtml(c)}</li>`).join("")}</ul>
        </div>
        <div>
          <strong style="font-size:0.8rem;">Recommended Fixes</strong>
          <ul class="diag-list">${d.actions.map((a) => `<li>${escapeHtml(a)}</li>`).join("")}</ul>
        </div>
        <div class="diag-tip">${escapeHtml(d.tip)}</div>
      </div>
    `;
  }

  function openMetricDetail(metricKey) {
    if (!state) return;
    activeMetricDetailKey = metricKey;
    const modal = document.getElementById("metricDetailModal");
    const content = document.getElementById("metricDetailContent");
    if (!modal || !content) return;

    const s = state.sensors;
    const hist = state.history || [];
    const needsWater = state.plants.filter((p) => p.status === "Needs Water" || p.moisture < p.minMoisture);
    const noWater = state.plants.filter((p) => p.status !== "Needs Water" && p.moisture >= p.minMoisture);

    const calcStats = (arr, decimals = 0) => {
      if (!arr.length) return { min: 0, avg: 0, max: 0 };
      const min = Math.min(...arr);
      const max = Math.max(...arr);
      const avg = arr.reduce((a, b) => a + b, 0) / arr.length;
      return {
        min: Number(min.toFixed(decimals)),
        avg: Number(avg.toFixed(decimals)),
        max: Number(max.toFixed(decimals))
      };
    };

    const configs = {
      moisture: {
        cls: "moisture",
        eyebrow: "Capacitive Soil Sensor · GPIO 34",
        title: "Soil Moisture Details",
        subtitle: "Live volumetric water content in your root zone",
        value: s.moisture,
        unit: "%",
        status: s.moisture < 35 ? "Low — Needs Water" : s.moisture > 82 ? "Wet — Hold Water" : "Optimal",
        scaleMin: 0, scaleMax: 100, optMin: 40, optMax: 75,
        color: "#0284c7",
        values: hist.map((d) => d.moisture),
        stats: calcStats(hist.map((d) => d.moisture), 0),
        meaning: s.moisture < 35
          ? "Soil is drying below the safe zone. Roots may experience stress if not irrigated soon."
          : s.moisture > 82
            ? "Soil is heavily saturated. Pause watering to avoid root rot and improve aeration."
            : "Moisture level is well balanced for steady nutrient uptake and healthy root growth.",
        tip: s.moisture < 35
          ? "Trigger Water Now or lower the auto-water threshold slightly for dry-tolerant plants."
          : s.moisture > 82
            ? "Check pot drainage holes and wait until moisture drops below 65% before watering."
            : `Auto-water pump is armed at ${state.pump.threshold}%. No manual action required.`,
        hwKey: "soil",
        showWaterBtn: true
      },
      temperature: {
        cls: "temperature",
        eyebrow: "DHT22 Digital Sensor · GPIO 4",
        title: "Temperature Details",
        subtitle: "Ambient greenhouse air temperature",
        value: s.temperature.toFixed(1),
        unit: "°C",
        status: s.temperature > 31 ? "Hot — Heat Stress" : s.temperature < 16 ? "Cool" : "Ideal Range",
        scaleMin: 10, scaleMax: 42, optMin: 18, optMax: 29,
        color: "#ea580c",
        values: hist.map((d) => d.temperature),
        stats: calcStats(hist.map((d) => d.temperature), 1),
        meaning: s.temperature > 31
          ? "High temperatures increase evaporation and transpiration, drying soil much faster."
          : s.temperature < 16
            ? "Cooler air slows growth and reduces how quickly soil dries out."
            : "Ambient temperature is comfortable for most tropical foliage and indoor herbs.",
        tip: s.temperature > 31
          ? "Move delicate plants out of harsh afternoon sun and monitor soil moisture more closely."
          : s.temperature < 16
            ? "Keep plants away from cold drafts and reduce watering frequency slightly."
            : "Maintain gentle airflow and steady room temperatures.",
        hwKey: "dht",
        showWaterBtn: false
      },
      humidity: {
        cls: "humidity",
        eyebrow: "DHT22 Digital Sensor · GPIO 4",
        title: "Air Humidity Details",
        subtitle: "Relative humidity surrounding plant foliage",
        value: s.humidity,
        unit: "%",
        status: s.humidity < 38 ? "Dry Air" : s.humidity > 78 ? "Very Humid" : "Balanced",
        scaleMin: 0, scaleMax: 100, optMin: 45, optMax: 70,
        color: "#4f46e5",
        values: hist.map((d) => d.humidity),
        stats: calcStats(hist.map((d) => d.humidity), 0),
        meaning: s.humidity < 38
          ? "Low air humidity can cause crispy leaf tips on ferns, calatheas, and peace lilies."
          : s.humidity > 78
            ? "High humidity slows leaf transpiration; ensure airflow to prevent fungal spots."
            : "Air humidity is ideal for healthy stomata function and lush foliage.",
        tip: s.humidity < 38
          ? "Group humidity-loving plants together or mist leaves gently in the morning."
          : "Keep light ventilation moving across leaves for balanced moisture exchange.",
        hwKey: "dht",
        showWaterBtn: false
      },
      light: {
        cls: "light",
        eyebrow: "LDR Light Sensor · GPIO 35",
        title: "Sunlight Intensity Details",
        subtitle: "Ambient brightness measured in lux",
        value: s.light,
        unit: " lux",
        status: s.light > 1200 ? "Intense Light" : s.light > 350 ? "Bright Indirect" : "Low Light",
        scaleMin: 0, scaleMax: 2000, optMin: 400, optMax: 1200,
        color: "#ca8a04",
        values: hist.map((d) => d.light),
        stats: calcStats(hist.map((d) => d.light), 0),
        meaning: s.light > 1200
          ? "Strong direct light boosts sun-lovers like rosemary and aloe, but can scorch shade plants."
          : s.light < 250
            ? "Low light slows photosynthesis and water uptake; only shade-tolerant plants thrive."
            : "Bright, indirect light is the sweet spot for most indoor houseplants.",
        tip: s.light > 1200
          ? "Filter harsh midday sun with a sheer curtain for tropical foliage."
          : s.light < 250
            ? "Consider shifting plants closer to an east/south window or using a grow light."
            : "Rotate pots a quarter-turn weekly for even growth toward the light.",
        hwKey: "ldr",
        showWaterBtn: false
      },
      ph: {
        cls: "ph",
        eyebrow: "Soil Chemistry",
        title: "Soil pH Details",
        subtitle: "Acidity / alkalinity balance for nutrient uptake",
        value: s.ph.toFixed(1),
        unit: " pH",
        status: s.ph < 5.8 ? "Acidic" : s.ph > 7.2 ? "Alkaline" : "Balanced",
        scaleMin: 4, scaleMax: 9, optMin: 6.0, optMax: 7.0,
        color: "#0f766e",
        values: hist.map((_, i) => Number((s.ph + Math.sin(i * 0.4) * 0.15).toFixed(2))),
        stats: { min: Number((s.ph - 0.2).toFixed(1)), avg: Number(s.ph.toFixed(1)), max: Number((s.ph + 0.2).toFixed(1)) },
        meaning: "Most indoor plants absorb nitrogen, phosphorus, and potassium best when soil pH sits between 6.0 and 7.0.",
        tip: s.ph < 5.8
          ? "Slightly acidic soil can be balanced with garden lime or fresh potting mix."
          : s.ph > 7.2
            ? "Slightly alkaline soil benefits from organic compost or rainwater irrigation."
            : "Soil pH is right inside the sweet spot for healthy nutrient absorption.",
        hwKey: "esp32",
        showWaterBtn: false
      },
      water: {
        cls: "water",
        eyebrow: "Smart Irrigation Telemetry",
        title: "Water Usage & Savings",
        subtitle: "Total water dispensed by automated drip irrigation",
        value: state.pump.totalWaterLiters.toFixed(1),
        unit: " L",
        status: state.pump.mode === "auto" ? "Auto Mode ON" : "Manual Mode",
        scaleMin: 0, scaleMax: 30, optMin: 5, optMax: 20,
        color: "#059669",
        values: hist.map((d, i) => Number((state.pump.totalWaterLiters * (0.6 + (i / Math.max(1, hist.length)) * 0.4) + (d.moisture > 60 ? 0.2 : 0)).toFixed(1))),
        stats: { min: Number((state.pump.totalWaterLiters * 0.6).toFixed(1)), avg: Number((state.pump.totalWaterLiters * 0.82).toFixed(1)), max: Number(state.pump.totalWaterLiters.toFixed(1)) },
        meaning: `Last watered ${formatRelativeTime(state.pump.lastWatered)}. Auto-water threshold is currently set to ${state.pump.threshold}%.`,
        tip: "Targeted drip watering saves up to 35% more water than manual overhead pouring.",
        hwKey: "relay",
        showWaterBtn: true
      },
      zones: {
        cls: "zones",
        eyebrow: "Greenhouse Layout",
        title: "Active Zones Overview",
        subtitle: "Grouping plants by zone and watering status",
        value: new Set(state.plants.map((p) => p.zone)).size || 4,
        unit: " zones",
        status: `${needsWater.length} need water`,
        scaleMin: 0, scaleMax: 6, optMin: 1, optMax: 4,
        color: "#16a34a",
        values: ["Zone A", "Zone B", "Zone C", "Zone D"].map((z) => state.plants.filter((p) => p.zone === z).length),
        stats: { min: needsWater.length, avg: state.plants.length, max: noWater.length },
        statLabels: ["Needs Water", "Total Plants", "Don't Need Water"],
        meaning: "Each zone groups plants with similar sunlight and watering requirements so irrigation stays efficient.",
        tip: "Move thirsty tropicals together and keep succulents in a drier zone to prevent overwatering.",
        hwKey: "esp32",
        showWaterBtn: false
      }
    };

    const cfg = configs[metricKey] || configs.moisture;
    const pct = Math.max(0, Math.min(100, ((Number(cfg.value) - cfg.scaleMin) / (cfg.scaleMax - cfg.scaleMin)) * 100));
    const optLeft = Math.max(0, ((cfg.optMin - cfg.scaleMin) / (cfg.scaleMax - cfg.scaleMin)) * 100);
    const optWidth = Math.max(6, Math.min(100 - optLeft, ((cfg.optMax - cfg.optMin) / (cfg.scaleMax - cfg.scaleMin)) * 100));
    const labels = cfg.statLabels || ["24h Min", "24h Average", "24h Max"];

    content.innerHTML = `
      <div class="md-hero ${cfg.cls}">
        <div>
          <span class="md-eyebrow">${escapeHtml(cfg.eyebrow)}</span>
          <h3 class="md-title">${escapeHtml(cfg.title)}</h3>
          <p class="md-subtitle">${escapeHtml(cfg.subtitle)}</p>
        </div>
        <div class="md-reading-box">
          <div><span class="md-big-value">${escapeHtml(String(cfg.value))}</span><span class="md-big-unit">${escapeHtml(cfg.unit)}</span></div>
          <span class="status-chip healthy" style="margin-top:8px;background:rgba(255,255,255,0.22);color:#fff;border-color:rgba(255,255,255,0.3);">${escapeHtml(cfg.status)}</span>
        </div>
        <button class="icon-btn md-close" data-close-modal="metricDetailModal" aria-label="Close">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18M6 6l12 12"/></svg>
        </button>
      </div>
      <div class="md-body">
        <div class="md-stats-row">
          <div class="md-stat-tile"><span>${escapeHtml(labels[0])}</span><strong>${cfg.stats.min}${metricKey === "zones" ? "" : escapeHtml(cfg.unit)}</strong></div>
          <div class="md-stat-tile"><span>${escapeHtml(labels[1])}</span><strong>${cfg.stats.avg}${metricKey === "zones" ? "" : escapeHtml(cfg.unit)}</strong></div>
          <div class="md-stat-tile"><span>${escapeHtml(labels[2])}</span><strong>${cfg.stats.max}${metricKey === "zones" ? "" : escapeHtml(cfg.unit)}</strong></div>
        </div>

        <div class="md-range-card">
          <div class="md-range-head">
            <span>Optimal Range</span>
            <span>${cfg.optMin} – ${cfg.optMax}${escapeHtml(cfg.unit)}</span>
          </div>
          <div class="md-range-track">
            <div class="md-range-optimal" style="left:${optLeft}%;width:${optWidth}%;"></div>
            <div class="md-range-marker" style="left:${pct}%;border-color:${cfg.color};"></div>
          </div>
        </div>

        <div class="md-chart-wrap">
          <canvas id="metricDetailCanvas" aria-label="${escapeHtml(cfg.title)} trend chart"></canvas>
        </div>

        <div class="md-advice-grid">
          <div class="md-info-card">
            <h4>What This Reading Means</h4>
            <p>${escapeHtml(cfg.meaning)}</p>
          </div>
          <div class="md-info-card">
            <h4>Recommended Action</h4>
            <p>${escapeHtml(cfg.tip)}</p>
          </div>
        </div>

        <div class="md-plants-split">
          <div class="sub-block needs-water">
            <div class="sub-block-head"><span>💧 Needs Water</span><span>${needsWater.length}</span></div>
            <div class="md-plant-chip-list">
              ${needsWater.length
                ? needsWater.slice(0, 6).map((p) => `<button type="button" class="md-plant-chip" data-md-inspect="${p.id}">${escapeHtml(p.name)} · ${p.moisture}%</button>`).join("")
                : `<span style="font-size:0.78rem;color:var(--text-muted);">None right now 🎉</span>`}
            </div>
          </div>
          <div class="sub-block no-water">
            <div class="sub-block-head"><span>✅ Don't Need Water</span><span>${noWater.length}</span></div>
            <div class="md-plant-chip-list">
              ${noWater.length
                ? noWater.slice(0, 6).map((p) => `<button type="button" class="md-plant-chip" data-md-inspect="${p.id}">${escapeHtml(p.name)} · ${p.moisture}%</button>`).join("")
                : `<span style="font-size:0.78rem;color:var(--text-muted);">All plants need water</span>`}
            </div>
          </div>
        </div>

        <div class="md-actions">
          ${cfg.showWaterBtn ? `<button type="button" class="primary-btn" id="mdWaterNowBtn">Water Now</button>` : ""}
          <button type="button" class="secondary-btn" id="mdHardwareBtn">Inspect Sensor Hardware</button>
          <button type="button" class="secondary-btn" data-close-modal="metricDetailModal">Close</button>
        </div>
      </div>
    `;

    openModal("metricDetailModal");

    requestAnimationFrame(() => {
      const cv = document.getElementById("metricDetailCanvas");
      if (cv && cfg.values.length) {
        const dpr = window.devicePixelRatio || 1;
        const rect = cv.getBoundingClientRect();
        cv.width = Math.max(240, rect.width * dpr);
        cv.height = Math.max(120, rect.height * dpr);
        const ctx = cv.getContext("2d");
        ctx.scale(dpr, dpr);
        const w = rect.width || 600;
        const h = rect.height || 136;
        const pad = 16;
        const minV = Math.min(...cfg.values);
        const maxV = Math.max(...cfg.values);
        const span = Math.max(1, maxV - minV);
        const pts = cfg.values.map((v, idx) => ({
          x: pad + (idx / Math.max(1, cfg.values.length - 1)) * (w - pad * 2),
          y: h - pad - ((v - minV) / span) * (h - pad * 2)
        }));
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, `${cfg.color}44`);
        grad.addColorStop(1, `${cfg.color}05`);
        ctx.beginPath();
        ctx.moveTo(pts[0].x, h - pad);
        pts.forEach((pt) => ctx.lineTo(pt.x, pt.y));
        ctx.lineTo(pts[pts.length - 1].x, h - pad);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.beginPath();
        pts.forEach((pt, idx) => idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y));
        ctx.strokeStyle = cfg.color;
        ctx.lineWidth = 2.6;
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        ctx.stroke();

        pts.forEach((pt, idx) => {
          if (idx === pts.length - 1 || idx === 0 || idx === Math.floor(pts.length / 2)) {
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
            ctx.fillStyle = "#fff";
            ctx.fill();
            ctx.lineWidth = 2.4;
            ctx.strokeStyle = cfg.color;
            ctx.stroke();
          }
        });
      }
    });

    const waterBtn = document.getElementById("mdWaterNowBtn");
    if (waterBtn) {
      waterBtn.addEventListener("click", () => {
        closeModal("metricDetailModal");
        triggerWatering();
      });
    }
    const hwBtn = document.getElementById("mdHardwareBtn");
    if (hwBtn) {
      hwBtn.addEventListener("click", () => {
        closeModal("metricDetailModal");
        switchView("hardware");
        setTimeout(() => { if (typeof renderHwInspector === "function") renderHwInspector(cfg.hwKey); }, 120);
      });
    }
    content.querySelectorAll("[data-md-inspect]").forEach((btn) => {
      btn.addEventListener("click", () => {
        closeModal("metricDetailModal");
        openPlantDetail(btn.dataset.mdInspect);
      });
    });
  }

  function detectPlantSoilSensor(plantId) {
    if (!state) return;
    const plant = state.plants.find((p) => p.id === plantId);
    if (!plant) return;
    const strip = document.getElementById(`sensorStrip-${plantId}`);
    if (strip) strip.classList.add("scanning");

    setTimeout(async () => {
      if (isLiveHardwareActive() && apiOnline) {
        try {
          const res = await fetch(`${API_BASE}/api/telemetry`, { cache: "no-store" });
          if (res.ok) {
            const data = await res.json();
            if (data.sensors) state.sensors = data.sensors;
            if (Array.isArray(data.plants)) {
              const live = data.plants.find((x) => x.id === plantId);
              if (live) {
                plant.moisture = live.moisture;
                plant.rawAdc = live.rawAdc;
                plant.status = live.status;
                plant.health = live.health;
              }
            }
          }
        } catch (_) {}
        const adc = typeof plant.rawAdc === "number"
          ? plant.rawAdc
          : (typeof state.sensors.rawAdc === "number" ? state.sensors.rawAdc : Math.round(sensorCalib.dryAdc - (plant.moisture / 100) * (sensorCalib.dryAdc - sensorCalib.wetAdc)));
        addLog("sensor", `Live sensor read: ${plant.name}`, `Detected ${plant.moisture}% (ADC ${adc}) → ${plant.status}.`);
        renderAll();
        showToast(`${plant.name} live sensor: ${plant.moisture}% (ADC ${adc}) · ${plant.status}`);
        return;
      }

      const jitter = Math.round((Math.random() - 0.5) * 6);
      plant.moisture = Math.max(8, Math.min(94, plant.moisture + jitter));
      plant.status = computeStatus(plant.moisture, plant.minMoisture);
      plant.health = computeHealth(plant);
      const adc = Math.round(sensorCalib.dryAdc - (plant.moisture / 100) * (sensorCalib.dryAdc - sensorCalib.wetAdc));
      addLog("sensor", `Soil probe scanned: ${plant.name}`, `Detected ${plant.moisture}% (ADC ${adc}) → ${plant.status}.`);
      saveLocal();
      renderAll();
      showToast(`${plant.name} sensor: ${plant.moisture}% (ADC ${adc}) · ${plant.status}`);
    }, 550);
  }

  function exportCsv() {
    const header = "Timestamp,Label,Moisture(%),Temperature(C),Humidity(%),Light(lux)\n";
    const rows = state.history.map((d) => `${d.timestamp},${d.label},${d.moisture},${d.temperature},${d.humidity},${d.light}`).join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "florapulse-sensor-history.csv";
    a.click();
    URL.revokeObjectURL(url);
    showToast("Exported sensor history as CSV.");
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (m) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[m]));
  }

  // Event Binding
  function bindEvents() {
    // Sidebar nav
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.view));
    });
    document.querySelectorAll("[data-goto]").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.goto));
    });

    // Desktop & Mobile 3-line menu toggle
    const menuToggleBtn = document.getElementById("menuToggle");
    const appShellEl = document.getElementById("appShell");
    const sidebarEl = document.getElementById("sidebar");
    const backdropEl = document.getElementById("sidebarBackdrop");
    const topbarEl = document.getElementById("topbar");

    if (menuToggleBtn) {
      menuToggleBtn.addEventListener("click", () => {
        const isMobile = window.innerWidth <= 860;
        if (isMobile) {
          const willOpen = !sidebarEl.classList.contains("open");
          sidebarEl.classList.toggle("open", willOpen);
          backdropEl.classList.toggle("open", willOpen);
          menuToggleBtn.classList.toggle("is-active", willOpen);
          menuToggleBtn.setAttribute("aria-expanded", String(willOpen));
        } else {
          const collapsed = appShellEl.classList.toggle("sidebar-collapsed");
          menuToggleBtn.classList.toggle("is-active", collapsed);
          menuToggleBtn.setAttribute("aria-expanded", String(!collapsed));
          setTimeout(() => {
            drawTelemetryChart();
            drawComparisonChart();
          }, 300);
        }
      });
    }

    const sidebarCloseBtn = document.getElementById("sidebarClose");
    if (sidebarCloseBtn) {
      sidebarCloseBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (window.innerWidth <= 860) {
          sidebarEl.classList.remove("open");
          backdropEl.classList.remove("open");
        } else if (appShellEl) {
          appShellEl.classList.add("sidebar-collapsed");
          setTimeout(() => {
            drawTelemetryChart();
            drawComparisonChart();
          }, 300);
        }
        if (menuToggleBtn) {
          menuToggleBtn.classList.remove("is-active");
          menuToggleBtn.setAttribute("aria-expanded", "false");
        }
      });
    }
    backdropEl.addEventListener("click", () => {
      sidebarEl.classList.remove("open");
      backdropEl.classList.remove("open");
      if (menuToggleBtn) {
        menuToggleBtn.classList.remove("is-active");
        menuToggleBtn.setAttribute("aria-expanded", "false");
      }
    });

    // Scroll-aware topbar disable/hide on scroll down, show on scroll back up/top
    let lastScrollY = window.scrollY || 0;
    window.addEventListener("scroll", () => {
      if (!topbarEl) return;
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      if (y <= 45) {
        topbarEl.classList.remove("is-hidden");
      } else if (y > 90 && y > lastScrollY + 4) {
        topbarEl.classList.add("is-hidden");
      } else if (y < lastScrollY - 14) {
        topbarEl.classList.remove("is-hidden");
      }
      lastScrollY = Math.max(0, y);
    }, { passive: true });

    // Clickable KPI / Hero / Analytics metric detail handlers
    document.addEventListener("click", (e) => {
      const target = e.target.closest("[data-metric-detail]");
      if (target && !e.target.closest("button[data-water-plant]")) {
        openMetricDetail(target.dataset.metricDetail);
      }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        const target = e.target.closest("[data-metric-detail]");
        if (target) {
          e.preventDefault();
          openMetricDetail(target.dataset.metricDetail);
        }
      }
    });

    // Stream toggle (topbar + sim bar synced)
    document.getElementById("streamToggle").addEventListener("click", () => {
      streamLive = !streamLive;
      syncSimBarUI();
      showToast(streamLive ? "Live telemetry simulation resumed." : "Live telemetry simulation paused.");
    });

    // Real-time Simulation Bar controls
    const simPlayPauseBtn = document.getElementById("simPlayPauseBtn");
    if (simPlayPauseBtn) {
      simPlayPauseBtn.addEventListener("click", () => {
        streamLive = !streamLive;
        syncSimBarUI();
        showToast(streamLive ? "Simulation resumed." : "Simulation paused.");
      });
    }
    const simStepBtn = document.getElementById("simStepBtn");
    if (simStepBtn) {
      simStepBtn.addEventListener("click", () => {
        tickTelemetry(true);
        showToast(`Simulation stepped to tick #${simTickCount}.`);
      });
    }
    const simDroughtBtn = document.getElementById("simDroughtBtn");
    if (simDroughtBtn) {
      simDroughtBtn.addEventListener("click", () => {
        if (!state) return;
        state.sensors.moisture = Math.max(15, state.sensors.moisture - 18);
        state.plants.forEach((p, idx) => {
          if (idx % 2 === 0) {
            p.moisture = Math.max(14, p.moisture - 14);
            p.status = computeStatus(p.moisture, p.minMoisture);
            p.health = computeHealth(p);
          }
        });
        addLog("warning", "Simulated dry spell drop", `Soil moisture dropped to ${state.sensors.moisture}%.`);
        tickTelemetry(true);
        showToast("Moisture dropped! Watch auto-irrigation & Needs Water block react.");
      });
    }
    const simRainBtn = document.getElementById("simRainBtn");
    if (simRainBtn) {
      simRainBtn.addEventListener("click", () => {
        if (!state) return;
        state.sensors.moisture = Math.min(88, state.sensors.moisture + 18);
        state.sensors.humidity = Math.min(90, state.sensors.humidity + 10);
        state.plants.forEach((p) => {
          p.moisture = Math.min(90, p.moisture + 16);
          p.status = computeStatus(p.moisture, p.minMoisture);
          p.health = computeHealth(p);
        });
        addLog("water", "Simulated rainstorm boost", `Fresh rain raised soil moisture to ${state.sensors.moisture}%.`);
        tickTelemetry(true);
        showToast("Rain added! Hydrated plants moved to Don't Need Water.");
      });
    }
    document.querySelectorAll(".sim-speed-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ms = Number(btn.dataset.simSpeed) || 3500;
        restartSimLoop(ms);
        showToast(`Simulation speed set to ${btn.textContent}.`);
      });
    });

    // My Plants Add Plant button (only in My Plants section)
    const plantsAddBtn = document.getElementById("plantsAddPlantBtn");
    if (plantsAddBtn) {
      plantsAddBtn.addEventListener("click", () => openModal("addPlantModal"));
    }

    // Plant Stress / Disease Diagnosis Checker
    const openDiagBtn = document.getElementById("openDiagnoseBtn");
    if (openDiagBtn) {
      openDiagBtn.addEventListener("click", () => {
        renderDiagnosis("yellow");
        document.querySelectorAll(".symptom-chip").forEach((c) => c.classList.toggle("active", c.dataset.symptom === "yellow"));
        openModal("diagnoseModal");
      });
    }

    // Per-plant soil moisture sensor scan buttons (delegated)
    document.addEventListener("click", (e) => {
      const scanBtn = e.target.closest("[data-scan-plant]");
      if (scanBtn) {
        e.stopPropagation();
        scanBtn.textContent = "Scanning…";
        detectPlantSoilSensor(scanBtn.dataset.scanPlant);
      }
    });

    // Scan All Sensors button (My Plants toolbar)
    const scanAllBtn = document.getElementById("scanAllSensorsBtn");
    if (scanAllBtn) {
      scanAllBtn.addEventListener("click", () => {
        if (!state || !state.plants.length) return;
        scanAllBtn.disabled = true;
        scanAllBtn.textContent = "📡 Scanning…";
        document.querySelectorAll(".plant-sensor-strip").forEach((el) => el.classList.add("scanning"));
        setTimeout(() => {
          state.plants.forEach((p) => {
            const jitter = Math.round((Math.random() - 0.5) * 6);
            p.moisture = Math.max(8, Math.min(94, p.moisture + jitter));
            p.status = computeStatus(p.moisture, p.minMoisture);
            p.health = computeHealth(p);
          });
          const needCount = state.plants.filter((p) => p.status === "Needs Water").length;
          addLog("sensor", `Scanned all ${state.plants.length} soil probes`, `${needCount} need water · ${state.plants.length - needCount} hydrated.`);
          saveLocal();
          renderAll();
          scanAllBtn.disabled = false;
          scanAllBtn.textContent = "📡 Scan All Sensors";
          showToast(`All ${state.plants.length} soil sensors scanned: ${needCount} need water, ${state.plants.length - needCount} don't.`);
        }, 900);
      });
    }
    document.querySelectorAll(".symptom-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        document.querySelectorAll(".symptom-chip").forEach((c) => c.classList.remove("active"));
        chip.classList.add("active");
        renderDiagnosis(chip.dataset.symptom);
      });
    });

    // Refill Water Tank button
    const refillBtn = document.getElementById("refillTankBtn");
    if (refillBtn) {
      refillBtn.addEventListener("click", () => {
        if (!state) return;
        state.pump.tankLevel = 100;
        addLog("water", "Water reservoir refilled", "Tank level restored to 100% (5.0 L ready).");
        saveLocal();
        renderPumpPanel();
        renderActivityFeed();
        showToast("Water tank refilled to 100%!");
      });
    }

    // 24-Hour Day/Night Cycle toggle
    const dnBtn = document.getElementById("simDayNightBtn");
    if (dnBtn) {
      dnBtn.addEventListener("click", () => {
        dayNightEnabled = !dayNightEnabled;
        dnBtn.classList.toggle("active-cycle", dayNightEnabled);
        if (!dayNightEnabled) {
          dnBtn.textContent = "☀️ Day Cycle: OFF";
          showToast("24-hour day/night cycle paused.");
        } else {
          const hh = String(simHour).padStart(2, "0");
          dnBtn.textContent = `☀️ ${hh}:00 Cycle`;
          tickTelemetry(true);
          showToast("24-hour day/night cycle enabled!");
        }
      });
    }

    // Print / PDF Report button (Analytics)
    const printBtn = document.getElementById("printReportBtn");
    if (printBtn) {
      printBtn.addEventListener("click", () => {
        showToast("Opening printable PDF report preview…");
        setTimeout(() => window.print(), 200);
      });
    }

    // Voice Quick Command (Web Speech API)
    const voiceBtn = document.getElementById("simVoiceBtn");
    if (voiceBtn) {
      voiceBtn.addEventListener("click", () => {
        const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRec) {
          showToast("Voice commands require Chrome/Edge with microphone support.");
          return;
        }
        const rec = new SpeechRec();
        rec.lang = "en-US";
        rec.interimResults = false;
        rec.maxAlternatives = 1;
        voiceBtn.classList.add("listening");
        voiceBtn.textContent = "Listening…";
        rec.onresult = (event) => {
          const phrase = (event.results[0][0].transcript || "").toLowerCase();
          if (phrase.includes("water")) { triggerWatering(); showToast(`Voice: "${phrase}" → Watering!`); }
          else if (phrase.includes("rain")) { document.getElementById("simRainBtn")?.click(); }
          else if (phrase.includes("dry") || phrase.includes("drop")) { document.getElementById("simDroughtBtn")?.click(); }
          else if (phrase.includes("refill") || phrase.includes("tank")) { document.getElementById("refillTankBtn")?.click(); }
          else if (phrase.includes("moisture") || phrase.includes("soil")) { openMetricDetail("moisture"); }
          else if (phrase.includes("plant")) { switchView("plants"); }
          else if (phrase.includes("analytic") || phrase.includes("report")) { switchView("analytics"); }
          else if (phrase.includes("overview") || phrase.includes("home")) { switchView("overview"); }
          else { showToast(`Heard "${phrase}" — try: water, moisture, rain, plants, refill.`); }
        };
        rec.onerror = () => showToast("Voice capture cancelled or mic blocked.");
        rec.onend = () => {
          voiceBtn.classList.remove("listening");
          voiceBtn.textContent = "🎙 Voice";
        };
        rec.start();
      });
    }

    // Scenario switcher
    document.getElementById("scenarioSelect").addEventListener("change", (e) => {
      currentScenario = e.target.value;
      const labels = {
        normal: "Normal indoor conditions",
        dry: "Dry spell simulated — soil drying fast",
        heat: "Heat wave simulated — temperature rising",
        rain: "Fresh water simulated — moisture rising"
      };
      showToast(labels[currentScenario]);
      tickTelemetry();
    });

    // Water buttons
    document.getElementById("heroWaterBtn").addEventListener("click", () => triggerWatering());
    document.getElementById("pumpTriggerBtn").addEventListener("click", () => triggerWatering());

    // Pump modes
    document.querySelectorAll(".mode-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        state.pump.mode = btn.dataset.mode;
        renderPumpPanel();
        if (apiOnline) {
          fetch(`${API_BASE}/api/pump`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ mode: btn.dataset.mode })
          }).catch(() => {});
        } else {
          saveLocal();
        }
        showToast(`Irrigation set to ${btn.dataset.mode.toUpperCase()} mode.`);
      });
    });

    // Threshold slider
    const slider = document.getElementById("thresholdSlider");
    slider.addEventListener("input", () => {
      state.pump.threshold = Number(slider.value);
      document.getElementById("thresholdVal").textContent = `${state.pump.threshold}%`;
    });
    slider.addEventListener("change", () => {
      if (apiOnline) {
        fetch(`${API_BASE}/api/pump`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ threshold: state.pump.threshold })
        }).catch(() => {});
      } else {
        saveLocal();
      }
      showToast(`Auto-water threshold saved at ${state.pump.threshold}%.`);
    });

    // Chart metric tabs
    document.querySelectorAll("#chartMetricTabs .seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#chartMetricTabs .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        activeChartMetric = btn.dataset.metric;
        drawTelemetryChart();
      });
    });

    // Chart hover tooltip
    const canvas = document.getElementById("telemetryCanvas");
    const tooltip = document.getElementById("chartTooltip");
    canvas.addEventListener("mousemove", (e) => {
      if (!chartPointsCache.length) return;
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      let nearest = chartPointsCache[0];
      let minDist = Infinity;
      chartPointsCache.forEach((pt) => {
        const d = Math.abs(pt.x - mx);
        if (d < minDist) { minDist = d; nearest = pt; }
      });
      tooltip.style.left = `${nearest.x}px`;
      tooltip.style.top = `${nearest.y}px`;
      tooltip.style.opacity = "1";
      tooltip.textContent = `${nearest.label} · ${nearest.value}${nearest.unit}`;
    });
    canvas.addEventListener("mouseleave", () => { tooltip.style.opacity = "0"; });

    // Search & filter plants
    document.getElementById("plantSearchInput").addEventListener("input", (e) => {
      searchQuery = e.target.value;
      renderFullPlants();
    });
    document.querySelectorAll("#plantFilterPills .filter-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        document.querySelectorAll("#plantFilterPills .filter-pill").forEach((p) => p.classList.remove("active"));
        pill.classList.add("active");
        activeFilter = pill.dataset.filter;
        renderFullPlants();
      });
    });

    const waterAllThirstyBtn = document.getElementById("waterAllThirstyBtn");
    if (waterAllThirstyBtn) {
      waterAllThirstyBtn.addEventListener("click", async () => {
        const thirsty = state.plants.filter((p) => p.status === "Needs Water");
        if (!thirsty.length) return showToast("All plants are currently hydrated.");
        for (const plant of thirsty) {
          plant.moisture = Math.min(82, plant.moisture + 22);
          plant.lastWatered = "Just now";
          plant.status = computeStatus(plant.moisture, plant.minMoisture);
          plant.health = computeHealth(plant);
          if (apiOnline) {
            try {
              await fetch(`${API_BASE}/api/pump`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "water", plantId: plant.id })
              });
            } catch (_) {}
          }
        }
        state.pump.totalWaterLiters = Number((state.pump.totalWaterLiters + thirsty.length * 0.25).toFixed(2));
        state.pump.lastWatered = new Date().toISOString();
        addLog("water", `Watered ${thirsty.length} thirsty plants`, thirsty.map((p) => p.name).join(", "));
        if (!apiOnline) saveLocal();
        renderAll();
        showToast(`Watered ${thirsty.length} plants that needed water.`);
      });
    }

    // Modals open/close
    document.getElementById("topAddPlantBtn").addEventListener("click", () => openModal("addPlantModal"));
    document.getElementById("openRuleModalBtn").addEventListener("click", () => openModal("addRuleModal"));

    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      document.querySelectorAll(".modal-backdrop.open").forEach((m) => closeModal(m.id));
      if (sidebarEl && sidebarEl.classList.contains("open")) {
        sidebarEl.classList.remove("open");
        if (backdropEl) backdropEl.classList.remove("open");
        if (menuToggleBtn) {
          menuToggleBtn.classList.remove("is-active");
          menuToggleBtn.setAttribute("aria-expanded", "false");
        }
      }
    });

    document.addEventListener("click", async (e) => {
      const closeBtn = e.target.closest("[data-close-modal]");
      if (closeBtn) {
        e.preventDefault();
        e.stopPropagation();
        closeModal(closeBtn.dataset.closeModal);
        return;
      }

      if (e.target.classList.contains("modal-backdrop")) {
        closeModal(e.target.id);
        return;
      }

      const inspectEl = e.target.closest("[data-inspect]");
      if (inspectEl) openPlantDetail(inspectEl.dataset.inspect);

      const waterPlantBtn = e.target.closest("[data-water-plant]");
      if (waterPlantBtn) triggerWatering(waterPlantBtn.dataset.waterPlant);

      const waterDetailBtn = e.target.closest("[data-water-detail]");
      if (waterDetailBtn) {
        closeModal("plantDetailModal");
        triggerWatering(waterDetailBtn.dataset.waterDetail);
      }

      const deleteBtn = e.target.closest("[data-delete-plant]");
      if (deleteBtn) {
        const id = deleteBtn.dataset.deletePlant;
        if (apiOnline) {
          await fetch(`${API_BASE}/api/plants/${id}`, { method: "DELETE" }).catch(() => {});
        }
        state.plants = state.plants.filter((p) => p.id !== id);
        saveLocal();
        closeModal("plantDetailModal");
        renderAll();
        showToast("Plant removed from garden.");
      }
    });

    // Add Plant Form (supports direct uploaded photo, custom URL, or preset)
    let uploadedPlantPhotoData = "";
    const photoFileInput = document.getElementById("plantPhotoFileInput");
    const photoDropzone = document.getElementById("plantPhotoDropzone");
    const photoEmpty = document.getElementById("plantPhotoEmpty");
    const photoPreviewWrap = document.getElementById("plantPhotoPreviewWrap");
    const photoPreviewImg = document.getElementById("plantPhotoPreviewImg");
    const photoFileName = document.getElementById("plantPhotoFileName");
    const photoFileSize = document.getElementById("plantPhotoFileSize");
    const photoUrlInput = document.getElementById("plantPhotoUrlInput");

    function resetUploadedPhoto() {
      uploadedPlantPhotoData = "";
      if (photoFileInput) photoFileInput.value = "";
      if (photoPreviewImg) photoPreviewImg.src = "";
      if (photoEmpty) photoEmpty.classList.remove("hidden");
      if (photoPreviewWrap) photoPreviewWrap.classList.add("hidden");
    }

    function compressImageFile(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Could not read image file."));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => resolve(String(reader.result));
          img.onload = () => {
            const maxDim = 900;
            let { width, height } = img;
            if (width > maxDim || height > maxDim) {
              const scale = Math.min(maxDim / width, maxDim / height);
              width = Math.round(width * scale);
              height = Math.round(height * scale);
            }
            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0, width, height);
            resolve(canvas.toDataURL("image/jpeg", 0.82));
          };
          img.src = String(reader.result);
        };
        reader.readAsDataURL(file);
      });
    }

    async function handleSelectedPhotoFile(file) {
      if (!file) return;
      if (!file.type || !file.type.startsWith("image/")) {
        return showToast("Please select a valid image file (JPG, PNG, or WebP).");
      }
      if (file.size > 10 * 1024 * 1024) {
        return showToast("Image is too large. Please choose a photo under 10 MB.");
      }
      try {
        const dataUrl = await compressImageFile(file);
        uploadedPlantPhotoData = dataUrl;
        if (photoPreviewImg) photoPreviewImg.src = dataUrl;
        if (photoFileName) photoFileName.textContent = file.name;
        const approxKb = Math.round((dataUrl.length * 0.75) / 1024);
        if (photoFileSize) photoFileSize.textContent = `Ready · ${approxKb} KB optimized`;
        if (photoEmpty) photoEmpty.classList.add("hidden");
        if (photoPreviewWrap) photoPreviewWrap.classList.remove("hidden");
        if (photoUrlInput) photoUrlInput.value = "";
        showToast("Plant photo loaded! Click Save Plant to add it.");
      } catch (_) {
        showToast("Could not process image file.");
      }
    }

    if (photoDropzone && photoFileInput) {
      photoDropzone.addEventListener("click", (ev) => {
        if (ev.target.closest("button")) return;
        photoFileInput.click();
      });
      photoDropzone.addEventListener("dragover", (ev) => {
        ev.preventDefault();
        photoDropzone.classList.add("dragover");
      });
      photoDropzone.addEventListener("dragleave", () => {
        photoDropzone.classList.remove("dragover");
      });
      photoDropzone.addEventListener("drop", (ev) => {
        ev.preventDefault();
        photoDropzone.classList.remove("dragover");
        const dropped = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
        if (dropped) handleSelectedPhotoFile(dropped);
      });
      photoFileInput.addEventListener("change", () => {
        const picked = photoFileInput.files && photoFileInput.files[0];
        if (picked) handleSelectedPhotoFile(picked);
      });
    }

    const changePhotoBtn = document.getElementById("changePlantPhotoBtn");
    if (changePhotoBtn && photoFileInput) {
      changePhotoBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        photoFileInput.click();
      });
    }
    const removePhotoBtn = document.getElementById("removePlantPhotoBtn");
    if (removePhotoBtn) {
      removePhotoBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        resetUploadedPhoto();
      });
    }

    document.getElementById("addPlantForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const iconKey = fd.get("icon") || "monstera";
      const customPhotoUrl = String(fd.get("photo") || "").trim();
      const baseProfile = PLANT_PROFILES[iconKey] || PLANT_PROFILES.monstera;
      const chosenPhoto = uploadedPlantPhotoData || customPhotoUrl || baseProfile.photo;
      const payload = {
        name: fd.get("name"),
        species: fd.get("species") || "Indoor Plant",
        location: fd.get("location") || "Home Garden",
        zone: fd.get("zone") || "Zone A",
        moisture: Number(fd.get("moisture")) || 55,
        minMoisture: Number(fd.get("minMoisture")) || 35,
        wateringDays: Number(fd.get("wateringDays")) || 4,
        icon: iconKey,
        photo: chosenPhoto
      };

      let savedToBackend = false;
      if (apiOnline) {
        try {
          const res = await fetch(`${API_BASE}/api/plants`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
          });
          const data = await res.json();
          if (data.ok) {
            state.plants.unshift(data.plant);
            savedToBackend = true;
          }
        } catch (_) {}
      }
      if (!savedToBackend) {
        const plant = {
          id: `plant-${Date.now()}`,
          ...baseProfile,
          ...payload,
          temperature: state.sensors.temperature,
          humidity: state.sensors.humidity,
          light: state.sensors.light,
          maxMoisture: Math.min(95, payload.minMoisture + 35),
          idealTemp: "18–28°C",
          lastWatered: "Just added",
          status: computeStatus(payload.moisture, payload.minMoisture)
        };
        plant.health = computeHealth(plant);
        state.plants.unshift(plant);
        addLog("system", `Added ${plant.name}`, `${plant.location} · Min moisture ${plant.minMoisture}%.`);
        saveLocal();
      }

      e.target.reset();
      resetUploadedPhoto();
      closeModal("addPlantModal");
      renderAll();
      showToast(`Added ${payload.name} to your garden!`);
    });

    // Add Rule Form
    document.getElementById("addRuleForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {
        name: fd.get("name"),
        condition: fd.get("condition"),
        action: fd.get("action"),
        category: fd.get("category")
      };

      if (apiOnline) {
        try {
          const res = await fetch(`${API_BASE}/api/rules`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
          });
          const data = await res.json();
          if (data.ok) state.rules.unshift(data.rule);
        } catch (_) {}
      } else {
        state.rules.unshift({ id: `rule-${Date.now()}`, ...payload, enabled: true });
        addLog("system", `Rule created: ${payload.name}`, `${payload.condition} → ${payload.action}`);
        saveLocal();
      }

      e.target.reset();
      closeModal("addRuleModal");
      renderRules();
      renderActivityFeed();
      showToast("Automation rule created.");
    });

    // Rule Toggle
    document.addEventListener("change", (e) => {
      const toggle = e.target.closest("[data-rule-toggle]");
      if (!toggle) return;
      const id = toggle.dataset.ruleToggle;
      const rule = state.rules.find((r) => r.id === id);
      if (!rule) return;
      rule.enabled = toggle.checked;
      if (apiOnline) {
        fetch(`${API_BASE}/api/rules/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ enabled: rule.enabled })
        }).catch(() => {});
      } else {
        saveLocal();
      }
      showToast(`${rule.name} ${rule.enabled ? "enabled" : "paused"}.`);
    });

    // Export CSV & Backup/Restore JSON
    document.getElementById("exportCsvBtn").addEventListener("click", exportCsv);
    document.getElementById("backupJsonBtn").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `florapulse-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("Full garden backup saved as JSON.");
    });
    document.getElementById("restoreJsonInput").addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          if (!parsed.sensors || !Array.isArray(parsed.plants)) throw new Error("Invalid backup file");
          state = parsed;
          saveLocal();
          renderAll();
          showToast("Backup restored successfully!");
        } catch (_) {
          showToast("Could not restore: invalid FloraPulse JSON backup.");
        }
      };
      reader.readAsText(file);
      e.target.value = "";
    });
    ["calcType", "calcPot", "calcTemp"].forEach((id) => {
      document.getElementById(id).addEventListener("input", updateWaterCalculator);
      document.getElementById(id).addEventListener("change", updateWaterCalculator);
    });
    document.getElementById("resetDemoBtn").addEventListener("click", async () => {
      if (apiOnline) {
        const res = await fetch(`${API_BASE}/api/reset`, { method: "POST" });
        const data = await res.json();
        if (data.ok) state = data.state;
      } else {
        state = createFallbackState();
        saveLocal();
      }
      renderAll();
      showToast("Demo data restored.");
    });

    // Copy ESP32 sketch
    document.getElementById("copyCodeBtn").addEventListener("click", async () => {
      const code = document.getElementById("esp32CodeBlock").textContent;
      try {
        await navigator.clipboard.writeText(code);
        showToast("ESP32 Arduino sketch copied to clipboard!");
      } catch (_) {
        showToast("Select and copy the code from the editor panel.");
      }
    });

    // Browser Notifications toggle
    document.getElementById("notifyToggle").addEventListener("click", async (e) => {
      const btn = e.currentTarget;
      if (!("Notification" in window)) {
        return showToast("Browser notifications are not supported on this device.");
      }
      if (Notification.permission === "granted") {
        notificationsEnabled = !notificationsEnabled;
        btn.classList.toggle("active", notificationsEnabled);
        showToast(notificationsEnabled ? "Real-time browser alerts enabled." : "Browser alerts muted.");
      } else {
        const perm = await Notification.requestPermission();
        if (perm === "granted") {
          notificationsEnabled = true;
          btn.classList.add("active");
          sendBrowserNotification("FloraPulse Alerts Active", "You will receive live alerts when plants need water.");
          showToast("Real-time browser alerts enabled!");
        } else {
          showToast("Notification permission denied in browser settings.");
        }
      }
    });

    // Live local weather search, Karnataka district list & GPS
    populateDistrictSelect();
    const districtSel = document.getElementById("weatherDistrictSelect");
    if (districtSel) {
      districtSel.addEventListener("change", () => {
        const name = districtSel.value;
        if (!name) return;
        const dist = KARNATAKA_DISTRICTS.find((d) => d.name === name);
        if (dist) {
          document.getElementById("weatherCityInput").value = dist.name;
          fetchWeatherByCoords(dist.lat, dist.lon, `${dist.name}, Karnataka`);
        }
      });
    }
    document.getElementById("weatherForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const city = document.getElementById("weatherCityInput").value.trim();
      if (!city) return;
      const dist = KARNATAKA_DISTRICTS.find((d) => d.name.toLowerCase() === city.toLowerCase());
      if (dist) {
        if (districtSel) districtSel.value = dist.name;
        fetchWeatherByCoords(dist.lat, dist.lon, `${dist.name}, Karnataka`);
      } else {
        fetchWeatherByCity(city);
      }
    });
    document.getElementById("weatherGpsBtn").addEventListener("click", () => {
      if (!navigator.geolocation) {
        return showToast("Geolocation is not supported by this browser.");
      }
      showToast("Getting your location…");
      navigator.geolocation.getCurrentPosition(
        (pos) => fetchWeatherByCoords(pos.coords.latitude, pos.coords.longitude, "Your Location"),
        () => showToast("Location permission denied. Enter a city name instead.")
      );
    });

    // Real manual sensor reading ingest form
    document.getElementById("manualIngestForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const rawAdcStr = String(fd.get("rawAdc") || "").trim();
      const moistureStr = String(fd.get("moisture") || "").trim();
      const targetPlantId = (document.getElementById("sensorTargetPlant") || {}).value || "";
      const reading = {
        temperature: Number(fd.get("temperature")),
        humidity: Number(fd.get("humidity")),
        light: Number(fd.get("light")),
        ph: Number(fd.get("ph")) || 6.4,
        source: rawAdcStr !== "" ? "manual-adc" : "manual"
      };
      if (rawAdcStr !== "") {
        reading.rawAdc = Number(rawAdcStr);
        const derived = adcToMoistureLocal(reading.rawAdc);
        if (derived !== null && moistureStr === "") reading.moisture = derived;
      }
      if (moistureStr !== "" && rawAdcStr === "") {
        reading.moisture = Number(moistureStr);
      }
      if (typeof reading.moisture !== "number" && typeof reading.rawAdc === "number") {
        reading.moisture = adcToMoistureLocal(reading.rawAdc);
      }
      if (targetPlantId) reading.plantId = targetPlantId;

      if (apiOnline) {
        try {
          const res = await fetch(`${API_BASE}/api/ingest`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(reading)
          });
          const data = await res.json();
          if (data.ok) {
            state.sensors = data.sensors;
            if (data.pump) state.pump = data.pump;
            if (data.plant) {
              const idx = state.plants.findIndex((p) => p.id === data.plant.id);
              if (idx !== -1) state.plants[idx] = data.plant;
            }
            lastHardwarePacketAt = Date.now();
          }
        } catch (_) {}
      } else {
        Object.assign(state.sensors, reading, { updatedAt: new Date().toISOString() });
        addLog("sensor", "Manual reading recorded", `Moisture ${state.sensors.moisture}% · Temp ${reading.temperature}°C · Light ${reading.light} lux`);
        saveLocal();
      }

      state.history.push({
        timestamp: state.sensors.updatedAt,
        label: new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false }),
        moisture: state.sensors.moisture,
        temperature: state.sensors.temperature,
        humidity: state.sensors.humidity,
        light: state.sensors.light
      });
      if (state.history.length > 36) state.history.shift();
      evaluateRules();
      renderAll();
      syncSensorConfigUI();
      showToast(`Sensor reading recorded: ${state.sensors.moisture}%${typeof state.sensors.rawAdc === "number" ? ` (ADC ${state.sensors.rawAdc})` : ""}`);
    });

    // Resize redraw
    window.addEventListener("resize", () => {
      drawTelemetryChart();
      drawComparisonChart();
    });
  }

  // Authentication (Login, Sign Up & Logout)
  function getUsers() {
    const defaultAdmin = {
      name: "Garden Admin",
      email: "admin@florapulse.io",
      password: "plant123"
    };
    try {
      const saved = JSON.parse(localStorage.getItem(USERS_KEY) || "[]");
      if (!Array.isArray(saved) || !saved.some((u) => u.email === defaultAdmin.email)) {
        return [defaultAdmin, ...(Array.isArray(saved) ? saved : [])];
      }
      return saved;
    } catch (_) {
      return [defaultAdmin];
    }
  }

  function saveUsers(users) {
    try {
      localStorage.setItem(USERS_KEY, JSON.stringify(users));
    } catch (_) {}
  }

  function getActiveSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function setSession(user, remember = true) {
    currentUser = user;
    try {
      localStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(SESSION_KEY);
      (remember ? localStorage : sessionStorage).setItem(SESSION_KEY, JSON.stringify(user));
    } catch (_) {}
  }

  function clearSession() {
    lastLoggedOutEmail = currentUser?.email || "admin@florapulse.io";
    currentUser = null;
    try {
      localStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(SESSION_KEY);
    } catch (_) {}
  }

  function getInitials(name) {
    return (name || "FP")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || "")
      .join("") || "FP";
  }

  function updateUserUI() {
    if (!currentUser) return;
    document.getElementById("sidebarUserName").textContent = currentUser.name;
    document.getElementById("sidebarUserEmail").textContent = currentUser.email;
    document.getElementById("userAvatarInitials").textContent = getInitials(currentUser.name);
  }

  function showAuthScreen(mode = "signin") {
    document.getElementById("authScreen").classList.remove("hidden");
    document.getElementById("logoutScreen").classList.add("hidden");
    document.getElementById("appShell").classList.add("hidden");
    switchAuthTab(mode);
  }

  function showDashboardScreen() {
    document.getElementById("authScreen").classList.add("hidden");
    document.getElementById("logoutScreen").classList.add("hidden");
    document.getElementById("appShell").classList.remove("hidden");
    updateUserUI();
    requestAnimationFrame(() => {
      drawTelemetryChart();
      drawComparisonChart();
    });
  }

  function showLogoutScreen() {
    clearSession();
    document.getElementById("appShell").classList.add("hidden");
    document.getElementById("authScreen").classList.add("hidden");
    document.getElementById("logoutScreen").classList.remove("hidden");
    document.getElementById("logoutUserEmail").textContent = lastLoggedOutEmail;
    document.getElementById("logoutMetaText").textContent =
      `Signed out at ${new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}`;
  }

  function switchAuthTab(mode) {
    const isSignIn = mode === "signin";
    document.getElementById("tabSignIn").classList.toggle("active", isSignIn);
    document.getElementById("tabSignUp").classList.toggle("active", !isSignIn);
    document.getElementById("loginForm").classList.toggle("hidden", !isSignIn);
    document.getElementById("signupForm").classList.toggle("hidden", isSignIn);
    document.getElementById("loginError").classList.remove("visible");
    document.getElementById("signupError").classList.remove("visible");
  }

  function showAuthError(id, msg) {
    const el = document.getElementById(id);
    el.textContent = msg;
    el.classList.add("visible");
  }

  function bindAuthEvents() {
    document.getElementById("tabSignIn").addEventListener("click", () => switchAuthTab("signin"));
    document.getElementById("tabSignUp").addEventListener("click", () => switchAuthTab("signup"));

    document.getElementById("fillDemoBtn").addEventListener("click", () => {
      document.getElementById("loginEmail").value = "admin@florapulse.io";
      document.getElementById("loginPassword").value = "plant123";
      document.getElementById("loginError").classList.remove("visible");
    });

    document.querySelectorAll("[data-toggle-pw]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const input = document.getElementById(btn.dataset.togglePw);
        const isPw = input.type === "password";
        input.type = isPw ? "text" : "password";
        btn.textContent = isPw ? "Hide" : "Show";
      });
    });

    document.getElementById("loginForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = document.getElementById("loginEmail").value.trim().toLowerCase();
      const password = document.getElementById("loginPassword").value;
      const remember = document.getElementById("rememberMe").checked;

      if (apiOnline) {
        try {
          const res = await fetch(`${API_BASE}/api/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, password })
          });
          const data = await res.json();
          if (!res.ok) return showAuthError("loginError", data.error || "Invalid email or password.");
          try { (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, data.token); } catch (_) {}
          setSession({ name: data.user.name, email: data.user.email }, remember);
          showDashboardScreen();
          return showToast(`Welcome back, ${data.user.name}!`);
        } catch (_) {}
      }

      const user = getUsers().find((u) => u.email.toLowerCase() === email && u.password === password);
      if (!user) {
        return showAuthError("loginError", "Invalid email or password. Try admin@florapulse.io / plant123");
      }

      setSession({ name: user.name, email: user.email }, remember);
      showDashboardScreen();
      showToast(`Welcome back, ${user.name}!`);
    });

    document.getElementById("signupForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = document.getElementById("signupName").value.trim();
      const email = document.getElementById("signupEmail").value.trim().toLowerCase();
      const password = document.getElementById("signupPassword").value;

      if (!name || !email || password.length < 6) {
        return showAuthError("signupError", "Please enter your name, valid email, and a 6+ character password.");
      }

      if (apiOnline) {
        try {
          const res = await fetch(`${API_BASE}/api/auth/signup`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, email, password })
          });
          const data = await res.json();
          if (!res.ok) return showAuthError("signupError", data.error || "Could not create account.");
          try { localStorage.setItem(TOKEN_KEY, data.token); } catch (_) {}
          setSession({ name: data.user.name, email: data.user.email }, true);
          e.target.reset();
          showDashboardScreen();
          return showToast(`Account created! Welcome, ${data.user.name}.`);
        } catch (_) {}
      }

      const users = getUsers();
      if (users.some((u) => u.email.toLowerCase() === email)) {
        return showAuthError("signupError", "An account with this email already exists.");
      }

      const newUser = { name, email, password };
      users.push(newUser);
      saveUsers(users);
      setSession({ name, email }, true);
      e.target.reset();
      showDashboardScreen();
      showToast(`Account created! Welcome, ${name}.`);
    });

    document.getElementById("sidebarLogoutBtn").addEventListener("click", showLogoutScreen);
    document.getElementById("topLogoutBtn").addEventListener("click", showLogoutScreen);
    document.getElementById("signInAgainBtn").addEventListener("click", () => showAuthScreen("signin"));
    document.getElementById("createAnotherBtn").addEventListener("click", () => showAuthScreen("signup"));
  }

  // ========================================================================
  // Live ESP32-WROOM-32 Hardware Architecture Simulator
  // ========================================================================
  let hwAutoLoop = true;
  let hwCountdown = 5;
  let hwPacketCount = 0;
  let activeHwInspector = null;
  const hwSerialLogs = [
    "[BOOT] ESP32-WROOM-32 initialized · ADC 12-bit ready",
    "[INIT] DHT22 on GPIO 4 · Soil on GPIO 34 · LDR on GPIO 35 · Relay on GPIO 26",
    "[WIFI] Connected to FloraPulse_AP (-56 dBm) · Target: POST /api/ingest"
  ];
  const hwHttpLogs = [];

  function pushSerialLog(line) {
    const ts = new Date().toLocaleTimeString("en-US", { hour12: false });
    hwSerialLogs.unshift(`[${ts}] ${line}`);
    if (hwSerialLogs.length > 25) hwSerialLogs.pop();
  }

  function pushHttpLog(status, latencyMs, payload) {
    const ts = new Date().toLocaleTimeString("en-US", { hour12: false });
    hwHttpLogs.unshift(`[${ts}] POST /api/ingest → ${status} (${latencyMs}ms) ${JSON.stringify(payload)}`);
    if (hwHttpLogs.length > 18) hwHttpLogs.pop();
  }

  function calcHeatIndex(tempC, rh) {
    return Number((tempC + 0.33 * (rh / 100 * 6.105 * Math.exp((17.27 * tempC) / (237.7 + tempC))) - 4.0).toFixed(1));
  }

  function calcDewPoint(tempC, rh) {
    const a = 17.27, b = 237.7;
    const alpha = ((a * tempC) / (b + tempC)) + Math.log(Math.max(1, rh) / 100);
    return Number(((b * alpha) / (a - alpha)).toFixed(1));
  }

  function classifyLight(lux) {
    if (lux < 100) return "Night / Dark";
    if (lux < 350) return "Low Shade";
    if (lux < 1000) return "Bright Indirect";
    if (lux < 1500) return "Strong Daylight";
    return "Full Direct Sun";
  }

  function moistureToAdc(moisture) {
    // Capacitive soil sensor: 0% dry (~3200) -> 100% wet (~1400)
    return Math.round(3200 - (Math.max(0, Math.min(100, moisture)) / 100) * 1800);
  }

  function lightToAdc(lux) {
    // LDR voltage divider 12-bit ADC: 0 lux -> 0, 2000 lux -> 4095
    return Math.round((Math.max(0, Math.min(2000, lux)) / 2000) * 4095);
  }

  function syncHardwareDiagram() {
    if (!state) return;
    const s = state.sensors;
    const p = state.pump;
    const setText = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };

    setText("hwSoilVal", `${s.moisture}%`);
    setText("hwSoilAdc", `ADC: ${moistureToAdc(s.moisture)}`);
    setText("hwTempVal", `${Number(s.temperature).toFixed(1)}°C`);
    setText("hwHumVal", `${Math.round(s.humidity)}% RH`);
    setText("hwLightVal", `${Math.round(s.light)} lux`);
    setText("hwLightAdc", `ADC: ${lightToAdc(s.light)}`);
    setText("hwWifiStrength", `Wi-Fi: ${s.signal ?? -56} dBm`);
    setText("hwBackendConn", apiOnline ? "Connected (Port 3000)" : "Local Simulation");

    const soilSlider = document.getElementById("hwSoilSlider");
    const tempSlider = document.getElementById("hwTempSlider");
    const humSlider = document.getElementById("hwHumSlider");
    const lightSlider = document.getElementById("hwLightSlider");
    if (soilSlider) soilSlider.value = s.moisture;
    if (tempSlider) tempSlider.value = s.temperature;
    if (humSlider) humSlider.value = s.humidity;
    if (lightSlider) lightSlider.value = s.light;

    const belowThreshold = s.moisture < p.threshold;
    const relayActive = wateringInProgress || (p.mode === "auto" && belowThreshold);

    const relayBadge = document.getElementById("hwRelayBadge");
    const relayNode = document.getElementById("hwRelayNode");
    const relayLed = document.getElementById("hwRelayLed");
    const relayWire = document.getElementById("wireRelay");
    const relayPulse = document.getElementById("pulseRelay");
    const pumpRotor = document.getElementById("hwPumpRotor");
    const gpio26 = document.getElementById("hwGpio26State");

    if (relayBadge) {
      relayBadge.textContent = relayActive ? "ON · PUMPING" : "OFF";
      relayBadge.className = `hw-relay-badge ${relayActive ? "on" : "off"}`;
    }
    if (relayNode) relayNode.classList.toggle("active", relayActive);
    if (relayLed) relayLed.classList.toggle("on", relayActive);
    if (relayWire) relayWire.classList.toggle("active", relayActive);
    if (relayPulse) relayPulse.classList.toggle("active", relayActive);
    if (pumpRotor) pumpRotor.classList.toggle("spinning", relayActive);
    if (gpio26) {
      gpio26.textContent = relayActive ? "HIGH" : "LOW";
      gpio26.classList.toggle("high", relayActive);
    }

    setText(
      "hwRelayRuleText",
      relayActive
        ? `${s.moisture}% < ${p.threshold}% · Relay ON`
        : `${s.moisture}% ≥ ${p.threshold}% · Standby`
    );
    setText(
      "hwPumpStatusSub",
      relayActive ? "External 5V pump active" : `Auto trigger at < ${p.threshold}%`
    );
  }

  async function sendHardwarePacket(fromManual = false) {
    if (!state) return;
    const reading = {
      moisture: Number(state.sensors.moisture),
      temperature: Number(state.sensors.temperature),
      humidity: Number(state.sensors.humidity),
      light: Number(state.sensors.light),
      ph: Number(state.sensors.ph || 6.4)
    };

    const txLed = document.getElementById("hwTxLed");
    const backendNode = document.getElementById("hwBackendNode");
    const httpBadge = document.getElementById("hwHttpBadge");
    if (txLed) {
      txLed.classList.add("blink");
      setTimeout(() => txLed.classList.remove("blink"), 420);
    }

    const tStart = performance.now();
    if (apiOnline) {
      try {
        const res = await fetch(`${API_BASE}/api/ingest`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(reading)
        });
        const data = await res.json();
        const latency = Math.max(1, Math.round(performance.now() - tStart));
        if (data.ok && data.sensors) state.sensors = data.sensors;
        if (httpBadge) httpBadge.textContent = `${res.status} OK`;
        pushHttpLog(`${res.status} OK`, latency, reading);
        pushSerialLog(`HTTP POST /api/ingest -> ${res.status} (${latency}ms) M:${reading.moisture}% T:${reading.temperature}C H:${reading.humidity}% L:${reading.light}lux`);
      } catch (_) {
        const latency = Math.max(1, Math.round(performance.now() - tStart));
        if (httpBadge) httpBadge.textContent = "LOCAL";
        pushHttpLog("LOCAL OK", latency, reading);
        pushSerialLog(`LOCAL ingest -> M:${reading.moisture}% T:${reading.temperature}C H:${reading.humidity}% L:${reading.light}lux`);
      }
    } else {
      state.sensors.updatedAt = new Date().toISOString();
      if (httpBadge) httpBadge.textContent = "LOCAL OK";
      pushHttpLog("LOCAL OK", 2, reading);
      pushSerialLog(`SIM TX -> M:${reading.moisture}% T:${reading.temperature}C H:${reading.humidity}% L:${reading.light}lux`);
      saveLocal();
    }

    state.history.push({
      timestamp: state.sensors.updatedAt,
      label: new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false }),
      ...reading
    });
    if (state.history.length > 36) state.history.shift();

    hwPacketCount += 1;
    const nowTime = new Date().toLocaleTimeString("en-US", { hour12: false });
    const countEl = document.getElementById("hwPacketCount");
    const lastPostEl = document.getElementById("hwLastPostTime");
    const backendTimeEl = document.getElementById("hwBackendTime");
    if (countEl) countEl.textContent = String(hwPacketCount);
    if (lastPostEl) lastPostEl.textContent = `TX ${nowTime}`;
    if (backendTimeEl) backendTimeEl.textContent = nowTime;

    if (backendNode) {
      backendNode.classList.add("flash");
      setTimeout(() => backendNode.classList.remove("flash"), 500);
    }

    // Trigger relay water pump automatically when moisture drops below threshold
    if (state.pump.mode === "auto" && state.sensors.moisture < state.pump.threshold && !wateringInProgress) {
      triggerWateringCycle(null, "ESP32 GPIO 26 auto-relay triggered");
    }

    updateLiveJsonPreview();
    renderAll();
    syncHardwareDiagram();
    if (activeHwInspector) renderHwInspector(activeHwInspector);
    if (fromManual) {
      showToast(`POST /api/ingest sent · Moisture ${reading.moisture}% · ${reading.light} lux`);
    }
  }

  function renderHwInspector(key) {
    const content = document.getElementById("hwInspectorContent");
    if (!content || !state) return;
    activeHwInspector = key;
    const s = state.sensors;
    const p = state.pump;
    const soilAdc = moistureToAdc(s.moisture);
    const soilVolt = ((soilAdc / 4095) * 3.3).toFixed(2);
    const lightAdc = lightToAdc(s.light);
    const lightVolt = ((lightAdc / 4095) * 3.3).toFixed(2);
    const relayActive = wateringInProgress || (p.mode === "auto" && s.moisture < p.threshold);

    let html = "";
    const closeBtn = `<button type="button" class="icon-btn" data-close-modal="hwInspectorModal" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18M6 6l12 12"/></svg></button>`;

    if (key === "soil") {
      html = `
        <div class="hw-insp-banner soil">
          <div><h3>Capacitive Soil Moisture Sensor</h3><p>Analog Out → GPIO 34 · Measures Moisture (0–100%)</p></div>
          ${closeBtn}
        </div>
        <div class="hw-insp-stats">
          <div class="hw-insp-stat"><span>Moisture</span><strong>${s.moisture}%</strong></div>
          <div class="hw-insp-stat"><span>Raw ADC (12-bit)</span><strong>${soilAdc}</strong></div>
          <div class="hw-insp-stat"><span>Analog Voltage</span><strong>${soilVolt} V</strong></div>
        </div>
        <div class="hw-insp-section">
          <h4>Live Simulator Control</h4>
          <div class="hw-insp-control-box">
            <div class="hw-insp-control-row"><span>Simulated Soil Moisture</span><strong id="inspSoilVal">${s.moisture}%</strong></div>
            <input type="range" class="hw-slider soil" id="inspSoilSlider" min="0" max="100" value="${s.moisture}" />
            <div class="hw-insp-presets">
              <button type="button" class="hw-preset-btn" data-insp-soil="18">Bone Dry (18%)</button>
              <button type="button" class="hw-preset-btn" data-insp-soil="30">Needs Water (30%)</button>
              <button type="button" class="hw-preset-btn" data-insp-soil="56">Optimal (56%)</button>
              <button type="button" class="hw-preset-btn" data-insp-soil="85">Wet (85%)</button>
            </div>
          </div>
        </div>
        <div class="hw-insp-section">
          <h4>Wiring &amp; Calibration Formula</h4>
          <table class="hw-pin-table">
            <thead><tr><th>Sensor Pin</th><th>ESP32 Pin</th><th>Notes</th></tr></thead>
            <tbody>
              <tr><td>VCC</td><td>3.3V</td><td>Regulated analog reference</td></tr>
              <tr><td>GND</td><td>GND</td><td>Common ground</td></tr>
              <tr><td>AOUT</td><td>GPIO 34 (ADC1_CH6)</td><td>Input-only, Wi-Fi safe ADC</td></tr>
            </tbody>
          </table>
        </div>
        <div class="hw-insp-actions">
          <button type="button" class="secondary-btn" data-close-modal="hwInspectorModal">Close</button>
          <button type="button" class="primary-btn" id="inspSendBtn">Post Reading to /api/ingest</button>
        </div>`;
    } else if (key === "dht") {
      const dew = calcDewPoint(s.temperature, s.humidity);
      const hi = calcHeatIndex(s.temperature, s.humidity);
      html = `
        <div class="hw-insp-banner dht">
          <div><h3>DHT22 Temperature &amp; Humidity Sensor</h3><p>Digital Out → GPIO 4 · Temp (°C) &amp; Humidity (%)</p></div>
          ${closeBtn}
        </div>
        <div class="hw-insp-stats">
          <div class="hw-insp-stat"><span>Temperature</span><strong>${Number(s.temperature).toFixed(1)} °C</strong></div>
          <div class="hw-insp-stat"><span>Humidity</span><strong>${Math.round(s.humidity)} %</strong></div>
          <div class="hw-insp-stat"><span>Dew Point / Feels</span><strong>${dew}°C / ${hi}°C</strong></div>
        </div>
        <div class="hw-insp-section">
          <h4>Live Climate Simulator</h4>
          <div class="hw-insp-control-box">
            <div class="hw-insp-control-row"><span>Temperature (°C)</span><strong>${Number(s.temperature).toFixed(1)}°C</strong></div>
            <input type="range" class="hw-slider dht" id="inspTempSlider" min="10" max="45" step="0.5" value="${s.temperature}" />
            <div class="hw-insp-control-row"><span>Air Humidity (%)</span><strong>${Math.round(s.humidity)}%</strong></div>
            <input type="range" class="hw-slider dht" id="inspHumSlider" min="15" max="95" value="${s.humidity}" />
            <div class="hw-insp-presets">
              <button type="button" class="hw-preset-btn" data-insp-dht="22,65">Cool &amp; Humid</button>
              <button type="button" class="hw-preset-btn" data-insp-dht="25,58">Indoor Ideal</button>
              <button type="button" class="hw-preset-btn" data-insp-dht="35,32">Heat Wave</button>
            </div>
          </div>
        </div>
        <div class="hw-insp-section">
          <h4>ESP32 Pinout &amp; Protocol</h4>
          <table class="hw-pin-table">
            <thead><tr><th>DHT22 Pin</th><th>ESP32 Pin</th><th>Notes</th></tr></thead>
            <tbody>
              <tr><td>VCC (+)</td><td>3.3V</td><td>Supports 3.3–5.5V DC</td></tr>
              <tr><td>DATA</td><td>GPIO 4</td><td>Single-wire digital (10kΩ pull-up)</td></tr>
              <tr><td>GND (-)</td><td>GND</td><td>Common ground</td></tr>
            </tbody>
          </table>
        </div>
        <div class="hw-insp-actions">
          <button type="button" class="secondary-btn" data-close-modal="hwInspectorModal">Close</button>
          <button type="button" class="primary-btn" id="inspSendBtn">Post Reading to /api/ingest</button>
        </div>`;
    } else if (key === "ldr") {
      html = `
        <div class="hw-insp-banner ldr">
          <div><h3>LDR Ambient Light Sensor</h3><p>Voltage Div → GPIO 35 · Ambient Sunlight (lux)</p></div>
          ${closeBtn}
        </div>
        <div class="hw-insp-stats">
          <div class="hw-insp-stat"><span>Sunlight</span><strong>${Math.round(s.light)} lux</strong></div>
          <div class="hw-insp-stat"><span>Raw ADC (12-bit)</span><strong>${lightAdc}</strong></div>
          <div class="hw-insp-stat"><span>Classification</span><strong>${classifyLight(s.light)}</strong></div>
        </div>
        <div class="hw-insp-section">
          <h4>Live Sunlight Simulator</h4>
          <div class="hw-insp-control-box">
            <div class="hw-insp-control-row"><span>Ambient Light (Vout: ${lightVolt} V)</span><strong>${Math.round(s.light)} lux</strong></div>
            <input type="range" class="hw-slider ldr" id="inspLightSlider" min="0" max="2000" step="10" value="${s.light}" />
            <div class="hw-insp-presets">
              <button type="button" class="hw-preset-btn" data-insp-light="80">Night (80 lux)</button>
              <button type="button" class="hw-preset-btn" data-insp-light="420">Indoor Shade (420)</button>
              <button type="button" class="hw-preset-btn" data-insp-light="920">Bright Window (920)</button>
              <button type="button" class="hw-preset-btn" data-insp-light="1750">Direct Sun (1750)</button>
            </div>
          </div>
        </div>
        <div class="hw-insp-section">
          <h4>Voltage Divider Wiring</h4>
          <table class="hw-pin-table">
            <thead><tr><th>Node</th><th>ESP32 Pin</th><th>Notes</th></tr></thead>
            <tbody>
              <tr><td>LDR Top</td><td>3.3V</td><td>Photoresistor</td></tr>
              <tr><td>Divider Midpoint</td><td>GPIO 35 (ADC1_CH7)</td><td>Analog input (0–4095)</td></tr>
              <tr><td>10kΩ Resistor</td><td>GND</td><td>Pull-down to ground</td></tr>
            </tbody>
          </table>
        </div>
        <div class="hw-insp-actions">
          <button type="button" class="secondary-btn" data-close-modal="hwInspectorModal">Close</button>
          <button type="button" class="primary-btn" id="inspSendBtn">Post Reading to /api/ingest</button>
        </div>`;
    } else if (key === "esp32") {
      html = `
        <div class="hw-insp-banner esp32">
          <div><h3>ESP32-WROOM-32 Microcontroller</h3><p>ADC 12-bit · HTTPClient · Reads Sensors every 5s · GPIO 26 Relay Control</p></div>
          ${closeBtn}
        </div>
        <div class="hw-insp-stats">
          <div class="hw-insp-stat"><span>Cycle Timer</span><strong>${hwAutoLoop ? hwCountdown + "s" : "Paused"}</strong></div>
          <div class="hw-insp-stat"><span>Packets Sent</span><strong>${hwPacketCount}</strong></div>
          <div class="hw-insp-stat"><span>GPIO 26</span><strong>${relayActive ? "HIGH (ON)" : "LOW (OFF)"}</strong></div>
        </div>
        <div class="hw-insp-section">
          <h4>Live Serial Monitor (115200 baud)</h4>
          <div class="hw-terminal">${escapeHtml(hwSerialLogs.join("\n"))}</div>
        </div>
        <div class="hw-insp-section">
          <h4>Pin Map (From Chart)</h4>
          <table class="hw-pin-table">
            <thead><tr><th>GPIO</th><th>Connected Component</th><th>Mode</th></tr></thead>
            <tbody>
              <tr><td><code>GPIO 34</code></td><td>Capacitive Soil Sensor</td><td>ADC1 Analog In</td></tr>
              <tr><td><code>GPIO 4</code></td><td>DHT22 Sensor</td><td>Digital One-Wire</td></tr>
              <tr><td><code>GPIO 35</code></td><td>LDR Voltage Divider</td><td>ADC1 Analog In</td></tr>
              <tr><td><code>GPIO 26</code></td><td>5V Relay + Mini Water Pump</td><td>Digital Output</td></tr>
            </tbody>
          </table>
        </div>
        <div class="hw-insp-actions">
          <button type="button" class="secondary-btn" id="inspToggleLoopBtn">${hwAutoLoop ? "Pause 5s Loop" : "Resume 5s Loop"}</button>
          <button type="button" class="primary-btn" id="inspSendBtn">Send JSON Telemetry Now</button>
        </div>`;
    } else if (key === "backend") {
      const latestPayload = JSON.stringify({
        moisture: s.moisture,
        temperature: s.temperature,
        humidity: s.humidity,
        light: s.light,
        ph: s.ph || 6.4
      }, null, 2);
      html = `
        <div class="hw-insp-banner backend">
          <div><h3>FloraPulse Backend</h3><p>Node.js REST API (Port 3000) · POST /api/ingest · Updates data.json &amp; Dashboard</p></div>
          ${closeBtn}
        </div>
        <div class="hw-insp-stats">
          <div class="hw-insp-stat"><span>API Status</span><strong>${apiOnline ? "Online" : "Local Sim"}</strong></div>
          <div class="hw-insp-stat"><span>Port</span><strong>3000</strong></div>
          <div class="hw-insp-stat"><span>Packets Logged</span><strong>${hwHttpLogs.length}</strong></div>
        </div>
        <div class="hw-insp-section">
          <h4>Live POST /api/ingest Request Log</h4>
          <div class="hw-terminal">${escapeHtml(hwHttpLogs.length ? hwHttpLogs.join("\n") : "Waiting for next telemetry packet... Click 'Test POST /api/ingest' below.")}</div>
        </div>
        <div class="hw-insp-section">
          <h4>Current JSON Payload</h4>
          <pre class="code-box" style="margin:0;max-height:150px;">${escapeHtml(latestPayload)}</pre>
        </div>
        <div class="hw-insp-actions">
          <button type="button" class="secondary-btn" data-close-modal="hwInspectorModal">Close</button>
          <button type="button" class="primary-btn" id="inspSendBtn">Test POST /api/ingest</button>
        </div>`;
    } else if (key === "relay") {
      html = `
        <div class="hw-insp-banner relay">
          <div><h3>5V Relay + Mini Water Pump</h3><p>Triggered when moisture &lt; threshold · External 5V DC Supply + Flyback Diode</p></div>
          ${closeBtn}
        </div>
        <div class="hw-insp-stats">
          <div class="hw-insp-stat"><span>Relay State</span><strong>${relayActive ? "ON (Active)" : "OFF (Standby)"}</strong></div>
          <div class="hw-insp-stat"><span>Trigger Rule</span><strong>&lt; ${p.threshold}%</strong></div>
          <div class="hw-insp-stat"><span>Total Dispensed</span><strong>${Number(p.totalWaterLiters || 0).toFixed(2)} L</strong></div>
        </div>
        <div class="hw-insp-section">
          <h4>Auto-Trigger Threshold &amp; Manual Test</h4>
          <div class="hw-insp-control-box">
            <div class="hw-insp-control-row"><span>Auto-Water Threshold</span><strong>${p.threshold}% (Current soil: ${s.moisture}%)</strong></div>
            <input type="range" class="hw-slider" id="inspThresholdSlider" min="15" max="65" value="${p.threshold}" style="accent-color:#0284c7;" />
            <div class="hw-insp-presets">
              <button type="button" class="hw-preset-btn" id="inspTestDryBtn">Simulate Dry Soil (22%)</button>
              <button type="button" class="hw-preset-btn" id="inspToggleModeBtn">Mode: ${p.mode.toUpperCase()}</button>
            </div>
          </div>
        </div>
        <div class="hw-insp-section">
          <h4>Protection &amp; Power Circuit</h4>
          <table class="hw-pin-table">
            <thead><tr><th>Part</th><th>Connection</th><th>Purpose</th></tr></thead>
            <tbody>
              <tr><td>Relay IN</td><td>ESP32 GPIO 26</td><td>Control signal (HIGH activates coil)</td></tr>
              <tr><td>5V DC Supply</td><td>External +5V / GND</td><td>Prevents ESP32 brownout on pump start</td></tr>
              <tr><td>1N4007 Diode</td><td>Across pump terminals</td><td>Flyback protection against voltage spikes</td></tr>
            </tbody>
          </table>
        </div>
        <div class="hw-insp-actions">
          <button type="button" class="secondary-btn" data-close-modal="hwInspectorModal">Close</button>
          <button type="button" class="primary-btn" id="inspPumpBtn">Trigger Water Pump Now</button>
        </div>`;
    }

    content.innerHTML = html;

    // Bind interactive controls inside inspector
    content.querySelectorAll("[data-close-modal='hwInspectorModal']").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeHwInspector = null;
        closeModal("hwInspectorModal");
      });
    });

    const inspSendBtn = document.getElementById("inspSendBtn");
    if (inspSendBtn) inspSendBtn.addEventListener("click", () => { hwCountdown = 5; sendHardwarePacket(true); });

    const inspSoilSlider = document.getElementById("inspSoilSlider");
    if (inspSoilSlider) {
      inspSoilSlider.addEventListener("input", () => {
        state.sensors.moisture = Number(inspSoilSlider.value);
        syncHardwareDiagram();
        updateLiveJsonPreview();
        renderHwInspector("soil");
      });
    }
    content.querySelectorAll("[data-insp-soil]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.sensors.moisture = Number(btn.dataset.inspSoil);
        syncHardwareDiagram();
        sendHardwarePacket(true);
      });
    });

    const inspTempSlider = document.getElementById("inspTempSlider");
    if (inspTempSlider) {
      inspTempSlider.addEventListener("input", () => {
        state.sensors.temperature = Number(inspTempSlider.value);
        syncHardwareDiagram();
        updateLiveJsonPreview();
        renderHwInspector("dht");
      });
    }
    const inspHumSlider = document.getElementById("inspHumSlider");
    if (inspHumSlider) {
      inspHumSlider.addEventListener("input", () => {
        state.sensors.humidity = Number(inspHumSlider.value);
        syncHardwareDiagram();
        updateLiveJsonPreview();
        renderHwInspector("dht");
      });
    }
    content.querySelectorAll("[data-insp-dht]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const [t, h] = btn.dataset.inspDht.split(",").map(Number);
        state.sensors.temperature = t;
        state.sensors.humidity = h;
        syncHardwareDiagram();
        sendHardwarePacket(true);
      });
    });

    const inspLightSlider = document.getElementById("inspLightSlider");
    if (inspLightSlider) {
      inspLightSlider.addEventListener("input", () => {
        state.sensors.light = Number(inspLightSlider.value);
        syncHardwareDiagram();
        updateLiveJsonPreview();
        renderHwInspector("ldr");
      });
    }
    content.querySelectorAll("[data-insp-light]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.sensors.light = Number(btn.dataset.inspLight);
        syncHardwareDiagram();
        sendHardwarePacket(true);
      });
    });

    const inspToggleLoopBtn = document.getElementById("inspToggleLoopBtn");
    if (inspToggleLoopBtn) {
      inspToggleLoopBtn.addEventListener("click", () => {
        const mainBtn = document.getElementById("hwAutoLoopBtn");
        if (mainBtn) mainBtn.click();
        renderHwInspector("esp32");
      });
    }

    const inspThresholdSlider = document.getElementById("inspThresholdSlider");
    if (inspThresholdSlider) {
      inspThresholdSlider.addEventListener("change", () => {
        const nextVal = Number(inspThresholdSlider.value);
        state.pump.threshold = nextVal;
        const mainSlider = document.getElementById("thresholdSlider");
        if (mainSlider) mainSlider.value = nextVal;
        const valEl = document.getElementById("thresholdVal");
        if (valEl) valEl.textContent = `${nextVal}%`;
        syncHardwareDiagram();
        renderHwInspector("relay");
      });
    }
    const inspTestDryBtn = document.getElementById("inspTestDryBtn");
    if (inspTestDryBtn) {
      inspTestDryBtn.addEventListener("click", () => {
        state.sensors.moisture = 22;
        syncHardwareDiagram();
        sendHardwarePacket(true);
      });
    }
    const inspToggleModeBtn = document.getElementById("inspToggleModeBtn");
    if (inspToggleModeBtn) {
      inspToggleModeBtn.addEventListener("click", () => {
        state.pump.mode = state.pump.mode === "auto" ? "manual" : "auto";
        syncHardwareDiagram();
        renderHwInspector("relay");
      });
    }
    const inspPumpBtn = document.getElementById("inspPumpBtn");
    if (inspPumpBtn) {
      inspPumpBtn.addEventListener("click", () => {
        triggerWateringCycle(null, "Manual 5V relay pump test (GPIO 26)");
        pushSerialLog("GPIO 26 -> HIGH (Manual water pump test triggered)");
        syncHardwareDiagram();
        renderHwInspector("relay");
      });
    }

    openModal("hwInspectorModal");
  }

  function bindHardwareEvents() {
    const soilSlider = document.getElementById("hwSoilSlider");
    const tempSlider = document.getElementById("hwTempSlider");
    const humSlider = document.getElementById("hwHumSlider");
    const lightSlider = document.getElementById("hwLightSlider");

    if (soilSlider) {
      soilSlider.addEventListener("input", () => {
        if (!state) return;
        state.sensors.moisture = Number(soilSlider.value);
        syncHardwareDiagram();
        updateLiveJsonPreview();
      });
    }
    if (tempSlider) {
      tempSlider.addEventListener("input", () => {
        if (!state) return;
        state.sensors.temperature = Number(tempSlider.value);
        syncHardwareDiagram();
        updateLiveJsonPreview();
      });
    }
    if (humSlider) {
      humSlider.addEventListener("input", () => {
        if (!state) return;
        state.sensors.humidity = Number(humSlider.value);
        syncHardwareDiagram();
        updateLiveJsonPreview();
      });
    }
    if (lightSlider) {
      lightSlider.addEventListener("input", () => {
        if (!state) return;
        state.sensors.light = Number(lightSlider.value);
        syncHardwareDiagram();
        updateLiveJsonPreview();
      });
    }

    const sendNowBtn = document.getElementById("hwSendNowBtn");
    if (sendNowBtn) {
      sendNowBtn.addEventListener("click", () => {
        hwCountdown = 5;
        sendHardwarePacket(true);
      });
    }

    const autoLoopBtn = document.getElementById("hwAutoLoopBtn");
    if (autoLoopBtn) {
      autoLoopBtn.addEventListener("click", () => {
        hwAutoLoop = !hwAutoLoop;
        const label = document.getElementById("hwAutoLoopLabel");
        const dot = document.getElementById("hwAutoLoopDot");
        const liveChip = document.getElementById("hwLiveStatus");
        if (label) label.textContent = `Auto 5s Loop: ${hwAutoLoop ? "ON" : "OFF"}`;
        if (dot) dot.classList.toggle("online", hwAutoLoop);
        if (liveChip) {
          liveChip.classList.toggle("paused", !hwAutoLoop);
          liveChip.innerHTML = `<i class="hw-dot"></i>${hwAutoLoop ? "Live Telemetry Active" : "Loop Paused"}`;
        }
      });
    }

    const presetDry = document.getElementById("hwPresetDry");
    if (presetDry) {
      presetDry.addEventListener("click", () => {
        if (!state) return;
        state.sensors.moisture = 22;
        syncHardwareDiagram();
        sendHardwarePacket(true);
      });
    }
    const presetNormal = document.getElementById("hwPresetNormal");
    if (presetNormal) {
      presetNormal.addEventListener("click", () => {
        if (!state) return;
        state.sensors.moisture = 54;
        state.sensors.temperature = 24.8;
        state.sensors.humidity = 58;
        state.sensors.light = 860;
        syncHardwareDiagram();
        sendHardwarePacket(true);
      });
    }
    const presetSun = document.getElementById("hwPresetSun");
    if (presetSun) {
      presetSun.addEventListener("click", () => {
        if (!state) return;
        state.sensors.light = 1680;
        syncHardwareDiagram();
        sendHardwarePacket(true);
      });
    }

    const togglePumpBtn = document.getElementById("hwTogglePumpBtn");
    if (togglePumpBtn) {
      togglePumpBtn.addEventListener("click", () => {
        if (!state) return;
        triggerWateringCycle(null, "Manual 5V relay pump test (GPIO 26)");
        syncHardwareDiagram();
      });
    }

    // Make every node in the hardware diagram clickable to inspect & simulate
    document.querySelectorAll("[data-hw-inspect]").forEach((node) => {
      node.addEventListener("click", (ev) => {
        if (ev.target.closest("input, button, label")) return;
        renderHwInspector(node.dataset.hwInspect);
      });
      node.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          renderHwInspector(node.dataset.hwInspect);
        }
      });
    });

    const inspModal = document.getElementById("hwInspectorModal");
    if (inspModal) {
      inspModal.addEventListener("click", (ev) => {
        if (ev.target === inspModal) {
          activeHwInspector = null;
          closeModal("hwInspectorModal");
        }
      });
    }

    // 1-second timer driving the 5-second ESP32 cycle indicator
    setInterval(() => {
      if (!state || !hwAutoLoop) return;
      const hwView = document.getElementById("view-hardware");
      if (!hwView || !hwView.classList.contains("active")) return;
      hwCountdown -= 1;
      const cdEl = document.getElementById("hwCountdown");
      const fillEl = document.getElementById("hwCycleFill");
      if (cdEl) cdEl.textContent = `${Math.max(0, hwCountdown)}s`;
      if (fillEl) fillEl.style.width = `${((5 - Math.max(0, hwCountdown)) / 5) * 100}%`;
      if (hwCountdown <= 0) {
        hwCountdown = 5;
        sendHardwarePacket(false);
      }
    }, 1000);
  }

  function appendUsbSerialLog(line) {
    const ts = new Date().toLocaleTimeString("en-US", { hour12: false });
    serialLogLines.push(`[${ts}] ${line}`);
    if (serialLogLines.length > 18) serialLogLines.shift();
    const el = document.getElementById("usbSerialLog");
    if (el) {
      el.textContent = serialLogLines.join("\n");
      el.scrollTop = el.scrollHeight;
    }
  }

  function populateSensorTargetPlants() {
    const select = document.getElementById("sensorTargetPlant");
    if (!select || !state || !Array.isArray(state.plants)) return;
    const prev = select.value || sensorCalib.targetPlantId || "";
    select.innerHTML = `<option value="">All / Global Soil Sensor</option>` +
      state.plants.map((p) => `<option value="${p.id}">${escapeHtml(p.name)} (${escapeHtml(p.zone)})</option>`).join("");
    if (prev && state.plants.some((p) => p.id === prev)) select.value = prev;
  }

  function syncSensorConfigUI() {
    const badge = document.getElementById("sensorSourceBadge");
    const help = document.getElementById("sensorModeHelp");
    const adcEl = document.getElementById("sensorLastAdc");
    const pctEl = document.getElementById("sensorLastPct");
    const dryEl = document.getElementById("calibDryAdc");
    const wetEl = document.getElementById("calibWetAdc");
    const connLabel = document.getElementById("connectionModeLabel");

    document.querySelectorAll("[data-sensor-mode]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.sensorMode === sensorMode);
    });

    const liveHw = isLiveHardwareActive();
    if (badge) {
      if (serialPort) {
        badge.textContent = "USB Sensor Live";
        badge.className = "status-chip healthy";
      } else if (liveHw) {
        badge.textContent = "Live Hardware";
        badge.className = "status-chip healthy";
      } else if (sensorMode === "simulation") {
        badge.textContent = "Simulation Mode";
        badge.className = "status-chip";
      } else {
        badge.textContent = "Mode: Auto";
        badge.className = "status-chip";
      }
    }

    if (help) {
      if (serialPort) {
        help.textContent = "Reading live soil moisture directly over USB Serial. Simulation is paused.";
      } else if (sensorMode === "sensor") {
        help.textContent = "Listening on GET /api/telemetry for ESP32/Arduino packets. Simulation is paused.";
      } else if (sensorMode === "simulation") {
        help.textContent = "Simulated drift enabled for demo presentations without physical hardware.";
      } else {
        help.textContent = liveHw
          ? "Hardware packet detected! Simulation paused automatically."
          : "Waiting for ESP32 or USB sensor — automatically switches from simulation when a packet arrives.";
      }
    }

    if (connLabel && apiOnline) {
      connLabel.textContent = serialPort
        ? "USB Sensor · Live"
        : (liveHw ? "Hardware Sensor · Live" : "Connected · REST API");
    }

    if (dryEl && document.activeElement !== dryEl) dryEl.value = sensorCalib.dryAdc;
    if (wetEl && document.activeElement !== wetEl) wetEl.value = sensorCalib.wetAdc;
    if (adcEl && state && state.sensors) {
      adcEl.textContent = typeof state.sensors.rawAdc === "number" ? state.sensors.rawAdc : "--";
    }
    if (pctEl && state && state.sensors) {
      pctEl.textContent = typeof state.sensors.moisture === "number" ? `${state.sensors.moisture}%` : "--%";
    }
    populateSensorTargetPlants();
  }

  async function saveSensorConfig(partial = {}) {
    if (partial.mode) sensorMode = partial.mode;
    if (typeof partial.dryAdc === "number") sensorCalib.dryAdc = partial.dryAdc;
    if (typeof partial.wetAdc === "number") sensorCalib.wetAdc = partial.wetAdc;
    if (typeof partial.targetPlantId === "string") sensorCalib.targetPlantId = partial.targetPlantId;

    if (apiOnline) {
      try {
        await fetch(`${API_BASE}/api/sensor-config`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: sensorMode,
            dryAdc: sensorCalib.dryAdc,
            wetAdc: sensorCalib.wetAdc,
            targetPlantId: sensorCalib.targetPlantId
          })
        });
      } catch (_) {}
    }
    syncSensorConfigUI();
  }

  async function applyIncomingSensorPacket(packet, source = "usb-serial") {
    if (!state) return;
    const payload = { ...packet, source };
    const targetId = (document.getElementById("sensorTargetPlant") || {}).value || sensorCalib.targetPlantId || "";
    if (targetId && !payload.plantId) payload.plantId = targetId;

    if (typeof payload.rawAdc === "number" && typeof payload.moisture !== "number") {
      payload.moisture = adcToMoistureLocal(payload.rawAdc);
    }

    lastHardwarePacketAt = Date.now();

    if (apiOnline) {
      try {
        const res = await fetch(`${API_BASE}/api/ingest`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        if (res.ok) {
          const data = await res.json();
          if (data.sensors) state.sensors = data.sensors;
          if (data.pump) state.pump = data.pump;
          if (data.plant) {
            const idx = state.plants.findIndex((p) => p.id === data.plant.id);
            if (idx !== -1) state.plants[idx] = data.plant;
          }
        }
      } catch (_) {}
    } else {
      if (typeof payload.moisture === "number") state.sensors.moisture = payload.moisture;
      if (typeof payload.rawAdc === "number") state.sensors.rawAdc = Math.round(payload.rawAdc);
      if (typeof payload.temperature === "number") state.sensors.temperature = payload.temperature;
      if (typeof payload.humidity === "number") state.sensors.humidity = payload.humidity;
      if (typeof payload.light === "number") state.sensors.light = payload.light;
      state.sensors.updatedAt = new Date().toISOString();
      if (payload.plantId) {
        const p = state.plants.find((x) => x.id === payload.plantId);
        if (p && typeof payload.moisture === "number") {
          p.moisture = payload.moisture;
          p.rawAdc = state.sensors.rawAdc;
          p.status = computeStatus(p.moisture, p.minMoisture);
          p.health = computeHealth(p);
        }
      }
      saveLocal();
    }

    state.history.push({
      timestamp: state.sensors.updatedAt,
      label: new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false }),
      moisture: state.sensors.moisture,
      temperature: state.sensors.temperature,
      humidity: state.sensors.humidity,
      light: state.sensors.light
    });
    if (state.history.length > 36) state.history.shift();
    evaluateRules();
    renderAll();
    syncSensorConfigUI();
  }

  function parseSerialLine(rawLine) {
    const line = String(rawLine || "").trim();
    if (!line) return null;
    if (line.startsWith("{") && line.endsWith("}")) {
      try {
        const obj = JSON.parse(line);
        const parsed = {};
        if (typeof obj.moisture === "number") parsed.moisture = obj.moisture;
        if (typeof obj.rawAdc === "number") parsed.rawAdc = obj.rawAdc;
        else if (typeof obj.rawSoil === "number") parsed.rawAdc = obj.rawSoil;
        else if (typeof obj.adc === "number") parsed.rawAdc = obj.adc;
        if (typeof obj.temperature === "number") parsed.temperature = obj.temperature;
        if (typeof obj.humidity === "number") parsed.humidity = obj.humidity;
        if (typeof obj.light === "number") parsed.light = obj.light;
        if (typeof obj.ph === "number") parsed.ph = obj.ph;
        if (Object.keys(parsed).length > 0) return parsed;
      } catch (_) {}
    }
    const moistureMatch = line.match(/MOISTURE\s*[:=]\s*(\d+)/i);
    const adcMatch = line.match(/(?:ADC|SOIL|RAW)\s*[:=]\s*(\d+)/i);
    if (moistureMatch || adcMatch) {
      const parsed = {};
      if (moistureMatch) parsed.moisture = Number(moistureMatch[1]);
      if (adcMatch) parsed.rawAdc = Number(adcMatch[1]);
      return parsed;
    }
    if (/^\d{2,4}$/.test(line)) {
      const num = Number(line);
      return { rawAdc: num };
    }
    return null;
  }

  async function connectUsbSerial() {
    if (!("serial" in navigator)) {
      showToast("Web Serial requires Chrome or Edge on desktop. You can still use ESP32 Wi-Fi or manual ADC input!");
      return;
    }
    const statusEl = document.getElementById("usbSerialStatus");
    const connectBtn = document.getElementById("connectSerialBtn");
    const disconnectBtn = document.getElementById("disconnectSerialBtn");
    try {
      serialPort = await navigator.serial.requestPort();
      await serialPort.open({ baudRate: 115200 });
      serialKeepReading = true;
      if (statusEl) statusEl.textContent = "USB Connected (115200 baud)";
      if (connectBtn) connectBtn.style.display = "none";
      if (disconnectBtn) disconnectBtn.style.display = "";
      appendUsbSerialLog("USB Serial port opened @ 115200 baud. Waiting for sensor readings…");
      syncSensorConfigUI();
      showToast("USB soil moisture sensor connected!");

      const decoder = new TextDecoderStream();
      serialPort.readable.pipeTo(decoder.writable).catch(() => {});
      serialReader = decoder.readable.getReader();
      let buffer = "";
      while (serialKeepReading) {
        const { value, done } = await serialReader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || "";
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          appendUsbSerialLog(trimmed);
          const packet = parseSerialLine(trimmed);
          if (packet) {
            await applyIncomingSensorPacket(packet, "usb-serial");
          }
        }
      }
    } catch (err) {
      appendUsbSerialLog(`Serial error: ${err.message || "Connection cancelled"}`);
      serialPort = null;
      if (statusEl) statusEl.textContent = "USB Disconnected";
      if (connectBtn) connectBtn.style.display = "";
      if (disconnectBtn) disconnectBtn.style.display = "none";
      syncSensorConfigUI();
    }
  }

  async function disconnectUsbSerial() {
    serialKeepReading = false;
    try {
      if (serialReader) {
        await serialReader.cancel();
        serialReader = null;
      }
      if (serialPort) {
        await serialPort.close();
        serialPort = null;
      }
    } catch (_) {
      serialPort = null;
    }
    const statusEl = document.getElementById("usbSerialStatus");
    const connectBtn = document.getElementById("connectSerialBtn");
    const disconnectBtn = document.getElementById("disconnectSerialBtn");
    if (statusEl) statusEl.textContent = "USB Disconnected";
    if (connectBtn) connectBtn.style.display = "";
    if (disconnectBtn) disconnectBtn.style.display = "none";
    appendUsbSerialLog("USB Serial port disconnected.");
    syncSensorConfigUI();
    showToast("USB sensor disconnected.");
  }

  async function pollLiveTelemetry() {
    if (!apiOnline || !state || sensorMode === "simulation") return;
    try {
      const res = await fetch(`${API_BASE}/api/telemetry`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (data.sensorConfig) {
        const cfg = data.sensorConfig;
        if (typeof cfg.dryAdc === "number") sensorCalib.dryAdc = cfg.dryAdc;
        if (typeof cfg.wetAdc === "number") sensorCalib.wetAdc = cfg.wetAdc;
        if (cfg.lastHardwareAt) {
          const ts = Date.parse(cfg.lastHardwareAt);
          if (!Number.isNaN(ts) && ts > lastHardwarePacketAt) {
            lastHardwarePacketAt = ts;
            if (data.sensors) state.sensors = data.sensors;
            if (data.pump) state.pump = data.pump;
            if (Array.isArray(data.plants)) {
              data.plants.forEach((live) => {
                const p = state.plants.find((x) => x.id === live.id);
                if (p) {
                  p.moisture = live.moisture;
                  p.rawAdc = live.rawAdc;
                  p.status = live.status;
                  p.health = live.health;
                }
              });
            }
            renderAll();
          }
        }
      }
      syncSensorConfigUI();
    } catch (_) {}
  }

  function initSoilSensorControls() {
    document.querySelectorAll("[data-sensor-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        saveSensorConfig({ mode: btn.dataset.sensorMode });
        showToast(`Sensor mode switched to ${btn.textContent.trim()}.`);
      });
    });

    document.querySelectorAll(".preset-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const dry = Number(chip.dataset.dry);
        const wet = Number(chip.dataset.wet);
        const dryEl = document.getElementById("calibDryAdc");
        const wetEl = document.getElementById("calibWetAdc");
        if (dryEl) dryEl.value = dry;
        if (wetEl) wetEl.value = wet;
        saveSensorConfig({ dryAdc: dry, wetAdc: wet });
        showToast(`Applied calibration preset: Dry ${dry} / Wet ${wet}.`);
      });
    });

    const saveBtn = document.getElementById("saveSensorCalibBtn");
    if (saveBtn) {
      saveBtn.addEventListener("click", () => {
        const dry = Number((document.getElementById("calibDryAdc") || {}).value);
        const wet = Number((document.getElementById("calibWetAdc") || {}).value);
        const targetPlantId = (document.getElementById("sensorTargetPlant") || {}).value || "";
        if (!Number.isFinite(dry) || !Number.isFinite(wet) || dry === wet) {
          showToast("Dry and Wet ADC values must be different numbers.");
          return;
        }
        saveSensorConfig({ dryAdc: dry, wetAdc: wet, targetPlantId });
        showToast(`Calibration saved (Dry ${dry} / Wet ${wet}).`);
      });
    }

    const connBtn = document.getElementById("connectSerialBtn");
    const discBtn = document.getElementById("disconnectSerialBtn");
    if (connBtn) connBtn.addEventListener("click", connectUsbSerial);
    if (discBtn) discBtn.addEventListener("click", disconnectUsbSerial);

    setInterval(pollLiveTelemetry, 2500);
    setTimeout(syncSensorConfigUI, 300);
  }

  // Boot
  initTheme();
  updateLiveClock();
  setInterval(updateLiveClock, 1000);
  bindEvents();
  bindHardwareEvents();
  initSoilSensorControls();
  bindAuthEvents();
  initData();
  const existingSession = getActiveSession();
  if (existingSession) {
    currentUser = existingSession;
    showDashboardScreen();
  } else {
    showAuthScreen("signin");
  }
  restartSimLoop(3500);
  syncSimBarUI();
})();
