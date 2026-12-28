import { runAction } from './action.js';
runAction(process.env).catch((error) => {
    const message = error instanceof Error ? error.message : 'Action failed.';
    const token = process.env.INPUT_TOKEN?.trim();
    const safe = token ? message.replaceAll(token, '[redacted]') : message;
    console.error(`Code Statistics Analyzer: ${safe.replace(/[\r\n]/g, ' ')}`);
    process.exitCode = 1;
});
