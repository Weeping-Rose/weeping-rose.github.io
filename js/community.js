// Formularios públicos: aviso de lanzamiento y bandeja de opiniones.
// Se guardan en Firestore (colecciones "subscribers" y "feedback"); solo la
// administración puede leerlos, desde el panel /tareas/.
// Sin Firebase configurado: en localhost se guardan en el navegador (modo demo);
// en la web publicada los formularios avisan de que aún no están disponibles.
import { firebaseConfig, FEEDBACK_DOC_URL } from "../tareas/firebase-config.js";

const FB = "https://www.gstatic.com/firebasejs/11.0.2/";
const DEMO_KEY = "wr-demo-public";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const lang = () => (document.documentElement.getAttribute("data-lang") === "es" ? "es" : "en");
const T = {
  sending: { en: "Sending…", es: "Enviando…" },
  subOk: { en: "Done! We'll email you when Weeping Rose launches.", es: "¡Listo! Te escribiremos cuando salga Weeping Rose." },
  subDup: { en: "You were already on the list.", es: "Ya estabas en la lista." },
  fbOk: { en: "Thank you! The team will read it.", es: "¡Gracias! El equipo lo leerá." },
  name: { en: "Please write your name.", es: "Escribe tu nombre." },
  email: { en: "That email doesn't look right.", es: "Ese email no parece correcto." },
  consent: { en: "Please tick the box to agree.", es: "Marca la casilla para aceptar." },
  message: { en: "Write a few words first.", es: "Escribe unas palabras primero." },
  off: { en: "This form isn't available yet. Write to kaalabaloo.contact@gmail.com.", es: "Este formulario aún no está disponible. Escríbenos a kaalabaloo.contact@gmail.com." },
  fail: { en: "Something went wrong. Please try again.", es: "Algo ha fallado. Inténtalo de nuevo." }
};
const t = (k) => T[k][lang()];

// Enlace del doc de opiniones
const docLink = document.getElementById("feedback-doc-link");
if (docLink && FEEDBACK_DOC_URL) { docLink.href = FEEDBACK_DOC_URL; docLink.target = "_blank"; docLink.rel = "noopener"; }

let storePromise = null;
function store() {
  if (storePromise) return storePromise;
  storePromise = (async () => {
    if (firebaseConfig.apiKey) {
      const [{ initializeApp }, F] = await Promise.all([import(FB + "firebase-app.js"), import(FB + "firebase-firestore.js")]);
      const db = F.getFirestore(initializeApp(firebaseConfig, "public"));
      return {
        // El id es un hash del email: así un mismo email no se apunta dos veces.
        async subscribe(d, id) { await F.setDoc(F.doc(db, "subscribers", id), { ...d, createdAt: F.serverTimestamp() }); },
        async feedback(d) { await F.addDoc(F.collection(db, "feedback"), { ...d, createdAt: F.serverTimestamp() }); }
      };
    }
    if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) {
      const load = () => { try { return JSON.parse(localStorage.getItem(DEMO_KEY)) || {}; } catch (e) { return {}; } };
      const put = (k, item) => { const d = load(); d[k] = d[k] || []; d[k].push(item); localStorage.setItem(DEMO_KEY, JSON.stringify(d)); };
      return {
        async subscribe(d, id) {
          if ((load().subscribers || []).some((s) => s.id === id)) { const e = new Error("dup"); e.code = "permission-denied"; throw e; }
          put("subscribers", { ...d, id, createdAt: Date.now() });
        },
        async feedback(d) { put("feedback", { ...d, id: Math.random().toString(36).slice(2), createdAt: Date.now() }); }
      };
    }
    return null;
  })();
  return storePromise;
}

async function emailId(email) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(email));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function wire(form, handler) {
  if (!form) return;
  const msg = form.querySelector(".form-msg");
  const btn = form.querySelector("button[type=submit]");
  const say = (text, ok) => { msg.textContent = text; msg.className = "form-msg" + (ok ? " ok" : text ? " bad" : ""); };
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (form.website.value) { form.reset(); say(t("fbOk"), true); return; } // trampa para bots
    btn.disabled = true; say(t("sending"));
    try {
      const s = await store();
      if (!s) { say(t("off")); return; }
      const ok = await handler(s, say);
      if (ok) { form.reset(); say(t(ok), true); }
    } catch (e) {
      say(t("fail"));
    } finally { btn.disabled = false; }
  });
}

wire(document.getElementById("subscribe-form"), async (s, say) => {
  const f = document.getElementById("subscribe-form");
  const name = f.name.value.trim(), email = f.email.value.trim().toLowerCase();
  if (!name) { say(t("name")); return null; }
  if (!EMAIL_RE.test(email) || email.length > 120) { say(t("email")); return null; }
  if (!f.consent.checked) { say(t("consent")); return null; }
  try { await s.subscribe({ name: name.slice(0, 80), email, lang: lang(), consent: true }, await emailId(email)); }
  catch (e) { if (e && e.code === "permission-denied") return "subDup"; throw e; }
  return "subOk";
});

wire(document.getElementById("feedback-form"), async (s, say) => {
  const f = document.getElementById("feedback-form");
  const message = f.message.value.trim();
  if (message.length < 3) { say(t("message")); return null; }
  const r = f.querySelector("input[name=rating]:checked");
  await s.feedback({ name: f.name.value.trim().slice(0, 80), message: message.slice(0, 2000), rating: r ? Number(r.value) : 0, lang: lang() });
  return "fbOk";
});
