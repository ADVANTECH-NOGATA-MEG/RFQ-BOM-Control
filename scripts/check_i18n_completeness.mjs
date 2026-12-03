import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const localesDir = path.join(rootDir, 'src', 'i18n', 'locales');

const localeFiles = {
  en: path.join(localesDir, 'en', 'common.json'),
  'zh-TW': path.join(localesDir, 'zh-TW', 'common.json'),
  ja: path.join(localesDir, 'ja', 'common.json')
};

const flattenKeys = (value, prefix = '') => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return [];
  }

  return Object.entries(value).flatMap(([key, nested]) => {
    const nextPath = prefix ? `${prefix}.${key}` : key;
    if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
      return flattenKeys(nested, nextPath);
    }
    return [nextPath];
  });
};

const loadJson = (filePath) => JSON.parse(fs.readFileSync(filePath, 'utf-8'));

const main = () => {
  const source = loadJson(localeFiles.en);
  const sourceKeys = new Set(flattenKeys(source));
  const targets = ['zh-TW', 'ja'];

  let hasMissing = false;

  for (const lng of targets) {
    const target = loadJson(localeFiles[lng]);
    const targetKeys = new Set(flattenKeys(target));
    const missing = [...sourceKeys].filter((key) => !targetKeys.has(key)).sort();

    if (missing.length > 0) {
      hasMissing = true;
      console.error(`[i18n] Missing keys in ${lng}:`);
      missing.forEach((key) => console.error(`- ${key}`));
    }
  }

  if (hasMissing) {
    process.exit(1);
  }

  console.log('i18n completeness: OK');
};

main();
