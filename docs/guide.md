# Things worth knowing

Details that aren't visible from the panel.

## Camera streams

The `Camera` card streams a Home Assistant camera entity over WebRTC. The entity
needs a WebRTC provider. With **Frigate**, enable _"Use Frigate-native WebRTC
support"_ in the integration options, and give the camera a go2rtc stream named
to match, with a `webrtc.candidates` entry for your LAN.

Set **go2rtc URL** in Settings — Frigate proxies it at `/api/go2rtc`, for
example `http://frigate.local:5000/api/go2rtc` — and each Camera card gets a
**stream** dropdown. Pick a substream. Home Assistant only exposes the
full-resolution stream, which is wasted on a card a few hundred pixels wide and
often won't connect at all over Wi-Fi. Going direct also connects much faster.

> go2rtc's API is usually unauthenticated, and `/api/streams` returns each
> stream's source URL — which for RTSP cameras includes the camera password.
> HAMM only sends stream names to the browser, but anything else that can reach
> go2rtc can read those credentials.

If a stream won't connect, check bandwidth first. A saturated link makes ICE
flap between `connected` and `failed`, which browsers report as "your TURN
server appears to be broken".

## Controlling the mirror from Home Assistant

HAMM exposes named actions over HTTP, so an automation can control the mirror —
for example a Zigbee button that switches layouts.

```
GET|POST http://<pi>:3000/api/command/<name>
```

| Command       | What it does                                          |
| ------------- | ----------------------------------------------------- |
| `layout-next` | Switch the mirror to the next layout, wrapping around |
| `layout-prev` | Switch to the previous layout, wrapping around        |
| `reload`      | Tell every connected mirror to reload the page        |

Settings → **Commands** lists these with copy-paste URLs for your host.

To restrict access, set a **Secret** there. Callers then need it as an
`X-HAMM-Token` header, a `Bearer` token, or a `?token=` parameter. Left blank,
any device on your network can call them.

Layout and settings edits reach the mirror on their own, so `reload` is only for
what they can't cover, like a new build on the Pi. It skips the panel, so it
won't discard an unsaved layout you have open.

```yaml
# configuration.yaml
rest_command:
  hamm_layout_next:
    url: 'http://<pi>:3000/api/command/layout-next'
    method: POST
    headers:
      X-HAMM-Token: !secret hamm_token
```
