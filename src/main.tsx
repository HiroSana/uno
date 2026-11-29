import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './styles.css';
import './ui/card-effects.css';
import './ui/action-effects.css';
import './ui/customization.css';
import './ui/room-feedback.css';
import './ui/game-hub.css';
import './ui/fuse-cats.css';
import './ui/fuse-draw.css';
import './ui/gem-guild.css';

createRoot(document.getElementById('root')!).render(<App/>);
