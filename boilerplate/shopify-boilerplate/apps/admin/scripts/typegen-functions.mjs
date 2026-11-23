import {spawnSync} from 'node:child_process';

// Generated Function types are gitignored. Regenerate them before the admin
// TypeScript pass so a clean checkout typechecks without a separate step.
const extensions = [
  'extensions/discount-rules',
  'extensions/delivery-rules',
  'extensions/payment-rules',
  'extensions/cart-validation',
];

for (const extension of extensions) {
  const result = spawnSync(
    'bun',
    ['x', 'shopify', 'app', 'function', 'typegen'],
    {cwd: new URL(`../${extension}`, import.meta.url), stdio: 'inherit'},
  );
  if (result.status !== 0) process.exit(result.status ?? 1);
}
