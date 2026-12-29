# CRIME EMPIRE: UNDERWORLD TYCOON

Build a criminal empire in a fully 3D warehouse and city. Built with Three.js and Vite. Android-first, also plays on desktop with mouse and keyboard or a controller.

- **Play in the browser:** https://itskidd03-byte.github.io/crime-empire-underworld-tycoon/
- **Download the Android APK:** https://itskidd03-byte.github.io/crime-empire-underworld-tycoon/crime-empire-underworld-tycoon.apk
- **3D model gallery:** https://itskidd03-byte.github.io/crime-empire-underworld-tycoon/models.html

## 3D model gallery (tables, characters, weapons)

Open `models.html` (also linked inside the game under **Settings → 3D MODELS & ANDROID APP**). It shows every model on a turntable. Drag to rotate, drag up or down to tilt, scroll or pinch to zoom, and use the arrow keys or ‹ › buttons to move through the list.

- **Tables (11):** Pistol Display Table, Gilded Pistol Table, SMG Display Table, Shotgun Display Table, Rifle Display Table, Heavy Weapons Display, Legend Forge, Ammunition Storage, Weapon Maintenance Bench, Secure Weapon Vault, and the round Card Table.
- **Characters (8):** The Boss (player), Recruit, Associate, Soldier, Enforcer, Captain, Police Officer and Guard. They use the same animated `Character` model as the game.
- **Weapons (5):** Fictional Pistol, SMG, Shotgun, Rifle and Heavy Launcher.

All models are built in code in `src/models.js` and shared by the game and the gallery. Nothing is downloaded from outside.

## Android APK

The APK is built from the same web build with [Capacitor](https://capacitorjs.com/). The workflow in `.github/workflows/deploy.yml` runs on every push to `main`:

1. Installs dependencies and builds the site (`dist/index.html` and `dist/models.html`).
2. Creates the Android project (`npx cap add android`) and runs `./gradlew assembleDebug`.
3. Copies the APK into the site as `crime-empire-underworld-tycoon.apk`.
4. Publishes the site and the APK together to GitHub Pages.

The **DOWNLOAD ANDROID APK** buttons appear on the site when the APK is present next to the page. Inside the installed app they are hidden.

To build the APK on your own machine you need JDK 21 and the Android SDK (platform 37, build-tools 37.0.0):

```bash
npm ci
npm run build
npx cap add android     # first time only
cd android && ./gradlew assembleDebug
# APK: android/app/build/outputs/apk/debug/app-debug.apk
```

After later web changes run `npm run build && npx cap sync android` before the Gradle build.

## Development

```bash
npm install
npm run dev       # http://localhost:3000
npm run build     # static site in dist/
npm run preview   # serve dist/ locally
```

## Game content

All weapons, goods, businesses and gangs in the game are fictional props for a game economy. There are no real products, real brands or instructions for real-world crimes.
