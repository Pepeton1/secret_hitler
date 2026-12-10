# Secret Hitler — Mesa Digital (Smart TV + Celulares)

Adaptación digital presencial de **Secret Hitler** para jugar en grupo de 5 a 10 jugadores usando una **Smart TV** como tablero central y los **celulares** de cada jugador como sobres secretos y controles en tiempo real.

## Características principales

- **Comunicación en tiempo real (Node.js + WebSockets):** Máquina de estados autoritativa en el servidor; los roles, cartas legislativas y votos ocultos nunca se exponen a los clientes hasta el momento oficial.
- **Acceso directo por Código QR:** Al crear una partida en la Smart TV se genera un código QR con enlace directo (`/?room=XXXX`) para que los jugadores ingresen solo escribiendo su alias.
- **Reconexión automática y Wake Lock:** Si un celular apaga su pantalla o recarga la página, se reconecta automáticamente al instante restaurando su estado exacto. La Smart TV muestra un aviso sutil si algún jugador pierde conexión.
- **Persistencia en caché temporal:** El servidor guarda instantáneas en `.tmp/rooms_cache.json` para recuperar partidas activas tras un reinicio.
- **Reglas oficiales completas:** Límites de mandato dinámicos (incluyendo regla de 5 jugadores vivos), marcador de elecciones y promulgación por caos, Sesión Legislativa en silencio, re-barajado automático al quedar menos de 3 cartas, Ojeada de Políticas, Investigación de Lealtad, Elecciones Extraordinarias, Ejecución y Poder de Veto.

## Ejecutar en local

```bash
npm install
npm run dev
```

Abre `http://localhost:3000` en la Smart TV (o navegador de escritorio) para crear la sala y escanear el QR desde los teléfonos en la misma red.

### Compilar y ejecutar en producción

```bash
npm run build
npm start
```

## Subir a GitHub y desplegar

1. Crea un repositorio vacío en tu cuenta de GitHub.
2. En la carpeta raíz del proyecto, ejecuta:

```bash
git init
git add .
git commit -m "Secret Hitler Mesa Digital"
git branch -M main
git remote add origin https://github.com/TU_USUARIO/TU_REPOSITORIO.git
git push -u origin main
```

3. **Despliegue:** Como la aplicación utiliza un servidor Node.js con **WebSockets** persistentes (`/ws`), despliégala en una plataforma compatible con Node.js y WebSockets (por ejemplo **Render**, **Railway**, **Fly.io** o **Google Cloud Run**). Configura la variable de entorno `APP_URL` con la URL pública final para que el código QR apunte correctamente.
