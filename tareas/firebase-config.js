// Configuración de Firebase para el panel de tareas.
// Copia aquí los valores de: Consola de Firebase > Configuración del proyecto > Tus apps > App web.
// Estos valores NO son secretos: la seguridad la ponen las reglas de firestore.rules.
// Mientras apiKey esté vacío, el panel solo funciona en modo demo (localhost o ?demo).
export const firebaseConfig = {
  apiKey: "",
  authDomain: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: ""
};

// Los usuarios entran con nombre de usuario; por dentro se convierten en
// <usuario>@<USER_DOMAIN>. No se envía ningún correo a esta dirección.
// Si lo cambias, cámbialo también en firestore.rules.
export const USER_DOMAIN = "weepingrose.invalid";

// Única cuenta con permisos de administración.
export const ADMIN_USERNAME = "kaalabaloo";

// Enlace del doc de opiniones (el mismo al que lleva el QR "Played it? Tell us!").
// Si se deja vacío, el botón lleva al formulario de opiniones de la propia web.
export const FEEDBACK_DOC_URL = "";
