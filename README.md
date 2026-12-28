# SOCIALS

A playful social canvas for posting **thoughts**, **memes** and **stories**.

- **Thoughts** — type straight onto the card, pick a mood gradient and a voice (loud / poetic / terminal).
- **Memes** — canvas meme maker: built-in templates or your own image, draggable text and stickers, filters (deep fried, noir, vapor), JPEG download.
- **Stories** — multi-slide 9:16 stories with photos, emoji and text; full-screen viewer with auto-advance, hold to pause, arrow keys. Stories expire after 24 hours.
- Live WebGL shader background that follows the pointer, 3D tilt cards, emoji reaction bursts, four colour vibes.
- Shortcuts: `T` thought, `M` meme, `S` story, `Esc` close.

Everything is stored locally in the browser (IndexedDB). There is no backend or account system yet.

## Stack

React 19, TypeScript, Vite, Tailwind CSS v4, Motion, Zustand, idb-keyval.

## Develop

```bash
npm install
npm run dev      # http://localhost:5173
npm run build
npm run lint
```
