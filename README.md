# CardVault

Visiting card scanner and contact wallet. A static web app: plain HTML, CSS and JavaScript, no build step, no server.

## Put it online with GitHub Pages

1. Create a new repository on github.com, for example `cardvault`.
2. Unzip the package. In the repository choose **Add file > Upload files**, drag in everything inside the folder (including the `ocr` and `fonts` folders), and commit.
3. Open **Settings > Pages**. Under **Build and deployment** choose **Deploy from a branch**, then branch `main` and folder `/ (root)`. Save.
4. After a minute or two the address appears there: `https://YOUR-NAME.github.io/cardvault/`

`index.html` must be at the top of the repository, not inside another folder.

## Set up the phone

1. iPhone: open the address in Safari, then Share > **Add to Home Screen**. Android: open it in Chrome, then menu > **Add to Home screen**.
2. Open CardVault from the new icon.
3. In Settings, follow the steps to create a free Google AI Studio key and paste it. Do not turn on billing.

**Never put the key in these files or in the repository.** It belongs only in the app's Settings on the phone.

## Updating

Upload the changed files and raise the `VERSION` number at the top of `sw.js`. Phones pick up the new version the second time the app is opened. Saved cards are kept as long as the web address stays the same.

## Files

| File | What it does |
|---|---|
| `index.html` | Screens and styling |
| `app.js` | The app: scanner, card reading, saving, contacts, settings |
| `detect.js` | Finds the card's edges in the camera picture |
| `parser.js` | Backup reader's rules for names, phones and addresses |
| `sw.js` | Lets the app open without internet |
| `ocr/` | Backup text reader (Tesseract, Apache 2.0) |
| `fonts/` | Schibsted Grotesk (Open Font License) |
| `_headers` | Security rules, used only by Netlify or Cloudflare |

## Privacy

Cards are stored only on the phone that scanned them. For reading, card photos are sent to Google Gemini with the user's own key. On Google's free plan they may be used to improve Google's products. There is no cloud copy, so save a backup from Settings every week.
