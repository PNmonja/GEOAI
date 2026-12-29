// The self-hosted web app and API share one origin. Never put secrets in this file.
window.OQTHERA_API_BASE = window.OQTHERA_API_BASE
  || (window.location.hostname === "pnmonja.github.io" ? "" : window.location.origin);
