import { LoadingScreen } from './ui/loadingScreen';

// Starts the game once the loading screen, which is in the page itself, has been drawn. Building
// the map holds the browser up, so starting any sooner could leave the window blank meanwhile.
const loading = new LoadingScreen(document.getElementById('loading') as HTMLElement);

/** The browser draws after a frame's callbacks, so by the next frame the last one has been drawn. */
requestAnimationFrame(() =>
  requestAnimationFrame(() => void import('./main').then(({ run }) => run(loading))),
);
