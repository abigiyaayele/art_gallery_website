import { Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { ArtistPage } from './pages/ArtistPage';
import { ArtistsPage } from './pages/ArtistsPage';
import { ArtworkPage } from './pages/ArtworkPage';
import { BrowsePage } from './pages/BrowsePage';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="art" element={<BrowsePage />} />
        <Route path="art/:artist/:slug" element={<ArtworkPage />} />
        <Route path="artists" element={<ArtistsPage />} />
        <Route path="artists/:slug" element={<ArtistPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
