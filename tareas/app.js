import { createBackend, STATUSES, normalizeUsername, validUsername } from "./backend.js";

const STATUS_LABEL = { todo: "Pendiente", progress: "En proceso", review: "Esperando validación", done: "Completada" };
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

const state = {
  be: null, me: null, users: [], tasks: [], subs: [], feedback: [], pending: new Set(), unsub: [],
  scope: "mine", person: "all", status: "all", prio: "all", area: "all", q: ""
};
try {
  const saved = JSON.parse(localStorage.getItem("wr-tareas-filtros") || "{}");
  ["scope", "status", "prio", "area"].forEach((k) => { if (typeof saved[k] === "string") state[k] = saved[k]; });
} catch (e) {}
const saveFilters = () => {
  try { localStorage.setItem("wr-tareas-filtros", JSON.stringify({ scope: state.scope, status: state.status, prio: state.prio, area: state.area })); } catch (e) {}
};

const isAdmin = () => state.me && state.me.role === "admin";
const userName = (uid) => { const u = state.users.find((x) => x.uid === uid); return u ? u.displayName || u.username : "¿?"; };
const canEdit = (t) => isAdmin() || (state.me && (t.assignees || []).includes(state.me.uid));
const tsMillis = (v) => (v && typeof v.toMillis === "function" ? v.toMillis() : typeof v === "number" ? v : 0);

function toast(msg, bad) {
  const t = $("toast");
  t.textContent = msg; t.className = "toast" + (bad ? " bad" : ""); t.hidden = false;
  clearTimeout(toast.timer); toast.timer = setTimeout(() => { t.hidden = true; }, 3500);
}
function show(view) {
  ["view-unconfigured", "view-login", "view-app"].forEach((v) => { $(v).hidden = v !== view; });
  $("who").hidden = view !== "view-app";
}

/* ---------------------------- Áreas, dependencias y fechas ---------------------------- */
// Áreas fijas, en el orden en que se muestran.
const AREAS = [
  ["bugs", "Bugs"],
  ["arte", "Arte"],
  ["audio", "Audio"],
  ["marketing", "Marketing"],
  ["programacion", "Programación"],
  ["diseno", "Diseño"],
  ["ux", "UX & Gamefeel"]
];
const OTHER = "otras";
const areaKey = (t) => (AREAS.some(([k]) => k === t.area) ? t.area : OTHER);
const areaLabel = (k) => (AREAS.find(([x]) => x === k) || [, "Otras"])[1];
// Desempate estable: cuándo entró la tarea en su área.
const areaSince = (t) => Number(t.areaSince) || tsMillis(t.createdAt) || 0;

// Dependencias: t.dependsOn es una lista de ids de otras tareas.
const taskById = (id) => state.tasks.find((x) => x.id === id);
const depsOf = (t) => (Array.isArray(t.dependsOn) ? t.dependsOn : []).map(taskById).filter(Boolean);
const isBlocked = (t) => t.status !== "done" && depsOf(t).some((d) => d.status !== "done");
// ¿Depende "t" (directa o indirectamente) de la tarea con id "targetId"? Evita ciclos al elegir.
function dependsOnId(t, targetId, seen = new Set()) {
  if (!t || seen.has(t.id)) return false;
  seen.add(t.id);
  return depsOf(t).some((d) => d.id === targetId || dependsOnId(d, targetId, seen));
}

// Fechas límite: "AAAA-MM-DD", en hora local.
const todayISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const dayDiff = (iso) => Math.round((new Date(iso + "T00:00:00") - new Date(todayISO() + "T00:00:00")) / 86400000);
const isOverdue = (t) => !!t.due && t.status !== "done" && t.due < todayISO();
const isUrgent = (t) => t.status !== "done" && (!!t.urgent || isOverdue(t));
function dueText(t) {
  const n = dayDiff(t.due);
  const date = new Date(t.due + "T00:00:00").toLocaleDateString("es-ES", { day: "numeric", month: "short" });
  if (t.status === "done") return "Límite " + date;
  if (n < 0) return "Vencida hace " + (-n) + (n === -1 ? " día" : " días") + " (" + date + ")";
  if (n === 0) return "Vence hoy";
  if (n === 1) return "Vence mañana";
  return "Vence el " + date + (n <= 7 ? " (" + n + " días)" : "");
}

