import {
  Bookmark,
  Bot,
  GitBranch,
  GitCompareArrows,
  LayoutDashboard,
  Network,
  Settings2,
  Waypoints,
} from 'lucide-react';
import { getRepositoryOverviewPath } from './repositoryNavigation.js';

const workspaceItems = [
  {
    id: 'overview',
    category: 'Workspace',
    label: 'Overview',
    description: 'Dashboard home',
    keywords: 'home dashboard',
    to: '/dashboard',
    icon: LayoutDashboard,
  },
  {
    id: 'repositories',
    category: 'Workspace',
    label: 'Repositories',
    description: 'Open your repository workspace',
    keywords: 'projects repository',
    to: '/dashboard/repositories',
    icon: Waypoints,
  },
  {
    id: 'compare',
    category: 'Workspace',
    label: 'Compare repositories',
    description: 'Compare projects side by side',
    keywords: 'comparison insights',
    to: '/dashboard/compare',
    icon: GitCompareArrows,
  },
  {
    id: 'saved',
    category: 'Workspace',
    label: 'Saved repositories',
    description: 'Open your saved library',
    keywords: 'bookmarks library',
    to: '/dashboard/saved',
    icon: Bookmark,
  },
  {
    id: 'settings',
    category: 'Workspace',
    label: 'Settings',
    description: 'Profile, security, and appearance',
    keywords: 'account profile security theme',
    to: '/dashboard/settings',
    icon: Settings2,
  },
];

export function getDashboardSearchResults(query, repository) {
  const items = [...workspaceItems];

  if (repository?.owner && repository?.repo) {
    const repositoryName = `${repository.owner}/${repository.repo}`;
    const overviewPath = getRepositoryOverviewPath(repository);
    const repositoryKeywords = `${repository.owner} ${repository.repo} repository`;
    items.push(
      {
        id: 'repository-overview',
        category: 'Current repository',
        label: repositoryName,
        description: 'Open repository overview',
        keywords: `${repositoryKeywords} overview`,
        to: overviewPath,
        icon: GitBranch,
      },
      {
        id: 'repository-architecture',
        category: 'Current repository',
        label: `${repositoryName} · Architecture map`,
        description: 'Explore files and technology evidence',
        keywords: `${repositoryKeywords} architecture map tree`,
        to: `${overviewPath}/architecture`,
        icon: Network,
      },
      {
        id: 'repository-assistant',
        category: 'Current repository',
        label: `${repositoryName} · AI assistant`,
        description: 'Ask a repository-grounded question',
        keywords: `${repositoryKeywords} ai assistant chat`,
        to: `${overviewPath}/ai-assistant`,
        icon: Bot,
      },
    );
  }

  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) {
    return items;
  }

  return items.filter((item) => {
    const searchableText = `${item.label} ${item.description} ${item.keywords}`.toLowerCase();
    return terms.every((term) => searchableText.includes(term));
  });
}

export function getGitHubRepositoryCandidate(query) {
  const value = query.trim();
  const match = /^(?:(?:https?:\/\/)?(?:www\.)?github\.com\/)?([A-Za-z0-9][A-Za-z0-9-]{0,38})\/([A-Za-z0-9_.-]{1,100})\/?$/i.exec(value);

  return match ? `https://github.com/${match[1]}/${match[2]}` : null;
}
