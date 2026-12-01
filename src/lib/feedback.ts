/**
 * The Feedback button in Settings (<ewo-feedback>): its script is Dashboard's, relayed by our own
 * server as /_f.js (server/feedback.mjs), so the CSP stays 'self' and Fundus vendors nothing. Loading
 * it sends nothing: a report goes to /_f only when someone writes one and presses Send. With
 * Dashboard off or down the script is empty, the element stays undefined, and Settings shows no
 * Feedback row (Settings.svelte).
 *
 * Production only, like Census: in Vite's dev server /_f.js is a 404, which the end-to-end tests
 * would count as an error.
 */
let loaded = false;

export function loadFeedback() {
  if (loaded || !import.meta.env.PROD) return;
  loaded = true;
  const script = document.createElement('script');
  script.src = '/_f.js';
  script.defer = true;
  document.head.append(script);
}
