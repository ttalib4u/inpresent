import { useRegisterSW } from "virtual:pwa-register/react";

// Checks for a new version every hour while the app is open
const CHECK_EVERY_MS = 60 * 60 * 1000;

export default function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (registration) setInterval(() => registration.update(), CHECK_EVERY_MS);
    },
  });

  if (!needRefresh) return null;

  return (
    <div className="toast" role="status">
      <span>A new version of InPresent is ready.</span>
      <button className="btn btn-light" onClick={() => updateServiceWorker(true)}>Update</button>
      <button className="toast-close" onClick={() => setNeedRefresh(false)} aria-label="Dismiss">×</button>
    </div>
  );
}