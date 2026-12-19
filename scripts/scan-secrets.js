// Fail closed without printing any matched contents.
const { execFileSync } = require('node:child_process');
const { readFileSync, existsSync } = require('node:fs');
const suspicious =
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\b(?:gh[pousr]_[\w]{30,}|github_pat_[\w]{65,}|AKIA[A-Z0-9]{16}|sb_secret_[\w-]{16,}|sk_live_\w{20,})\b|(?:SMTP_PASSWORD|SUPABASE_SERVICE_ROLE_KEY)\s*=\s*["']?[\w.-]{24,}/;
for (const file of execFileSync('git', ['ls-files', '-z'], { maxBuffer: 16 * 1024 * 1024 })
  .toString()
  .split('\0')
  .filter(Boolean)) {
  if (!existsSync(file)) continue;
  const bytes = readFileSync(file);
  if (bytes.includes(0)) continue;
  const text = bytes.toString();
  const serviceJwt = Array.from(text.matchAll(/eyJ[\w-]+\.([\w-]+)\.[\w-]+/g)).some((match) =>
    Buffer.from(match[1], 'base64url').toString().includes('service_role'),
  );
  if (suspicious.test(text) || serviceJwt) {
    console.error('Review possible secret in', file);
    process.exitCode = 1;
  }
}
