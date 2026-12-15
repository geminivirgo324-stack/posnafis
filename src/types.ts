export type UserRole =
  | 'OWNER'
  | 'MANAGER'
  | 'SUPERVISOR'
  | 'CASHIER'
  | 'KITCHEN'
  | 'INVENTORY_STAFF';

export type OrderType = 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY';
export type KitchenStatus = 'PENDING' | 'PREPARING' | 'READY' | 'SERVED' | 'CANCELLED';
export type PaymentStatus = 'PAID' | 'REFUNDED' | 'VOID';
export type PaymentMethod =
  | 'CASH'
  | 'QRIS'
  | 'DEBIT_CARD'
  | 'CREDIT_CARD'
  | 'BANK_TRANSFER'
  | 'EWALLET'
  | 'SPLIT';

export type SinglePaymentMethod = Exclude<PaymentMethod, 'SPLIT'>;

export interface Organization {
  id: string;
  name: string;
  ownerUid: string;
  currency: 'IDR';
  timezone: 'Asia/Jakarta';
  plan?: 'STARTER' | 'PRO' | 'ENTERPRISE';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Store {
  id: string;
  organizationId: string;
  name: string;
  code: string;
  address?: string;
  phone?: string;
  taxRatePercent: number;
  serviceChargePercent: number;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserProfile {
  id: string;
  uid: string;
  organizationId: string;
  activeStoreId: string;
  assignedStoreIds: string[];
  name: string;
  email: string;
  role: UserRole;
  status: 'ACTIVE' | 'SUSPENDED';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Category {
  id: string;
  organizationId: string;
  storeId: string;
  name: string;
  sortOrder: number;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface ProductVariant {
  id: string;
  name: string;
  priceDelta: number;
}

export interface ModifierOption {
  id: string;
  name: string;
  priceDelta: number;
}

export interface ModifierGroup {
  id: string;
  name: string;
  required: boolean;
  multiSelect: boolean;
  options: ModifierOption[];
}

export interface Product {
  id: string;
  organizationId: string;
  storeId: string;
  sku: string;
  barcode?: string;
  name: string;
  description?: string;
  categoryId: string;
  categoryName: string;
  imageUrl?: string;
  price: number;
  recipeCost?: number;
  status: 'ACTIVE' | 'OUT_OF_STOCK' | 'ARCHIVED';
  variants: ProductVariant[];
  modifierGroups: ModifierGroup[];
}

export type BaseUnit = 'g' | 'ml' | 'pcs';
export type PurchaseUnit = 'kg' | 'g' | 'L' | 'ml' | 'box' | 'pcs';

export interface Ingredient {
  id: string;
  organizationId: string;
  storeId: string;
  sku: string;
  name: string;
  baseUnit: BaseUnit;
  purchaseUnit: PurchaseUnit;
  conversionFactor: number;
  currentCost: number; // integer IDR per baseUnit or per purchaseUnit? We store integer IDR per purchaseUnit or baseUnit — let's standardize: integer IDR per 1 baseUnit? No! E.g. 1 kg coffee = Rp180.000 => 1g = Rp180! Let's store currentCost = integer IDR per purchaseUnit AND compute costPerBaseUnit cleanly, OR integer IDR per baseUnit. Wait: 1g sugar = Rp17 (1kg = Rp17.000). Storing currentCost as integer IDR per purchaseUnit (e.g. Rp 180.000 / kg) and costPerBaseUnit = Math.round(currentCost / conversionFactor) works great! Let's be explicit in UI: "Harga per Satuan Beli".
  minStock: number;
  supplierId?: string;
  supplierName?: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface RecipeItem {
  ingredientId: string;
  ingredientName: string;
  quantity: number;
  unit: BaseUnit;
  costSnapshot: number;
}

export interface Recipe {
  id: string;
  organizationId: string;
  storeId: string;
  productId: string;
  version: number;
  items: RecipeItem[];
  totalCost: number;
  isActive: boolean;
}

export interface InventoryItem {
  id: string;
  organizationId: string;
  storeId: string;
  ingredientId: string;
  ingredientName: string;
  baseUnit: BaseUnit;
  currentStock: number;
  minStock: number;
}

export interface StockMovement {
  id: string;
  organizationId: string;
  storeId: string;
  ingredientId: string;
  ingredientName: string;
  type: 'IN' | 'OUT' | 'OPNAME' | 'WASTE' | 'SALE_DEDUCTION';
  quantityDelta: number;
  unit: BaseUnit;
  referenceId?: string;
  notes?: string;
  createdByUid: string;
  createdAt?: unknown;
}

export interface OrderItem {
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  basePrice: number;
  variantId?: string;
  variantName?: string;
  variantPriceDelta: number;
  modifiers: {
    groupId: string;
    optionId: string;
    name: string;
    priceDelta: number;
  }[];
  unitPrice: number;
  lineTotal: number;
  recipeCostSnapshot: number;
  notes?: string;
}

export interface Order {
  id: string;
  organizationId: string;
  storeId: string;
  orderNumber: string;
  orderType: OrderType;
  tableId?: string;
  tableNumber?: string;
  customerId?: string;
  customerName?: string;
  deliveryAddress?: string;
  deliveryNotes?: string;
  items: OrderItem[];
  subtotal: number;
  discountAmount: number;
  serviceChargeAmount: number;
  taxAmount: number;
  grandTotal: number;
  totalCostSnapshot?: number;
  orderNotes?: string;
  kitchenStatus: KitchenStatus;
  paymentStatus: PaymentStatus;
  cashSessionId: string;
  cashierUid: string;
  cashierName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentEntry {
  method: SinglePaymentMethod;
  amount: number;
  referenceCode?: string;
}

export interface Payment {
  id: string;
  organizationId: string;
  storeId: string;
  orderId: string;
  orderNumber: string;
  method: PaymentMethod;
  entries: PaymentEntry[];
  amountDue: number;
  amountTendered: number;
  changeAmount: number;
  status: 'SETTLED' | 'VOID' | 'REFUNDED';
  cashierUid: string;
  createdAt?: unknown;
}

export interface Customer {
  id: string;
  organizationId: string;
  storeId: string;
  name: string;
  phone?: string;
  address?: string;
  points: number;
}

export interface RestaurantTable {
  id: string;
  organizationId: string;
  storeId: string;
  number: string;
  area?: string;
  capacity: number;
  status: 'AVAILABLE' | 'OCCUPIED' | 'RESERVED';
  currentOrderId?: string;
}

export interface CashSession {
  id: string;
  organizationId: string;
  storeId: string;
  cashierUid: string;
  cashierName: string;
  openingCash: number;
  expectedCash: number;
  closingCash?: number;
  status: 'OPEN' | 'CLOSED';
  openedAt?: unknown;
  closedAt?: unknown;
}

export interface Supplier {
  id: string;
  organizationId: string;
  storeId: string;
  name: string;
  contactPerson?: string;
  phone?: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface PurchaseOrderItem {
  ingredientId: string;
  ingredientName: string;
  quantity: number;
  purchaseUnit: PurchaseUnit;
  unitCost: number;
  subtotal: number;
}

export interface PurchaseOrder {
  id: string;
  organizationId: string;
  storeId: string;
  poNumber: string;
  supplierId: string;
  supplierName: string;
  items: PurchaseOrderItem[];
  totalAmount: number;
  status: 'DRAFT' | 'ORDERED' | 'RECEIVED' | 'CANCELLED';
  createdByUid: string;
  createdAt?: unknown;
}

export interface Expense {
  id: string;
  organizationId: string;
  storeId: string;
  category: string;
  description: string;
  amount: number;
  createdByUid: string;
  createdAt?: unknown;
}

export interface AuditLog {
  id: string;
  organizationId: string;
  storeId: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId?: string;
  details?: string;
  createdAt?: unknown;
}

export interface CartItem {
  cartKey: string;
  product: Product;
  quantity: number;
  variant?: ProductVariant;
  modifiers: {
    groupId: string;
    optionId: string;
    name: string;
    priceDelta: number;
  }[];
  notes?: string;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  OWNER: 'Pemilik (Owner)',
  MANAGER: 'Manajer Outlet',
  SUPERVISOR: 'Supervisor',
  CASHIER: 'Kasir',
  KITCHEN: 'Dapur (Kitchen)',
  INVENTORY_STAFF: 'Staf Gudang',
};

export type AppPage =
  | 'dashboard'
  | 'pos'
  | 'orders'
  | 'inventory'
  | 'reports'
  | 'products'
  | 'kitchen'
  | 'settings';
