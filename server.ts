import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';

dotenv.config();

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
let firebaseConfig: FirebaseAppletConfig = { projectId: '' };
if (fs.existsSync(configPath)) {
  try {
    firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  } catch {
    console.error('Failed to parse firebase-applet-config.json');
  }
}

const PROJECT_ID = firebaseConfig.projectId || '';
const DATABASE_ID =
  firebaseConfig.firestoreDatabaseId && firebaseConfig.firestoreDatabaseId.trim() !== ''
    ? firebaseConfig.firestoreDatabaseId
    : '(default)';

const ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
function assertValidId(val: unknown, fieldName: string): string {
  if (typeof val !== 'string' || !ID_REGEX.test(val)) {
    throw new HttpError(400, `ID tidak valid untuk ${fieldName}`);
  }
  return val;
}

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const FIREBASE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);

async function verifyFirebaseBearer(authHeader: string | undefined) {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new HttpError(401, 'Token autentikasi tidak ditemukan.');
  }
  if (!PROJECT_ID || PROJECT_ID === 'remixed-project-id') {
    throw new HttpError(500, 'Konfigurasi Firebase proyek belum tersedia.');
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new HttpError(401, 'Token autentikasi kosong.');
  }
  try {
    const { payload } = await jwtVerify(token, FIREBASE_JWKS, {
      issuer: `https://securetoken.google.com/${PROJECT_ID}`,
      audience: PROJECT_ID,
    });
    const uid = typeof payload.sub === 'string' ? payload.sub : '';
    const emailVerified = payload.email_verified === true;
    const email = typeof payload.email === 'string' ? payload.email : '';
    if (!uid || !ID_REGEX.test(uid)) {
      throw new HttpError(401, 'Identitas pengguna tidak valid.');
    }
    if (!emailVerified) {
      throw new HttpError(403, 'Email pengguna belum terverifikasi.');
    }
    return { uid, email, token };
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(401, 'Sesi login tidak valid atau kedaluwarsa.');
  }
}

// ---------------------------------------------------------------------------
// Firestore v1 REST API Helpers (Authenticated strictly as the caller)
// ---------------------------------------------------------------------------
function firestoreBaseUrl() {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(PROJECT_ID)}/databases/${encodeURIComponent(DATABASE_ID)}/documents`;
}

function docResourceName(collectionPath: string, docId: string) {
  return `projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents/${collectionPath}/${docId}`;
}

type FirestoreValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { nullValue: null }
  | { timestampValue: string }
  | { arrayValue: { values?: FirestoreValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreValue> } };

function toFirestoreValue(val: unknown): FirestoreValue {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'string') return { stringValue: val };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    if (Number.isInteger(val)) return { integerValue: String(val) };
    return { doubleValue: val };
  }
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map(toFirestoreValue) } };
  }
  if (typeof val === 'object') {
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        fields[k] = toFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function toFirestoreFields(obj: Record<string, unknown>): Record<string, FirestoreValue> {
  const out: Record<string, FirestoreValue> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = toFirestoreValue(v);
    }
  }
  return out;
}

function fromFirestoreValue(val: FirestoreValue | undefined): unknown {
  if (!val) return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return val.booleanValue;
  if ('nullValue' in val) return null;
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) return (val.arrayValue.values || []).map(fromFirestoreValue);
  if ('mapValue' in val) {
    const obj: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val.mapValue.fields || {})) {
      obj[k] = fromFirestoreValue(v);
    }
    return obj;
  }
  return undefined;
}

function parseFirestoreDoc(docJson: { name?: string; fields?: Record<string, FirestoreValue> }) {
  const id = docJson.name ? docJson.name.split('/').pop() || '' : '';
  const data: Record<string, unknown> = { id };
  for (const [k, v] of Object.entries(docJson.fields || {})) {
    data[k] = fromFirestoreValue(v);
  }
  return data;
}

async function firestoreGetDoc(collectionName: string, docId: string, token: string) {
  assertValidId(docId, collectionName);
  const url = `${firestoreBaseUrl()}/${encodeURIComponent(collectionName)}/${encodeURIComponent(docId)}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    const body = await res.text();
    throw new HttpError(res.status === 403 ? 403 : 500, `Gagal membaca ${collectionName}: ${body}`);
  }
  const json = (await res.json()) as { name?: string; fields?: Record<string, FirestoreValue> };
  return parseFirestoreDoc(json);
}

