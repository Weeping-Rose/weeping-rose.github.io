# Weeping Rose · web

Web oficial de Weeping Rose (inglés y español), lista para GitHub Pages.

| Ruta | Qué es |
| --- | --- |
| `index.html`, `css/`, `js/main.js`, `assets/` | Web pública |
| `js/community.js` | Formularios públicos: aviso de lanzamiento y bandeja de opiniones |
| `tareas/` | Área del equipo: tareas con usuario y contraseña, suscriptores y opiniones |
| `firestore.rules` | Reglas de seguridad de Firebase (quién puede leer y escribir qué) |

## Publicar en GitHub Pages

1. Sube el repositorio a GitHub (rama `main`).
2. En GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch → `main` / `(root)` → Save**.
3. En un par de minutos estará en `https://weeping-rose.github.io/WeepingRoseWeb/`.

La web pública funciona sin más. El área del equipo y los formularios necesitan Firebase (gratis).

## Configurar Firebase (una sola vez, unos 10 minutos)

GitHub Pages solo sirve archivos estáticos, así que los usuarios, las tareas, los emails y las opiniones se guardan en Firebase (plan gratuito Spark).

1. Entra en <https://console.firebase.google.com> y crea un proyecto (por ejemplo `weeping-rose`). Analytics no hace falta.
2. **Authentication → Comenzar → Correo electrónico/contraseña → Habilitar** (solo la primera opción).
3. **Authentication → Usuarios → Agregar usuario**: crea la cuenta de administración **antes que nada**:
   - Correo: `kaalabaloo@weepingrose.invalid`
   - Contraseña: la que quieras (mínimo 6 caracteres)

   Es una dirección ficticia: nunca recibe correos. En la web entrarás como usuario `kaalabaloo`.
4. **Firestore Database → Crear base de datos** → modo producción → ubicación `eur3 (europe-west)`.
5. **Firestore Database → Reglas**: borra lo que haya, pega el contenido de `firestore.rules` y pulsa **Publicar**.
6. **Configuración del proyecto (⚙) → General → Tus apps → Web (`</>`)**: registra la app (sin Hosting) y copia los valores de `firebaseConfig` en `tareas/firebase-config.js`.
7. **Authentication → Configuración → Dominios autorizados → Agregar dominio**: `weeping-rose.github.io`.
8. Sube el cambio de `tareas/firebase-config.js` a GitHub.

Los valores de `firebase-config.js` no son secretos: lo que protege los datos son las reglas del paso 5.

## Cómo funciona el área del equipo (`/tareas/`)

- **kaalabaloo** (administración) puede:
  - crear, editar, asignar y borrar tareas;
  - dar de alta a personas con usuario y contraseña (botón **Contribuidores**), desactivarlas o eliminarlas;
  - ver y exportar a CSV los emails del aviso de lanzamiento (**Suscriptores**);
  - leer, marcar y borrar las opiniones (**Opiniones**).
- Cada tarea tiene un **área** de una lista fija: Bugs, Arte, Audio, Marketing, Programación, Diseño, UX & Gamefeel.
- **Depende de**: se eligen otras tareas en un desplegable. Las tareas que dependen de otras aparecen debajo de ellas (con ↳) y se marcan como «Bloqueada» hasta que se completan aquellas.
- **Resumen de todas las tareas**: desplegable con la lista compacta para borrar tareas sueltas (×) o varias a la vez.
- Las tareas pueden tener **fecha límite**. Si pasa la fecha y no están completadas, se marcan solas como **urgentes** («Urgente · vencida»).
- **El resto del equipo** ve todas las tareas, pero solo puede cambiar el **estado** de las que tiene asignadas: *Pendiente*, *En proceso*, *Esperando validación* o *Completada*. Esto no depende solo de la interfaz: lo imponen las reglas de Firestore.
- Cualquier cuenta que no haya creado kaalabaloo (o que esté desactivada) no puede ver nada.
- Cada persona puede cambiar su contraseña desde **Cambiar contraseña**. Si alguien la olvida, cámbiala en la consola de Firebase (Authentication → Usuarios), o elimínala y crea otra con un usuario nuevo.
- Al **eliminar** a un contribuidor, pierde el acceso y se le quita de sus tareas, pero su usuario sigue reservado en Firebase. Para reutilizar ese mismo nombre de usuario, bórralo también en Authentication → Usuarios.

## Formularios públicos

- **Aviso de lanzamiento**: nombre + email + casilla de consentimiento. Un mismo email no puede apuntarse dos veces.
- **Bandeja de opiniones**: nombre opcional, valoración de 1 a 5 y mensaje. Solo la administración puede leerlas.
- Ambos tienen un campo trampa contra bots y límites de tamaño en las reglas. Si llegara spam, activa **App Check** con reCAPTCHA en Firebase.
- El botón del doc de opiniones se configura con `FEEDBACK_DOC_URL` en `tareas/firebase-config.js` (pon ahí el mismo enlace que el QR). Si se deja vacío, lleva al formulario de la propia web.

## Probar en local

Sin Firebase configurado, en `localhost` todo funciona en **modo demo** (los datos se guardan solo en tu navegador):

```powershell
python -m http.server 8765
```

Abre <http://localhost:8765/tareas/> y entra con `kaalabaloo`, `ana` o `leo` y la contraseña `demo1234`. Con Firebase configurado, añade `?demo` a la URL para seguir usando la demo.
