const input = document.getElementById("specimen-photo");
const preview = document.getElementById("photo-preview");
const status = document.getElementById("photo-status");
const resultRoot = document.getElementById("photo-result");
const identifyButton = document.getElementById("identify-photo");
const clearButton = document.getElementById("clear-photo");
const clearOfflineButton = document.getElementById("clear-offline-results");
const dropZone = document.getElementById("drop-zone");
const serverStatus = document.getElementById("server-status");
const queueStatus = document.getElementById("queue-status");
const offlineResults = document.getElementById("offline-results");
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const CACHE_PREFIX = "oqthera-result-v1:";
const CACHE_MAX_AGE = 30 * 24 * 60 * 60 * 1000;
const CACHE_MAX_RESULTS = 50;
let selectedFile = null;
let previewUrl = null;
let isAnalyzing = false;
let selectedAI = "geo";
let aiStatus = null;

function getLocalStorage() {
  try {
    return window.localStorage;
  } catch (error) {
    console.warn("OQTHERA offline storage is unavailable:", error);
    return null;
  }
}

function getCacheKeys(storage) {
  try {
    return Object.keys(storage).filter(key => key.startsWith(CACHE_PREFIX));
  } catch (error) {
    console.warn("OQTHERA could not list offline results:", error);
    return null;
  }
}

function removeCacheKey(storage, key) {
  try {
    storage.removeItem(key);
    return true;
  } catch (error) {
    console.warn("OQTHERA could not remove an offline result:", error);
    return false;
  }
}

function readCacheEntry(storage, key) {
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const entry = JSON.parse(raw);
    const savedAt = Number(entry?.savedAt);
    if (!entry?.result?.result || !Number.isFinite(savedAt) || savedAt <= 0 || Date.now() - savedAt > CACHE_MAX_AGE) {
      removeCacheKey(storage, key);
      return null;
    }
    return {key, result: entry.result, savedAt};
  } catch (error) {
    console.warn("OQTHERA offline result was invalid:", error);
    removeCacheKey(storage, key);
    return null;
  }
}

function apiBase() {
  const configured = (window.OQTHERA_API_BASE || "").trim();
  if (configured) return configured.replace(/\/+$/, "");
  return ["localhost", "127.0.0.1"].includes(window.location.hostname)
    ? window.location.origin
    : "";
}

async function imageFingerprint(file) {
  const bytes = await file.arrayBuffer();
  if (window.crypto?.subtle) {
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    return Array.from(digest, value => value.toString(16).padStart(2, "0")).join("");
  }
  let hash = 14695981039346656037n;
  for (const value of new Uint8Array(bytes)) hash = BigInt.asUintN(64, (hash ^ BigInt(value)) * 1099511628211n);
  return hash.toString(16) + "-" + file.size + "-" + file.lastModified;
}

function cachedResult(key) {
  const storage = getLocalStorage();
  if (!storage) return null;
  return readCacheEntry(storage, CACHE_PREFIX + selectedAI + ":" + key)?.result || null;
}

function storeResult(key, result) {
  const storage = getLocalStorage();
  if (!storage) throw new Error("El almacenamiento local está bloqueado por el navegador.");
  const storageKey = CACHE_PREFIX + selectedAI + ":" + key;
  const serialized = JSON.stringify({result, savedAt: Date.now()});
  try {
    storage.setItem(storageKey, serialized);
  } catch (error) {
    const isQuotaError = error?.name === "QuotaExceededError" || error?.code === 22 || error?.code === 1014;
    if (!isQuotaError) throw error;
    const keys = getCacheKeys(storage);
    if (!keys?.length) throw error;
    const oldest = keys
      .map(item => readCacheEntry(storage, item) || {key: item, savedAt: 0})
      .filter(item => item.key !== storageKey)
      .sort((a, b) => a.savedAt - b.savedAt);
    let saved = false;
    for (const entry of oldest) {
      if (!removeCacheKey(storage, entry.key)) continue;
      try {
        storage.setItem(storageKey, serialized);
        saved = true;
        break;
      } catch (retryError) {
        if (!(retryError?.name === "QuotaExceededError" || retryError?.code === 22 || retryError?.code === 1014)) {
          throw retryError;
        }
      }
    }
    if (!saved) throw error;
  }
  const keys = getCacheKeys(storage);
  if (keys) {
    const entries = keys
      .map(item => readCacheEntry(storage, item) || {key: item, savedAt: 0})
      .sort((a, b) => b.savedAt - a.savedAt);
    for (const entry of entries.slice(CACHE_MAX_RESULTS)) removeCacheKey(storage, entry.key);
  }
  renderOfflineHistory();
}

