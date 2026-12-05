import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';
import peach from './theme/peach.json';
import { applyTheme as applyPeachTheme } from './theme/peachTheme';
import { WorkoutProvider } from './context/WorkoutContext';
import { applyTokens, getCachedTokens, loadAppTheme } from './theme/appTheme';

// Peach design: colours, fonts, radius, spacing from src/theme/peach.json
applyPeachTheme(peach);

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
