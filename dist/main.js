import { runAction } from './action.js';
runAction(process.env).catch((error) => {
    const message = error instanceof Error ? error.message : 'Action failed.';
    let safe = message;
    for (const key of ['INPUT_TOKEN', 'INPUT_PRIVATE-TOKEN', 'INPUT_COMMUNITY-AUTHOR-EMAILS']) {
        const token = process.env[key]?.trim();
        if (token)
            safe = safe.replaceAll(token, '[redacted]');
    }
    console.error(`Code Statistics Analyzer: ${safe.replace(/[\r\n]/g, ' ')}`);
    process.exitCode = 1;
});
