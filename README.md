# Sparkling Rose

A sparkling 3D crystal rose and a full crystal rose bouquet in one viewer.
Switch between them with the **Rose / Bouquet** toggle next to **Replay** (or press `B`).

![Sparkling Rose preview](preview.png)

## Features

- Two scenes in one clean project: a single sculpted rose and a complete bouquet.
- Real-time WebGL2 point-splat renderer with velvet depth occlusion, additive
  crystal sprites, bloom and drifting sparkles.
- Auto-framing for both scenes, smooth assembly animation and continuous idle drift.
- Mouse, touch and keyboard controls; works on desktop and phone.

## Controls

| Action | Desktop | Phone |
| --- | --- | --- |
| Switch Rose / Bouquet | toggle button or `B` | toggle button |
| Turn the scene | drag | drag |
| Zoom | scroll | pinch |
| Replay the assembly | double-click, `R`, or Replay | double-tap or Replay |

You can also open `?view=rose` or `?view=bouquet` directly.

## Files

```
index.html         page shell, status/hint, top-right toggle + Replay
css/styles.css     layout and glassmorphic controls
js/scene.js        buildRoseScene() and buildBouquetScene()
js/engine.js       WebGL2 renderer: point-splat, velvet occlusion, bloom, auto-frame
js/ui.js           mode switch logic and URL (?view=rose|bouquet) sync
preview.png        preview image
```

No build step, no dependencies, no network calls. Open `index.html` on any static host.
