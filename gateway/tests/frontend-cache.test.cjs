const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const test = require("node:test");
const path = require("node:path");

const sourcePath = path.resolve(__dirname, "../../identificacion-visual.js");
const source = fs.readFileSync(sourcePath, "utf8");
const helpersStart = source.indexOf("function getLocalStorage()");
const helpersEnd = source.indexOf("function setPhoto(file)");
const cacheHelpers = source.slice(helpersStart, helpersEnd);
const CACHE_PREFIX = "oqthera-result-v1:";

class FakeNode {
  constructor() {
    this.children = [];
    this.listeners = {};
    this.className = "";
    this.textContent = "";
    this.type = "";
  }

  replaceChildren(...children) { this.children = children; }
  append(...children) { this.children.push(...children); }
  addEventListener(type, callback) { this.listeners[type] = callback; }
}

class FakeStorage {
  constructor(limit = Infinity) {
    this.values = new Map();
    this.limit = limit;
  }

  getItem(key) { return this.values.get(key) ?? null; }
  removeItem(key) {
    this.values.delete(key);
    delete this[key];
  }
  setItem(key, value) {
    if (!this.values.has(key) && this.values.size >= this.limit) {
      const error = new Error("storage full");
      error.name = "QuotaExceededError";
      throw error;
    }
    this.values.set(key, value);
    Object.defineProperty(this, key, {
      value: String(value),
      writable: true,
      configurable: true,
      enumerable: true,
    });
  }
  get length() { return this.values.size; }
  key(index) { return [...this.values.keys()][index] ?? null; }
  [Symbol.iterator]() { return this.values.keys(); }
}

function createHarness(storage = new FakeStorage()) {
  const offlineResults = new FakeNode();
  const status = new FakeNode();
  const warnings = [];
  const context = {
    CACHE_PREFIX,
    CACHE_MAX_AGE: 30 * 24 * 60 * 60 * 1000,
    CACHE_MAX_RESULTS: 50,
    selectedAI: "geo",
    offlineResults,
    status,
    window: {get localStorage() { return storage; }},
    localStorage: storage,
    document: {createElement: () => new FakeNode()},
    console: {warn: (...args) => warnings.push(args)},
    Date,
    JSON,
    Object,
    Number,
    Error,
  };
  vm.createContext(context);
  vm.runInContext(cacheHelpers, context, {filename: sourcePath});
  return {context, offlineResults, storage, warnings};
}

function result(name) {
  return {
    aiName: "NOK IA",
    model: "gemma3:4b",
    result: {name, category: "rock_or_mineral"},
  };
}

test("offline cache reads, lists, and deletes valid result entries", async () => {
  const harness = createHarness();
  harness.context.storeResult("fingerprint", result("Granito"));

  assert.equal(harness.context.cachedResult("fingerprint").result.name, "Granito");
  assert.equal(harness.offlineResults.children.length, 1);
  assert.match(harness.offlineResults.children[0].textContent, /NOK IA · Granito/);

  await harness.context.clearSavedResults();
  assert.equal(harness.context.cachedResult("fingerprint"), null);
});

test("offline cache removes corrupt entries without throwing", () => {
  const harness = createHarness();
  harness.storage.setItem(CACHE_PREFIX + "geo:bad", "{broken");

  assert.equal(harness.context.cachedResult("bad"), null);
  assert.equal(harness.storage.getItem(CACHE_PREFIX + "geo:bad"), null);
  assert.equal(harness.warnings.length, 1);
});

test("offline cache evicts oldest result and retries after quota error", () => {
  const storage = new FakeStorage(2);
  const harness = createHarness(storage);
  storage.setItem(CACHE_PREFIX + "geo:old", JSON.stringify({result: result("Old"), savedAt: 1}));
  storage.setItem(CACHE_PREFIX + "geo:new", JSON.stringify({result: result("New"), savedAt: Date.now()}));

  harness.context.storeResult("latest", result("Latest"));

  assert.equal(storage.getItem(CACHE_PREFIX + "geo:old"), null);
  assert.equal(harness.context.cachedResult("latest").result.name, "Latest");
});

test("offline cache reports blocked localStorage access", async () => {
  const harness = createHarness();
  Object.defineProperty(harness.context.window, "localStorage", {
    get() { throw new Error("blocked"); },
  });

  assert.equal(harness.context.cachedResult("missing"), null);
  assert.equal(harness.context.renderOfflineHistory(), undefined);
  assert.match(harness.offlineResults.children[0].textContent, /no está disponible/i);
  await assert.rejects(harness.context.clearSavedResults(), /bloqueado/);
});
