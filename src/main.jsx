/**
 * Entry point: renders the app.
 * @module main
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import useUnsavedWarning from './lib/useUnsavedWarning';
import './index.css';
import './styles/arcade.css';
import './lib/ripple';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