/* ---------------------------- Filtros ---------------------------- */
function chips(boxId, items, key) {
  const box = $(boxId); box.textContent = "";
  items.forEach(([value, label]) => {
    const b = el("button", "chip", label); b.type = "button";
    b.setAttribute("aria-pressed", String(state[key] === value));
    b.addEventListener("click", () => { state[key] = value; saveFilters(); render(); });
    box.appendChild(b);
  });
}
const shownAreas = () => AREAS.map(([k]) => k).concat(state.tasks.some((t) => areaKey(t) === OTHER) ? [OTHER] : []);
function renderFilters() {
  chips("f-scope", [["mine", "Mis tareas"], ["all", "Todas"]], "scope");
  const people = state.users.filter((u) => u.active !== false).sort((a, b) => (a.displayName || "").localeCompare(b.displayName || "", "es"));
  chips("f-person", [["all", "Todas"], ["none", "Sin asignar"]].concat(people.map((u) => [u.uid, u.displayName || u.username])), "person");
  $("f-person").closest(".filter-row").hidden = state.scope === "mine";
  chips("f-status", [["all", "Todos"]].concat(STATUSES.map((s) => [s, STATUS_LABEL[s]])), "status");
  chips("f-prio", [["all", "Todas"], ["urgent", "Urgentes"], ["overdue", "Vencidas"]], "prio");
  const ar = shownAreas();
  if (state.area !== "all" && !ar.includes(state.area)) state.area = "all";
  chips("f-area", [["all", "Todas"]].concat(ar.map((k) => [k, areaLabel(k)])), "area");
}
function inScope(t) {
  if (state.scope === "mine") return (t.assignees || []).includes(state.me.uid);
  if (state.person === "none") return !(t.assignees || []).length;
  if (state.person !== "all") return (t.assignees || []).includes(state.person);
  return true;
}
function matches(t) {
  if (!inScope(t)) return false;
  if (state.status !== "all" && t.status !== state.status) return false;
  if (state.prio === "urgent" && !isUrgent(t)) return false;
  if (state.prio === "overdue" && !isOverdue(t)) return false;
  if (state.area !== "all" && areaKey(t) !== state.area) return false;
  if (state.q) {
    const hay = [t.title, t.notes, ...depsOf(t).map((d) => d.title), areaLabel(areaKey(t)), ...(t.assignees || []).map(userName)].join(" ").toLowerCase();
    if (!hay.includes(state.q)) return false;
  }
  return true;
}

/* ---------------------------- Render ---------------------------- */
function renderCounts() {
  const all = state.tasks.filter(inScope);
  const n = all.length;
  const c = Object.fromEntries(STATUSES.map((s) => [s, all.filter((t) => t.status === s).length]));
  STATUSES.forEach((s) => { $("n-" + s).textContent = c[s]; });
  const late = all.filter(isOverdue).length;
  $("n-overdue").textContent = late;
  $("n-overdue").closest(".count").hidden = !late;
  $("pct").textContent = n ? Math.round((c.done / n) * 100) + " %" : "–";
  ["done", "review", "progress"].forEach((s) => { $("bar-" + s).style.width = n ? (c[s] / n) * 100 + "%" : "0"; });
  $("scope-note").textContent = state.scope === "mine"
    ? "Contando solo tus tareas."
    : state.person === "all" ? "Contando todas las tareas del equipo." : state.person === "none" ? "Contando las tareas sin asignar." : "Contando las tareas de " + userName(state.person) + ".";
}

