import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';
import { WorkoutProvider } from './context/WorkoutContext';
import { applyTokens, getCachedTokens, loadAppTheme } from './theme/appTheme';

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