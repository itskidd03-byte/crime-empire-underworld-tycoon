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

## Real Estate: bigger warehouses and floors up to 6 stories

Open the shop in build mode and pick the **⤢ Real Estate** tab. It has four blocks: your property, bigger warehouses, floors and shell wings. When you move or build, the game keeps every object you placed.

### Bigger warehouses

You buy the next warehouse in line, one step at a time. A bigger warehouse adds width on both sides and depth to the north. Your placed objects stay where they are, and the loading gate stays on the south side.

| Warehouse | Floor | Price | Tier needed |
| --- | --- | --- | --- |
| Starter Shed | 40 × 30 m | free at start | Street Hustler |
| Depot Warehouse | 56 × 36 m | $150,000 | Neighborhood Boss |
| Harbor Warehouse | 76 × 45 m | $380,000 | Gang Leader |
| Port Freight Terminal | 96 × 55 m | $850,000 | Kingpin |

### Floors up to 6 stories

Each floor plan adds the next story, with a full steel-concrete deck across the whole warehouse. Each story is 4 m high. You build the floors in order, from floor 2 to floor 6.

| Floor | Price | Tier needed |
| --- | --- | --- |
| Floor 2 | $60,000 | Street Hustler |
| Floor 3 | $120,000 | Neighborhood Boss |
| Floor 4 | $220,000 | Block Captain |
| Floor 5 | $380,000 | Crime Boss |
| Floor 6 | $600,000 | Kingpin |

Floor 6 makes the warehouse a 6-story tower. The outer walls, beams, lamps and safety lines grow with each new story.

### Shell wings

Shell wings weld an extra bay onto the ground floor: East Wing ($35,000), West Wing ($30,000), North Bay ($50,000, Neighborhood Boss), East Dock Extension ($110,000, Gang Leader), West Depot Extension ($150,000, Underboss) and Deep North Bay ($240,000, Syndicate Leader). They work together with your warehouse and floors.

### Placing on upper floors

- In build mode, the **LEVEL** button (or the **L** key) changes the floor: ground, floor 2, and so on to the top story.
- You can use only a floor that is built. The game refuses a placement on a missing floor.
- A floor above the ground needs a **Steel Staircase** or **Freight Elevator** in the warehouse. Without one, the game refuses the placement.
- A 1-story warehouse still works the old way: place a **Loft Deck** (10 × 6 m at 4 m), switch the level to UPPER, and place objects on the deck.
- Crew walk to the staircase or elevator and work on upper floors.
- Storage crates and customer shelves stay on the ground floor.

### Value, saves and layouts

- Warehouse property and floors add 70% of their price to your empire value.
- A layout saves your warehouse and your floors. You can load a layout only if your warehouse is big enough and all its floors are built. Old layouts without these values load as the Starter Shed with 1 story.
- Old saves load as the Starter Shed with 1 story. Prestige resets your warehouse property, floors, objects and wings.

## Development

```bash
npm install
npm run dev       # http://localhost:3000
npm run build     # static site in dist/
npm run preview   # serve dist/ locally
```

## Game content

All weapons, goods, businesses and gangs in the game are fictional props for a game economy. There are no real products, real brands or instructions for real-world crimes.