function taskRow(t, depth = 0) {
  const mine = (t.assignees || []).includes(state.me.uid);
  const late = isOverdue(t);
  const row = el("div", "task" + (t.status === "done" ? " is-done" : "") + (mine ? " is-mine" : "") + (late ? " is-late" : ""));
  const label = "«" + t.title + "»";

  const sel = el("select", "status");
  sel.dataset.s = t.status;
  STATUSES.forEach((s) => { const o = el("option", null, STATUS_LABEL[s]); o.value = s; sel.appendChild(o); });
  sel.value = STATUSES.includes(t.status) ? t.status : "todo";
  const editable = canEdit(t);
  sel.disabled = !editable || state.pending.has(t.id);
  sel.title = editable ? "Cambiar estado" : "Solo puedes cambiar tus propias tareas";
  sel.setAttribute("aria-label", "Estado de " + label);
  sel.addEventListener("change", () => setStatus(t, sel.value));

  const body = el("div", "body");
  body.appendChild(el("div", "title", t.title));
  if (t.due) body.appendChild(el("div", "due" + (late ? " due--late" : ""), dueText(t)));
  if (t.notes) {
    const d = el("details"); d.append(el("summary", null, "Notas"), el("p", null, t.notes)); body.appendChild(d);
  }
  const deps = depsOf(t);
  if (deps.length) {
    const dep = el("div", "deps", "Depende de: ");
    deps.forEach((d, i) => {
      if (i) dep.appendChild(document.createTextNode(" · "));
      const s = el("span", "dep" + (d.status === "done" ? " dep--done" : ""), d.title);
      s.title = STATUS_LABEL[d.status] || "";
      dep.appendChild(s);
    });
    body.appendChild(dep);
  }
  const when = tsMillis(t.updatedAt);
  if (when && t.updatedByName) {
    body.appendChild(el("div", "updated", "Actualizada por " + t.updatedByName + " · " + new Date(when).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" })));
  }

  const meta = el("div", "meta");
  if (isUrgent(t)) {
    const u = el("span", "tag urgent", late ? "Urgente · vencida" : "Urgente");
    if (late) u.title = "Se marca como urgente porque ha pasado la fecha límite.";
    meta.appendChild(u);
  }
  if (isBlocked(t)) {
    const bl = el("span", "tag blocked", "Bloqueada");
    bl.title = "Espera a que se completen las tareas de las que depende.";
    meta.appendChild(bl);
  }
  const who = t.assignees || [];
  if (!who.length) meta.appendChild(el("span", "tag", "Sin asignar"));
  who.forEach((uid) => meta.appendChild(el("span", "tag" + (uid === state.me.uid ? " me" : ""), uid === state.me.uid ? "Tú" : userName(uid))));
  if (t.effort) { const e = el("span", "tag effort", t.effort); e.title = "Esfuerzo: S horas · M 1–2 días · L más"; meta.appendChild(e); }
  if (isAdmin()) {
    const b = el("button", "edit", "Editar"); b.type = "button";
    b.setAttribute("aria-label", "Editar " + label);
    b.addEventListener("click", () => openTask(t));
    const d = el("button", "edit edit--danger", "Eliminar"); d.type = "button";
    d.setAttribute("aria-label", "Eliminar " + label);
    d.addEventListener("click", () => removeTask(t));
    meta.append(b, d);
  }
  if (depth) { row.classList.add("is-child"); row.style.setProperty("--depth", Math.min(depth, 3)); }
  row.append(sel, body, meta);
  return row;
}

// Orden base dentro de cada área: urgentes (o vencidas) primero, luego por fecha límite.
function compareTasks(a, b) {
  const ua = isUrgent(a) ? 1 : 0, ub = isUrgent(b) ? 1 : 0;
  if (ua !== ub) return ub - ua;
  const da = a.due || "9999-99-99", db = b.due || "9999-99-99";
  if (da !== db) return da < db ? -1 : 1;
  return areaSince(a) - areaSince(b) || String(a.id).localeCompare(String(b.id));
}

// Coloca cada tarea debajo de las tareas de su misma lista de las que depende,
// para hacerlas en ese orden. Devuelve [tarea, nivel de sangría].
function orderByDependencies(items) {
  const inList = new Set(items.map((t) => t.id));
  const out = [], placed = new Set(), visiting = new Set();
  function place(t) {
    if (placed.has(t.id) || visiting.has(t.id)) return;
    visiting.add(t.id);
    depsOf(t).filter((d) => inList.has(d.id)).sort(compareTasks).forEach(place);
    visiting.delete(t.id);
    placed.add(t.id);
    const parents = depsOf(t).filter((d) => inList.has(d.id) && placed.has(d.id));
    const depth = parents.length ? 1 + Math.max(...parents.map((p) => (out.find(([x]) => x.id === p.id) || [, 0])[1])) : 0;
    out.push([t, depth]);
  }
  items.forEach(place);
  return out;
}

function render() {
  if (!state.me) return;
  renderFilters();
  renderCounts();
  renderOverview();
  const root = $("groups"); root.textContent = "";
  if (!state.tasks.length) {
    root.appendChild(el("div", "empty", isAdmin() ? "Todavía no hay tareas. Crea la primera con «Nueva tarea»." : "Todavía no hay tareas."));
    return;
  }
  const visible = state.tasks.filter(matches).sort(compareTasks);
  if (!visible.length) {
    root.appendChild(el("div", "empty", state.scope === "mine" && !state.tasks.some(inScope)
      ? "No tienes tareas asignadas. Pulsa «Todas» para ver las del equipo."
      : "Ninguna tarea coincide con estos filtros."));
    return;
  }
  shownAreas().forEach((k) => {
    const items = visible.filter((t) => areaKey(t) === k);
    if (!items.length) return;
    const all = state.tasks.filter((t) => areaKey(t) === k && inScope(t));
    const g = el("section", "group");
    const h = el("h2", null, areaLabel(k));
    h.appendChild(el("small", null, all.filter((t) => t.status === "done").length + " de " + all.length + " completadas"));
    const list = el("div", "list");
    orderByDependencies(items).forEach(([t, depth]) => list.appendChild(taskRow(t, depth)));
    g.append(h, list); root.appendChild(g);
  });
}

async function setStatus(t, next) {
  if (!canEdit(t) || state.pending.has(t.id) || next === t.status) return;
  const prev = t.status;
  state.pending.add(t.id); t.status = next; render();
  try { await state.be.updateTask(t.id, { status: next }); toast("«" + t.title + "»: " + STATUS_LABEL[next]); }
  catch (e) { t.status = prev; toast(e.message, true); }
  finally { state.pending.delete(t.id); render(); }
}

/* ---------------------------- Diálogos ---------------------------- */
document.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", () => b.closest("dialog").close()));

let editing = null;
// Dependencias elegidas en el editor.
let draftDeps = [];
function renderDepPicker() {
  const list = $("task-deps"); list.textContent = "";
  draftDeps.map(taskById).filter(Boolean).forEach((d) => {
    const chip = el("span", "dep-chip", d.title);
    const x = el("button", null, "×"); x.type = "button"; x.setAttribute("aria-label", "Quitar dependencia " + d.title);
    x.addEventListener("click", () => { draftDeps = draftDeps.filter((id) => id !== d.id); renderDepPicker(); });
    chip.appendChild(x); list.appendChild(chip);
  });
  const sel = $("dep-add"); sel.textContent = "";
  const ph = el("option", null, draftDeps.length ? "Añadir otra tarea…" : "Elige una tarea…"); ph.value = ""; sel.appendChild(ph);
  // Ni ella misma, ni las ya elegidas, ni las que dependen de esta (crearía un ciclo).
  const options = state.tasks.filter((t) => (!editing || (t.id !== editing.id && !dependsOnId(t, editing.id))) && !draftDeps.includes(t.id));
  shownAreas().forEach((k) => {
    const inArea = options.filter((t) => areaKey(t) === k).sort(compareTasks);
    if (!inArea.length) return;
    const g = el("optgroup"); g.label = areaLabel(k);
    inArea.forEach((t) => { const o = el("option", null, t.title + (t.status === "done" ? " ✓" : "")); o.value = t.id; g.appendChild(o); });
    sel.appendChild(g);
  });
  sel.disabled = sel.options.length <= 1;
}
$("dep-add").addEventListener("change", (e) => {
  if (e.target.value) { draftDeps.push(e.target.value); renderDepPicker(); }
});
function openTask(t) {
  editing = t || null;
  const f = $("task-form");
  f.reset();
  $("task-dlg-title").textContent = t ? "Editar tarea" : "Nueva tarea";
  $("task-delete").hidden = !t;
  $("task-error").textContent = "";
  const ar = f.area; ar.textContent = "";
  const ph = el("option", null, "Elige un área…"); ph.value = ""; ph.disabled = true; ar.appendChild(ph);
  AREAS.forEach(([k, label]) => { const o = el("option", null, label); o.value = k; ar.appendChild(o); });
  const st = $("task-status"); st.textContent = "";
  STATUSES.forEach((s) => { const o = el("option", null, STATUS_LABEL[s]); o.value = s; st.appendChild(o); });
  const box = $("task-assignees"); box.textContent = "";
  state.users.filter((u) => u.active !== false || (t && (t.assignees || []).includes(u.uid)))
    .sort((a, b) => (a.displayName || "").localeCompare(b.displayName || "", "es"))
    .forEach((u) => {
      const l = el("label"); const c = el("input"); c.type = "checkbox"; c.name = "assignee"; c.value = u.uid;
      c.checked = !!t && (t.assignees || []).includes(u.uid);
      l.append(c, document.createTextNode(u.displayName || u.username)); box.appendChild(l);
    });
  if (t) {
    ar.value = areaKey(t) === OTHER ? "" : t.area; f.title.value = t.title || "";
    f.status.value = t.status || "todo"; f.effort.value = t.effort || ""; f.due.value = t.due || "";
    f.urgent.checked = !!t.urgent; f.notes.value = t.notes || "";
  } else {
    ar.value = state.area !== "all" && state.area !== OTHER ? state.area : "";
  }
  draftDeps = t && Array.isArray(t.dependsOn) ? t.dependsOn.filter((id) => taskById(id)) : [];
  renderDepPicker();
  $("dlg-task").showModal();
  f.title.focus();
}
$("btn-new-task").addEventListener("click", () => openTask(null));
$("task-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const f = ev.target;
  const data = {
    area: f.area.value, title: f.title.value.trim(),
    status: f.status.value, effort: f.effort.value, due: f.due.value || "",
    dependsOn: [...draftDeps], urgent: f.urgent.checked, notes: f.notes.value.trim(),
    assignees: [...f.querySelectorAll("input[name=assignee]:checked")].map((c) => c.value)
  };
  if (!data.title || !data.area) { $("task-error").textContent = "El título y el área son obligatorios."; return; }
  if (!editing || areaKey(editing) !== data.area) data.areaSince = Date.now();
  $("task-save").disabled = true;
  try {
    if (editing) await state.be.updateTask(editing.id, data); else await state.be.addTask(data);
    $("dlg-task").close(); toast(editing ? "Tarea guardada." : "Tarea creada.");
  } catch (e) { $("task-error").textContent = e.message; }
  finally { $("task-save").disabled = false; }
});
// Borra varias tareas y quita sus ids de las dependencias de las demás.
async function deleteTasks(ids) {
  const gone = new Set(ids);
  for (const id of ids) await state.be.deleteTask(id);
  const touched = state.tasks.filter((x) => !gone.has(x.id) && Array.isArray(x.dependsOn) && x.dependsOn.some((id) => gone.has(id)));
  await Promise.all(touched.map((x) => state.be.updateTask(x.id, { dependsOn: x.dependsOn.filter((id) => !gone.has(id)) })));
  ids.forEach((id) => ovSel.delete(id));
}
function dependentsNote(ids) {
  const gone = new Set(ids);
  const n = state.tasks.filter((x) => !gone.has(x.id) && Array.isArray(x.dependsOn) && x.dependsOn.some((id) => gone.has(id))).length;
  return n ? "\n\n" + n + (n === 1 ? " tarea dependía" : " tareas dependían") + " de ellas; dejarán de hacerlo." : "";
}
async function removeTask(t) {
  if (!confirm("¿Eliminar la tarea «" + t.title + "»? No se puede deshacer." + dependentsNote([t.id]))) return false;
  try { await deleteTasks([t.id]); toast("Tarea eliminada."); return true; }
  catch (e) { toast(e.message, true); return false; }
}

/* Resumen de todas las tareas (desplegable, solo administración) */
const ovSel = new Set();
function renderOverview() {
  $("overview").hidden = !isAdmin();
  if (!isAdmin()) return;
  [...ovSel].forEach((id) => { if (!taskById(id)) ovSel.delete(id); });
  const all = [];
  shownAreas().forEach((k) => orderByDependencies(state.tasks.filter((t) => areaKey(t) === k).sort(compareTasks)).forEach(([t]) => all.push(t)));
  $("ov-count").textContent = all.length;
  $("ov-count").classList.toggle("zero", !all.length);
  const ul = $("ov-list"); ul.textContent = "";
  if (!all.length) { const li = el("li"); li.appendChild(el("span", "ov-meta", "No hay tareas.")); ul.appendChild(li); }
  all.forEach((t) => {
    const li = el("li", t.status === "done" ? "is-done" : "");
    const c = el("input"); c.type = "checkbox"; c.checked = ovSel.has(t.id);
    c.setAttribute("aria-label", "Seleccionar «" + t.title + "»");
    c.addEventListener("change", () => { c.checked ? ovSel.add(t.id) : ovSel.delete(t.id); syncOverviewBar(all); });
    const title = el("span", "ov-title", t.title); title.title = t.title;
    const extra = STATUS_LABEL[t.status] + (t.due ? " · " + new Date(t.due + "T00:00:00").toLocaleDateString("es-ES", { day: "numeric", month: "short" }) : "") + (isOverdue(t) ? " · vencida" : "");
    const del = el("button", "ov-del", "×"); del.type = "button"; del.title = "Eliminar";
    del.setAttribute("aria-label", "Eliminar «" + t.title + "»");
    del.addEventListener("click", () => removeTask(t));
    li.append(c, title, el("span", "ov-meta", areaLabel(areaKey(t))), el("span", "ov-meta", extra), del);
    ul.appendChild(li);
  });
  syncOverviewBar(all);
}
function syncOverviewBar(all) {
  const n = ovSel.size;
  $("ov-delete").disabled = !n;
  $("ov-delete").textContent = n ? "Eliminar seleccionadas (" + n + ")" : "Eliminar seleccionadas";
  $("ov-all").checked = !!all.length && n === all.length;
  $("ov-all").indeterminate = n > 0 && n < all.length;
}
// Botón de arriba a la derecha que abre la lista.
function setOverviewOpen(open) {
  $("ov-panel").hidden = !open;
  $("ov-toggle").setAttribute("aria-expanded", String(open));
}
$("ov-toggle").addEventListener("click", () => setOverviewOpen($("ov-panel").hidden));
document.addEventListener("click", (e) => {
  // Los confirm() y la propia lista no deben cerrarla.
  if (!$("ov-panel").hidden && e.target.isConnected && !$("overview").contains(e.target)) setOverviewOpen(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("ov-panel").hidden) { setOverviewOpen(false); $("ov-toggle").focus(); }
});
$("ov-all").addEventListener("change", (e) => {
  if (e.target.checked) state.tasks.forEach((t) => ovSel.add(t.id)); else ovSel.clear();
  renderOverview();
});
$("ov-delete").addEventListener("click", async () => {
  const ids = [...ovSel].filter(taskById);
  if (!ids.length) return;
  if (!confirm("¿Eliminar " + (ids.length === 1 ? "1 tarea" : ids.length + " tareas") + "? No se puede deshacer." + dependentsNote(ids))) return;
  $("ov-delete").disabled = true;
  try { await deleteTasks(ids); toast(ids.length === 1 ? "Tarea eliminada." : ids.length + " tareas eliminadas."); }
  catch (e) { toast(e.message, true); }
  finally { renderOverview(); }
});
$("task-delete").addEventListener("click", async () => {
  if (editing && await removeTask(editing)) $("dlg-task").close();
});

/* Equipo */
function renderUsers() {
  const ul = $("users-list"); ul.textContent = "";
  [...state.users].sort((a, b) => (b.role === "admin") - (a.role === "admin") || (a.displayName || "").localeCompare(b.displayName || "", "es"))
    .forEach((u) => {
      const li = el("li", u.active === false ? "off" : "");
      const n = el("div", "u-name", u.displayName || u.username);
      n.appendChild(el("small", null, "@" + u.username + (u.role === "admin" ? " · administración" : u.active === false ? " · desactivada" : "")));
      const open = state.tasks.filter((t) => (t.assignees || []).includes(u.uid) && t.status !== "done").length;
      li.append(n, el("span", "tag", open + " abiertas"));
      if (u.role !== "admin") {
        const b = el("button", "btn btn--ghost", u.active === false ? "Reactivar" : "Desactivar"); b.type = "button";
        b.addEventListener("click", async () => {
          b.disabled = true;
          try { await state.be.updateUser(u.uid, { active: u.active === false }); }
          catch (e) { toast(e.message, true); b.disabled = false; }
        });
        const del = el("button", "btn btn--danger", "Eliminar"); del.type = "button";
        del.addEventListener("click", async () => {
          const assigned = state.tasks.filter((t) => (t.assignees || []).includes(u.uid)).length;
          const name = u.displayName || u.username;
          if (!confirm("¿Eliminar a " + name + " (@" + u.username + ") del equipo?\n\nPerderá el acceso al momento" +
            (assigned ? " y se le quitará de " + assigned + (assigned === 1 ? " tarea asignada" : " tareas asignadas") + " (las tareas se conservan)" : "") +
            ". No se puede deshacer.")) return;
          del.disabled = true; b.disabled = true;
          try { await state.be.deleteUser(u.uid); toast(name + " ya no forma parte del equipo."); }
          catch (e) { toast(e.message, true); del.disabled = false; b.disabled = false; }
        });
        li.append(b, del);
      }
      ul.appendChild(li);
    });
}
$("btn-users").addEventListener("click", () => { renderUsers(); $("user-error").textContent = ""; $("dlg-users").showModal(); });
$("user-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const f = ev.target;
  const username = normalizeUsername(f.username.value);
  const displayName = f.displayName.value.trim();
  const password = f.password.value;
  const err = $("user-error");
  if (!validUsername(username)) { err.textContent = "Usuario no válido: 3 a 30 caracteres, minúsculas, números, punto, guion o guion bajo."; return; }
  if (!displayName) { err.textContent = "Escribe un nombre visible."; return; }
  if (password.length < 6) { err.textContent = "La contraseña debe tener al menos 6 caracteres."; return; }
  if (state.users.some((u) => u.username === username)) { err.textContent = "Ese nombre de usuario ya existe."; return; }
  const btn = f.querySelector("button[type=submit]"); btn.disabled = true; err.textContent = "";
  try { await state.be.createUser(username, displayName, password); f.reset(); toast(displayName + " ya puede entrar como «" + username + "»."); }
  catch (e) { err.textContent = e.message; }
  finally { btn.disabled = false; }
});