async function clearSavedResults() {
  const storage = getLocalStorage();
  if (!storage) throw new Error("El almacenamiento local está bloqueado por el navegador.");
  const keys = getCacheKeys(storage);
  if (!keys) throw new Error("No se pudieron leer los resultados guardados.");
  const failed = keys.filter(key => !removeCacheKey(storage, key));
  if (failed.length) throw new Error("Algunos resultados no se pudieron borrar.");
  renderOfflineHistory();
}

function renderOfflineHistory() {
  if (!offlineResults) return;
  try {
    offlineResults.replaceChildren();
    const storage = getLocalStorage();
    const keys = storage && getCacheKeys(storage);
    if (!keys) throw new Error("El almacenamiento local no está disponible.");
    const entries = keys
      .map(key => readCacheEntry(storage, key))
      .filter(Boolean)
      .sort((a, b) => b.savedAt - a.savedAt)
      .slice(0, 10);
    if (!entries.length) {
      const empty = document.createElement("p");
      empty.className = "queue-status";
      empty.textContent = "Todavía no hay resultados guardados en este dispositivo.";
      offlineResults.append(empty);
      return;
    }
    for (const entry of entries) {
      const button = document.createElement("button");
      button.type = "button";
      const aiType = entry.key.slice(CACHE_PREFIX.length).split(":", 1)[0];
      const aiName = ({geo: "NOK IA", botanic: "TURK IA", fossil: "ALEMÁN IA"})[aiType] || "OQTHERA IA";
      button.textContent = `${entry.result.aiName || aiName} · ${entry.result.result?.name || "Identificación"}`;
      const date = document.createElement("small");
      date.textContent = new Date(entry.savedAt).toLocaleString();
      button.append(date);
      button.addEventListener("click", () => {
        selectedAI = aiType;
        document.querySelectorAll(".ai-option[data-ai]").forEach(option => {
          option.setAttribute("aria-pressed", String(option.dataset.ai === aiType));
        });
        renderResult(entry.result);
        status.textContent = "Resultado recuperado del almacenamiento local; no necesita conexión.";
      });
      offlineResults.append(button);
    }
  } catch (_) {
    const unavailable = document.createElement("p");
    unavailable.className = "queue-status";
    unavailable.textContent = "El almacenamiento local no está disponible en este navegador.";
    offlineResults.append(unavailable);
  }
}

function setPhoto(file) {
  if (isAnalyzing) return;
  resultRoot.replaceChildren();
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = null;
  selectedFile = null;
  identifyButton.disabled = true;
  preview.removeAttribute("src");
  preview.style.display = "none";
  if (!file) return;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > MAX_IMAGE_BYTES) {
    input.value = "";
    status.textContent = "Archivo no válido. Selecciona JPG, PNG o WebP de hasta 8 MB.";
    return;
  }
  selectedFile = file;
  previewUrl = URL.createObjectURL(file);
  preview.src = previewUrl;
  preview.style.display = "block";
  identifyButton.disabled = false;
  status.textContent = "Fotografía preparada. Pulsa «Identificar sin nube» para iniciar el análisis.";
}

function confidenceLabel(confidence) {
  return ({low: "Confianza estimada: baja", medium: "Confianza estimada: media", high: "Confianza estimada: alta"})[confidence] || "Confianza estimada: incierta";
}

function appendList(parent, title, values) {
  if (!Array.isArray(values) || !values.length) return;
  const heading = document.createElement("h3");
  heading.textContent = title;
  const list = document.createElement("ul");
  for (const value of values) {
    const item = document.createElement("li");
    item.textContent = value;
    list.append(item);
  }
  parent.append(heading, list);
}

