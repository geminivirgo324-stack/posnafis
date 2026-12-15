import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, auth, db, handleFirestoreError } from '../firebase';
import {
  AppPage,
  AuditLog,
  CartItem,
  CashSession,
  Category,
  Customer,
  Expense,
  Ingredient,
  InventoryItem,
  Order,
  Payment,
  Product,
  PurchaseOrder,
  Recipe,
  RestaurantTable,
  StockMovement,
  Store,
  Supplier,
  UserProfile,
  UserRole,
  Organization,
} from '../types';
import {
  DEMO_STORE,
  DEMO_USER,
  buildDemoOrdersAndSession,
  buildSampleDataset,
  seedStoreWithSampleMenu,
} from '../lib/sampleData';
import { makeId } from '../lib/format';

interface AppContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  userProfile: UserProfile | null;
  organization: Organization | null;
  stores: Store[];
  activeStore: Store | null;
  isDemoMode: boolean;
  enterDemoMode: () => void;
  exitDemoMode: () => void;
  setDemoRole: (role: UserRole) => void;
  logout: () => Promise<void>;
  refreshProfileAndStores: () => Promise<void>;
  createInitialOrganization: (params: {
    orgName: string;
    storeName: string;
    storeCode: string;
    ownerName: string;
    seedSample: boolean;
  }) => Promise<void>;
  switchActiveStore: (storeId: string) => Promise<void>;
  refreshStoreData: () => Promise<void>;
  loadingData: boolean;

  // Navigation & Cart
  activePage: AppPage;
  setActivePage: (page: AppPage) => void;
  cart: CartItem[];
  setCart: React.Dispatch<React.SetStateAction<CartItem[]>>;
  clearCart: () => void;

  // Store-scoped datasets
  categories: Category[];
  products: Product[];
  ingredients: Ingredient[];
  recipes: Recipe[];
  inventory: InventoryItem[];
  stockMovements: StockMovement[];
  orders: Order[];
  payments: Payment[];
  customers: Customer[];
  tables: RestaurantTable[];
  cashSessions: CashSession[];
  activeCashSession: CashSession | null;
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  expenses: Expense[];
  auditLogs: AuditLog[];
  staffUsers: UserProfile[];

  // Demo state mutators (only active in Demo Mode)
  setDemoOrders: React.Dispatch<React.SetStateAction<Order[]>>;
  setDemoTables: React.Dispatch<React.SetStateAction<RestaurantTable[]>>;
  setDemoCashSessions: React.Dispatch<React.SetStateAction<CashSession[]>>;
  setDemoProducts: React.Dispatch<React.SetStateAction<Product[]>>;
  setDemoCategories: React.Dispatch<React.SetStateAction<Category[]>>;
  setDemoIngredients: React.Dispatch<React.SetStateAction<Ingredient[]>>;
  setDemoRecipes: React.Dispatch<React.SetStateAction<Recipe[]>>;
  setDemoInventory: React.Dispatch<React.SetStateAction<InventoryItem[]>>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [stores, setStores] = useState<Store[]>([]);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [loadingData, setLoadingData] = useState(false);

  const [activePage, setActivePage] = useState<AppPage>('dashboard');
  const [cart, setCart] = useState<CartItem[]>([]);

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [cashSessions, setCashSessions] = useState<CashSession[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [staffUsers, setStaffUsers] = useState<UserProfile[]>([]);

  const clearCart = useCallback(() => setCart([]), []);

  const populateDemoData = useCallback(() => {
    const sample = buildSampleDataset('demo_org', 'demo_store_jkt');
    const demoRuntime = buildDemoOrdersAndSession();
    setOrganization({
      id: 'demo_org',
      name: 'RetailHub F&B Group (Demo)',
      ownerUid: 'demo_owner',
      currency: 'IDR',
      timezone: 'Asia/Jakarta',
      plan: 'PRO',
    });
    setStores([DEMO_STORE]);
    setUserProfile(DEMO_USER);
    setCategories(sample.categories);
    setProducts(sample.products);
    setIngredients(sample.ingredients);
    setRecipes(sample.recipes);
    setInventory(sample.inventory);
    setSuppliers(sample.suppliers);
    setTables(sample.tables);
    setCustomers(sample.customers);
    setOrders(demoRuntime.orders);
    setCashSessions([demoRuntime.cashSession]);
    setPayments([]);
    setStockMovements([]);
    setPurchaseOrders([]);
    setExpenses([]);
    setAuditLogs([]);
    setStaffUsers([DEMO_USER]);
  }, []);

  const enterDemoMode = useCallback(() => {
    setIsDemoMode(true);
    populateDemoData();
    setActivePage('dashboard');
  }, [populateDemoData]);

  const exitDemoMode = useCallback(() => {
    setIsDemoMode(false);
    setCart([]);
    setUserProfile(null);
    setOrganization(null);
    setStores([]);
    setCategories([]);
    setProducts([]);
    setIngredients([]);
    setRecipes([]);
    setInventory([]);
    setOrders([]);
    setTables([]);
    setCashSessions([]);
  }, []);

  const setDemoRole = useCallback((role: UserRole) => {
    setUserProfile((prev) => (prev ? { ...prev, role } : prev));
  }, []);

  const refreshProfileAndStores = useCallback(async () => {
    const u = auth.currentUser;
    if (!u || !u.emailVerified) {
      setUserProfile(null);
      setOrganization(null);
      setStores([]);
      return;
    }

    try {
      const userSnap = await getDoc(doc(db, 'users', u.uid));
      if (!userSnap.exists()) {
        setUserProfile(null);
        setOrganization(null);
        setStores([]);
        return;
      }
      const profile = { id: userSnap.id, ...userSnap.data() } as UserProfile;
      setUserProfile(profile);

      const orgSnap = await getDoc(doc(db, 'organizations', profile.organizationId));
      if (orgSnap.exists()) {
        setOrganization({ id: orgSnap.id, ...orgSnap.data() } as Organization);
      }

      const storesQuery = query(
        collection(db, 'stores'),
        where('organizationId', '==', profile.organizationId),
        limit(30)
      );
      const storesSnap = await getDocs(storesQuery);
      const loadedStores = storesSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Store));
      setStores(loadedStores);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `users/${u.uid}`);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFirebaseUser(u);
      setAuthReady(true);
      if (u && u.emailVerified) {
        setIsDemoMode(false);
        void refreshProfileAndStores();
      } else if (!u) {
        setUserProfile(null);
        setOrganization(null);
        setStores([]);
      }
    });
    return unsub;
  }, [refreshProfileAndStores]);

  const activeStore =
    stores.find((s) => s.id === userProfile?.activeStoreId) || stores[0] || null;

  const refreshStoreData = useCallback(async () => {
    if (isDemoMode || !authReady || !firebaseUser?.emailVerified || !userProfile || !activeStore) {
      return;
    }
    const orgId = userProfile.organizationId;
    const storeId = activeStore.id;
    const role = userProfile.role;

    setLoadingData(true);
    try {
      const qStore = (col: string, maxRows = 100) =>
        query(
          collection(db, col),
          where('organizationId', '==', orgId),
          where('storeId', '==', storeId),
          limit(maxRows)
        );

      const tasks: Promise<void>[] = [
        getDocs(qStore('categories', 50)).then((s) =>
          setCategories(
            s.docs
              .map((d) => ({ id: d.id, ...d.data() } as Category))
              .sort((a, b) => a.sortOrder - b.sortOrder)
          )
        ),
        getDocs(qStore('products', 120)).then((s) =>
          setProducts(s.docs.map((d) => ({ id: d.id, ...d.data() } as Product)))
        ),
        getDocs(qStore('recipes', 120)).then((s) =>
          setRecipes(s.docs.map((d) => ({ id: d.id, ...d.data() } as Recipe)))
        ),
        getDocs(qStore('inventory', 120)).then((s) =>
          setInventory(s.docs.map((d) => ({ id: d.id, ...d.data() } as InventoryItem)))
        ),
      ];

      if (['OWNER', 'MANAGER', 'SUPERVISOR', 'KITCHEN', 'INVENTORY_STAFF'].includes(role)) {
        tasks.push(
          getDocs(qStore('ingredients', 120)).then((s) =>
            setIngredients(s.docs.map((d) => ({ id: d.id, ...d.data() } as Ingredient)))
          )
        );
      }

      if (['OWNER', 'MANAGER', 'SUPERVISOR', 'INVENTORY_STAFF'].includes(role)) {
        tasks.push(
          getDocs(qStore('suppliers', 60)).then((s) =>
            setSuppliers(s.docs.map((d) => ({ id: d.id, ...d.data() } as Supplier)))
          ),
          getDocs(qStore('purchase_orders', 50)).then((s) =>
            setPurchaseOrders(s.docs.map((d) => ({ id: d.id, ...d.data() } as PurchaseOrder)))
          ),
          getDocs(qStore('stock_movements', 80)).then((s) =>
            setStockMovements(s.docs.map((d) => ({ id: d.id, ...d.data() } as StockMovement)))
          )
        );
      }

      if (['OWNER', 'MANAGER', 'SUPERVISOR', 'CASHIER'].includes(role)) {
        tasks.push(
          getDocs(qStore('customers', 100)).then((s) =>
            setCustomers(s.docs.map((d) => ({ id: d.id, ...d.data() } as Customer)))
          ),
          getDocs(qStore('payments', 80)).then((s) =>
            setPayments(s.docs.map((d) => ({ id: d.id, ...d.data() } as Payment)))
          )
        );
      }

      if (['OWNER', 'MANAGER', 'SUPERVISOR'].includes(role)) {
        tasks.push(
          getDocs(qStore('expenses', 60)).then((s) =>
            setExpenses(s.docs.map((d) => ({ id: d.id, ...d.data() } as Expense)))
          ),
          getDocs(qStore('audit_logs', 50)).then((s) =>
            setAuditLogs(s.docs.map((d) => ({ id: d.id, ...d.data() } as AuditLog)))
          )
        );
      }

      if (['OWNER', 'MANAGER'].includes(role)) {
        tasks.push(
          getDocs(
            query(collection(db, 'users'), where('organizationId', '==', orgId), limit(50))
          ).then((s) =>
            setStaffUsers(s.docs.map((d) => ({ id: d.id, ...d.data() } as UserProfile)))
          )
        );
      }

      await Promise.all(tasks);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `store/${storeId}`);
    } finally {
      setLoadingData(false);
    }
  }, [activeStore, authReady, firebaseUser?.emailVerified, isDemoMode, userProfile]);

  // Bounded one-time master data fetch when store changes
  useEffect(() => {
    void refreshStoreData();
  }, [refreshStoreData]);

  // Live sync listeners strictly for orders, tables, and cash_sessions
  const orgId = userProfile?.organizationId || '';
  const storeId = activeStore?.id || '';
  const role = userProfile?.role || 'CASHIER';
  const isVerifiedAuth = authReady && !!firebaseUser?.emailVerified && !isDemoMode && !!orgId && !!storeId;

  useEffect(() => {
    if (!isVerifiedAuth) return;

    const unsubscribers: (() => void)[] = [];

    if (['OWNER', 'MANAGER', 'SUPERVISOR', 'CASHIER', 'KITCHEN'].includes(role)) {
      const ordersQ = query(
        collection(db, 'orders'),
        where('organizationId', '==', orgId),
        where('storeId', '==', storeId),
        orderBy('createdAt', 'desc'),
        limit(80)
      );
      unsubscribers.push(
        onSnapshot(
          ordersQ,
          (snap) => setOrders(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Order))),
          (err) => {
            // Fallback without orderBy if composite index is still building
            console.warn('Orders live listener note:', err.message);
            const simpleQ = query(
              collection(db, 'orders'),
              where('organizationId', '==', orgId),
              where('storeId', '==', storeId),
              limit(80)
            );
            getDocs(simpleQ)
              .then((s) => setOrders(s.docs.map((d) => ({ id: d.id, ...d.data() } as Order))))
              .catch((e) => handleFirestoreError(e, OperationType.LIST, 'orders'));
          }
        )
      );

      const tablesQ = query(
        collection(db, 'tables'),
        where('organizationId', '==', orgId),
        where('storeId', '==', storeId),
        limit(60)
      );
      unsubscribers.push(
        onSnapshot(
          tablesQ,
          (snap) => setTables(snap.docs.map((d) => ({ id: d.id, ...d.data() } as RestaurantTable))),
          (err) => handleFirestoreError(err, OperationType.LIST, 'tables')
        )
      );
    }

    if (['OWNER', 'MANAGER', 'SUPERVISOR', 'CASHIER'].includes(role)) {
      const sessionsQ = query(
        collection(db, 'cash_sessions'),
        where('organizationId', '==', orgId),
        where('storeId', '==', storeId),
        limit(30)
      );
      unsubscribers.push(
        onSnapshot(
          sessionsQ,
          (snap) => setCashSessions(snap.docs.map((d) => ({ id: d.id, ...d.data() } as CashSession))),
          (err) => handleFirestoreError(err, OperationType.LIST, 'cash_sessions')
        )
      );
    }

    return () => {
      unsubscribers.forEach((u) => u());
    };
  }, [isVerifiedAuth, orgId, role, storeId]);

  const activeCashSession = cashSessions.find((s) => s.status === 'OPEN') || null;

  const createInitialOrganization = useCallback(
    async (params: {
      orgName: string;
      storeName: string;
      storeCode: string;
      ownerName: string;
      seedSample: boolean;
    }) => {
      const u = auth.currentUser;
      if (!u || !u.emailVerified) throw new Error('Pengguna harus login dan terverifikasi.');

      try {
        const existingUserSnap = await getDoc(doc(db, 'users', u.uid));
        if (existingUserSnap.exists()) {
          const existingProfile = existingUserSnap.data() as UserProfile;
          if (params.seedSample && existingProfile.organizationId && existingProfile.activeStoreId) {
            const existingProds = await getDocs(
              query(
                collection(db, 'products'),
                where('organizationId', '==', existingProfile.organizationId),
                where('storeId', '==', existingProfile.activeStoreId),
                limit(1)
              )
            );
            if (existingProds.empty) {
              await seedStoreWithSampleMenu(
                db,
                existingProfile.organizationId,
                existingProfile.activeStoreId
              );
            }
          }
          await refreshProfileAndStores();
          return;
        }

        const newOrgId = makeId('org');
        const newStoreId = makeId('str');
        const cleanCode =
          params.storeCode
            .toUpperCase()
            .replace(/[^A-Z0-9-]/g, '')
            .slice(0, 20) || 'OUTLET-01';

        const batch = writeBatch(db);
        batch.set(doc(db, 'organizations', newOrgId), {
          name: params.orgName.trim().slice(0, 120),
          ownerUid: u.uid,
          currency: 'IDR',
          timezone: 'Asia/Jakarta',
          plan: 'PRO',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'stores', newStoreId), {
          organizationId: newOrgId,
          name: params.storeName.trim().slice(0, 120),
          code: cleanCode,
          address: '',
          phone: '',
          taxRatePercent: 10,
          serviceChargePercent: 5,
          status: 'ACTIVE',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'users', u.uid), {
          uid: u.uid,
          organizationId: newOrgId,
          activeStoreId: newStoreId,
          assignedStoreIds: [newStoreId],
          name: params.ownerName.trim().slice(0, 100) || u.displayName || 'Pemilik',
          email: u.email || '',
          role: 'OWNER',
          status: 'ACTIVE',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        await batch.commit();
        if (params.seedSample) {
          await seedStoreWithSampleMenu(db, newOrgId, newStoreId);
        }
        await refreshProfileAndStores();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'onboarding');
      }
    },
    [refreshProfileAndStores]
  );

  const switchActiveStore = useCallback(
    async (nextStoreId: string) => {
      if (isDemoMode) return;
      const u = auth.currentUser;
      if (!u || !userProfile) return;
      try {
        await updateDoc(doc(db, 'users', u.uid), {
          activeStoreId: nextStoreId,
          updatedAt: serverTimestamp(),
        });
        setUserProfile((prev) => (prev ? { ...prev, activeStoreId: nextStoreId } : prev));
        setCart([]);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${u.uid}`);
      }
    },
    [isDemoMode, userProfile]
  );

  const logout = useCallback(async () => {
    setCart([]);
    if (isDemoMode) {
      exitDemoMode();
      return;
    }
    await signOut(auth);
  }, [exitDemoMode, isDemoMode]);

  return (
    <AppContext.Provider
      value={{
        authReady,
        firebaseUser,
        userProfile,
        organization,
        stores,
        activeStore,
        isDemoMode,
        enterDemoMode,
        exitDemoMode,
        setDemoRole,
        logout,
        refreshProfileAndStores,
        createInitialOrganization,
        switchActiveStore,
        refreshStoreData,
        loadingData,
        activePage,
        setActivePage,
        cart,
        setCart,
        clearCart,
        categories,
        products,
        ingredients,
        recipes,
        inventory,
        stockMovements,
        orders,
        payments,
        customers,
        tables,
        cashSessions,
        activeCashSession,
        suppliers,
        purchaseOrders,
        expenses,
        auditLogs,
        staffUsers,
        setDemoOrders: setOrders,
        setDemoTables: setTables,
        setDemoCashSessions: setCashSessions,
        setDemoProducts: setProducts,
        setDemoCategories: setCategories,
        setDemoIngredients: setIngredients,
        setDemoRecipes: setRecipes,
        setDemoInventory: setInventory,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
