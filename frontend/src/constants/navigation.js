import {
  Bookmark,
  GitCompareArrows,
  History,
  LayoutDashboard,
  Settings2,
  Waypoints,
} from 'lucide-react';

export const dashboardNavigation = [
  { label: 'Overview', to: '/dashboard', icon: LayoutDashboard, end: true },
  { label: 'Repositories', to: '/dashboard/repositories', icon: Waypoints },
  { label: 'Compare', to: '/dashboard/compare', icon: GitCompareArrows },
  { label: 'Saved', to: '/dashboard/saved', icon: Bookmark },
  { label: 'Analysis History', to: '/dashboard/history', icon: History },
];

export const dashboardSecondaryNavigation = [
  { label: 'Settings', to: '/dashboard/settings', icon: Settings2 },
];
