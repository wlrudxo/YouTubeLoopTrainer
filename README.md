# PhraseLoop

PhraseLoop captures a short section of a YouTube video in Chrome. A local companion downloads the audio so you can check the transcript, practise dictation and optionally create an Anki card. See [project status](STATUS.md) for the maintenance decision.

## Install and pair

Use Chrome, Node.js 24 and npm. Put `yt-dlp` and `ffmpeg` on your `PATH` for MP3 processing. Run these commands from the repository root.

```sh
npm ci
npm run build
npm run companion
```

1. Keep the companion running. It prints the local address (default `http://127.0.0.1:17311`) and the path to its configuration file.
2. Open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked** and select the generated `dist` folder.
3. Open the PhraseLoop popup and click the settings gear. Under **Local Dictation Companion**, enter the server URL and the token from the first startup or the local `config.json`. Click **Save & Connect**. The extension saves these settings after pairing succeeds.

For later sessions, start the companion with `npm run companion`. Keep the token and startup output private.

## Capture and review

1. Open a YouTube watch page and expand **PL**. Turn on captions before marking the phrase to collect visible text. The extension uses a time range if the label is blank. It does not fetch a full transcript or transcribe audio.
2. Set **A** and **B** at least one second apart. Drag the trim handles, use **Preview** or **Loop** to check the range, then edit the label if needed. Labels can contain up to 10,000 characters.
3. Click **Send**. If delivery fails, check the connection and choose **Send all** in the popup. Deleting a pending entry can remove its only copy.
4. Choose **Open Dictation** in the popup. The inbox opens the first item awaiting export. A successful send confirms the import. MP3 processing runs separately. If it fails, check the media tools and use **Retry MP3** in the companion.
5. Listen to the clip and correct **Transcript**. Add an optional meaning, notes or tags, then choose **Save draft** or [export to Anki](#anki).

**Discard** deletes the local loop and its audio and blocks later imports of the same loop ID. Existing Anki cards remain. After an export or discard, the inbox selects the first remaining item in the current filter.

### Shortcuts

Outside text fields, selects and editable areas, use `[` to set A, `]` to set B, `\` to send and `Esc` to stop looping. In the label field, `Enter` sends the loop and `Shift+Enter` inserts a line break.

## Anki

Install AnkiConnect (add-on code `2055492159`) and keep Anki Desktop running. The default AnkiConnect address is `http://127.0.0.1:8765`. Once the MP3 is ready and the transcript is nonempty, choose **Add to Anki**. Each click that succeeds creates a new note, even if the button already says **Added ✓**.

The default deck is `English::PhraseLoop`. PhraseLoop creates the `PhraseLoop Dictation` note type if missing. Its default front plays the audio and shows a linked thumbnail when available. The back also shows the transcript, meaning, notes and source details. For an existing note type, PhraseLoop checks the required fields and leaves the templates, styling, field order and custom fields intact.

## Local data

Chrome stores the [pending queue](src/shared/types.ts) under `phraseLoopData` and the [connection settings](src/shared/companion.ts) separately in `chrome.storage.local`. The extension queues each loop before sending it to `POST /import`. After a successful response, it removes the delivered ID and drops empty video entries.

The companion stores imported loops, transcripts and generated media in `PhraseLoopData` under your home directory. Set `PHRASELOOP_DATA_DIR` before startup to use a separate directory outside the checkout. Each new directory gets its own configuration and token. On startup the companion resumes queued and interrupted media jobs.

- `config.json` contains pairing and Anki settings. `discarded.json` records discarded IDs.
- `videos/<videoId>/source.json` holds source metadata.
- `videos/<videoId>/loops/<loopId>/` holds `item.json` and the completed `audio.mp3`.

## Development

| Area | Entry points |
| --- | --- |
| YouTube panel, captions and playback | [Content script](src/content/index.ts), [shortcuts](src/content/shortcuts.ts) |
| Queue writes and companion requests | [Service worker](src/background/index.ts), [storage](src/shared/storage.ts) |
| Delivery and pairing | [Popup](src/popup/index.ts), [settings](src/settings/index.ts) |
| Local review and export | [Server](scripts/companion/server.mjs), [review UI](scripts/companion/web/app.js), [storage](scripts/companion/storage.mjs), [media](scripts/companion/media.mjs), [Anki](scripts/companion/anki.mjs) |

Run `npm test` for the extension and companion tests and `npx tsc --noEmit` for type checking. After extension changes, run `npm run build`, reload the unpacked extension in Chrome and refresh open YouTube tabs. The [build scripts](package.json) generate `dist` from the [manifest](public/manifest.json) and source files.

## License

MIT
