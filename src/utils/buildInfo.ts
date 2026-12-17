export function obtenerBuildSha(): string {
  const candidatos = [
    process.env.GIT_SHA,
    process.env.COMMIT_SHA,
    process.env.NORTHFLANK_BUILD_COMMIT,
    process.env.SOURCE_VERSION,
  ];

  for (const valor of candidatos) {
    if (typeof valor === 'string' && valor.trim().length > 0) {
      return valor.trim();
    }
  }

  return 'unknown';
}
