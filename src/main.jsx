import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';
import './styles/motion.css';
import peach from './theme/peach.json';
import { applyTheme as applyPeachTheme } from './theme/peachTheme';
import { applyDesign, getDesignPref, applyAccentColor, getAccentColor, applyRounded, getRoundedPref } from './lib/theme';
import { WorkoutProvider } from './context/WorkoutContext';
import { initNative } from './lib/native';
import './lib/restAlarm'; // iOS app: "Rest's up" notification when the phone is locked (no-op on the web)

initNative(); // iOS app: status bar, splash screen (no-op on the web)
import { applyTokens, getCachedTokens, loadAppTheme } from './theme/appTheme';

// Retro design values (src/theme/peach.json); they only apply when Retro is picked.
// Modern (glow), dark, is the default; index.html already set data-design, this loads Retro's fonts.

// iOS only runs :active (the buttons' squish) on pages listening for touches
document.addEventListener("touchstart", () => {}, { passive: true });
applyPeachTheme(peach);
applyDesign(getDesignPref(), { save: false });
applyRounded(getRoundedPref(), { save: false }); // on unless switched off (Modern only)
applyAccentColor("glow", getAccentColor("glow"), { save: false });
applyAccentColor("retro", getAccentColor("retro"), { save: false });

// App-wide theme overrides (Theme studio): cached ones now, fresh ones once loaded
applyTokens(getCachedTokens());
loadAppTheme();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <WorkoutProvider>
      <App />
    </WorkoutProvider>
  </React.StrictMode>,
);
