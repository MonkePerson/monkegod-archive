# MonkeGod#1's archive

A static-only dark grey and white art archive for GitHub Pages. No build tools,
no backend, and no install step.

## Add art

1. Drop image or video files into `assets/art`.
2. Open `archive-data.js`.
3. Duplicate one item in `window.ARCHIVE_ITEMS`.
4. Change `title`, `date`, `type`, `file`, `tags`, and `description`.

Example:

```js
{
  title: "My New Piece",
  date: "2026-07-10",
  type: "image",
  file: "assets/art/my-new-piece.png",
  alt: "Short description of the image.",
  tags: ["finished", "digital"],
  description: "A note about the piece."
}
```

Use `type: "image"` for images and `type: "video"` for videos.

## Music

The music button uses browser-generated ambient tones, so it works without an
audio file. Browsers require a click before music can start.

For your own track later, add the file to `assets/audio`, then set `musicFile`
near the top of `script.js`, for example:

```js
const musicFile = "assets/audio/background.mp3";
```

## Publish on GitHub Pages

Upload these files to a GitHub repository, then enable Pages in the repository
settings. Use the main branch and the root folder.
