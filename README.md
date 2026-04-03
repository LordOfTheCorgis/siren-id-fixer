# Siren ID Fixer (FiveM)

An autonomous server-side Node.js script for FiveM that automatically resolves **Siren ID conflicts** between your custom vehicle packs.

Have you ever installed a new vehicle pack and suddenly the sirens broke, flash patterns overlapped, or lights appeared in the wrong spots on an entirely different vehicle? That is usually caused by two custom vehicle packs using the exact same Siren ID in their `carcols.meta` files. 

This resource actively prevents that issue by scanning your server, identifying overlaps, picking new intelligent IDs from an available pool, and permanently rewiring the meta files internally so your vehicles work perfectly together.

## Key Features

- **Hands-Free Fixes**: Requires zero configuration. Drop it in and it instantly squashes siren ID conflicts.
- **Cross-Referencing**: Not only re-assigns the ID inside `carcols.meta`, but safely updates the `<sirenSettings value="..." />` reference mapped to it inside the matching `carvariations.meta`.
- **Vanilla Siren Safety**: Never overwrites the base GTA V siren IDs (reserves slots `0` through `30`).
- **Performance Optimized**: Uses Node.js caching to rapidly filter `.meta` and `.xml` files, specifically skipping heavy streamed YTD/YFT assets. 
- **Hard Limit Enforcement**: Actively prevents your server from passing FiveM's absolute hardcoded custom siren limit of `255`.

## Installation

1. Clone or download this repository into your FiveM server's `resources` directory space.
2. Make sure the folder is named **exactly** `sirenIdFixer` (or whatever naming convention your server employs).
3. Inside your `server.cfg`, place `ensure sirenIdFixer` towards the **top** of your resource load order.
    > **Note** It is highly recommended that you `ensure sirenIdFixer` **before** you start asserting your individual vehicle packs, so that they stream fully patched right on the first load!

```cfg
# Example server.cfg
ensure sirenIdFixer
ensure policePack
ensure emsPack
ensure fbiVehicles
```

## How It Works

1. On server startup, the resource parses via recursive search for `CVarSirenSetting` and `CVarTenSirenSetting` blocks in any meta component. 
2. It constructs a secure ledger of what IDs are securely assigned and what ones are fighting.
3. If an ID has to be re-assigned due to an overlap, the script automatically generates a clean ID, updates it, and modifies that original file directly in your system to prevent it from ever causing trouble again. 

## Commands

- `fixsirens`
  Can be run purely from the **Server Console** (or server RCON). This allows you to manually force the entire map-and-patch sequence if you were to hot-swap vehicle folders into your server dynamically without restarting.

## Requirements

- Your FiveM server needs to be built on an artfiact capable of handling Node JS backend scripting (any properly updated resource iteration like `cerulean` or higher easily covers this).

---
*Created by Antigravity*