/* Suscriptores y opiniones (solo administración) */
const fmtDate = (v) => { const ms = tsMillis(v); return ms ? new Date(ms).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" }) : ""; };
const byNewest = (a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt);
function setBadge(id, n) { const b = $(id); b.textContent = n; b.classList.toggle("zero", !n); }
function emptyRow(ul, text) { const li = el("li"); li.appendChild(el("span", "empty-row", text)); ul.appendChild(li); }

function renderSubs() {
  const list = [...state.subs].sort(byNewest);
  setBadge("subs-count", list.length);
  $("subs-summary").textContent = list.length === 1 ? "1 persona apuntada." : list.length + " personas apuntadas.";
  const ul = $("subs-list"); ul.textContent = "";
  if (!list.length) return emptyRow(ul, "Todavía no se ha apuntado nadie.");
  list.forEach((s) => {
    const li = el("li");
    const head = el("div", "i-head", s.name || "—");
    head.appendChild(el("small", null, s.email + " · " + (s.lang || "").toUpperCase() + " · " + fmtDate(s.createdAt)));
    const acts = el("div", "i-actions");
    const del = el("button", "edit", "Borrar"); del.type = "button";
    del.addEventListener("click", async () => {
      if (!confirm("¿Borrar a " + s.email + " de la lista? No se puede deshacer.")) return;
      try { await state.be.deleteInboxItem("subscribers", s.id); } catch (e) { toast(e.message, true); }
    });
    acts.appendChild(del); li.append(head, acts); ul.appendChild(li);
  });
}
$("btn-subs").addEventListener("click", () => { renderSubs(); $("dlg-subs").showModal(); });
$("subs-copy").addEventListener("click", async () => {
  const text = state.subs.map((s) => s.email).join(", ");
  try { await navigator.clipboard.writeText(text); toast(state.subs.length + " emails copiados."); }
  catch (e) { prompt("Copia los emails:", text); }
});
$("subs-csv").addEventListener("click", () => {
  const q = (v) => '"' + String(v ?? "").replace(/"/g, '""') + '"';
  const rows = [["nombre", "email", "idioma", "fecha"]].concat([...state.subs].sort(byNewest).map((s) => [s.name, s.email, s.lang, fmtDate(s.createdAt)]));
  const blob = new Blob(["﻿" + rows.map((r) => r.map(q).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = el("a"); a.href = URL.createObjectURL(blob); a.download = "suscriptores-weeping-rose.csv"; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

let fbFilter = "unread";
function renderFeedback() {
  const unread = state.feedback.filter((f) => !f.read).length;
  setBadge("fb-count", unread);
  const fbox = $("fb-filter"); fbox.textContent = "";
  [["unread", "Sin leer (" + unread + ")"], ["all", "Todas (" + state.feedback.length + ")"]].forEach(([v, label]) => {
    const b = el("button", "chip", label); b.type = "button";
    b.setAttribute("aria-pressed", String(fbFilter === v));
    b.addEventListener("click", () => { fbFilter = v; renderFeedback(); });
    fbox.appendChild(b);
  });
  const ul = $("fb-list"); ul.textContent = "";
  const list = state.feedback.filter((f) => fbFilter === "all" || !f.read).sort(byNewest);
  if (!list.length) return emptyRow(ul, fbFilter === "unread" ? "No hay opiniones sin leer." : "Todavía no hay opiniones.");
  list.forEach((f) => {
    const li = el("li", f.read ? "" : "unread");
    const head = el("div", "i-head", f.name || "Anónimo");
    if (f.rating) head.appendChild(el("small", "i-stars", "★".repeat(f.rating) + "☆".repeat(5 - f.rating)));
    head.appendChild(el("small", null, (f.lang || "").toUpperCase() + " · " + fmtDate(f.createdAt)));
    const acts = el("div", "i-actions");
    const mark = el("button", "edit", f.read ? "Marcar sin leer" : "Marcar leída"); mark.type = "button";
    mark.addEventListener("click", async () => { try { await state.be.markFeedback(f.id, !f.read); } catch (e) { toast(e.message, true); } });
    const del = el("button", "edit", "Borrar"); del.type = "button";
    del.addEventListener("click", async () => {
      if (!confirm("¿Borrar esta opinión? No se puede deshacer.")) return;
      try { await state.be.deleteInboxItem("feedback", f.id); } catch (e) { toast(e.message, true); }
    });
    acts.append(mark, del);
    li.append(head, acts, el("p", "i-msg", f.message));
    ul.appendChild(li);
  });
}
$("btn-feedback").addEventListener("click", () => { fbFilter = state.feedback.some((f) => !f.read) ? "unread" : "all"; renderFeedback(); $("dlg-feedback").showModal(); });

/* Contraseña */
$("btn-password").addEventListener("click", () => { $("password-form").reset(); $("password-error").textContent = ""; $("dlg-password").showModal(); });
$("password-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const f = ev.target, err = $("password-error");
  if (f.next.value.length < 6) { err.textContent = "La contraseña debe tener al menos 6 caracteres."; return; }
  if (f.next.value !== f.repeat.value) { err.textContent = "Las contraseñas nuevas no coinciden."; return; }
  try { await state.be.changePassword(f.current.value, f.next.value); $("dlg-password").close(); toast("Contraseña cambiada."); }
  catch (e) { err.textContent = e.message; }
});

/* ---------------------------- Sesión ---------------------------- */
$("login-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const f = ev.target, err = $("login-error"), btn = f.querySelector("button");
  err.textContent = "";
  if (!f.username.value.trim() || !f.password.value) { err.textContent = "Escribe tu usuario y tu contraseña."; return; }
  btn.disabled = true;
  try { await state.be.signIn(f.username.value, f.password.value); f.password.value = ""; }
  catch (e) { err.textContent = e.message; }
  finally { btn.disabled = false; }
});
$("btn-logout").addEventListener("click", () => state.be.signOut());
// Vuelve a pintar cada 5 minutos para que las tareas pasen a "vencidas" sin recargar.
setInterval(render, 5 * 60 * 1000);
$("q").addEventListener("input", (e) => { state.q = e.target.value.trim().toLowerCase(); render(); });

function onSignedIn(me) {
  state.me = me;
  $("who-name").textContent = "";
  $("who-name").append(document.createTextNode("Hola, "), el("b", null, me.displayName || me.username), document.createTextNode(me.role === "admin" ? " · administración" : ""));
  $("admin-actions").hidden = me.role !== "admin";
  $("lede").textContent = me.role === "admin"
    ? "Gestionas todas las tareas y el equipo. Cada persona solo puede cambiar el estado de sus propias tareas."
    : "Cambia el estado de tus tareas con el selector de la izquierda. Cuando termines una, pásala a «Esperando validación».";
  show("view-app");
  const onErr = (msg) => toast(msg, true);
  state.unsub.push(state.be.watchUsers((u) => { state.users = u; render(); if ($("dlg-users").open) renderUsers(); }, onErr));
  state.unsub.push(state.be.watchTasks((t) => { state.tasks = t; render(); }, onErr));
  if (me.role === "admin") {
    state.unsub.push(state.be.watchInbox("subscribers", (l) => { state.subs = l; renderSubs(); }, onErr));
    state.unsub.push(state.be.watchInbox("feedback", (l) => { state.feedback = l; renderFeedback(); }, onErr));
  }
}
function onSignedOut(msg) {
  state.unsub.forEach((u) => u && u()); state.unsub = [];
  state.me = null; state.users = []; state.tasks = []; state.subs = []; state.feedback = [];
  document.querySelectorAll("dialog[open]").forEach((d) => d.close());
  show("view-login");
  $("login-error").textContent = msg || "";
}

(async function start() {
  try { state.be = await createBackend(); }
  catch (e) { show("view-unconfigured"); return; }
  if (!state.be) { show("view-unconfigured"); return; }
  if (state.be.mode === "demo") {
    $("demo-banner").hidden = false;
    $("btn-reset-demo").addEventListener("click", () => { state.be.resetDemo(); toast("Demo restablecida."); });
  }
  state.be.onAuth((me, msg) => { if (me) { if (!state.me || state.me.uid !== me.uid) { onSignedOut(); onSignedIn(me); } } else onSignedOut(msg); });
})();
