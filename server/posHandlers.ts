import crypto from 'node:crypto';
import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { createRemoteJWKSet, jwtVerify } from 'jose';

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseConfig(): FirebaseAppletConfig {
  const candidates = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(import.meta.dirname, '..', 'firebase-applet-config.json'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      try {
        return JSON.parse(fs.readFileSync(candidate, 'utf8')) as FirebaseAppletConfig;
      } catch {
        console.error('Failed to parse firebase-applet-config.json at', candidate);
      }
    }
  }
  return { projectId: '' };
}

const firebaseConfig = loadFirebaseConfig();
const PROJECT_ID = firebaseConfig.projectId || process.env.FIREBASE_PROJECT_ID || '';
const DATABASE_ID =
  firebaseConfig.firestoreDatabaseId && firebaseConfig.firestoreDatabaseId.trim() !== ''
    ? firebaseConfig.firestoreDatabaseId
    : process.env.FIRESTORE_DATABASE_ID || '(default)';

const ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function assertValidId(val: unknown, fieldName: string): string {
  if (typeof val !== 'string' || !ID_REGEX.test(val)) {
    throw new HttpError(400, `ID tidak valid untuk ${fieldName}`);
  }
  return val;
}

export interface ApiRequest extends IncomingMessage {
  body?: unknown;
}

export interface ApiResponse extends ServerResponse {
  status?: (code: number) => ApiResponse;
  json?: (data: unknown) => void;
}

function sendJson(res: ApiResponse, statusCode: number, payload: unknown) {
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    res.status(statusCode);
    res.json(payload);
    return;
  }
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req: ApiRequest): Promise<Record<string, unknown>> {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      try {
        const parsed = JSON.parse(req.body);
        if (parsed && typeof parsed === 'object') return parsed as Record<string, unknown>;
      } catch {
        throw new HttpError(400, 'Format JSON tidak valid.');
      }
    }
    if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
      return req.body as Record<string, unknown>;
    }
    if (Buffer.isBuffer(req.body)) {
      try {
        const parsed = JSON.parse(req.body.toString('utf8'));
        if (parsed && typeof parsed === 'object') return parsed as Record<string, unknown>;
      } catch {
        throw new HttpError(400, 'Format JSON tidak valid.');
      }
    }
  }

  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
    size += buf.length;
    if (size > 1024 * 1024) {
      throw new HttpError(413, 'Ukuran payload melebihi batas 1MB.');
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      throw new HttpError(400, 'Payload transaksi tidak valid.');
    }
    return parsed as Record<string, unknown>;
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(400, 'Format JSON tidak valid.');
  }
}

const FIREBASE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);

