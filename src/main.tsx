import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/700.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import './estilos/estilos.css';
import App from './App';
import { iniciarTema } from './tema';

iniciarTema(); // antes de pintar, para no ver un destello del tema equivocado

const raiz = document.getElementById('raiz');
if (!raiz) throw new Error('Falta el elemento #raiz');
createRoot(raiz).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
