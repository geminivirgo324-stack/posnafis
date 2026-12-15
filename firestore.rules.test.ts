import assert from 'node:assert/strict';
import fs from 'node:fs';

const rules = fs.readFileSync('firestore.rules', 'utf8');
const blueprint = JSON.parse(fs.readFileSync('firebase-blueprint.json', 'utf8'));

const collections = [
  'organizations',
  'stores',
  'users',
  'categories',
  'products',
  'ingredients',
  'recipes',
  'inventory',
  'stock_movements',
  'orders',
  'payments',
  'customers',
  'tables',
  'cash_sessions',
  'cash_movements',
  'expenses',
  'suppliers',
  'purchase_orders',
  'audit_logs',
];

for (const col of collections) {
  assert.ok(
    rules.includes(`match /${col}/`),
    `Missing match block for collection /${col}`
  );
  const pathKey = Object.keys(blueprint.firestore).find((k) =>
    k.startsWith(`/${col}/`)
  );
  assert.ok(pathKey, `Missing blueprint firestore entry for /${col}`);
}

assert.ok(rules.includes('match /{document=**} {\n      allow read, write: if false;'));
assert.ok(rules.includes('request.auth.token.email_verified == true'));
assert.ok(rules.includes('createdAt == request.time'));
assert.ok(rules.includes('updatedAt == request.time'));
console.log('All 19 collection rules & security invariants verified.');