function renderResult(payload) {
  const result = payload?.result;
  if (!result || typeof result.name !== "string") throw new Error("La respuesta del servicio no tiene el formato esperado.");
  const card = document.createElement("article");
  card.className = "result-card";
  const category = document.createElement("span");
  category.className = "eyebrow";
  category.textContent = ({plant: "PLANTA", rock_or_mineral: "ROCA O MINERAL", fossil: "FÓSIL", not_natural: "FUERA DE CATEGORÍA", uncertain: "NO CONCLUYENTE"})[result.category] || "RESULTADO";
  const title = document.createElement("h2");
  title.textContent = result.name || "Sin identificación concreta";
  const model = document.createElement("p");
  model.textContent = `${payload.aiName || ({geo: "NOK IA", botanic: "TURK IA", fossil: "ALEMÁN IA"})[selectedAI]} · ${payload.model || "modelo local"} · Procesamiento local`;
  const scientificName = document.createElement("p");
  scientificName.textContent = result.scientificName ? "Nombre científico o técnico: " + result.scientificName : "";
  const confidence = document.createElement("span");
  confidence.className = "confidence";
  confidence.textContent = confidenceLabel(result.confidence);
  card.append(category, title, model);
  if (result.scientificName) card.append(scientificName);
  card.append(confidence);
  appendList(card, "Rasgos visibles", result.visualEvidence);
  appendList(card, "Posibles alternativas", result.alternatives);
  if (result.caveat) {
    const caveat = document.createElement("p");
    caveat.textContent = result.caveat;
    card.append(caveat);
  }
  resultRoot.replaceChildren(card);
}

input.addEventListener("change", () => setPhoto(input.files?.[0]));
document.querySelectorAll(".ai-option[data-ai]").forEach(button => {
  button.addEventListener("click", () => {
    if (isAnalyzing) return;
    selectedAI = button.dataset.ai;
    document.querySelectorAll(".ai-option[data-ai]").forEach(option => {
      option.setAttribute("aria-pressed", String(option === button));
    });
    status.textContent = `Modelo seleccionado: ${({geo: "NOK IA", botanic: "TURK IA", fossil: "ALEMÁN IA"})[selectedAI]}.`;
  });
});
clearButton.addEventListener("click", () => {
  input.value = "";
  setPhoto(null);
  resultRoot.replaceChildren();
  status.textContent = "Imagen eliminada.";
});
clearOfflineButton.addEventListener("click", async () => {
  try {
    await clearSavedResults();
    resultRoot.replaceChildren();
    status.textContent = "Se han borrado los resultados guardados en este dispositivo.";
  } catch (error) {
    status.textContent = "No se pudo borrar el historial local: " + error.message;
  }
});
dropZone.addEventListener("dragover", event => {
  event.preventDefault();
  dropZone.classList.add("dragging");
});
dropZone.addEventListener("dragleave", () => dropZone.classList.remove("dragging"));
dropZone.addEventListener("drop", event => {
  event.preventDefault();
  dropZone.classList.remove("dragging");
  setPhoto(event.dataTransfer?.files?.[0]);
});
window.addEventListener("beforeunload", () => {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
});

