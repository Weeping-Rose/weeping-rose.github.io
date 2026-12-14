// Capa de datos del panel de tareas.
// - FirebaseBackend: producción (Firebase Auth + Firestore). Los permisos reales
//   los impone firestore.rules; aquí solo se reflejan para la interfaz.
// - DemoBackend: datos en localStorage para probar el panel sin Firebase
//   (solo en localhost o con ?demo en la URL). Imita las mismas reglas.
import { firebaseConfig, USER_DOMAIN, ADMIN_USERNAME } from "./firebase-config.js";

const FB = "https://www.gstatic.com/firebasejs/11.0.2/";
export const STATUSES = ["todo", "progress", "review", "done"];
const USERNAME_RE = /^[a-z0-9._-]{3,30}$/;

export function normalizeUsername(u) { return String(u || "").trim().toLowerCase(); }
export function validUsername(u) { return USERNAME_RE.test(u); }
const emailOf = (u) => normalizeUsername(u) + "@" + USER_DOMAIN;

function friendlyError(e) {
  const code = (e && e.code) || "";
  if (/invalid-credential|wrong-password|user-not-found|invalid-email/.test(code)) return "Usuario o contraseña incorrectos.";
  if (/too-many-requests/.test(code)) return "Demasiados intentos. Espera unos minutos y vuelve a probar.";
  if (/email-already-in-use/.test(code)) return "Ese nombre de usuario ya existe o se usó antes. Elige otro, o bórralo también en Firebase (Authentication → Usuarios) para reutilizarlo.";
  if (/weak-password/.test(code)) return "La contraseña debe tener al menos 6 caracteres.";
  if (/permission-denied/.test(code)) return "No tienes permiso para hacer esto.";
  if (/requires-recent-login/.test(code)) return "Vuelve a iniciar sesión e inténtalo otra vez.";
  if (/network/.test(code)) return "Sin conexión. Revisa tu red.";
  return (e && e.message) || "Algo ha fallado.";
}
export class BackendError extends Error {}
const wrap = (e) => (e instanceof BackendError ? e : new BackendError(friendlyError(e)));

