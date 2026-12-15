import type { ComponentType } from 'react';
import { createHashRouter } from 'react-router';
import { AppShell } from './layout/AppShell';
import { PageFallback } from './layout/PageFallback';
import { RouteError } from './layout/RouteError';
import { NotFoundPage } from './pages/NotFoundPage';

/** Loads one named page component on demand, so each section is its own chunk. */
function page<K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) {
  return async () => ({ Component: (await load())[name] });
}

export const router = createHashRouter([
  {
    // Full-screen Easter egg, reached from the brand image. No site chrome.
    path: '/beauty',
    lazy: page(() => import('@/features/beauty/BeautyPage'), 'BeautyPage'),
    HydrateFallback: PageFallback,
    ErrorBoundary: RouteError,
  },
  {
    path: '/',
    Component: AppShell,
    HydrateFallback: PageFallback,
    ErrorBoundary: RouteError,
    children: [
      {
        ErrorBoundary: RouteError,
        children: [
          { index: true, lazy: page(() => import('./pages/HomePage'), 'HomePage') },
          { path: 'market', lazy: page(() => import('@/features/market/MarketPage'), 'MarketPage') },
          {
            path: 'portfolio',
            lazy: page(() => import('@/features/portfolio/PortfolioPage'), 'PortfolioPage'),
          },
          {
            path: 'leaderboard',
            lazy: page(() => import('@/features/leaderboard/LeaderboardPage'), 'LeaderboardPage'),
          },
          {
            path: 'notes',
            lazy: page(() => import('@/features/notes/NotesLayout'), 'NotesLayout'),
            children: [
              { index: true, lazy: page(() => import('@/features/notes/BrowseNotes'), 'BrowseNotes') },
              { path: 'listings', lazy: page(() => import('@/features/notes/MyListings'), 'MyListings') },
              { path: 'files', lazy: page(() => import('@/features/notes/MyFiles'), 'MyFiles') },
              { path: 'offers', lazy: page(() => import('@/features/notes/Offers'), 'Offers') },
            ],
          },
          { path: 'arcade', lazy: page(() => import('@/features/arcade/ArcadePage'), 'ArcadePage') },
          { path: 'arcade/:gameId', lazy: page(() => import('@/features/arcade/GamePage'), 'GamePage') },
          { path: 'rules', lazy: page(() => import('./pages/RulesPage'), 'RulesPage') },
          { path: '*', Component: NotFoundPage },
        ],
      },
    ],
  },
]);
