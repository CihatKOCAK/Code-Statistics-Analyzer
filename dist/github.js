const login = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;
const repositoryName = /^[a-zA-Z0-9._-]{1,100}$/;
const pageSize = 100;
const maxPages = 5;
const limit = maxPages * pageSize;
export function privateAccess(names, token, publicToken) {
    if (!Array.isArray(names) ||
        !names.length ||
        names.length > 50 ||
        [...names].some((name) => typeof name !== 'string' || !repositoryName.test(name) || /(?:\.git|\.)$/i.test(name)) ||
        new Set(names.map((name) => name.toLowerCase())).size !== names.length) {
        throw new Error('Select 1–50 distinct private repository names without owner or .git suffix.');
    }
    // The token format identifies its family. The user must restrict its repository grants.
    if (typeof token !== 'string' ||
        !/^github_pat_[a-zA-Z0-9_]+$/.test(token) ||
        token === publicToken?.trim()) {
        throw new Error('Private access requires a separate read-only fine-grained GitHub token.');
    }
    return { names: [...names], token };
}
function apiError({ status, headers }, privateRepo) {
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
        return new Error(privateRepo
            ? 'Private repository unavailable (HTTP 404).'
            : 'GitHub user not found (HTTP 404).');
    return new Error(`GitHub API request failed (HTTP ${status}).`);
}
async function get(path, token, signal) {
    const timeout = AbortSignal.timeout(15_000);
    let response;
    try {
        response = await fetch(`https://api.github.com${path}`, {
            method: 'GET',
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
        throw apiError(response, path.startsWith('/repos/'));
    }
    const data = await response.json().catch(() => null);
    return { data, headers: response.headers };
}
async function getPage(username, page, { token, signal }) {
    const { data: entries, headers } = await get(`/users/${username}/repos?type=owner&per_page=${pageSize}&page=${page}`, token, signal);
    // Use the next relation only. Never forward credentials to a Link URL.
    const next = /\brel\s*=\s*"?next\b/i.test(headers.get('link') ?? '');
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
        !repositoryName.test(name) ||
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
        personalPublic: owner.type === 'User' && !value.private && visibility === 'public',
        personalPrivate: owner.type === 'User' && value.private && visibility === 'private',
        archived,
        fork,
    };
}
export async function discover(username, options = {}) {
    if (!login.test(username))
        throw new Error('Invalid GitHub username.');
    const access = options.privateAccess === undefined
        ? undefined
        : privateAccess(options.privateAccess?.names, options.privateAccess?.token, options.token);
    const excludedNames = new Set(options.exclude?.map((name) => name.toLowerCase()));
    const repositories = [];
    const seen = new Set();
    const filtered = (fork, archived) => (fork && !options.includeForks) || (archived && !options.includeArchived);
    let excluded = 0;
    for (let page = 1; page <= maxPages; page++) {
        const { entries, next } = await getPage(username, page, options);
        for (const value of entries) {
            const { repository, personalPublic, archived, fork } = parseRepository(value);
            const owner = repository.owner.toLowerCase();
            const name = repository.name.toLowerCase();
            const key = `${owner}/${name}`;
            if (seen.has(key)) {
                throw new Error('Repeated GitHub repository during pagination. Retry the scan.');
            }
            seen.add(key);
            if (!personalPublic ||
                !login.test(repository.owner) ||
                owner !== username.toLowerCase() ||
                filtered(fork, archived) ||
                excludedNames.has(name)) {
                excluded++;
            }
            else {
                repositories.push(repository);
            }
        }
        if (!next)
            break;
        if (page === maxPages)
            throw new Error(`GitHub repository limit exceeded (${limit}).`);
    }
    if (access) {
        if (seen.size + access.names.length > limit)
            throw new Error(`GitHub repository limit exceeded (${limit}).`);
        // Never enumerate a token's grants. Check each selected name on the fixed API origin.
        for (const name of access.names) {
            if (excludedNames.has(name.toLowerCase())) {
                excluded++;
                continue;
            }
            if (seen.has(`${username}/${name}`.toLowerCase()))
                throw new Error('Private selection overlaps public discovery.');
            const { data } = await get(`/repos/${username}/${name}`, access.token, options.signal);
            const { repository, personalPrivate, archived, fork } = parseRepository(data);
            if (!personalPrivate ||
                !login.test(repository.owner) ||
                repository.owner.toLowerCase() !== username.toLowerCase() ||
                repository.name.toLowerCase() !== name.toLowerCase())
                throw new Error('GitHub metadata does not match the selected personal private repository.');
            if (filtered(fork, archived))
                excluded++;
            else
                repositories.push({ ...repository, private: true });
        }
    }
    return { repositories, excluded };
}
