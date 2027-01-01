import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/bebas-neue/latin-400.css';
import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-700.css';
import './styles.css';
import { App } from './App.jsx';
import { Crash } from './ui/Crash.jsx';

createRoot(document.getElementById('root')).render(<StrictMode><Crash><App /></Crash></StrictMode>);
