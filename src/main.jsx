import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';
import { WorkoutProvider } from './context/WorkoutContext';
import { initNative } from './lib/native';
import './lib/restAlarm'; // iOS app: "Rest's up" notification when the phone is locked (no-op on the web)

initNative(); // iOS app: status bar, splash screen (no-op on the web)

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <WorkoutProvider>
      <App />
    </WorkoutProvider>
  </React.StrictMode>,
);