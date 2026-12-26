export function analyzeLanguages(languageBytes = {}, primaryLanguage = null) {
  const source = languageBytes &&
    typeof languageBytes === 'object' &&
    !Array.isArray(languageBytes)
    ? languageBytes
    : {};
  const distribution = Object.entries(source)
    .filter(([, bytes]) => Number.isFinite(bytes) && bytes >= 0)
    .map(([name, bytes]) => ({ name, bytes }))
    .sort((left, right) => right.bytes - left.bytes || left.name.localeCompare(right.name));

  const totalBytes = distribution.reduce((total, language) => total + language.bytes, 0);
  const languageDistribution = distribution.map((language) => ({
    ...language,
    percentage: totalBytes > 0 ? (language.bytes / totalBytes) * 100 : 0,
  }));
  const dominantLanguage = totalBytes > 0 ? languageDistribution[0] : null;

  return {
    totalBytes,
    languageCount: distribution.length,
    primaryLanguage: primaryLanguage || dominantLanguage?.name || null,
    primaryLanguageSource: primaryLanguage
      ? 'GitHub repository metadata'
      : dominantLanguage
        ? 'Largest language byte count'
        : null,
    dominantLanguage: dominantLanguage?.name ?? null,
    dominantLanguagePercentage: dominantLanguage?.percentage ?? 0,
    distribution: languageDistribution,
  };
}
