import { checkPrivateToken } from './credentials.js';
const login = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;
const repositoryName = /^[a-zA-Z0-9._-]{1,100}$/;
const pageSize = 100;
const maxPages = 5;
const limit = maxPages * pageSize;
export const privateRepositoryLimit = 100;
function privateCredential(token, publicToken) {
    checkPrivateToken(token);
    if (token === publicToken?.trim()) {
        throw new Error('Private access requires a separate read-only fine-grained GitHub token.');
    }
    return token;
}
export function accessibleAccess(token, publicToken) {
    return { accessible: true, token: privateCredential(token, publicToken) };
}
export function privateAccess(names, token, publicToken) {
    if (!Array.isArray(names) ||
        !names.length ||
        names.length > privateRepositoryLimit ||
        [...names].some((name) => typeof name !== 'string' || !repositoryName.test(name) || /(?:\.git|\.)$/i.test(name)) ||
        new Set(names.map((name) => name.toLowerCase())).size !== names.length) {
        throw new Error(`Select 1–${privateRepositoryLimit} distinct private repository names without owner or .git suffix.`);
    }
    return { names: [...names], token: privateCredential(token, publicToken) };
}
function validateAccess({ privateAccess: access, token }) {
    if (access === undefined)
        return;
    if (!isObject(access))
        throw new Error('Invalid private access mode.');
    if ('accessible' in access) {
        if (access.accessible !== true || 'names' in access)
            throw new Error('Choose one private access mode.');
        return accessibleAccess(access.token, token);
    }
    return privateAccess(access.names, access.token, token);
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
async function getPage(query, page, token, signal) {
    const { data: entries, headers } = await get(`${query}&per_page=${pageSize}&page=${page}`, token, signal);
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
function parseRepository(value, automatic = false) {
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
        (automatic && (typeof value.disabled !== 'boolean' || /(?:\.git|\.)$/i.test(name))) ||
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
        disabled: value.disabled,
    };
}
export async function discover(username, options = {}) {
    if (!login.test(username))
        throw new Error('Invalid GitHub username.');
    const access = validateAccess(options);
    const excludedNames = new Set(options.exclude?.map((name) => name.toLowerCase()));
    const repositories = [];
    const seen = new Set();
    const filtered = (fork, archived) => (fork && !options.includeForks) || (archived && !options.includeArchived);
    let excluded = 0;
    async function list(automatic) {
        const query = automatic
            ? '/user/repos?affiliation=owner&visibility=private&sort=full_name&direction=asc'
            : `/users/${username}/repos?type=owner`;
        for (let page = 1; page <= maxPages; page++) {
            const { entries, next } = await getPage(query, page, automatic?.token ?? options.token, options.signal);
            if (seen.size + entries.length > limit)
                throw new Error(`GitHub repository limit exceeded (${limit}).`);
            for (const value of entries) {
                const { repository, personalPublic, personalPrivate, archived, fork, disabled } = parseRepository(value, !!automatic);
                const owner = repository.owner.toLowerCase();
                const name = repository.name.toLowerCase();
                const key = `${owner}/${name}`;
                if (seen.has(key)) {
                    throw new Error('Repeated GitHub repository during pagination. Retry the scan.');
                }
                seen.add(key);
                // Opt-ins for forks and archives never broaden automatic private discovery.
                const eligible = automatic
                    ? personalPrivate && !fork && !archived && !disabled
                    : personalPublic && !filtered(fork, archived);
                if (!eligible ||
                    !login.test(repository.owner) ||
                    owner !== username.toLowerCase() ||
                    excludedNames.has(name)) {
                    excluded++;
                }
                else {
                    repositories.push(automatic ? { ...repository, private: true } : repository);
                }
            }
            if (!next)
                break;
            if (page === maxPages || seen.size === limit)
                throw new Error(`GitHub repository limit exceeded (${limit}).`);
        }
    }
    await list();
    if (access && 'accessible' in access) {
        const { data } = await get('/user', access.token, options.signal);
        if (!isObject(data) ||
            data.type !== 'User' ||
            typeof data.login !== 'string' ||
            !login.test(data.login) ||
            data.login.toLowerCase() !== username.toLowerCase())
            throw new Error('Private token owner does not match the requested GitHub user.');
        await list(access);
    }
    else if (access) {
        if (seen.size + access.names.length > limit)
            throw new Error(`GitHub repository limit exceeded (${limit}).`);
        // Selection mode never lists a token's grants.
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
