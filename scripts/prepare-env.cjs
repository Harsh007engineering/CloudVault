const fs = require('node:fs');
const { randomBytes } = require('node:crypto');
const path = 'server/.env';
let content = fs.existsSync(path) ? fs.readFileSync(path, 'utf8') : '';
for (const key of ['SESSION_SECRET', 'CRON_SECRET']) {
  const line = new RegExp('^' + key + '=(.*)$', 'm');
  const match = line.exec(content);
  if (match?.[1]?.trim()) continue;
  const value = key + '=' + randomBytes(48).toString('hex');
  content = match ? content.replace(line, value) : content.trimEnd() + '\n' + value + '\n';
}
fs.writeFileSync(path, content, { mode: 0o600 });
console.log('Local session and cron secret entries are present. Existing values were preserved.');
