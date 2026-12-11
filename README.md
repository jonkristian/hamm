<div align="center">

<h1>
  <img src="./resources/logo.svg" height="30" align="top" alt="">
  HAMM — Home Assistant Magic Mirror
</h1>

A magic mirror display for Home Assistant.

<img src="./resources/hamm_preview.png" width="620" alt="The mirror showing time, weather, a camera, calendar, departures and plants">

</div>

HAMM shows your [Home Assistant](https://home-assistant.io) entities as cards. You arrange them from a web panel at `/admin`, reachable from anything on your network.

<img src="./resources/hamm_admin.png" width="820" alt="The control panel: rows of cards on the left, a live preview of the mirror on the right">

It's a SvelteKit app with a small Node server that holds the Home Assistant connection and stores your layout in SQLite, wrapped in an Electron kiosk.

## Cards

`DateTime`, `Weather`, `Calendar`, `Entities`, `Person`, `Plants`, `Entur` (Norwegian public transport), and `Camera` for WebRTC streams.

Entity states come over the Home Assistant WebSocket and update live. The access token stays on the server and is never sent to the browser.

Layouts work in portrait or landscape. Colours are adjustable; mirror film varies in how much light it passes.

## Requirements

- A Raspberry Pi 4 or 5 running **64-bit Raspberry Pi OS, bookworm or newer**.
- A Home Assistant instance and a long-lived access token.
- A display.

## Install

1. Download the latest `hamm_*_arm64.deb` from
   [Releases](https://github.com/jonkristian/hamm/releases/latest) and install it
   with `apt`, which resolves dependencies (`dpkg -i` doesn't):
   ```sh
   sudo apt install ./hamm_*_arm64.deb
   ```
2. Start it with the desktop session:
   ```sh
   mkdir -p ~/.config/autostart
   cp /usr/share/applications/hamm.desktop ~/.config/autostart/
   ```
   A systemd user service is included at `resources/hamm.service` as an
   alternative.
3. Reboot. HAMM starts fullscreen and serves on port 3000.

## First run

Open the panel:

```
http://<pi-ip>:3000/admin
```

Under **Settings**, enter your Home Assistant host, port, and access token
(HA → your profile → Long-Lived Access Tokens). Save, and the mirror connects.

Then add rows and cards.

## Further reading

[**Things worth knowing**](docs/guide.md) covers camera streams and go2rtc, and
controlling the mirror from Home Assistant automations.

---

⭐️ this repository if you found it useful ❤️

<a href="https://www.buymeacoffee.com/jonkristian" target="_blank"><img src="https://bmc-cdn.nyc3.digitaloceanspaces.com/BMC-button-images/custom_images/white_img.png" alt="Buy Me A Coffee" style="height: auto !important;width: auto !important;" ></a>