async function firestoreQueryStoreCollection(
  collectionName: string,
  organizationId: string,
  storeId: string,
  token: string,
  extraFilter?: { field: string; value: unknown }
) {
  const filters: Array<Record<string, unknown>> = [
    {
      fieldFilter: {
        field: { fieldPath: 'organizationId' },
        op: 'EQUAL',
        value: toFirestoreValue(organizationId),
      },
    },
    {
      fieldFilter: {
        field: { fieldPath: 'storeId' },
        op: 'EQUAL',
        value: toFirestoreValue(storeId),
      },
    },
  ];
  if (extraFilter) {
    filters.push({
      fieldFilter: {
        field: { fieldPath: extraFilter.field },
        op: 'EQUAL',
        value: toFirestoreValue(extraFilter.value),
      },
    });
  }

  const url = `${firestoreBaseUrl()}:runQuery`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: collectionName }],
        where: {
          compositeFilter: {
            op: 'AND',
            filters,
          },
        },
        limit: 200,
      },
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new HttpError(res.status === 403 ? 403 : 500, `Query ${collectionName} gagal: ${body}`);
  }
  const rows = (await res.json()) as Array<{ document?: { name?: string; fields?: Record<string, FirestoreValue> } }>;
  return rows.filter((r) => r.document).map((r) => parseFirestoreDoc(r.document!));
}

async function firestoreCommit(writes: Array<Record<string, unknown>>, token: string) {
  const url = `${firestoreBaseUrl()}:commit`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ writes }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new HttpError(res.status === 403 ? 403 : 400, `Transaksi database ditolak: ${body}`);
  }
  return res.json();
}

