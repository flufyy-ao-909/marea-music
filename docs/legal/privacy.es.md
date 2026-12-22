# Política de privacidad de Marea

**Última actualización:** 22 de diciembre de 2026

Esta política explica qué datos personales tratamos en Marea, para qué, con quién se comparten, cuánto tiempo se conservan y cómo ejercer tus derechos. Se aplica a la app disponible en [marea.flufyy.workers.dev](https://marea.flufyy.workers.dev).

## 1. Responsable del tratamiento

El responsable es el titular del proyecto Marea («Marea», «nosotros»), un proyecto independiente. Para cualquier cuestión sobre privacidad puedes contactar por el [Discord oficial](https://discord.gg/7XbMwPkvQ8) o abriendo una consulta en el [repositorio de GitHub](https://github.com/flufyy-ao-909/marea-music/issues). Si tu solicitud incluye datos personales, escríbenos por el Discord oficial y te indicaremos un canal privado si es necesario.

## 2. Datos que tratamos

**Cuenta y acceso**

- Correo electrónico, contraseña (se guarda como hash en Supabase Auth; Marea nunca la ve en claro), identificador de usuario y fecha de registro.
- Si entras con Discord: identificador, nombre, correo y avatar que ese proveedor nos facilite.
- Fecha y versión de los Términos y de la Política de privacidad que aceptas al crear la cuenta o antes de usar la app.
- Si verificas tu edad para usar las funciones sociales: país, fecha de nacimiento y fecha de la verificación. No pedimos documentos de identidad, selfies ni datos biométricos.
- Tokens de sesión guardados en el almacenamiento local de tu navegador.

**Perfil**

- Nombre visible, `@usuario`, estado, biografía, colores, avatar, portada y marcos o etiquetas. Tu perfil público (nombre, usuario, avatar, portada, bio, estado, listas públicas y actividad social que elijas) es visible para otras personas.

**Música y biblioteca**

- Me gusta, canciones y elementos guardados o vetados, listas y sus canciones, colecciones y artistas guardados, preferencias de reproducción y gustos musicales. Si las funciones sociales están activas, las listas marcadas como públicas o compartidas son visibles para las personas indicadas.
- Las subidas comunitarias incluyen el audio, la portada y los metadatos que decidas publicar.
- El historial de escucha, la cola y los ajustes del reproductor se guardan en tu dispositivo y no se envían a nuestros servidores.

**Funciones sociales**

- Publicaciones, me gusta del feed, historias (visibles durante 24 horas), mensajes directos y su contenido, seguidores y personas a las que sigues, invitaciones y misiones, y la verificación con Discord (ID y nombre de usuario de Discord cuando decides vincularlo).

**Datos técnicos**

- Dirección IP, fecha y hora, tipo de navegador, URL solicitada y datos similares que Cloudflare registra al servir la app y la API de audio, por seguridad y para el funcionamiento del Servicio.
- Los identificadores de canciones usados para resolver el audio y el audio AAC se guardan en una caché compartida de Cloudflare (KV) para todos los usuarios; esa caché no está vinculada a tu cuenta.

**No tratamos** datos de salud, biometría, geolocalización precisa ni datos de pago. No mostramos publicidad personalizada. Si en el futuro pidiéramos datos adicionales, te lo indicaríamos antes.

## 3. Para qué y con qué base legal

- **Prestar el Servicio** (cuenta, biblioteca, reproducción, listas y funciones sociales): ejecución del contrato (art. 6.1.b RGPD).
- **Seguridad, prevención de abuso y moderación**: interés legítimo (art. 6.1.f RGPD).
- **Cumplir obligaciones legales** y atender requerimientos de autoridades: obligación legal (art. 6.1.c RGPD).
- **Comunicarnos contigo y avisarte de cambios**: interés legítimo o ejecución del contrato.
- Cuando una norma exija tu consentimiento (por ejemplo, para menores o para comunicaciones opcionales), lo pediremos antes de tratar el dato; puedes retirarlo cuando quieras.

No usamos tus datos para perfilado publicitario ni los vendemos.

## 4. Cookies y almacenamiento local

No usamos cookies publicitarias, de analítica de terceros ni píxeles de redes sociales. Usamos almacenamiento local del navegador y cookies técnicas estrictamente necesarias para mantener tu sesión (Supabase Auth), recordar el idioma y las preferencias de la interfaz, el historial local y el estado de la PWA. Como solo son técnicas, no se muestra un banner de consentimiento. Si en el futuro se añaden cookies analíticas o de marketing, se pedirá el consentimiento previo.

## 5. Menores de edad

La música de Marea puede usarse a cualquier edad. Solo las funciones sociales están limitadas por la edad mínima que fije la ley de cada país; puedes consultar la [Política de edad](/age). Si eres padre, madre o tutor legal, puedes solicitar acceso, rectificación o borrado de los datos de un menor a tu cargo por el Discord oficial. No recogemos a sabiendas datos de menores cuando la ley exige consentimiento parental sin contar con él; si detectamos una cuenta así, la restringiremos o eliminaremos.

## 6. Con quién compartimos los datos

Solo compartimos lo necesario con proveedores que nos prestan servicios:

- **Supabase**: autenticación, base de datos, almacenamiento de imágenes y audio, y sincronización en tiempo real. Guarda tu cuenta, perfil, biblioteca y actividad social.
- **Cloudflare**: alojamiento de la app (Workers), red de distribución, caché de audio (KV), Browser Run para resolver audio y el broker de resolución. Recibe las peticiones técnicas de tu navegador.
- **YouTube y Google**: cuando buscas o reproduces música, la app consulta sus servicios (innertube, búsqueda y metadatos); tu navegador puede cargar recursos de `ytimg.com` y `youtube.com`/`music.youtube.com`. Las letras que traduces se envían al servicio de traducción de Google.
- **Proveedores de letras y catálogo**: LRCLIB, LRCMux y lyrics.ovh (letras) y Deezer (búsqueda y descubrimiento) reciben las consultas técnicas de la app (por ejemplo, el título o el identificador de la canción). Spotify, SoundCloud y Apple Music/iTunes se usan si importas o abres un enlace de esas plataformas.
- **Discord**: si inicias sesión con Discord, si te unes a la comunidad o si usas la verificación, Discord recibe los datos de tu cuenta de Discord. El servidor comunitario tiene sus propias normas y política de privacidad.

Algunos de estos proveedores están fuera del Espacio Económico Europeo (por ejemplo, en Estados Unidos). Las transferencias se amparan en las garantías que esos proveedores tienen publicadas, como las cláusulas contractuales tipo o los marcos de adecuación aplicables. Puedes pedirnos información sobre ellas por el Discord oficial.

## 7. Conservación

- **Cuenta, perfil y biblioteca**: mientras tu cuenta esté activa. Si solicitas el borrado, eliminaremos tus datos salvo lo que la ley obligue a conservar.
- **Historias**: se muestran 24 horas y dejan de estar visibles después; se eliminan en las limpiezas habituales.
- **Publicaciones, mensajes y listas**: hasta que las borres o elimines tu cuenta, sin perjuicio de copias de seguridad temporales.
- **Subidas comunitarias**: hasta que las retires o se eliminen por moderación o cierre de la cuenta.
- **Caché de audio**: se conserva mientras el audio sea válido o hasta que se purgue por falta de uso o caducidad.
- **Registros técnicos**: durante el tiempo que fijen las políticas de Cloudflare y los proveedores, para seguridad y diagnóstico.
- **Solicitudes de derechos**: el tiempo necesario para atenderlas y acreditar el cumplimiento.

## 8. Tus derechos

Puedes ejercer en cualquier momento los derechos de acceso, rectificación, supresión, oposición, limitación del tratamiento, portabilidad y a retirar tu consentimiento, así como a no ser objeto de decisiones automatizadas. Escríbenos por el [Discord oficial](https://discord.gg/7XbMwPkvQ8) indicando tu `@usuario` o el correo de tu cuenta; podemos pedirte una verificación razonable de identidad. También puedes reclamar ante la autoridad de protección de datos de tu país (en España, la [Agencia Española de Protección de Datos](https://www.aepd.es)).

Si quieres borrar tu cuenta, indícalo en la solicitud. Eliminaremos tu cuenta y los datos asociados, incluidas tus publicaciones, historias, mensajes y archivos, salvo obligaciones legales o de seguridad.

## 9. Seguridad

Aplicamos medidas técnicas y organizativas razonables: cifrado en tránsito (HTTPS), aislamiento de datos por usuario con Row Level Security en Supabase, buckets y secretos gestionados por los proveedores y acceso restringido a la administración. Ningún sistema es infalible; si detectas un problema de seguridad, avísanos por el Discord oficial.

## 10. Enlaces a otros sitios

La app contiene enlaces a sitios y servicios de terceros (por ejemplo, Discord, GitHub o YouTube). No somos responsables de sus prácticas de privacidad; revisa sus políticas antes de usar esos servicios.

## 11. Cambios en esta política

Podemos actualizar esta política para reflejar cambios en la app o en la ley. La fecha de «Última actualización» indica la versión vigente. Si el cambio es sustancial, lo avisaremos en la app o en el changelog. Si sigues usando Marea tras la entrada en vigor, aceptas la política actualizada.

## 12. Contacto

Para cualquier duda sobre privacidad, escribe al equipo de Marea en el [Discord oficial](https://discord.gg/7XbMwPkvQ8) o consulta el [repositorio del proyecto](https://github.com/flufyy-ao-909/marea-music).
