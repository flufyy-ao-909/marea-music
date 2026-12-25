# Marea wrapper (Android)

Cáscara de Capacitor que carga **la web ya desplegada**
(`https://marea.flufyy.workers.dev`) y le da al teléfono dos cosas que el navegador
no tiene: poder preguntar a YouTube **desde su propia IP**, sin CORS, y ser una
app de medios para **Android Auto**.

```
web cargada en el WebView
  └─ detecta window.Capacitor  (src/lib/catalog/native-stream.ts)
       └─ CapacitorHttp POST youtubei/v1/player   ← IP del móvil, sin CORS
            └─ <audio src="/api/audio?u=…">        ← relay del Worker, rangos acotados

Android Auto (pantalla del coche)
  └─ MareaMediaService (Media3, servicio nativo)
       ├─ escucha la «Cola actual» que envía la web (plugin MareaAuto)
       ├─ resuelve cada canción con /api/prepare y la reproduce desde /api/audio
       └─ la app hace de mando a distancia mientras el coche reproduce
```

Por qué así: la resolución desde el Worker está bot-gateada (`Sign in to confirm
you're not a bot`) y desde el navegador no se puede pedir (403 sin CORS). Y la URL
de googlevideo no vale cruda en un `<audio>`: rechaza el `Range: bytes=0-` con el
que empieza el elemento, por eso se reproduce por `/api/audio`, que trocea el
rango.

## Requisitos

- Node 20+.
- Android Studio (con SDK 35) y **JDK 21**, o el SDK + Gradle por línea de comandos.
- Un móvil Android con depuración USB, o un emulador.

## Arrancar

```bash
cd wrapper
npm install
npx cap sync android    # sincroniza la configuración (android/ ya está en el repo)
npx cap open android    # abre Android Studio → Run
# o, con el móvil conectado:
npx cap run android
```

APK de depuración sin abrir el IDE:

```bash
cd android
ANDROID_HOME=/ruta/al/sdk ./gradlew assembleDebug
# android/app/build/outputs/apk/debug/app-debug.apk
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

`android/` se versiona con el código y los recursos propios (`MainActivity`,
`auto/`, manifiesto, `automotive_app_desc.xml`). `build/`, `.gradle/`,
`local.properties` y los assets que genera Capacitor siguen ignorados. Después de
tocar `capacitor.config.json`, `npx cap sync android`.

## Android Auto

La app se declara como app de medios (`automotive_app_desc.xml` con
`<uses name="media"/>`) y expone `MareaMediaService`, un `MediaLibraryService` de
Media3 con los intents `androidx.media3.session.MediaLibraryService` y
`android.media.browse.MediaBrowserService`.

- En la pantalla del coche aparece **Marea → Cola actual**. Tocar una canción o
  el botón de reproducir de la carpeta reproduce la cola desde la canción actual.
- El servicio reproduce él mismo con ExoPlayer: pide `/api/prepare?id=<videoId>`
  (que resuelve y guarda la canción en el Worker si hace falta) y luego abre
  `/api/audio?id=<videoId>`. Funciona con la pantalla apagada y la app en segundo
  plano.
- El puente web es `src/lib/player/android-auto.ts` (en `liner-web/`): envía la
  cola al plugin nativo `MareaAuto` y, mientras el coche reproduce, la app muestra
  la canción y manda pausa, siguiente, anterior y búsqueda al reproductor nativo.
  Si eliges música en el móvil, el reproductor del coche se detiene para no sonar
  dos a la vez.
- La parte web tiene que estar desplegada (`npm run deploy` en `liner-web/`) para
  que el APK reciba la cola; el APK no lleva la web dentro.
- Android Auto no muestra apps instaladas fuera de Play hasta activar **Modo
  desarrollador** en la app de Android Auto (Ajustes → tocar diez veces la
  versión) y **Fuentes desconocidas** en el menú de desarrollador.

## Cómo saber que está usando la vía nativa

1. La app carga la web desplegada, así que cada `npm run deploy` se ve al instante
   sin recompilar el APK.
2. Con el móvil conectado, `chrome://inspect` en Chrome de escritorio → inspecciona
   el WebView. En la consola: `window.Capacitor.isNativePlatform()` debe ser `true`
   y `window.Capacitor.Plugins.MareaAuto` debe existir.
3. Pon una canción que el Worker no puede resolver (p. ej. *BAILE INOLVIDABLE*). Si
   suena, la resolvió el móvil. Detalle útil: **el POST a `youtubei/v1/player` no
   aparece en la pestaña Network**, porque lo hace el plugin nativo, no el WebView.
4. Para Android Auto sin coche: `adb shell dumpsys activity service
   com.marea.app/.auto.MareaMediaService` o pruebas la app con el móvil conectado
   por USB a un coche compatible.

## Limitaciones conocidas

- **Segundo plano dentro de la app:** el audio del WebView se pausa cuando la app
  pasa a segundo plano. Android Auto usa el reproductor nativo del servicio, que
  sí sigue con la pantalla apagada; escuchar en segundo plano desde el móvil sin
  Android Auto sigue pendiente.
- **iOS:** no hay wrapper sin Mac y cuenta de desarrollador; ahí se queda el iframe.
- La app sigue necesitando internet: el APK no trae la web dentro, la carga.
- El token/credenciales no hacen falta: la vía nativa no usa secretos, solo la IP
  del teléfono.

## Si sigue diciendo «Esta canción no se puede reproducir»

- `window.Capacitor` no existe → el WebView cargó la web sin el puente: revisa
  `server.url` en `capacitor.config.json` y que la app se compiló con Capacitor 5+.
- La IP del móvil también está marcada (VPN, CGNAT de operador) → prueba sin VPN y
  con datos móviles o wifi distintos.
- Silencio pero sin error → mira que `/api/audio` responda `206` desde ese móvil;
  si el relay falla, el problema vuelve a ser del Worker y no del wrapper.