identifyButton.addEventListener("click", async () => {
  if (!selectedFile) return;
  const file = selectedFile;
  const aiType = selectedAI;
  identifyButton.disabled = true;
  clearButton.disabled = true;
  clearOfflineButton.disabled = true;
  input.disabled = true;
  document.querySelectorAll(".ai-option[data-ai]").forEach(option => { option.disabled = true; });
  isAnalyzing = true;
  resultRoot.replaceChildren();
  status.textContent = "Preparando el análisis local…";
  try {
    const fingerprint = await imageFingerprint(file);
    const base = apiBase();
    if (!navigator.onLine) {
      const saved = cachedResult(fingerprint);
      if (saved) {
        renderResult(saved);
        status.textContent = "Resultado recuperado de este dispositivo; se muestra sin conexión.";
        return;
      }
    }
    if (!base) throw new Error("El servidor local no está configurado para esta página.");
    status.textContent = `Enviando a ${({geo: "NOK IA", botanic: "TURK IA", fossil: "ALEMÁN IA"})[aiType]} en el servidor local…`;
    const response = await fetch(base + "/api/v1/identify/photo", {
      method: "POST",
      headers: {"Content-Type": file.type, "X-OQTHERA-AI": aiType},
      body: file
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.detail || "El servicio respondió con HTTP " + response.status + ".");
    queueStatus.textContent = `Solicitud aceptada · posición ${payload.queuePosition} de ${payload.queueLimit}.`;
    let job;
    for (let attempt = 0; attempt < 600; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 2000));
      const jobResponse = await fetch(base + "/api/v1/identify/jobs/" + encodeURIComponent(payload.jobId), {cache: "no-store"});
      const jobPayload = await jobResponse.json().catch(() => ({}));
      if (!jobResponse.ok) throw new Error(jobPayload.detail || "No se pudo consultar la cola local.");
      job = jobPayload;
      if (job.status === "completed") break;
      if (job.status === "failed") throw new Error(job.error || "El modelo local no pudo completar el análisis.");
      queueStatus.textContent = `En cola o procesando · ${job.status}. La tarea sigue en el servidor local.`;
    }
    if (job?.status !== "completed") throw new Error("El análisis local ha tardado demasiado. La tarea puede seguir en la cola.");
    renderResult(job.result);
    try {
      storeResult(fingerprint, job.result);
      status.textContent = "Análisis completado en el servidor local. Resultado guardado para consultarlo offline.";
    } catch (error) {
      status.textContent = "Análisis completado localmente, pero no se pudo guardar una copia offline: " + error.message;
    }
    queueStatus.textContent = "";
  } catch (error) {
    try {
      const fingerprint = await imageFingerprint(file);
      const saved = cachedResult(fingerprint);
      if (saved) {
        renderResult(saved);
        status.textContent = "El servidor local no está disponible. Se muestra el resultado guardado en este dispositivo.";
      } else {
        status.textContent = "No se pudo analizar la fotografía: " + error.message;
      }
    } catch (cacheError) {
      status.textContent = "No se pudo analizar ni recuperar un resultado offline: " + cacheError.message;
    }
  } finally {
    isAnalyzing = false;
    clearButton.disabled = false;
    clearOfflineButton.disabled = false;
    input.disabled = false;
    document.querySelectorAll(".ai-option[data-ai]").forEach(option => { option.disabled = false; });
    identifyButton.disabled = !selectedFile;
  }
});

async function refreshLocalStatus() {
  const base = apiBase();
  if (!base) {
    serverStatus.textContent = "Servidor local no configurado. Abre OQTHERA desde el servidor propio.";
    return;
  }
  try {
    const response = await fetch(base + "/api/v1/ai/status", {cache: "no-store"});
    if (!response.ok) throw new Error("HTTP " + response.status);
    aiStatus = await response.json();
    serverStatus.textContent = aiStatus.online
      ? `Servidor local disponible · ${aiStatus.queueDepth}/${aiStatus.queueLimit} tareas en cola · ${aiStatus.workers} trabajador(es) de IA · sin nube`
      : "Servidor local disponible, pero Ollama está desconectado. Se pueden consultar resultados guardados.";
    for (const aiType of ["geo", "botanic", "fossil"]) {
      const model = aiStatus.models?.[aiType];
      const label = `${aiType}-model`;
      document.getElementById(label).textContent = model
        ? `${model.model} · ${model.available ? "disponible offline" : "falta instalar"}`
        : "Estado no disponible";
    }
  } catch (_) {
    serverStatus.textContent = "No se puede contactar con el servidor local. Los resultados guardados en este dispositivo siguen disponibles.";
    document.getElementById("geo-model").textContent = "servidor offline";
    document.getElementById("botanic-model").textContent = "servidor offline";
    document.getElementById("fossil-model").textContent = "servidor offline";
  }
}

refreshLocalStatus();
renderOfflineHistory();
