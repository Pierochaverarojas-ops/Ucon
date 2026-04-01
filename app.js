const STORAGE_KEY = "ucon-votacion-state";
const channel = "BroadcastChannel" in window ? new BroadcastChannel("ucon-votacion") : null;

const initialState = {
  title: "",
  createdAt: Date.now(),
  isClosed: false,
  password: "",
  voters: [],
};

const voteMeta = {
  pendiente: { label: "Pendiente", className: "pending" },
  aprueba: { label: "Aprueba", className: "aprueba" },
  rechazar: { label: "Rechazar", className: "rechazar" },
  abstencion: { label: "Abstención", className: "abstencion" },
};

let state = loadState();
let timerInterval = null;

const dom = {
  mainTitle: document.getElementById("mainTitle"),
  voteTitleInput: document.getElementById("voteTitleInput"),
  passwordInput: document.getElementById("passwordInput"),
  namesInput: document.getElementById("namesInput"),
  loadRosterBtn: document.getElementById("loadRosterBtn"),
  resetVotesBtn: document.getElementById("resetVotesBtn"),
  closeVotingBtn: document.getElementById("closeVotingBtn"),
  operatorList: document.getElementById("operatorList"),
  statusBadge: document.getElementById("statusBadge"),
  openBoardBtn: document.getElementById("openBoardBtn"),
  fullscreenBtn: document.getElementById("fullscreenBtn"),
  boardTitle: document.getElementById("boardTitle"),
  timer: document.getElementById("timer"),
  totals: document.getElementById("totals"),
  boardList: document.getElementById("boardList"),
  operatorMode: document.getElementById("operatorMode"),
};

function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return structuredClone(initialState);
  try {
    return { ...structuredClone(initialState), ...JSON.parse(raw) };
  } catch {
    return structuredClone(initialState);
  }
}

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  channel?.postMessage(state);
}

function canEdit() {
  if (!state.password) return true;
  const pass = prompt("Ingrese contraseña del congreso para editar:");
  return pass === state.password;
}

function setState(nextState, skipAuth = false) {
  if (!skipAuth && !canEdit()) {
    alert("Contraseña incorrecta.");
    return;
  }
  state = nextState;
  persist();
  render();
}

function renderOperator() {
  dom.voteTitleInput.value = state.title;
  dom.passwordInput.value = state.password;
  dom.operatorList.innerHTML = "";

  const template = document.getElementById("operatorRowTemplate");
  state.voters.forEach((person, index) => {
    const row = template.content.firstElementChild.cloneNode(true);
    row.querySelector(".name").textContent = person.name;

    const select = row.querySelector(".vote-select");
    select.value = person.vote;
    select.disabled = state.isClosed;
    select.className = `vote-select ${voteMeta[person.vote].className}`;
    select.addEventListener("change", (event) => {
      const voters = [...state.voters];
      voters[index] = { ...voters[index], vote: event.target.value };
      setState({ ...state, voters }, true);
    });

    dom.operatorList.appendChild(row);
  });

  dom.statusBadge.textContent = `Estado: ${state.isClosed ? "Cerrada" : "Abierta"}`;
  dom.operatorMode.classList.toggle("closed-overlay", state.isClosed);
}

function renderBoard() {
  dom.mainTitle.textContent = state.title || "Tablero Legislativo";
  dom.boardTitle.textContent = state.title || "Sin votación activa";

  const totals = Object.keys(voteMeta).reduce((acc, key) => {
    acc[key] = state.voters.filter((v) => v.vote === key).length;
    return acc;
  }, {});

  dom.totals.innerHTML = Object.entries(voteMeta)
    .map(
      ([key, meta]) => `
      <article class="total-card ${meta.className}">
        <span>${meta.label}</span>
        <strong>${totals[key]}</strong>
      </article>
    `
    )
    .join("");

  dom.boardList.innerHTML = state.voters
    .map(
      (person) => `
      <article class="board-item">
        <span class="dot ${voteMeta[person.vote].className}"></span>
        <span>${person.name}</span>
      </article>
    `
    )
    .join("");
}

