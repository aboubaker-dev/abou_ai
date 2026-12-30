import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import { paintColors, savedColors } from './lib/colors';
import { paintLive, savedLive } from './lib/live';

paintColors(savedColors());
paintLive(savedLive());

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
