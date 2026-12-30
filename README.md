# Character window

Pull your hands apart in front of your webcam and a window opens between them. Inside it, you are someone else.
Throw your hands wide and the window takes over the whole screen.

The character follows your head, mouth and eyes on your own computer, so there is no AI delay while you film.

## Try it

You need [Node.js](https://nodejs.org) 22.12 or newer, [Git](https://git-scm.com), a webcam and Chrome.

```sh
git clone https://github.com/thrishma/character-window.git
cd character-window
npm install
npm run dev
```

Open http://localhost:5199 and turn on the webcam. Practice mode is free: a green stand-in shows in the window.

To become a character, you need a [fal.ai](https://fal.ai/dashboard/keys) key with some credit:

```sh
cp .env.example .env     # then paste your key after FAL_KEY=
```

1. Pick a character, or open **Change what the character looks like** and choose any picture.
2. Press **Bring in the character**. It takes 10 to 20 seconds and costs about $0.04 to $0.10. After that it is free.
3. Touch your fingertips together, then pull your hands apart.
4. Press **Record**. From 11 seconds in, throw your hands apart fast for the big finish.

Videos are saved to your Downloads folder: the finished one, and a plain webcam copy.

## If something goes wrong

- **"No fal key yet":** the key goes in a file called `.env` in this folder, on the line `FAL_KEY=`, with no spaces.
- **fal refuses the request:** check that the key is copied whole and that your fal account has credit.
- **Port 5199 is in use:** the page is already running in another terminal. Close that one, or run
  `npm run dev -- --port 5200` and open that address.
- **No webcam:** allow the camera for this page in Chrome, and close other apps that are using it.
- **The window does not open:** keep both hands in view in good light, touch your fingertips together, then pull apart.
- **Spider hero looks different from the video:** its picture is not shared here, so it is drawn from the description
  alone. For a closer match, choose your own picture.

## Your privacy

- Your webcam stays on your computer until you bring in a character. That sends one photo of you to fal.
- **Live AI** is optional and sends your webcam video to fal while it is on.
- The fal key stays on your computer's own server. The page never sees it. This is made to run on your computer, not to
  be put online.

## How it works

- **Finding you:** MediaPipe finds your hands, face and arms in the browser.
- **Drawing the character:** one photo is redrawn as the character at your angle (`fal-ai/flux-2/klein/4b/edit`, 4 tries
  at most). A copy without the mask, never shown, helps measure where the face is (`src/bare-face.ts`). Then the character
  is cut out (`fal-ai/birefnet/v2`) and placed in front of its empty scene (`src/scene.ts`).
- **Moving it:** WebGL bends that one picture to follow your head, mouth and eyes (`src/puppet.ts`,
  `src/puppet-shaders.ts`). It keeps facing the way you faced when it was drawn.
- **The big finish:** your real hands and arms are laid over the character, in its colours (`src/villain-arms.ts`).
- **Live AI:** the whole body moves, but about 1.4 seconds late (`vast/eden-live-5b-video`, $0.0035 a second, at least 10
  seconds, stopped after 3 minutes).

Prices are what fal charged in December 2026, so check theirs before you start.

## Add a character

Characters are in `src/characters.ts`: a description, and an optional picture in `public/characters/`. That folder is not
committed, so only share artwork you have the right to share.

## Check the code

```sh
npm test
npm run typecheck
```
