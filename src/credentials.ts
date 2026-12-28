export function checkPrivateToken(token: string | undefined): asserts token is string {
  // The token format identifies its family. The user must restrict its repository grants.
  if (typeof token !== 'string' || !/^github_pat_[A-Za-z0-9_]+$/.test(token)) {
    throw new Error(
      'Invalid private repository credential. Use a read-only fine-grained GitHub token.',
    );
  }
  // Node can log child environments, including transformed authorization headers.
  if (process.env.NODE_DEBUG || process.env.NODE_DEBUG_NATIVE) {
    throw new Error('Disable Node debug logging before accessing private repositories.');
  }
}
