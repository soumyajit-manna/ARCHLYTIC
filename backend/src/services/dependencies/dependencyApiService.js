import semver from 'semver';
import { createDependencyAnalysisService } from './dependencyAnalysisService.js';
import { createNpmRegistryService } from './npmRegistryService.js';

const DEFAULT_MAX_REGISTRY_PACKAGES = 300;
const DEFAULT_CONCURRENCY = 8;
const DEFAULT_CACHE_TTL_MS = 5 * 60 * 1000;

function classifyVersion(installedVersion, latestVersion) {
  const installed = semver.valid(installedVersion);
  const latest = semver.valid(latestVersion);
  if (!installed || !latest) {
    return {
      latestVersion,
      versionStatus: 'unknown',
    };
  }
  if (semver.gte(installed, latest)) {
    return {
      latestVersion,
      versionStatus: 'up-to-date',
    };
  }
  return {
    latestVersion,
    versionStatus: semver.major(latest) > semver.major(installed)
      ? 'major-update'
      : 'update-available',
  };
}

async function mapWithConcurrency(items, concurrency, iteratee) {
  const results = new Array(items.length);
  let nextIndex = 0;
  const workerCount = Math.min(
    Math.max(1, Math.floor(concurrency) || 1),
    items.length,
  );
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (nextIndex < items.length) {
        const index = nextIndex;
        nextIndex += 1;
        results[index] = await iteratee(items[index], index);
      }
    }),
  );
  return results;
}

export function createDependencyApiService({
  extractionService = createDependencyAnalysisService(),
  registryService = createNpmRegistryService(),
  maxRegistryPackages = DEFAULT_MAX_REGISTRY_PACKAGES,
  concurrency = DEFAULT_CONCURRENCY,
  cacheTtlMs = DEFAULT_CACHE_TTL_MS,
} = {}) {
  const extractionCache = new Map();

  async function loadExtraction(owner, repository) {
    const key = `${owner.toLowerCase()}/${repository.toLowerCase()}`;
    const cached = extractionCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }
    if (cached) extractionCache.delete(key);
    const value = await extractionService.analyze({ owner, repository });
    extractionCache.set(key, {
      value,
      expiresAt: Date.now() + cacheTtlMs,
    });
    return value;
  }

  return {
    async analyze({ owner, repository }) {
      const extracted = await loadExtraction(owner, repository);
      const packages = extracted.packages.map((item) => ({ ...item }));
      const applicationPackages = (extracted.applications || [])
        .flatMap((application) => application.packages || []);
      const allPackages = [...packages, ...applicationPackages];
      const uniqueNames = [...new Set(allPackages.map((item) => item.name))]
        .sort((left, right) => {
          const leftDirect = allPackages.some((item) =>
            item.name === left && item.relationship === 'direct');
          const rightDirect = allPackages.some((item) =>
            item.name === right && item.relationship === 'direct');
          if (leftDirect !== rightDirect) return leftDirect ? -1 : 1;
          return left.localeCompare(right);
        });
      const limited = uniqueNames.length > maxRegistryPackages;
      const selectedNames = uniqueNames.slice(0, maxRegistryPackages);
      const registryResults = await mapWithConcurrency(
        selectedNames,
        concurrency,
        async (name) => ({
          name,
          result: await registryService.getLatestVersion(name),
        }),
      );
      const registryByName = new Map(
        registryResults.map(({ name, result }) => [name, result]),
      );

      let unavailableCount = 0;
      for (const packageItem of packages) {
        const registryResult = registryByName.get(packageItem.name);
        if (!registryResult?.verified) {
          if (registryResult) unavailableCount += 1;
          packageItem.latestVersion = null;
          packageItem.latestVersionVerified = false;
          packageItem.versionStatus = 'unknown';
          continue;
        }
        const classified = classifyVersion(
          packageItem.installedVersion,
          registryResult.latestVersion,
        );
        packageItem.latestVersion = registryResult.latestVersion;
        packageItem.latestVersionVerified = true;
        packageItem.versionStatus = classified.versionStatus;
      }

      const applications = (extracted.applications || []).map((application) => {
        const applicationPackages = application.packages.map((item) => {
          const registryResult = registryByName.get(item.name);
          if (!registryResult?.verified) {
            return {
              ...item,
              latestVersion: null,
              latestVersionVerified: false,
              versionStatus: 'unknown',
            };
          }
          const classified = classifyVersion(
            item.installedVersion,
            registryResult.latestVersion,
          );
          return {
            ...item,
            latestVersion: registryResult.latestVersion,
            latestVersionVerified: true,
            versionStatus: classified.versionStatus,
          };
        });
        return {
          ...application,
          packages: applicationPackages,
          summary: {
            ...application.summary,
            outdatedDependencies: applicationPackages.filter((item) =>
              item.versionStatus === 'update-available' ||
              item.versionStatus === 'major-update').length,
            verifiedLatestVersions: applicationPackages.filter((item) =>
              item.latestVersionVerified).length,
            unknownLatestVersions: applicationPackages.filter((item) =>
              !item.latestVersionVerified).length,
          },
        };
      });

      const updated = {
        ...extracted,
        packages,
        applications,
        summary: {
          ...extracted.summary,
          outdatedDependencies: packages.filter((item) =>
            item.versionStatus === 'update-available' ||
            item.versionStatus === 'major-update').length,
          verifiedLatestVersions: packages.filter((item) =>
            item.latestVersionVerified).length,
          unknownLatestVersions: packages.filter((item) =>
            !item.latestVersionVerified).length,
        },
        registryVerification: {
          checkedPackages: selectedNames.length,
          totalUniquePackages: uniqueNames.length,
          limited,
          unavailablePackages: unavailableCount,
        },
      };
      if (limited) {
        updated.warnings = [
          ...updated.warnings,
          {
            code: 'REGISTRY_VERIFICATION_LIMITED',
            message: `Latest-version verification was limited to ${maxRegistryPackages} packages.`,
          },
        ];
      }
      return updated;
    },
  };
}
