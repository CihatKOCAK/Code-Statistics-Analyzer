const login = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;
const pageSize = 100;
const maxPages = 5;
function apiError({ status, headers }) {
    const retry = headers.get('retry-after');
    const reset = headers.get('x-ratelimit-reset');
    if (status === 429 ||
        (status === 403 && (retry || headers.get('x-ratelimit-remaining') === '0'))) {
        let hint = 'Try again later.';
        if (retry && /^\d{1,8}$/.test(retry)) {
            hint = `Retry after ${retry} seconds.`;
        }
        else if (reset && /^\d{1,10}$/.test(reset)) {
            hint = `Retry after ${new Date(Number(reset) * 1000).toISOString()}.`;
        }
        return new Error(`GitHub API rate limit reached (HTTP ${status}). ${hint}`);
    }
    if (status === 401 || status === 403) {
        return new Error(`GitHub API access denied (HTTP ${status}). Check permissions and rate limits.`);
    }
    if (status === 404)
        return new Error('GitHub user not found (HTTP 404).');
    return new Error(`GitHub API request failed (HTTP ${status}).`);
}
async function getPage(username, page, { token, signal }) {
    const timeout = AbortSignal.timeout(15_000);
    const url = `https://api.github.com/users/${username}/repos?type=owner&per_page=${pageSize}&page=${page}`;
    let response;
    try {
        response = await fetch(url, {
            headers: {
                Accept: 'application/vnd.github+json',
                'X-GitHub-Api-Version': '2026-03-10',
                'User-Agent': 'Code-Statistics-Analyzer',
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            redirect: 'error',
            signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        });
    }
    catch {
        // Neither transport errors nor API response bodies are safe to log.
        throw new Error(timeout.aborted ? 'GitHub API request timed out.' : 'GitHub API request failed or cancelled.');
    }
    if (response.status !== 200) {
        await response.body?.cancel().catch(() => { });
        throw apiError(response);
    }
    const entries = await response.json().catch(() => null);
    // Use the next relation only. Never forward credentials to a Link URL.
    const next = /\brel\s*=\s*"?next\b/i.test(response.headers.get('link') ?? '');
    if (!Array.isArray(entries) ||
        entries.length > pageSize ||
        ((page > 1 || next) && !entries.length)) {
        throw new Error('Invalid or incomplete GitHub repository page.');
    }
    return { entries, next };
}
function isObject(value) {
    return typeof value === 'object' && value !== null;
}
function parseRepository(value) {
    if (!isObject(value))
        throw new Error('Invalid GitHub repository.');
    const { owner, name, default_branch: branch, size, archived, fork, visibility } = value;
    if (!isObject(owner) ||
        typeof owner.login !== 'string' ||
        typeof owner.type !== 'string' ||
        typeof name !== 'string' ||
        !/^[a-zA-Z0-9._-]{1,100}$/.test(name) ||
        name === '.' ||
        name === '..' ||
        typeof branch !== 'string' ||
        !branch ||
        branch.startsWith('-') ||
        /[\p{Cc} ]/u.test(branch) ||
        typeof size !== 'number' ||
        !Number.isSafeInteger(size) ||
        size < 0 ||
        typeof archived !== 'boolean' ||
        typeof fork !== 'boolean' ||
        typeof value.private !== 'boolean' ||
        (visibility !== 'public' && visibility !== 'private' && visibility !== 'internal')) {
        throw new Error('Invalid GitHub repository metadata.');
    }
    return {
        repository: { owner: owner.login, name, branch, sizeKiB: size },
        personal: owner.type === 'User' && !value.private && visibility === 'public',
        archived,
        fork,
    };
}
export async function discover(username, options = {}) {
    if (!login.test(username))
        throw new Error('Invalid GitHub username.');
    const excludedNames = new Set(options.exclude?.map((name) => name.toLowerCase()));
    const repositories = [];
    const seen = new Set();
    let excluded = 0;
    for (let page = 1; page <= maxPages; page++) {
        const { entries, next } = await getPage(username, page, options);
        for (const value of entries) {
            const { repository, personal, archived, fork } = parseRepository(value);
            const owner = repository.owner.toLowerCase();
            const name = repository.name.toLowerCase();
            const key = `${owner}/${name}`;
            if (seen.has(key)) {
                throw new Error('Repeated GitHub repository during pagination. Retry the scan.');
            }
            seen.add(key);
            if (!personal ||
                !login.test(repository.owner) ||
                owner !== username.toLowerCase() ||
                (fork && !options.includeForks) ||
                (archived && !options.includeArchived) ||
                excludedNames.has(name)) {
                excluded++;
            }
            else {
                repositories.push(repository);
            }
        }
        if (!next)
            return { repositories, excluded };
    }
    throw new Error(`GitHub repository limit exceeded (${maxPages * pageSize}).`);
}
