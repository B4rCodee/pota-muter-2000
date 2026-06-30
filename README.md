# Pota Muter 2000

A [Vencord](https://vencord.dev) plugin that **locally mutes a chosen user with a configurable keybind** — and the keybind **works even when Discord isn't focused** (e.g. while you're in a game). Both the *person* you mute and the *key* are configurable.

This gives me the ability to mute my very yapping friend mid match when hes yapping and i have to listen for footsteps.

"Mute" here is Discord's **local voice mute** — the same toggle you get from right-clicking someone in a voice channel and picking **Mute**. It only changes what *you* hear; the other person is never notified.

## Features

- **Global keybind** — registered through Discord's native input hook (the same one push-to-talk uses), so it fires whether or not Discord is the focused window. Mute the annoying guy without alt-tabbing out of your game.
- Pick a target user by ID, or just right-click them → **PotaMuter: Set as target**.
- Record any key combo (e.g. `Ctrl + Shift + M`) by clicking **Record keybind** in settings.
- Two modes:
  - **Toggle** — press to mute, press again to unmute.
  - **Push-to-mute** — muted only while the key is held down.
- Optional toast notification each time you mute/unmute.
- Falls back to a focused-only listener automatically if the native hook isn't available (web build / non-desktop).

## Requirements

- **Desktop Discord** (the native global hook lives in the desktop client). On the web build it degrades to focused-only.
- **Windows.** The global hook is fed Windows virtual-key codes, so the keybind is mapped for Windows. (Toggling still works elsewhere via the fallback; the *global* part is Windows-mapped.)

## Installation

This is a **userplugin**, so it needs a [development build of Vencord](https://docs.vencord.dev/installing/) (you can't add it to the normal installer build).

1. Clone and set up Vencord for development:
   ```sh
   git clone https://github.com/Vendicated/Vencord
   cd Vencord
   pnpm install
   ```
2. Create the userplugins folder if it doesn't exist, and drop this plugin in as its own folder:
   ```
   Vencord/src/userplugins/potaMuter2000/index.tsx
   ```
   (Copy `index.tsx` from here into that path. The folder name can be anything; the plugin shows up as **PotaMuter2000**.)
3. Build and inject:
   ```sh
   pnpm build
   pnpm inject
   ```
   …or run `pnpm dev` while iterating.
4. Restart Discord, open **Settings → Vencord → Plugins**, and enable **PotaMuter2000**.

## Usage

1. Enable the plugin.
2. Right-click the person you want to mute and choose **PotaMuter: Set as target** (or paste their user ID into the plugin settings — enable Developer Mode in Discord to copy IDs).
3. In the plugin settings, click **Record keybind** and press your desired combo.
4. Press the keybind to mute/unmute that user.