/* ------------------------------------------------------------------ */
/* Firebase                                                            */
/* ------------------------------------------------------------------ */
async function createFirebaseBackend() {
  const [appMod, authMod, fsMod] = await Promise.all([
    import(FB + "firebase-app.js"), import(FB + "firebase-auth.js"), import(FB + "firebase-firestore.js")
  ]);
  const { initializeApp, deleteApp } = appMod;
  const A = authMod, F = fsMod;
  const app = initializeApp(firebaseConfig);
  const auth = A.getAuth(app);
  const db = F.getFirestore(app);
  let me = null;

  async function loadProfile(user) {
    const username = (user.email || "").split("@")[0];
    const ref = F.doc(db, "users", user.uid);
    let snap = await F.getDoc(ref).catch(() => null);
    if (username === ADMIN_USERNAME) {
      if (!snap || !snap.exists()) {
        const data = { username, displayName: "KaalaBaloo", role: "admin", active: true, createdAt: F.serverTimestamp() };
        await F.setDoc(ref, data);
        snap = await F.getDoc(ref);
      }
      return { uid: user.uid, username, ...snap.data(), role: "admin" };
    }
    if (!snap || !snap.exists() || snap.data().active !== true) return null;
    return { uid: user.uid, username, ...snap.data(), role: "member" };
  }

  return {
    mode: "firebase",
    onAuth(cb) {
      return A.onAuthStateChanged(auth, async (user) => {
        if (!user) { me = null; cb(null); return; }
        try {
          me = await loadProfile(user);
          if (!me) {
            await A.signOut(auth);
            cb(null, "Esta cuenta no está autorizada o ha sido desactivada.");
            return;
          }
          cb(me);
        } catch (e) { cb(null, friendlyError(e)); }
      });
    },
    async signIn(username, password) {
      try { await A.signInWithEmailAndPassword(auth, emailOf(username), password); }
      catch (e) { throw wrap(e); }
    },
    signOut() { return A.signOut(auth); },
    async changePassword(current, next) {
      try {
        const cred = A.EmailAuthProvider.credential(auth.currentUser.email, current);
        await A.reauthenticateWithCredential(auth.currentUser, cred);
        await A.updatePassword(auth.currentUser, next);
      } catch (e) { throw wrap(e); }
    },
    watchUsers(cb, onErr) {
      return F.onSnapshot(F.collection(db, "users"),
        (s) => cb(s.docs.map((d) => ({ uid: d.id, ...d.data() }))),
        (e) => onErr && onErr(friendlyError(e)));
    },
    watchTasks(cb, onErr) {
      return F.onSnapshot(F.collection(db, "tasks"),
        (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
        (e) => onErr && onErr(friendlyError(e)));
    },
    async createUser(username, displayName, password) {
      // Se usa una segunda instancia de Firebase para no cerrar la sesión de la administración.
      const second = initializeApp(firebaseConfig, "alta-" + Date.now());
      try {
        const sAuth = A.getAuth(second);
        const cred = await A.createUserWithEmailAndPassword(sAuth, emailOf(username), password);
        await A.signOut(sAuth);
        await F.setDoc(F.doc(db, "users", cred.user.uid), {
          username, displayName, role: "member", active: true, createdAt: F.serverTimestamp()
        });
      } catch (e) { throw wrap(e); }
      finally { deleteApp(second).catch(() => {}); }
    },
    async updateUser(uid, patch) {
      try { await F.updateDoc(F.doc(db, "users", uid), patch); } catch (e) { throw wrap(e); }
    },
    // Borra el perfil (sin él no puede entrar) y lo quita de las tareas asignadas.
    // La cuenta de acceso de Firebase sigue existiendo, pero ya no da acceso a nada.
    async deleteUser(uid) {
      try {
        const tasks = await F.getDocs(F.query(F.collection(db, "tasks"), F.where("assignees", "array-contains", uid)));
        const docs = tasks.docs;
        for (let i = 0; i < Math.max(docs.length, 1); i += 400) {
          const batch = F.writeBatch(db);
          docs.slice(i, i + 400).forEach((d) => batch.update(d.ref, {
            assignees: F.arrayRemove(uid), updatedAt: F.serverTimestamp(), updatedBy: me.uid, updatedByName: me.displayName
          }));
          if (i + 400 >= docs.length) batch.delete(F.doc(db, "users", uid));
          await batch.commit();
        }
      } catch (e) { throw wrap(e); }
    },
    async addTask(data) {
      try {
        await F.addDoc(F.collection(db, "tasks"), {
          ...data, createdAt: F.serverTimestamp(), updatedAt: F.serverTimestamp(),
          updatedBy: me.uid, updatedByName: me.displayName
        });
      } catch (e) { throw wrap(e); }
    },
    async updateTask(id, patch) {
      try {
        await F.updateDoc(F.doc(db, "tasks", id), {
          ...patch, updatedAt: F.serverTimestamp(), updatedBy: me.uid, updatedByName: me.displayName
        });
      } catch (e) { throw wrap(e); }
    },
    async deleteTask(id) {
      try { await F.deleteDoc(F.doc(db, "tasks", id)); } catch (e) { throw wrap(e); }
    },
    // Bandejas públicas (solo administración)
    watchInbox(name, cb, onErr) {
      return F.onSnapshot(F.collection(db, name),
        (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
        (e) => onErr && onErr(friendlyError(e)));
    },
    async deleteInboxItem(name, id) {
      try { await F.deleteDoc(F.doc(db, name, id)); } catch (e) { throw wrap(e); }
    },
    async markFeedback(id, read) {
      try { await F.updateDoc(F.doc(db, "feedback", id), { read }); } catch (e) { throw wrap(e); }
    },
  };
}

/* ------------------------------------------------------------------ */
/* Demo (localStorage)                                                 */
/* ------------------------------------------------------------------ */
function createDemoBackend() {
  const KEY = "wr-tareas-demo-v3";
  const SESSION = "wr-tareas-demo-session";
  const PUB = "wr-demo-public"; // lo que escriben los formularios públicos en modo demo
  const inboxListeners = new Set();
  const listeners = { auth: new Set(), users: new Set(), tasks: new Set() };
  const uid = () => Math.random().toString(36).slice(2, 12);

  function seed() {
    const admin = { uid: "u-admin", username: ADMIN_USERNAME, displayName: "KaalaBaloo", role: "admin", active: true, password: "demo1234" };
    const ana = { uid: "u-ana", username: "ana", displayName: "Ana", role: "member", active: true, password: "demo1234" };
    const leo = { uid: "u-leo", username: "leo", displayName: "Leo", role: "member", active: true, password: "demo1234" };
    let seq = 0;
    const day = (n) => { const d = new Date(Date.now() + n * 86400000); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
    const t = (title, area, assignees, status, extra) => ({ id: uid(), title, area, assignees, status, urgent: false, effort: "S", due: "", dependsOn: [], notes: "", areaSince: Date.now() + seq++, updatedAt: Date.now(), ...extra });
    return {
      users: [admin, ana, leo],
      tasks: [
        t("Esc reanuda desde la pausa", "bugs", ["u-ana"], "progress", { id: "t-esc", notes: "Sobrescribir OnKeyDown en el widget de pausa.", due: day(-2) }),
        t("Menú de pausa completo", "bugs", ["u-ana"], "todo", { dependsOn: ["t-esc"], due: day(5) }),
        t("Gamma y exposición", "arte", ["u-leo"], "review", { urgent: true }),
        t("Música separada de los efectos", "audio", ["u-admin", "u-leo"], "done", { due: day(-10) }),
        t("Tráiler", "marketing", ["u-admin"], "todo", { id: "t-trailer", effort: "M", due: day(1) }),
        t("Subir el tráiler a Steam", "marketing", ["u-admin"], "todo", { dependsOn: ["t-trailer"], due: day(3) }),
        t("Grafo de superficies precalculado", "programacion", [], "todo", { effort: "L" }),
        t("Introducción de 2-3 líneas", "diseno", ["u-ana"], "todo", { due: day(14) }),
        t("Estamina por capas", "ux", ["u-leo"], "progress", { effort: "M", due: day(0) })
      ]
    };
  }
  function load() {
    try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.users && d.tasks) return d; } catch (e) {}
    const d = seed(); localStorage.setItem(KEY, JSON.stringify(d)); return d;
  }
  let data = load();
  const save = () => { localStorage.setItem(KEY, JSON.stringify(data)); emit(); };
  const publicUser = (u) => { const { password, ...rest } = u; return rest; };
  const current = () => {
    const id = sessionStorage.getItem(SESSION);
    const u = data.users.find((x) => x.uid === id);
    return u && u.active ? publicUser(u) : null;
  };
  const emit = () => {
    const me = current();
    listeners.users.forEach((cb) => cb(me ? data.users.map(publicUser) : []));
    listeners.tasks.forEach((cb) => cb(me ? data.tasks.map((t) => ({ ...t })) : []));
  };
  window.addEventListener("storage", (e) => { if (e.key === KEY) { data = load(); emit(); } });
  const need = (cond) => { if (!cond) throw new BackendError("No tienes permiso para hacer esto."); };
  const isAdmin = () => { const me = current(); return !!me && me.role === "admin"; };
  const tick = () => new Promise((r) => setTimeout(r, 120));

  return {
    mode: "demo",
    onAuth(cb) { listeners.auth.add(cb); setTimeout(() => cb(current()), 0); return () => listeners.auth.delete(cb); },
    async signIn(username, password) {
      await tick();
      const u = data.users.find((x) => x.username === normalizeUsername(username));
      if (!u || u.password !== password) throw new BackendError("Usuario o contraseña incorrectos.");
      if (!u.active) throw new BackendError("Esta cuenta no está autorizada o ha sido desactivada.");
      sessionStorage.setItem(SESSION, u.uid);
      listeners.auth.forEach((cb) => cb(current()));
    },
    async signOut() { sessionStorage.removeItem(SESSION); listeners.auth.forEach((cb) => cb(null)); },
    async changePassword(cur, next) {
      await tick();
      const u = data.users.find((x) => x.uid === current().uid);
      if (u.password !== cur) throw new BackendError("Usuario o contraseña incorrectos.");
      if (next.length < 6) throw new BackendError("La contraseña debe tener al menos 6 caracteres.");
      u.password = next; save();
    },
    watchUsers(cb) { listeners.users.add(cb); setTimeout(emit, 0); return () => listeners.users.delete(cb); },
    watchTasks(cb) { listeners.tasks.add(cb); setTimeout(emit, 0); return () => listeners.tasks.delete(cb); },
    async createUser(username, displayName, password) {
      await tick(); need(isAdmin());
      if (data.users.some((x) => x.username === username)) throw new BackendError("Ese nombre de usuario ya existe.");
      if (password.length < 6) throw new BackendError("La contraseña debe tener al menos 6 caracteres.");
      data.users.push({ uid: "u-" + uid(), username, displayName, role: "member", active: true, password }); save();
    },
    async updateUser(id, patch) {
      await tick(); need(isAdmin());
      Object.assign(data.users.find((x) => x.uid === id), patch); save();
    },
    async deleteUser(id) {
      await tick(); need(isAdmin());
      const u = data.users.find((x) => x.uid === id); need(!!u && u.role !== "admin");
      data.users = data.users.filter((x) => x.uid !== id);
      data.tasks.forEach((t) => { if ((t.assignees || []).includes(id)) t.assignees = t.assignees.filter((a) => a !== id); });
      save();
    },
    async addTask(t) {
      await tick(); need(isAdmin()); need(STATUSES.includes(t.status));
      const me = current();
      data.tasks.push({ ...t, id: uid(), updatedAt: Date.now(), updatedBy: me.uid, updatedByName: me.displayName }); save();
    },
    async updateTask(id, patch) {
      await tick();
      const me = current(); need(!!me);
      const t = data.tasks.find((x) => x.id === id); need(!!t);
      if (me.role !== "admin") {
        need((t.assignees || []).includes(me.uid));
        need(Object.keys(patch).every((k) => k === "status"));
      }
      if ("status" in patch) need(STATUSES.includes(patch.status));
      Object.assign(t, patch, { updatedAt: Date.now(), updatedBy: me.uid, updatedByName: me.displayName }); save();
    },
    async deleteTask(id) { await tick(); need(isAdmin()); data.tasks = data.tasks.filter((x) => x.id !== id); save(); },
    watchInbox(name, cb) {
      const read = () => { let d = {}; try { d = JSON.parse(localStorage.getItem(PUB)) || {}; } catch (e) {} return d; };
      const fire = () => cb(isAdmin() ? (read()[name] || []).map((x) => ({ ...x })) : []);
      const onStorage = (e) => { if (e.key === PUB) fire(); };
      inboxListeners.add(fire); window.addEventListener("storage", onStorage); setTimeout(fire, 0);
      return () => { inboxListeners.delete(fire); window.removeEventListener("storage", onStorage); };
    },
    async deleteInboxItem(name, id) {
      await tick(); need(isAdmin());
      const d = JSON.parse(localStorage.getItem(PUB) || "{}");
      d[name] = (d[name] || []).filter((x) => x.id !== id);
      localStorage.setItem(PUB, JSON.stringify(d)); inboxListeners.forEach((f) => f());
    },
    async markFeedback(id, read) {
      await tick(); need(isAdmin());
      const d = JSON.parse(localStorage.getItem(PUB) || "{}");
      const it = (d.feedback || []).find((x) => x.id === id); if (it) it.read = read;
      localStorage.setItem(PUB, JSON.stringify(d)); inboxListeners.forEach((f) => f());
    },
    resetDemo() { localStorage.removeItem(KEY); data = load(); emit(); }
  };
}

export async function createBackend() {
  const params = new URLSearchParams(location.search);
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || location.protocol === "file:";
  if (firebaseConfig.apiKey && !params.has("demo")) return createFirebaseBackend();
  if (local || params.has("demo")) return createDemoBackend();
  return null;
}
