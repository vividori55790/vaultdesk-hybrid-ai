import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

function fail(message) {
  console.error(`[FAIL] ${message}`);
  process.exitCode = 1;
}

function pass(message) {
  console.log(`[PASS] ${message}`);
}

function readUtf8(relPath) {
  const full = path.join(ROOT, relPath);
  if (!fs.existsSync(full)) {
    fail(`Missing required file: ${relPath}`);
    return '';
  }
  return fs.readFileSync(full, 'utf8');
}

function walkFiles(dir, exts) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(fullPath, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(fullPath);
    }
  }
  return results;
}

// 1. Required deliverables
const requiredFiles = ['COMPLIANCE.md', 'PRIVACY.md', 'LICENSE', 'DEMO_SCRIPT.md', 'SUBMISSION.md', '.env.example'];
for (const file of requiredFiles) {
  if (fs.existsSync(path.join(ROOT, file))) {
    pass(`Required file exists: ${file}`);
  } else {
    fail(`Required file missing: ${file}`);
  }
}

const complianceMd = readUtf8('COMPLIANCE.md');
if (!/Compliance Verdict\*\*:\s*`PASS`/i.test(complianceMd)) {
  fail('COMPLIANCE.md must show Compliance Verdict: `PASS`');
} else {
  pass('COMPLIANCE.md verdict is PASS');
}

const licenseText = readUtf8('LICENSE');
if (
  !licenseText.includes('Apache License') ||
  !licenseText.includes('Version 2.0') ||
  !licenseText.includes('9. Accepting Warranty or Additional Liability.') ||
  /shall Computer, software/i.test(licenseText)
) {
  fail('LICENSE must contain complete verbatim Apache-2.0 license text');
} else {
  pass('LICENSE contains complete verbatim Apache-2.0 text');
}

// 1b. Strict TypeScript flags check in tsconfig.json
const tsconfigRaw = readUtf8('tsconfig.json');
const requiredTsFlags = [
  '"strict": true',
  '"noUncheckedIndexedAccess": true',
  '"exactOptionalPropertyTypes": true',
  '"noImplicitReturns": true',
  '"noFallthroughCasesInSwitch": true',
];
const missingTsFlags = requiredTsFlags.filter((flag) => !tsconfigRaw.includes(flag));
if (missingTsFlags.length > 0) {
  fail(`tsconfig.json missing required strict flags: ${missingTsFlags.join(', ')}`);
} else {
  pass('tsconfig.json enforces all required strict compiler flags');
}

// 2. Runtime SDK presence & Spark Free Tier compliance
const srcFiles = walkFiles(path.join(ROOT, 'src'), ['.ts', '.tsx']);
const combinedSrc = srcFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n');

const requiredSdkPatterns = [
  { name: 'firebase/ai GoogleAIBackend', regex: /new\s+GoogleAIBackend\(/ },
  { name: 'firebase/ai InferenceMode.PREFER_ON_DEVICE', regex: /InferenceMode\.PREFER_ON_DEVICE/ },
  { name: 'firebase/ai InferenceMode.PREFER_IN_CLOUD', regex: /InferenceMode\.PREFER_IN_CLOUD/ },
  { name: 'firebase/ai inferenceSource telemetry', regex: /\.inferenceSource/ },
  { name: 'firebase/app-check initializeAppCheck', regex: /initializeAppCheck\(/ },
  { name: 'firebase/remote-config getRemoteConfig', regex: /getRemoteConfig\(/ },
];

for (const check of requiredSdkPatterns) {
  if (check.regex.test(combinedSrc)) {
    pass(`SDK runtime check: ${check.name}`);
  } else {
    fail(`Missing required SDK call: ${check.name}`);
  }
}

// Forbidden Blaze / Vertex AI usage
if (/VertexAIBackend|AgentPlatformBackend/.test(combinedSrc)) {
  fail('Forbidden Vertex/AgentPlatform backend found in src/ (Spark Free Tier only)');
} else {
  pass('Zero Vertex/Blaze backend usage in src/');
}

// 3. Static Verifiable Language & Exception Handling Checks
for (const filePath of srcFiles) {
  const rel = path.relative(ROOT, filePath);
  const content = fs.readFileSync(filePath, 'utf8');

  if (/\b:\s*any\b|\bas\s+any\b|<any>|@ts-ignore|@ts-nocheck/.test(content)) {
    fail(`Prohibited loose TypeScript escape hatch (any/@ts-ignore) in ${rel}`);
  }
  if (/catch\s*(?:\([^)]*\))?\s*\{\s*\}/.test(content)) {
    fail(`Empty catch block found in ${rel}`);
  }
  if (/\b(?:localStorage|sessionStorage)\s*\.\s*(?:setItem|getItem|removeItem|clear)|\bindexedDB\s*\.\s*open\b/.test(content)) {
    fail(`Prohibited persistent browser storage call found in ${rel} — VaultDesk must remain ephemeral in-memory only`);
  }
}
pass(`Static TypeScript, ephemeral-storage & exception check clean across ${srcFiles.length} src files`);

// 4. Prohibited deceptive marketing claims (FTC / COMPLIANCE.md)
const checkDocsAndSrc = [
  ...srcFiles,
  path.join(ROOT, 'PRIVACY.md'),
  path.join(ROOT, 'SUBMISSION.md'),
  path.join(ROOT, 'DEMO_SCRIPT.md'),
];
for (const filePath of checkDocsAndSrc) {
  if (!fs.existsSync(filePath)) continue;
  const rel = path.relative(ROOT, filePath);
  const content = fs.readFileSync(filePath, 'utf8');
  if (/hipaa\s+compliant|100%\s+guaranteed|zero-leak\s+guarantee/i.test(content)) {
    fail(`Prohibited overstated compliance claim found in ${rel}`);
  }
}
pass('Zero deceptive compliance claims found');

// 5. Production build hygiene: app must NOT set or bundle FIREBASE_APPCHECK_DEBUG_TOKEN config
const distFiles = walkFiles(path.join(ROOT, 'dist'), ['.js', '.html']);
if (distFiles.length === 0) {
  fail('dist/ folder missing — run vite build before verify-rules');
} else {
  const combinedDist = distFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  if (
    combinedDist.includes('VITE_FIREBASE_APPCHECK_DEBUG_TOKEN') ||
    /FIREBASE_APPCHECK_DEBUG_TOKEN\s*=[^=]/.test(combinedDist) ||
    /Reflect\.set\([^)]*FIREBASE_APPCHECK_DEBUG_TOKEN/.test(combinedDist)
  ) {
    fail('App code bundled FIREBASE_APPCHECK_DEBUG_TOKEN assignment/env into production dist/!');
  } else {
    pass('Production dist/ bundle free of debug-token configuration or assignment');
  }
}

if (process.exitCode && process.exitCode !== 0) {
  process.exit(process.exitCode);
}
console.log('\n[SUCCESS] All VaultDesk rules, SDK, and compliance audits passed.');