// ---------------------------------------------------------------------------
// Express App & Routes
// ---------------------------------------------------------------------------
async function bootstrap() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timezone: 'Asia/Jakarta', currency: 'IDR' });
  });

  // Server-authoritative POS checkout engine
  app.post('/api/orders/checkout', async (req, res) => {
    try {
      // 1. Validate authenticated user
      const caller = await verifyFirebaseBearer(req.headers.authorization);

      const body = req.body as Record<string, unknown>;
      if (!body || typeof body !== 'object') {
        throw new HttpError(400, 'Payload transaksi tidak valid.');
      }

      const storeId = assertValidId(body.storeId, 'storeId');
      const cashSessionId = assertValidId(body.cashSessionId, 'cashSessionId');
      const orderType = body.orderType;
      if (orderType !== 'DINE_IN' && orderType !== 'TAKEAWAY' && orderType !== 'DELIVERY') {
        throw new HttpError(400, 'Tipe pesanan tidak valid.');
      }

      // 2. Validate user profile & store authorization
      const userDoc = await firestoreGetDoc('users', caller.uid, caller.token);
      if (!userDoc || userDoc.status !== 'ACTIVE') {
        throw new HttpError(403, 'Profil staf tidak ditemukan atau nonaktif.');
      }
      const userRole = String(userDoc.role || '');
      if (!['OWNER', 'MANAGER', 'SUPERVISOR', 'CASHIER'].includes(userRole)) {
        throw new HttpError(403, 'Peran Anda tidak diizinkan memproses pembayaran kasir.');
      }
      const organizationId = assertValidId(userDoc.organizationId, 'organizationId');
      const assignedStoreIds = Array.isArray(userDoc.assignedStoreIds) ? userDoc.assignedStoreIds : [];
      if (userRole !== 'OWNER' && !assignedStoreIds.includes(storeId)) {
        throw new HttpError(403, 'Anda tidak memiliki akses ke outlet ini.');
      }

      const storeDoc = await firestoreGetDoc('stores', storeId, caller.token);
      if (!storeDoc || storeDoc.organizationId !== organizationId || storeDoc.status !== 'ACTIVE') {
        throw new HttpError(403, 'Outlet tidak valid atau sedang nonaktif.');
      }

      // 3. Validate active cashier shift
      const sessionDoc = await firestoreGetDoc('cash_sessions', cashSessionId, caller.token);
      if (
        !sessionDoc ||
        sessionDoc.organizationId !== organizationId ||
        sessionDoc.storeId !== storeId ||
        sessionDoc.status !== 'OPEN'
      ) {
        throw new HttpError(400, 'Shift kasir belum dibuka atau sudah ditutup.');
      }

      // Validate Dine-In table if applicable
      let tableId = '';
      let tableNumber = '';
      if (orderType === 'DINE_IN') {
        tableId = assertValidId(body.tableId, 'tableId');
        const tableDoc = await firestoreGetDoc('tables', tableId, caller.token);
        if (!tableDoc || tableDoc.organizationId !== organizationId || tableDoc.storeId !== storeId) {
          throw new HttpError(400, 'Meja tidak ditemukan di outlet ini.');
        }
        tableNumber = String(tableDoc.number || '');
      }

      // Validate order items & fetch authoritative products + active recipes
      const rawItems = body.items;
      if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 100) {
        throw new HttpError(400, 'Keranjang pesanan kosong atau melebihi batas item.');
      }

      const [activeRecipes, storeInventory] = await Promise.all([
        firestoreQueryStoreCollection('recipes', organizationId, storeId, caller.token, {
          field: 'isActive',
          value: true,
        }),
        firestoreQueryStoreCollection('inventory', organizationId, storeId, caller.token),
      ]);

      const recipeByProduct = new Map<string, Record<string, unknown>>();
      for (const r of activeRecipes) {
        if (typeof r.productId === 'string') {
          recipeByProduct.set(r.productId, r);
        }
      }
      const inventoryByIngredient = new Map<string, Record<string, unknown>>();
      for (const inv of storeInventory) {
        if (typeof inv.ingredientId === 'string') {
          inventoryByIngredient.set(inv.ingredientId, inv);
        }
      }

      // Deduplicate product fetches
      const uniqueProductIds = Array.from(
        new Set(rawItems.map((it) => assertValidId((it as Record<string, unknown>).productId, 'productId')))
      );
      const productDocs = await Promise.all(
        uniqueProductIds.map((pid) => firestoreGetDoc('products', pid, caller.token))
      );
      const productMap = new Map<string, Record<string, unknown>>();
      for (const p of productDocs) {
        if (p) productMap.set(String(p.id), p);
      }

      // 4. Validate product prices, variants, modifiers & recalculate totals
      let subtotal = 0;
      let totalCostSnapshot = 0;
      const verifiedItems: Array<Record<string, unknown>> = [];
      const ingredientDeductions = new Map<
        string,
        { ingredientName: string; unit: string; delta: number }
      >();

      for (const raw of rawItems) {
        const item = raw as Record<string, unknown>;
        const productId = assertValidId(item.productId, 'productId');
        const qty = Number(item.quantity);
        if (!Number.isInteger(qty) || qty < 1 || qty > 200) {
          throw new HttpError(400, 'Kuantitas item harus bilangan bulat 1-200.');
        }
        const product = productMap.get(productId);
        if (
          !product ||
          product.organizationId !== organizationId ||
          product.storeId !== storeId ||
          product.status !== 'ACTIVE'
        ) {
          throw new HttpError(400, `Produk ${productId} tidak tersedia untuk dijual.`);
        }

        const basePrice = Math.round(Number(product.price || 0));
        let variantId: string | undefined;
        let variantName: string | undefined;
        let variantPriceDelta = 0;

        if (typeof item.variantId === 'string' && item.variantId.trim() !== '') {
          const variants = Array.isArray(product.variants) ? product.variants : [];
          const foundVar = variants.find(
            (v) => v && typeof v === 'object' && (v as Record<string, unknown>).id === item.variantId
          ) as Record<string, unknown> | undefined;
          if (!foundVar) {
            throw new HttpError(400, `Varian tidak valid untuk produk ${String(product.name)}.`);
          }
          variantId = String(foundVar.id);
          variantName = String(foundVar.name || '');
          variantPriceDelta = Math.round(Number(foundVar.priceDelta || 0));
        }

        const modifierIds = Array.isArray(item.modifiers) ? item.modifiers : [];
        const modifierGroups = Array.isArray(product.modifierGroups) ? product.modifierGroups : [];
        const verifiedModifiers: Array<Record<string, unknown>> = [];
        let modifierSum = 0;

        for (const modReq of modifierIds) {
          if (!modReq || typeof modReq !== 'object') continue;
          const mObj = modReq as Record<string, unknown>;
          const groupId = String(mObj.groupId || '');
          const optionId = String(mObj.optionId || '');
          const grp = modifierGroups.find(
            (g) => g && typeof g === 'object' && (g as Record<string, unknown>).id === groupId
          ) as Record<string, unknown> | undefined;
          const options = grp && Array.isArray(grp.options) ? grp.options : [];
          const opt = options.find(
            (o) => o && typeof o === 'object' && (o as Record<string, unknown>).id === optionId
          ) as Record<string, unknown> | undefined;
          if (!opt) {
            throw new HttpError(400, `Modifier tidak valid untuk produk ${String(product.name)}.`);
          }
          const delta = Math.round(Number(opt.priceDelta || 0));
          modifierSum += delta;
          verifiedModifiers.push({
            groupId,
            optionId,
            name: String(opt.name || ''),
            priceDelta: delta,
          });
        }

        const unitPrice = Math.max(0, basePrice + variantPriceDelta + modifierSum);
        const lineTotal = unitPrice * qty;
        subtotal += lineTotal;

        // Recipe BOM cost & deduction
        const recipe = recipeByProduct.get(productId);
        const unitRecipeCost = recipe
          ? Math.round(Number(recipe.totalCost || 0))
          : Math.round(Number(product.recipeCost || 0));
        totalCostSnapshot += unitRecipeCost * qty;

        if (recipe && Array.isArray(recipe.items)) {
          for (const riRaw of recipe.items) {
            const ri = riRaw as Record<string, unknown>;
            const ingId = String(ri.ingredientId || '');
            const ingQty = Number(ri.quantity || 0);
            if (!ingId || !(ingQty > 0)) continue;
            const prev = ingredientDeductions.get(ingId);
            const addQty = ingQty * qty;
            ingredientDeductions.set(ingId, {
              ingredientName: String(ri.ingredientName || prev?.ingredientName || 'Bahan'),
              unit: String(ri.unit || prev?.unit || 'g'),
              delta: (prev?.delta || 0) + addQty,
            });
          }
        }

        verifiedItems.push({
          productId,
          productName: String(product.name || ''),
          sku: String(product.sku || ''),
          quantity: qty,
          basePrice,
          ...(variantId ? { variantId, variantName } : {}),
          variantPriceDelta,
          modifiers: verifiedModifiers,
          unitPrice,
          lineTotal,
          recipeCostSnapshot: unitRecipeCost,
          ...(typeof item.notes === 'string' && item.notes.trim()
            ? { notes: item.notes.trim().slice(0, 180) }
            : {}),
        });
      }

      // 5. Recalculate discount, service charge, tax, and grandTotal in integer IDR
      const rawDiscount = Math.round(Number(body.discountAmount || 0));
      if (!Number.isInteger(rawDiscount) || rawDiscount < 0 || rawDiscount > subtotal) {
        throw new HttpError(400, 'Diskon tidak valid atau melebihi subtotal.');
      }
      const afterDiscount = Math.max(0, subtotal - rawDiscount);
      const serviceRate = Number(storeDoc.serviceChargePercent || 0);
      const taxRate = Number(storeDoc.taxRatePercent || 0);
      const serviceChargeAmount = Math.round((afterDiscount * serviceRate) / 100);
      const taxAmount = Math.round(((afterDiscount + serviceChargeAmount) * taxRate) / 100);
      const grandTotal = afterDiscount + serviceChargeAmount + taxAmount;

      // 6. Validate payment & gateway execution
      const paymentMethod = body.paymentMethod;
      const allowedMethods = ['CASH', 'QRIS', 'DEBIT_CARD', 'CREDIT_CARD', 'BANK_TRANSFER', 'EWALLET', 'SPLIT'];
      if (typeof paymentMethod !== 'string' || !allowedMethods.includes(paymentMethod)) {
        throw new HttpError(400, 'Metode pembayaran tidak valid.');
      }

      const rawEntries = body.paymentEntries;
      if (!Array.isArray(rawEntries) || rawEntries.length === 0 || rawEntries.length > 10) {
        throw new HttpError(400, 'Rincian pembayaran tidak valid.');
      }

      const singleMethods = ['CASH', 'QRIS', 'DEBIT_CARD', 'CREDIT_CARD', 'BANK_TRANSFER', 'EWALLET'];
      const verifiedEntries: Array<{ method: string; amount: number; referenceCode?: string }> = [];
      let totalTendered = 0;
      let cashPaid = 0;

      for (const eRaw of rawEntries) {
        const entry = eRaw as Record<string, unknown>;
        const m = String(entry.method || '');
        const amt = Math.round(Number(entry.amount || 0));
        if (!singleMethods.includes(m) || !Number.isInteger(amt) || amt <= 0) {
          throw new HttpError(400, 'Entri pembayaran harus memiliki nominal bulat positif.');
        }
        totalTendered += amt;
        if (m === 'CASH') cashPaid += amt;

        const refCode =
          m !== 'CASH'
            ? typeof entry.referenceCode === 'string' && entry.referenceCode.trim()
              ? entry.referenceCode.trim().slice(0, 64)
              : `PG-${Date.now().toString(36).toUpperCase()}`
            : undefined;

        verifiedEntries.push({
          method: m,
          amount: amt,
          ...(refCode ? { referenceCode: refCode } : {}),
        });
      }

      let changeAmount = 0;
      if (paymentMethod === 'SPLIT') {
        if (totalTendered !== grandTotal) {
          throw new HttpError(
            400,
            `Total split payment (${totalTendered}) harus sama persis dengan tagihan (${grandTotal}).`
          );
        }
      } else if (paymentMethod === 'CASH') {
        if (verifiedEntries.length !== 1 || verifiedEntries[0].method !== 'CASH') {
          throw new HttpError(400, 'Pembayaran tunai harus memiliki satu entri CASH.');
        }
        if (totalTendered < grandTotal) {
          throw new HttpError(400, 'Nominal uang tunai kurang dari total tagihan.');
        }
        changeAmount = totalTendered - grandTotal;
      } else {
        if (verifiedEntries.length !== 1 || verifiedEntries[0].method !== paymentMethod) {
          throw new HttpError(400, 'Metode pembayaran non-tunai tidak cocok.');
        }
        if (totalTendered !== grandTotal) {
          throw new HttpError(400, 'Nominal pembayaran non-tunai harus sama dengan total tagihan.');
        }
      }

      // 7. Build atomic Firestore commit batch
      const orderId = `ord_${crypto.randomBytes(6).toString('hex')}`;
      const paymentId = `pay_${crypto.randomBytes(6).toString('hex')}`;
      const auditId = `aud_${crypto.randomBytes(6).toString('hex')}`;
      const orderNumber = `RH-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${crypto
        .randomBytes(2)
        .toString('hex')
        .toUpperCase()}`;

      const customerName =
        typeof body.customerName === 'string' && body.customerName.trim()
          ? body.customerName.trim().slice(0, 120)
          : orderType === 'DINE_IN'
            ? `Meja ${tableNumber}`
            : 'Tamu';

      const orderFields: Record<string, unknown> = {
        organizationId,
        storeId,
        orderNumber,
        orderType,
        ...(tableId ? { tableId, tableNumber } : {}),
        ...(typeof body.customerId === 'string' && ID_REGEX.test(body.customerId)
          ? { customerId: body.customerId }
          : {}),
        customerName,
        ...(typeof body.deliveryAddress === 'string' && body.deliveryAddress.trim()
          ? { deliveryAddress: body.deliveryAddress.trim().slice(0, 300) }
          : {}),
        ...(typeof body.deliveryNotes === 'string' && body.deliveryNotes.trim()
          ? { deliveryNotes: body.deliveryNotes.trim().slice(0, 300) }
          : {}),
        items: verifiedItems,
        subtotal,
        discountAmount: rawDiscount,
        serviceChargeAmount,
        taxAmount,
        grandTotal,
        totalCostSnapshot,
        ...(typeof body.orderNotes === 'string' && body.orderNotes.trim()
          ? { orderNotes: body.orderNotes.trim().slice(0, 300) }
          : {}),
        kitchenStatus: 'PENDING',
        paymentStatus: 'PAID',
        cashSessionId,
        cashierUid: caller.uid,
        cashierName: String(userDoc.name || caller.email || 'Kasir'),
      };

      const paymentFields: Record<string, unknown> = {
        organizationId,
        storeId,
        orderId,
        orderNumber,
        method: paymentMethod,
        entries: verifiedEntries,
        amountDue: grandTotal,
        amountTendered: totalTendered,
        changeAmount,
        status: 'SETTLED',
        cashierUid: caller.uid,
      };

      const writes: Array<Record<string, unknown>> = [
        {
          update: {
            name: docResourceName('orders', orderId),
            fields: toFirestoreFields(orderFields),
          },
          updateTransforms: [
            { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
            { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
          ],
          currentDocument: { exists: false },
        },
        {
          update: {
            name: docResourceName('payments', paymentId),
            fields: toFirestoreFields(paymentFields),
          },
          updateTransforms: [
            { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
            { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
          ],
          currentDocument: { exists: false },
        },
      ];

      // Cash drawer increment for net cash received
      const netCashInDrawer = Math.max(0, cashPaid - changeAmount);
      if (netCashInDrawer > 0) {
        const cashMovId = `cm_${crypto.randomBytes(6).toString('hex')}`;
        writes.push({
          transform: {
            document: docResourceName('cash_sessions', cashSessionId),
            fieldTransforms: [
              { fieldPath: 'expectedCash', increment: { integerValue: String(netCashInDrawer) } },
              { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
            ],
          },
          currentDocument: { exists: true },
        });
        writes.push({
          update: {
            name: docResourceName('cash_movements', cashMovId),
            fields: toFirestoreFields({
              organizationId,
              storeId,
              cashSessionId,
              type: 'SALE',
              amount: netCashInDrawer,
              reason: `Penjualan ${orderNumber}`,
              createdByUid: caller.uid,
            }),
          },
          updateTransforms: [
            { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
            { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
          ],
          currentDocument: { exists: false },
        });
      }

      // Table occupancy update for Dine-In
      if (orderType === 'DINE_IN' && tableId) {
        writes.push({
          update: {
            name: docResourceName('tables', tableId),
            fields: toFirestoreFields({
              status: 'OCCUPIED',
              currentOrderId: orderId,
            }),
          },
          updateMask: { fieldPaths: ['status', 'currentOrderId'] },
          updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
          currentDocument: { exists: true },
        });
      }

      // BOM Recipe Inventory deduction
      for (const [ingId, deduction] of ingredientDeductions.entries()) {
        const invDoc = inventoryByIngredient.get(ingId);
        if (!invDoc) continue;
        const invId = String(invDoc.id);
        const movId = `sm_${crypto.randomBytes(6).toString('hex')}`;
        writes.push({
          transform: {
            document: docResourceName('inventory', invId),
            fieldTransforms: [
              { fieldPath: 'currentStock', increment: { doubleValue: -deduction.delta } },
              { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
            ],
          },
          currentDocument: { exists: true },
        });
        writes.push({
          update: {
            name: docResourceName('stock_movements', movId),
            fields: toFirestoreFields({
              organizationId,
              storeId,
              ingredientId: ingId,
              ingredientName: deduction.ingredientName,
              type: 'SALE_DEDUCTION',
              quantityDelta: -deduction.delta,
              unit: deduction.unit,
              referenceId: orderId,
              notes: `Otomatis dari pesanan ${orderNumber}`,
              createdByUid: caller.uid,
            }),
          },
          updateTransforms: [
            { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
            { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
          ],
          currentDocument: { exists: false },
        });
      }

      // Audit log
      writes.push({
        update: {
          name: docResourceName('audit_logs', auditId),
          fields: toFirestoreFields({
            organizationId,
            storeId,
            actorUid: caller.uid,
            actorName: String(userDoc.name || caller.email || 'Kasir'),
            actorRole: userRole,
            action: 'ORDER_CHECKOUT',
            targetType: 'ORDER',
            targetId: orderId,
            details: `${orderNumber} (${orderType}) senilai Rp ${grandTotal.toLocaleString('id-ID')} via ${paymentMethod}`,
          }),
        },
        updateTransforms: [
          { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
          { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
        ],
        currentDocument: { exists: false },
      });

      await firestoreCommit(writes, caller.token);

      res.status(201).json({
        orderId,
        paymentId,
        orderNumber,
        subtotal,
        discountAmount: rawDiscount,
        serviceChargeAmount,
        taxAmount,
        grandTotal,
        amountTendered: totalTendered,
        changeAmount,
        paymentMethod,
        entries: verifiedEntries,
      });
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      console.error('Checkout error:', err);
      res.status(500).json({ error: 'Terjadi kesalahan saat memproses transaksi.' });
    }
  });

  // Server-authoritative Void / Refund Order endpoint
  app.post('/api/orders/void', async (req, res) => {
    try {
      const caller = await verifyFirebaseBearer(req.headers.authorization);
      const body = req.body as Record<string, unknown>;
      const orderId = assertValidId(body?.orderId, 'orderId');
      const reason =
        typeof body?.reason === 'string' && body.reason.trim()
          ? body.reason.trim().slice(0, 200)
          : 'Pembatalan transaksi';

      const userDoc = await firestoreGetDoc('users', caller.uid, caller.token);
      if (!userDoc || userDoc.status !== 'ACTIVE') {
        throw new HttpError(403, 'Profil staf tidak ditemukan.');
      }
      const role = String(userDoc.role || '');
      if (!['OWNER', 'MANAGER', 'SUPERVISOR'].includes(role)) {
        throw new HttpError(403, 'Hanya Owner, Manajer, atau Supervisor yang dapat membatalkan pesanan.');
      }

      const orderDoc = await firestoreGetDoc('orders', orderId, caller.token);
      if (!orderDoc || orderDoc.organizationId !== userDoc.organizationId) {
        throw new HttpError(404, 'Pesanan tidak ditemukan.');
      }
      if (orderDoc.paymentStatus === 'VOID') {
        throw new HttpError(400, 'Pesanan ini sudah berstatus VOID.');
      }

      const storeId = String(orderDoc.storeId || '');
      const auditId = `aud_${crypto.randomBytes(6).toString('hex')}`;
      const writes: Array<Record<string, unknown>> = [
        {
          update: {
            name: docResourceName('orders', orderId),
            fields: toFirestoreFields({
              paymentStatus: 'VOID',
              kitchenStatus: 'CANCELLED',
            }),
          },
          updateMask: { fieldPaths: ['paymentStatus', 'kitchenStatus'] },
          updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
          currentDocument: { exists: true },
        },
        {
          update: {
            name: docResourceName('audit_logs', auditId),
            fields: toFirestoreFields({
              organizationId: String(userDoc.organizationId),
              storeId,
              actorUid: caller.uid,
              actorName: String(userDoc.name || caller.email || 'Manager'),
              actorRole: role,
              action: 'ORDER_VOID',
              targetType: 'ORDER',
              targetId: orderId,
              details: `Void ${String(orderDoc.orderNumber)}: ${reason}`,
            }),
          },
          updateTransforms: [
            { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
            { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
          ],
          currentDocument: { exists: false },
        },
      ];

      if (orderDoc.orderType === 'DINE_IN' && typeof orderDoc.tableId === 'string' && orderDoc.tableId) {
        writes.push({
          update: {
            name: docResourceName('tables', orderDoc.tableId),
            fields: toFirestoreFields({
              status: 'AVAILABLE',
              currentOrderId: '',
            }),
          },
          updateMask: { fieldPaths: ['status', 'currentOrderId'] },
          updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
          currentDocument: { exists: true },
        });
      }

      await firestoreCommit(writes, caller.token);
      res.json({ ok: true, orderId });
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      console.error('Void error:', err);
      res.status(500).json({ error: 'Gagal membatalkan pesanan.' });
    }
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.all('/api/*', (_req, res) => {
      res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
    });
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`RetailHub POS server running on http://0.0.0.0:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