async function verifyFirebaseBearer(authHeader: string | string[] | undefined) {
  const headerStr = Array.isArray(authHeader) ? authHeader[0] : authHeader;
  if (!headerStr || !headerStr.startsWith('Bearer ')) {
    throw new HttpError(401, 'Token autentikasi tidak ditemukan.');
  }
  if (!PROJECT_ID || PROJECT_ID === 'remixed-project-id') {
    throw new HttpError(500, 'Konfigurasi Firebase proyek belum tersedia.');
  }
  const token = headerStr.slice(7).trim();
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

export function handleHealth(_req: ApiRequest, res: ApiResponse) {
  sendJson(res, 200, { status: 'ok', timezone: 'Asia/Jakarta', currency: 'IDR' });
}

export async function handleCheckout(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method tidak diizinkan.' });
    return;
  }

  try {
    const caller = await verifyFirebaseBearer(req.headers.authorization);
    const body = await readJsonBody(req);

    const storeId = assertValidId(body.storeId, 'storeId');
    const providedSessionId =
      typeof body.cashSessionId === 'string' && body.cashSessionId.trim() !== ''
        ? assertValidId(body.cashSessionId, 'cashSessionId')
        : '';
    const orderType = body.orderType;
    if (orderType !== 'DINE_IN' && orderType !== 'TAKEAWAY' && orderType !== 'DELIVERY') {
      throw new HttpError(400, 'Tipe pesanan tidak valid.');
    }

    const userDoc = await firestoreGetDoc('users', caller.uid, caller.token);
    if (!userDoc || userDoc.status !== 'ACTIVE') {
      throw new HttpError(403, 'Profil staf tidak ditemukan atau nonaktif.');
    }
    const userRole = String(userDoc.role || '');
    const allRoles = ['OWNER', 'MANAGER', 'SUPERVISOR', 'CASHIER', 'KITCHEN', 'INVENTORY_STAFF'];
    if (!allRoles.includes(userRole)) {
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

    let cashSessionId = providedSessionId;
    let autoCreateSession = false;
    if (cashSessionId) {
      const sessionDoc = await firestoreGetDoc('cash_sessions', cashSessionId, caller.token);
      if (
        !sessionDoc ||
        sessionDoc.organizationId !== organizationId ||
        sessionDoc.storeId !== storeId ||
        sessionDoc.status !== 'OPEN'
      ) {
        throw new HttpError(400, 'Shift kasir belum dibuka atau sudah ditutup.');
      }
    } else {
      const openSessions = await firestoreQueryStoreCollection(
        'cash_sessions',
        organizationId,
        storeId,
        caller.token,
        { field: 'status', value: 'OPEN' }
      );
      if (openSessions.length > 0) {
        cashSessionId = String(openSessions[0].id);
      } else {
        cashSessionId = `shf_${crypto.randomBytes(6).toString('hex')}`;
        autoCreateSession = true;
      }
    }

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
      kitchenStatus: body.markAsServed === true ? 'SERVED' : 'PENDING',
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

    const netCashInDrawer = Math.max(0, cashPaid - changeAmount);
    if (autoCreateSession) {
      writes.push({
        update: {
          name: docResourceName('cash_sessions', cashSessionId),
          fields: toFirestoreFields({
            organizationId,
            storeId,
            cashierUid: caller.uid,
            cashierName: String(userDoc.name || caller.email || 'Kasir'),
            openingCash: 0,
            expectedCash: netCashInDrawer,
            status: 'OPEN',
          }),
        },
        updateTransforms: [
          { fieldPath: 'openedAt', setToServerValue: 'REQUEST_TIME' },
          { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
          { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
        ],
        currentDocument: { exists: false },
      });
    } else if (netCashInDrawer > 0) {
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
    }

    if (netCashInDrawer > 0) {
      const cashMovId = `cm_${crypto.randomBytes(6).toString('hex')}`;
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

    sendJson(res, 201, {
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
      sendJson(res, err.status, { error: err.message });
      return;
    }
    console.error('Checkout error:', err);
    sendJson(res, 500, { error: 'Terjadi kesalahan saat memproses transaksi.' });
  }
}

export async function handleVoid(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method tidak diizinkan.' });
    return;
  }

  try {
    const caller = await verifyFirebaseBearer(req.headers.authorization);
    const body = await readJsonBody(req);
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
    const allRoles = ['OWNER', 'MANAGER', 'SUPERVISOR', 'CASHIER', 'KITCHEN', 'INVENTORY_STAFF'];
    if (!allRoles.includes(role)) {
      throw new HttpError(403, 'Peran Anda tidak diizinkan membatalkan pesanan.');
    }

    const orderDoc = await firestoreGetDoc('orders', orderId, caller.token);
    if (!orderDoc || orderDoc.organizationId !== userDoc.organizationId) {
      throw new HttpError(404, 'Pesanan tidak ditemukan.');
    }
    const assignedStoreIds = Array.isArray(userDoc.assignedStoreIds) ? userDoc.assignedStoreIds : [];
    if (role !== 'OWNER' && !assignedStoreIds.includes(String(orderDoc.storeId || ''))) {
      throw new HttpError(403, 'Anda tidak memiliki akses ke outlet pesanan ini.');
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
    sendJson(res, 200, { ok: true, orderId });
  } catch (err) {
    if (err instanceof HttpError) {
      sendJson(res, err.status, { error: err.message });
      return;
    }
    console.error('Void error:', err);
    sendJson(res, 500, { error: 'Gagal membatalkan pesanan.' });
  }
}
