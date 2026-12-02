# Marea wrapper (Android)

Cáscara de Capacitor que carga **la web ya desplegada**
(`https://marea.flufyy.workers.dev`) y le da al teléfono una cosa que el navegador
no tiene: poder preguntar a YouTube **desde su propia IP**, sin CORS.

```
web cargada en el WebView
  └─ detecta window.Capacitor  (src/lib/catalog/native-stream.ts)
       └─ CapacitorHttp POST youtubei/v1/player   ← IP del móvil, sin CORS
            └─ <audio src="/api/audio?u=…">        ← relay del Worker, rangos acotados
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
npx cap add android     # crea android/ (no se versiona)
npx cap open android    # abre Android Studio → Run
# o, con el móvil conectado:
npx cap run android
```

APK de depuración sin abrir el IDE:

```bash
cd android
./gradlew assembleDebug
# android/app/build/outputs/apk/debug/app-debug.apk
```

`android/` está en `.gitignore`: se regenera con `npx cap add android`. Después de
tocar `capacitor.config.json`, `npx cap sync android`.

## Cómo saber que está usando la vía nativa

1. La app carga la web desplegada, así que cada `npm run deploy` se ve al instante
   sin recompilar el APK.
2. Con el móvil conectado, `chrome://inspect` en Chrome de escritorio → inspecciona
   el WebView. En la consola: `window.Capacitor.isNativePlatform()` debe ser `true`.
3. Pon una canción que el Worker no puede resolver (p. ej. *BAILE INOLVIDABLE*). Si
   suena, la resolvió el móvil. Detalle útil: **el POST a `youtubei/v1/player` no
   aparece en la pestaña Network**, porque lo hace el plugin nativo, no el WebView.

## Limitaciones conocidas

- **Segundo plano:** en un WebView el audio se pausa cuando la app pasa a segundo
  plano. Para que siga con la pantalla apagada hace falta un servicio en primer
  plano o un player nativo (siguiente paso, no incluido aquí).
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