function renderTimer() {
  clearInterval(timerInterval);

  function tick() {
    const elapsedMs = Math.max(0, Date.now() - state.createdAt);
    const sec = Math.floor(elapsedMs / 1000) % 60;
    const min = Math.floor(elapsedMs / 60000);
    dom.timer.textContent = `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  }

  tick();
  timerInterval = setInterval(tick, 1000);
}

function render() {
  renderOperator();
  renderBoard();
  renderTimer();
}

function parseNames(text) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((name) => ({ name, vote: "pendiente" }));
}

function downloadFile(name, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function closeVotingAndExport() {
  const closedState = { ...state, isClosed: true };
  setState(closedState);

  const now = new Date();
  const stamp = now.toISOString().slice(0, 19).replace(/[T:]/g, "-");
  const summary = [
    "ACTA DE VOTACIÓN UCON",
    `Fecha: ${now.toLocaleString("es-UY")}`,
    `Título: ${closedState.title || "Sin título"}`,
    "",
    "Resultados:",
    ...closedState.voters.map((p) => `- ${p.name}: ${voteMeta[p.vote].label}`),
  ].join("\n");

  downloadFile(`acta-ucon-${stamp}.txt`, summary, "text/plain;charset=utf-8");
  downloadFile(`resultados-ucon-${stamp}.json`, JSON.stringify(closedState, null, 2), "application/json");
}

function openBoardWindow() {
  const url = `${window.location.origin}${window.location.pathname}?mode=tablero`;
  const popup = window.open(url, "_blank", "noopener,noreferrer");
  if (!popup) {
    alert("No se pudo abrir otra pestaña. Se activará la pantalla completa.");
    document.documentElement.requestFullscreen?.();
  }
}

function applyModeFromURL() {
  const mode = new URLSearchParams(window.location.search).get("mode");
  if (mode === "tablero") {
    dom.operatorMode.style.display = "none";
    document.getElementById("operatorHeaderActions").style.display = "none";
  }
}

window.addEventListener("storage", (event) => {
  if (event.key === STORAGE_KEY && event.newValue) {
    state = JSON.parse(event.newValue);
    render();
  }
});

channel?.addEventListener("message", (event) => {
  state = event.data;
  render();
});

dom.loadRosterBtn.addEventListener("click", () => {
  const voters = parseNames(dom.namesInput.value);
  if (!voters.length) {
    alert("Debe ingresar al menos un nombre.");
    return;
  }

  setState(
    {
      ...state,
      title: dom.voteTitleInput.value.trim(),
      password: dom.passwordInput.value,
      voters,
      isClosed: false,
      createdAt: Date.now(),
    },
    Boolean(state.password) === false
  );
});

dom.resetVotesBtn.addEventListener("click", () => {
  const voters = state.voters.map((v) => ({ ...v, vote: "pendiente" }));
  setState({ ...state, voters, isClosed: false }, true);
});

dom.closeVotingBtn.addEventListener("click", () => {
  if (!state.voters.length) {
    alert("No hay votantes cargados.");
    return;
  }
  closeVotingAndExport();
});

dom.voteTitleInput.addEventListener("change", () => {
  setState({ ...state, title: dom.voteTitleInput.value.trim() }, true);
});

dom.passwordInput.addEventListener("change", () => {
  setState({ ...state, password: dom.passwordInput.value }, true);
});

dom.openBoardBtn.addEventListener("click", openBoardWindow);

dom.fullscreenBtn.addEventListener("click", async () => {
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      return;
    }
    await document.documentElement.requestFullscreen();
  } catch {
    alert("Su navegador no permitió pantalla completa.");
  }
});

applyModeFromURL();
render();
persist();
