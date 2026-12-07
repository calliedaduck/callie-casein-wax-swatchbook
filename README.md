# Casein & Wax Swatchbook

A quiet, tactile browser tool for testing matte casein washes and wax colored-pencil strokes on textured paper, then saving small swatch cards.

**Live site:** https://calliedaduck.github.io/callie-casein-wax-swatchbook/

## Features

- **Two tactile mediums:**
  - **Casein Wash** — soft, matte, fast-drying milk-paint dabs.
  - **Wax Pencil** — dry, toothy grain that catches on the paper's cold-press texture.
- **Paper tooth & pigment controls:** Adjust brush size, opacity, paper tooth, and pick from curated earth/mineral pigments or any custom color.
- **Undo & Clear:** Up to 25 undo steps (`Ctrl/Cmd + Z` or the Undo button).
- **Local Swatch Tray:** Label and save swatch cards to `localStorage`, click a saved card to reload it onto the canvas, or select up to two cards to compare side-by-side.

## Running Locally

No build step or dependencies are required. You can either:

1. Open `index.html` directly in any modern browser, or
2. Serve the folder with a static server:
   ```bash
   python3 -m http.server 8000
   ```
   Then visit `http://localhost:8000`.

## GitHub Pages

Because `index.html`, `styles.css`, and `app.js` live at the repository root with relative paths, GitHub Pages can serve the `main` branch directly.
