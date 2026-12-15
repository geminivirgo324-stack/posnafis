import { collection, doc, Firestore, getDocs, limit, query, serverTimestamp, where, writeBatch } from 'firebase/firestore';
import {
  CashSession,
  Category,
  Customer,
  Ingredient,
  InventoryItem,
  Order,
  Product,
  Recipe,
  RestaurantTable,
  Store,
  Supplier,
  UserProfile,
} from '../types';
import { OperationType, handleFirestoreError } from '../firebase';

export const GENERATED_MENU_IMAGES = {
  esKopiSusu: '/src/assets/images/menu_es_kopi_susu_1797314818137.jpg',
  matchaLatte: '/src/assets/images/menu_matcha_latte_1797314818520.jpg',
  nasiGoreng: '/src/assets/images/menu_nasi_goreng_1797314817496.jpg',
  chickenRicebowl: '/src/assets/images/menu_chicken_ricebowl_1797314818270.jpg',
  croissant: '/src/assets/images/menu_croissant_butter_1797314818974.jpg',
  chocolateLava: '/src/assets/images/menu_chocolate_lava_1797314820031.jpg',
  ususKrispi: '/src/assets/images/menu_usus_krispi_1797327282513.jpg',
  ususPedas: '/src/assets/images/menu_usus_pedas_1797327283031.jpg',
  cirengIsi: '/src/assets/images/menu_cireng_isi_1797327281986.jpg',
  miLidi: '/src/assets/images/menu_mi_lidi_1797327282849.jpg',
  basrengPedas: '/src/assets/images/menu_basreng_pedas_1797327283637.jpg',
};

export const DEMO_STORE: Store = {
  id: 'demo_store_jkt',
  organizationId: 'demo_org',
  name: 'RetailHub Kopi & Kitchen — Kemang',
  code: 'KMG-01',
  address: 'Jl. Kemang Raya No. 48, Jakarta Selatan',
  phone: '021-7182930',
  taxRatePercent: 0,
  serviceChargePercent: 0,
  status: 'ACTIVE',
};

export const DEMO_USER: UserProfile = {
  id: 'demo_owner',
  uid: 'demo_owner',
  organizationId: 'demo_org',
  activeStoreId: 'demo_store_jkt',
  assignedStoreIds: ['demo_store_jkt'],
  name: 'Budi Santoso (Demo)',
  email: 'demo@retailhub.id',
  role: 'OWNER',
  status: 'ACTIVE',
};

export function buildSampleDataset(organizationId: string, storeId: string) {
  const categories: Category[] = [
    { id: `${storeId}_cat_coffee`, organizationId, storeId, name: 'Coffee', sortOrder: 1, status: 'ACTIVE' },
    { id: `${storeId}_cat_noncoffee`, organizationId, storeId, name: 'Non-Coffee', sortOrder: 2, status: 'ACTIVE' },
    { id: `${storeId}_cat_food`, organizationId, storeId, name: 'Food', sortOrder: 3, status: 'ACTIVE' },
    { id: `${storeId}_cat_snack`, organizationId, storeId, name: 'Snack', sortOrder: 4, status: 'ACTIVE' },
    { id: `${storeId}_cat_dessert`, organizationId, storeId, name: 'Dessert', sortOrder: 5, status: 'ACTIVE' },
    { id: `${storeId}_cat_bundle`, organizationId, storeId, name: 'Paket / Bundling', sortOrder: 6, status: 'ACTIVE' },
  ];

  const suppliers: Supplier[] = [
    {
      id: `${storeId}_sup_roaster`,
      organizationId,
      storeId,
      name: 'PT Kopi Nusantara Roastery',
      contactPerson: 'Hendra Wijaya',
      phone: '0812-8890-1122',
      status: 'ACTIVE',
    },
    {
      id: `${storeId}_sup_fresh`,
      organizationId,
      storeId,
      name: 'CV Segar Pangan Utama',
      contactPerson: 'Siti Rahma',
      phone: '0813-4421-9001',
      status: 'ACTIVE',
    },
  ];

  const ingredients: Ingredient[] = [
    {
      id: `${storeId}_ing_espresso`,
      organizationId,
      storeId,
      sku: 'ING-KOPI-01',
      name: 'Biji Kopi Arabika House Blend',
      baseUnit: 'g',
      purchaseUnit: 'kg',
      conversionFactor: 1000,
      currentCost: 220000, // Rp 220.000 / kg => Rp 220/g
      minStock: 1000,
      supplierId: suppliers[0].id,
      supplierName: suppliers[0].name,
      status: 'ACTIVE',
    },
    {
      id: `${storeId}_ing_milk`,
      organizationId,
      storeId,
      sku: 'ING-SUSU-01',
      name: 'Susu Segar Full Cream',
      baseUnit: 'ml',
      purchaseUnit: 'L',
      conversionFactor: 1000,
      currentCost: 22000, // Rp 22.000 / L => Rp 22/ml
      minStock: 3000,
      supplierId: suppliers[1].id,
      supplierName: suppliers[1].name,
      status: 'ACTIVE',
    },
    {
      id: `${storeId}_ing_aren`,
      organizationId,
      storeId,
      sku: 'ING-AREN-01',
      name: 'Sirup Gula Aren Organik',
      baseUnit: 'ml',
      purchaseUnit: 'L',
      conversionFactor: 1000,
      currentCost: 45000,
      minStock: 1000,
      supplierId: suppliers[1].id,
      supplierName: suppliers[1].name,
      status: 'ACTIVE',
    },
    {
      id: `${storeId}_ing_matcha`,
      organizationId,
      storeId,
      sku: 'ING-MTC-01',
      name: 'Bubuk Matcha Uji Ceremonial',
      baseUnit: 'g',
      purchaseUnit: 'kg',
      conversionFactor: 1000,
      currentCost: 650000,
      minStock: 400,
      supplierId: suppliers[0].id,
      supplierName: suppliers[0].name,
      status: 'ACTIVE',
    },
    {
      id: `${storeId}_ing_rice`,
      organizationId,
      storeId,
      sku: 'ING-BRS-01',
      name: 'Beras Pandan Wangi Premium',
      baseUnit: 'g',
      purchaseUnit: 'kg',
      conversionFactor: 1000,
      currentCost: 18000,
      minStock: 5000,
      supplierId: suppliers[1].id,
      supplierName: suppliers[1].name,
      status: 'ACTIVE',
    },
    {
      id: `${storeId}_ing_chicken`,
      organizationId,
      storeId,
      sku: 'ING-AYM-01',
      name: 'Dada Ayam Fillet Segar',
      baseUnit: 'g',
      purchaseUnit: 'kg',
      conversionFactor: 1000,
      currentCost: 58000,
      minStock: 2000,
      supplierId: suppliers[1].id,
      supplierName: suppliers[1].name,
      status: 'ACTIVE',
    },
    {
      id: `${storeId}_ing_croissant`,
      organizationId,
      storeId,
      sku: 'ING-CRS-01',
      name: 'Croissant Butter Frozen',
      baseUnit: 'pcs',
      purchaseUnit: 'box',
      conversionFactor: 24,
      currentCost: 240000, // Rp 10.000 / pcs
      minStock: 12,
      supplierId: suppliers[1].id,
      supplierName: suppliers[1].name,
      status: 'ACTIVE',
    },
  ];

  const inventory: InventoryItem[] = [
    { id: `${storeId}_inv_espresso`, organizationId, storeId, ingredientId: ingredients[0].id, ingredientName: ingredients[0].name, baseUnit: 'g', currentStock: 3500, minStock: 1000 },
    { id: `${storeId}_inv_milk`, organizationId, storeId, ingredientId: ingredients[1].id, ingredientName: ingredients[1].name, baseUnit: 'ml', currentStock: 8500, minStock: 3000 },
    { id: `${storeId}_inv_aren`, organizationId, storeId, ingredientId: ingredients[2].id, ingredientName: ingredients[2].name, baseUnit: 'ml', currentStock: 850, minStock: 1000 }, // low stock alert
    { id: `${storeId}_inv_matcha`, organizationId, storeId, ingredientId: ingredients[3].id, ingredientName: ingredients[3].name, baseUnit: 'g', currentStock: 900, minStock: 400 },
    { id: `${storeId}_inv_rice`, organizationId, storeId, ingredientId: ingredients[4].id, ingredientName: ingredients[4].name, baseUnit: 'g', currentStock: 12000, minStock: 5000 },
    { id: `${storeId}_inv_chicken`, organizationId, storeId, ingredientId: ingredients[5].id, ingredientName: ingredients[5].name, baseUnit: 'g', currentStock: 1600, minStock: 2000 }, // low stock alert
    { id: `${storeId}_inv_croissant`, organizationId, storeId, ingredientId: ingredients[6].id, ingredientName: ingredients[6].name, baseUnit: 'pcs', currentStock: 18, minStock: 12 },
  ];

  const sugarAndIceModifiers = [
    {
      id: 'mod_sugar',
      name: 'Tingkat Gula',
      required: false,
      multiSelect: false,
      options: [
        { id: 'sugar_normal', name: 'Normal Sugar', priceDelta: 0 },
        { id: 'sugar_less', name: 'Less Sugar', priceDelta: 0 },
        { id: 'sugar_none', name: 'No Sugar', priceDelta: 0 },
      ],
    },
    {
      id: 'mod_ice',
      name: 'Tingkat Es',
      required: false,
      multiSelect: false,
      options: [
        { id: 'ice_normal', name: 'Normal Ice', priceDelta: 0 },
        { id: 'ice_less', name: 'Less Ice', priceDelta: 0 },
      ],
    },
    {
      id: 'mod_addon',
      name: 'Tambahan Topping',
      required: false,
      multiSelect: true,
      options: [
        { id: 'addon_shot', name: 'Extra Shot Espresso', priceDelta: 6000 },
        { id: 'addon_cheese', name: 'Cheese Foam', priceDelta: 7000 },
      ],
    },
  ];

  const products: Product[] = [
    {
      id: `${storeId}_prd_kopi_aren`,
      organizationId,
      storeId,
      sku: 'COF-001',
      barcode: '899000100001',
      name: 'Es Kopi Susu Gula Aren',
      description: 'Espresso house blend dengan susu segar dan gula aren organik.',
      categoryId: categories[0].id,
      categoryName: categories[0].name,
      imageUrl: GENERATED_MENU_IMAGES.esKopiSusu,
      price: 25000,
      recipeCost: 8450,
      status: 'ACTIVE',
      variants: [
        { id: 'var_reg', name: 'Regular', priceDelta: 0 },
        { id: 'var_lrg', name: 'Large', priceDelta: 5000 },
        { id: 'var_hot', name: 'Hot', priceDelta: 0 },
      ],
      modifierGroups: sugarAndIceModifiers,
    },
    {
      id: `${storeId}_prd_matcha`,
      organizationId,
      storeId,
      sku: 'NCF-001',
      barcode: '899000100002',
      name: 'Iced Matcha Latte',
      description: 'Matcha Uji ceremonial grade dengan susu creamy pilihan.',
      categoryId: categories[1].id,
      categoryName: categories[1].name,
      imageUrl: GENERATED_MENU_IMAGES.matchaLatte,
      price: 32000,
      recipeCost: 9800,
      status: 'ACTIVE',
      variants: [
        { id: 'var_ice', name: 'Ice', priceDelta: 0 },
        { id: 'var_hot', name: 'Hot', priceDelta: 0 },
        { id: 'var_lrg', name: 'Large', priceDelta: 6000 },
      ],
      modifierGroups: sugarAndIceModifiers,
    },
    {
      id: `${storeId}_prd_nasgor`,
      organizationId,
      storeId,
      sku: 'FOD-001',
      barcode: '899000100003',
      name: 'Nasi Goreng Spesial Sate',
      description: 'Nasi goreng rempah dengan telur mata sapi, sate ayam, dan kerupuk.',
      categoryId: categories[2].id,
      categoryName: categories[2].name,
      imageUrl: GENERATED_MENU_IMAGES.nasiGoreng,
      price: 45000,
      recipeCost: 15800,
      status: 'ACTIVE',
      variants: [
        { id: 'var_std', name: 'Regular', priceDelta: 0 },
        { id: 'var_jmb', name: 'Porsi Jumbo', priceDelta: 10000 },
      ],
      modifierGroups: [
        {
          id: 'mod_spicy',
          name: 'Level Pedas',
          required: false,
          multiSelect: false,
          options: [
            { id: 'sp_mild', name: 'Tidak Pedas', priceDelta: 0 },
            { id: 'sp_med', name: 'Sedang', priceDelta: 0 },
            { id: 'sp_hot', name: 'Ekstra Pedas', priceDelta: 2000 },
          ],
        },
      ],
    },
    {
      id: `${storeId}_prd_ricebowl`,
      organizationId,
      storeId,
      sku: 'FOD-002',
      barcode: '899000100004',
      name: 'Salted Egg Chicken Bowl',
      description: 'Ayam goreng renyah saus telur asin dengan nasi pandan wangi.',
      categoryId: categories[2].id,
      categoryName: categories[2].name,
      imageUrl: GENERATED_MENU_IMAGES.chickenRicebowl,
      price: 42000,
      recipeCost: 14500,
      status: 'ACTIVE',
      variants: [
        { id: 'var_reg', name: 'Regular', priceDelta: 0 },
        { id: 'var_lrg', name: 'Large', priceDelta: 8000 },
      ],
      modifierGroups: [],
    },
    {
      id: `${storeId}_prd_croissant`,
      organizationId,
      storeId,
      sku: 'SNK-001',
      barcode: '899000100005',
      name: 'French Butter Croissant',
      description: 'Pastry renyah berlapis mentega Prancis hangat dari oven.',
      categoryId: categories[3].id,
      categoryName: categories[3].name,
      imageUrl: GENERATED_MENU_IMAGES.croissant,
      price: 26000,
      recipeCost: 10000,
      status: 'ACTIVE',
      variants: [
        { id: 'var_plain', name: 'Original Butter', priceDelta: 0 },
        { id: 'var_warm', name: 'Hangat + Selai', priceDelta: 4000 },
      ],
      modifierGroups: [],
    },
    {
      id: `${storeId}_prd_lava`,
      organizationId,
      storeId,
      sku: 'DST-001',
      barcode: '899000100006',
      name: 'Dark Chocolate Lava Cake',
      description: 'Kue cokelat hangat dengan lelehan dark chocolate di tengah.',
      categoryId: categories[4].id,
      categoryName: categories[4].name,
      imageUrl: GENERATED_MENU_IMAGES.chocolateLava,
      price: 36000,
      recipeCost: 11200,
      status: 'ACTIVE',
      variants: [
        { id: 'var_std', name: 'Regular', priceDelta: 0 },
      ],
      modifierGroups: [],
    },
    {
      id: `${storeId}_prd_fries`,
      organizationId,
      storeId,
      sku: 'SNK-002',
      barcode: '899000100007',
      name: 'Truffle Parmesan Fries',
      description: 'Kentang goreng renyah dengan minyak truffle dan keju parmesan.',
      categoryId: categories[3].id,
      categoryName: categories[3].name,
      price: 28000,
      recipeCost: 8500,
      status: 'ACTIVE',
      variants: [
        { id: 'var_reg', name: 'Regular', priceDelta: 0 },
        { id: 'var_lrg', name: 'Sharing', priceDelta: 12000 },
      ],
      modifierGroups: [],
    },
    {
      id: `${storeId}_prd_bundle`,
      organizationId,
      storeId,
      sku: 'BND-001',
      barcode: '899000100008',
      name: 'Paket Pagi Kopi + Croissant',
      description: 'Bundling hemat Es Kopi Susu Gula Aren + French Butter Croissant.',
      categoryId: categories[5].id,
      categoryName: categories[5].name,
      price: 46000,
      recipeCost: 18450,
      status: 'ACTIVE',
      variants: [
        { id: 'var_ice', name: 'Ice', priceDelta: 0 },
        { id: 'var_hot', name: 'Hot', priceDelta: 0 },
      ],
      modifierGroups: sugarAndIceModifiers,
    },
  ];

  const recipes: Recipe[] = [
    {
      id: `${storeId}_rcp_kopi_aren_v1`,
      organizationId,
      storeId,
      productId: products[0].id,
      version: 1,
      isActive: true,
      totalCost: 8450,
      items: [
        { ingredientId: ingredients[0].id, ingredientName: ingredients[0].name, quantity: 18, unit: 'g', costSnapshot: 3960 },
        { ingredientId: ingredients[1].id, ingredientName: ingredients[1].name, quantity: 150, unit: 'ml', costSnapshot: 3300 },
        { ingredientId: ingredients[2].id, ingredientName: ingredients[2].name, quantity: 26, unit: 'ml', costSnapshot: 1190 },
      ],
    },
    {
      id: `${storeId}_rcp_matcha_v1`,
      organizationId,
      storeId,
      productId: products[1].id,
      version: 1,
      isActive: true,
      totalCost: 9800,
      items: [
        { ingredientId: ingredients[3].id, ingredientName: ingredients[3].name, quantity: 10, unit: 'g', costSnapshot: 6500 },
        { ingredientId: ingredients[1].id, ingredientName: ingredients[1].name, quantity: 150, unit: 'ml', costSnapshot: 3300 },
      ],
    },
    {
      id: `${storeId}_rcp_nasgor_v1`,
      organizationId,
      storeId,
      productId: products[2].id,
      version: 1,
      isActive: true,
      totalCost: 15800,
      items: [
        { ingredientId: ingredients[4].id, ingredientName: ingredients[4].name, quantity: 250, unit: 'g', costSnapshot: 4500 },
        { ingredientId: ingredients[5].id, ingredientName: ingredients[5].name, quantity: 120, unit: 'g', costSnapshot: 6960 },
      ],
    },
    {
      id: `${storeId}_rcp_ricebowl_v1`,
      organizationId,
      storeId,
      productId: products[3].id,
      version: 1,
      isActive: true,
      totalCost: 14500,
      items: [
        { ingredientId: ingredients[4].id, ingredientName: ingredients[4].name, quantity: 220, unit: 'g', costSnapshot: 3960 },
        { ingredientId: ingredients[5].id, ingredientName: ingredients[5].name, quantity: 140, unit: 'g', costSnapshot: 8120 },
      ],
    },
    {
      id: `${storeId}_rcp_croissant_v1`,
      organizationId,
      storeId,
      productId: products[4].id,
      version: 1,
      isActive: true,
      totalCost: 10000,
      items: [
        { ingredientId: ingredients[6].id, ingredientName: ingredients[6].name, quantity: 1, unit: 'pcs', costSnapshot: 10000 },
      ],
    },
  ];

  const tables: RestaurantTable[] = [
    { id: `${storeId}_tbl_01`, organizationId, storeId, number: 'Meja 01', area: 'Indoor', capacity: 2, status: 'AVAILABLE' },
    { id: `${storeId}_tbl_02`, organizationId, storeId, number: 'Meja 02', area: 'Indoor', capacity: 4, status: 'AVAILABLE' },
    { id: `${storeId}_tbl_03`, organizationId, storeId, number: 'Meja 03', area: 'Indoor', capacity: 4, status: 'AVAILABLE' },
    { id: `${storeId}_tbl_04`, organizationId, storeId, number: 'Meja 04', area: 'Outdoor', capacity: 4, status: 'AVAILABLE' },
    { id: `${storeId}_tbl_05`, organizationId, storeId, number: 'Meja 05', area: 'VIP', capacity: 6, status: 'AVAILABLE' },
  ];

  const customers: Customer[] = [
    { id: `${storeId}_cst_01`, organizationId, storeId, name: 'Anisa Putri', phone: '0812-9910-2233', address: 'Jl. Bangka Raya No. 12', points: 120 },
    { id: `${storeId}_cst_02`, organizationId, storeId, name: 'Rizky Pratama', phone: '0811-7765-4432', address: 'Apartemen Kemang Village', points: 85 },
  ];

  const jemberUmkm = buildJemberUmkmDataset(organizationId, storeId);

  return {
    categories: [...categories, ...jemberUmkm.categories],
    suppliers,
    ingredients: [...ingredients, ...jemberUmkm.ingredients],
    inventory: [...inventory, ...jemberUmkm.inventory],
    products: [...products, ...jemberUmkm.products],
    recipes: [...recipes, ...jemberUmkm.recipes],
    tables,
    customers,
  };
}

export function buildJemberUmkmDataset(organizationId: string, storeId: string) {
  const categories: Category[] = [
    { id: `${storeId}_cat_usus`, organizationId, storeId, name: 'Olahan Usus', sortOrder: 7, status: 'ACTIVE' },
    { id: `${storeId}_cat_genz`, organizationId, storeId, name: 'Jajanan Gen Z', sortOrder: 8, status: 'ACTIVE' },
  ];

  const ingredients: Ingredient[] = [
    {
      id: `${storeId}_ing_usus`,
      organizationId,
      storeId,
      sku: 'ING-USS-01',
      name: 'Usus Ayam Bersih Siap Goreng',
      baseUnit: 'g',
      purchaseUnit: 'kg',
      conversionFactor: 1000,
      currentCost: 24000,
      minStock: 1000,
      status: 'ACTIVE',
    },
    {
      id: `${storeId}_ing_bumbu_pedas`,
      organizationId,
      storeId,
      sku: 'ING-BMB-01',
      name: 'Bumbu Pedas Daun Jeruk & Chili Oil',
      baseUnit: 'g',
      purchaseUnit: 'kg',
      conversionFactor: 1000,
      currentCost: 65000,
      minStock: 400,
      status: 'ACTIVE',
    },
    {
      id: `${storeId}_ing_cireng`,
      organizationId,
      storeId,
      sku: 'ING-CRG-01',
      name: 'Cireng Frozen & Ayam Suwir Pedas',
      baseUnit: 'pcs',
      purchaseUnit: 'box',
      conversionFactor: 50,
      currentCost: 45000,
      minStock: 30,
      status: 'ACTIVE',
    },
    {
      id: `${storeId}_ing_milidi`,
      organizationId,
      storeId,
      sku: 'ING-MLD-01',
      name: 'Mi Lidi Mentah Siap Goreng',
      baseUnit: 'g',
      purchaseUnit: 'kg',
      conversionFactor: 1000,
      currentCost: 18000,
      minStock: 800,
      status: 'ACTIVE',
    },
    {
      id: `${storeId}_ing_basreng`,
      organizationId,
      storeId,
      sku: 'ING-BSR-01',
      name: 'Basreng Iris Mentah',
      baseUnit: 'g',
      purchaseUnit: 'kg',
      conversionFactor: 1000,
      currentCost: 28000,
      minStock: 800,
      status: 'ACTIVE',
    },
    {
      id: `${storeId}_ing_makaroni`,
      organizationId,
      storeId,
      sku: 'ING-MKR-01',
      name: 'Makaroni Bantet Mentah',
      baseUnit: 'g',
      purchaseUnit: 'kg',
      conversionFactor: 1000,
      currentCost: 17000,
      minStock: 800,
      status: 'ACTIVE',
    },
    {
      id: `${storeId}_ing_pouch`,
      organizationId,
      storeId,
      sku: 'ING-PCK-01',
      name: 'Kemasan Standing Pouch & Label',
      baseUnit: 'pcs',
      purchaseUnit: 'box',
      conversionFactor: 100,
      currentCost: 45000,
      minStock: 50,
      status: 'ACTIVE',
    },
  ];

  const inventory: InventoryItem[] = [
    { id: `${storeId}_inv_usus`, organizationId, storeId, ingredientId: ingredients[0].id, ingredientName: ingredients[0].name, baseUnit: 'g', currentStock: 5000, minStock: 1000 },
    { id: `${storeId}_inv_bumbu_pedas`, organizationId, storeId, ingredientId: ingredients[1].id, ingredientName: ingredients[1].name, baseUnit: 'g', currentStock: 2000, minStock: 400 },
    { id: `${storeId}_inv_cireng`, organizationId, storeId, ingredientId: ingredients[2].id, ingredientName: ingredients[2].name, baseUnit: 'pcs', currentStock: 120, minStock: 30 },
    { id: `${storeId}_inv_milidi`, organizationId, storeId, ingredientId: ingredients[3].id, ingredientName: ingredients[3].name, baseUnit: 'g', currentStock: 4000, minStock: 800 },
    { id: `${storeId}_inv_basreng`, organizationId, storeId, ingredientId: ingredients[4].id, ingredientName: ingredients[4].name, baseUnit: 'g', currentStock: 3500, minStock: 800 },
    { id: `${storeId}_inv_makaroni`, organizationId, storeId, ingredientId: ingredients[5].id, ingredientName: ingredients[5].name, baseUnit: 'g', currentStock: 3500, minStock: 800 },
    { id: `${storeId}_inv_pouch`, organizationId, storeId, ingredientId: ingredients[6].id, ingredientName: ingredients[6].name, baseUnit: 'pcs', currentStock: 250, minStock: 50 },
  ];

  const products: Product[] = [
    {
      id: `${storeId}_prd_usus_krispi`,
      organizationId,
      storeId,
      sku: 'USS-001',
      barcode: '899000200001',
      name: 'Usus Krispi Original (100g)',
      description: 'Usus goreng tepung krispi gurih kemasan standing pouch siap jual.',
      categoryId: categories[0].id,
      categoryName: categories[0].name,
      imageUrl: GENERATED_MENU_IMAGES.ususKrispi,
      price: 8000,
      recipeCost: 3450,
      status: 'ACTIVE',
      variants: [],
      modifierGroups: [],
    },
    {
      id: `${storeId}_prd_usus_pedas`,
      organizationId,
      storeId,
      sku: 'USS-002',
      barcode: '899000200002',
      name: 'Usus Pedas Daun Jeruk (100g)',
      description: 'Usus krispi bumbu cabai pedas nampol dan irisan daun jeruk wangi.',
      categoryId: categories[0].id,
      categoryName: categories[0].name,
      imageUrl: GENERATED_MENU_IMAGES.ususPedas,
      price: 10000,
      recipeCost: 4425,
      status: 'ACTIVE',
      variants: [],
      modifierGroups: [],
    },
    {
      id: `${storeId}_prd_usus_balado`,
      organizationId,
      storeId,
      sku: 'USS-003',
      barcode: '899000200003',
      name: 'Usus Balado Manis Pedas (100g)',
      description: 'Usus krispi bumbu balado gurih manis pedas kemasan pouch praktis.',
      categoryId: categories[0].id,
      categoryName: categories[0].name,
      imageUrl: GENERATED_MENU_IMAGES.ususPedas,
      price: 10000,
      recipeCost: 4425,
      status: 'ACTIVE',
      variants: [],
      modifierGroups: [],
    },
    {
      id: `${storeId}_prd_usus_keju`,
      organizationId,
      storeId,
      sku: 'USS-004',
      barcode: '899000200004',
      name: 'Usus Keju Gurih (100g)',
      description: 'Usus goreng renyah tabur bumbu keju asin favorit anak muda.',
      categoryId: categories[0].id,
      categoryName: categories[0].name,
      imageUrl: GENERATED_MENU_IMAGES.ususKrispi,
      price: 10000,
      recipeCost: 4100,
      status: 'ACTIVE',
      variants: [],
      modifierGroups: [],
    },
    {
      id: `${storeId}_prd_usus_toples`,
      organizationId,
      storeId,
      sku: 'USS-005',
      barcode: '899000200005',
      name: 'Usus Krispi Toples Hemat (250g)',
      description: 'Kemasan toples jumbo isi lebih banyak untuk camilan keluarga atau stok kos.',
      categoryId: categories[0].id,
      categoryName: categories[0].name,
      imageUrl: GENERATED_MENU_IMAGES.ususKrispi,
      price: 18000,
      recipeCost: 7900,
      status: 'ACTIVE',
      variants: [],
      modifierGroups: [],
    },
    {
      id: `${storeId}_prd_cireng_ayam`,
      organizationId,
      storeId,
      sku: 'GNZ-001',
      barcode: '899000200006',
      name: 'Cireng Isi Ayam Suwir Pedas (Isi 5)',
      description: 'Cireng kenyal renyah isi ayam suwir kemangi pedas kemasan siap santap.',
      categoryId: categories[1].id,
      categoryName: categories[1].name,
      imageUrl: GENERATED_MENU_IMAGES.cirengIsi,
      price: 10000,
      recipeCost: 4950,
      status: 'ACTIVE',
      variants: [],
      modifierGroups: [],
    },
    {
      id: `${storeId}_prd_cireng_rujak`,
      organizationId,
      storeId,
      sku: 'GNZ-002',
      barcode: '899000200007',
      name: 'Cireng Rujak Crispy (Isi 6)',
      description: 'Cireng crispy lengkap dengan sambal rujak gula merah pedas segar.',
      categoryId: categories[1].id,
      categoryName: categories[1].name,
      imageUrl: GENERATED_MENU_IMAGES.cirengIsi,
      price: 8000,
      recipeCost: 3800,
      status: 'ACTIVE',
      variants: [],
      modifierGroups: [],
    },
    {
      id: `${storeId}_prd_milidi_pedas`,
      organizationId,
      storeId,
      sku: 'GNZ-003',
      barcode: '899000200008',
      name: 'Mi Lidi Pedas Chili Oil (120g)',
      description: 'Mi lidi renyah bumbu chili oil dan daun jeruk kemasan box/pouch.',
      categoryId: categories[1].id,
      categoryName: categories[1].name,
      imageUrl: GENERATED_MENU_IMAGES.miLidi,
      price: 7000,
      recipeCost: 3260,
      status: 'ACTIVE',
      variants: [],
      modifierGroups: [],
    },
    {
      id: `${storeId}_prd_milidi_jagung`,
      organizationId,
      storeId,
      sku: 'GNZ-004',
      barcode: '899000200009',
      name: 'Mi Lidi Jagung Bakar / Keju (120g)',
      description: 'Mi lidi renyah rasa jagung bakar manis gurih cocok untuk semua kalangan.',
      categoryId: categories[1].id,
      categoryName: categories[1].name,
      imageUrl: GENERATED_MENU_IMAGES.miLidi,
      price: 6000,
      recipeCost: 2610,
      status: 'ACTIVE',
      variants: [],
      modifierGroups: [],
    },
    {
      id: `${storeId}_prd_basreng_pedas`,
      organizationId,
      storeId,
      sku: 'GNZ-005',
      barcode: '899000200010',
      name: 'Basreng Pedas Daun Jeruk (100g)',
      description: 'Bakso goreng iris tipis super kriuk bumbu pedas daun jeruk.',
      categoryId: categories[1].id,
      categoryName: categories[1].name,
      imageUrl: GENERATED_MENU_IMAGES.basrengPedas,
      price: 9000,
      recipeCost: 4225,
      status: 'ACTIVE',
      variants: [],
      modifierGroups: [],
    },
    {
      id: `${storeId}_prd_makaroni_pedas`,
      organizationId,
      storeId,
      sku: 'GNZ-006',
      barcode: '899000200011',
      name: 'Makaroni Bantet Pedas Asin (100g)',
      description: 'Makaroni bantet gurih pedas kemasan pouch ekonomis favorit mahasiswa.',
      categoryId: categories[1].id,
      categoryName: categories[1].name,
      imageUrl: GENERATED_MENU_IMAGES.basrengPedas,
      price: 7000,
      recipeCost: 2800,
      status: 'ACTIVE',
      variants: [],
      modifierGroups: [],
    },
  ];

  const recipes: Recipe[] = [
    {
      id: `${storeId}_rcp_usus_krispi_v1`,
      organizationId,
      storeId,
      productId: products[0].id,
      version: 1,
      isActive: true,
      totalCost: 3450,
      items: [
        { ingredientId: ingredients[0].id, ingredientName: ingredients[0].name, quantity: 125, unit: 'g', costSnapshot: 3000 },
        { ingredientId: ingredients[6].id, ingredientName: ingredients[6].name, quantity: 1, unit: 'pcs', costSnapshot: 450 },
      ],
    },
    {
      id: `${storeId}_rcp_usus_pedas_v1`,
      organizationId,
      storeId,
      productId: products[1].id,
      version: 1,
      isActive: true,
      totalCost: 4425,
      items: [
        { ingredientId: ingredients[0].id, ingredientName: ingredients[0].name, quantity: 125, unit: 'g', costSnapshot: 3000 },
        { ingredientId: ingredients[1].id, ingredientName: ingredients[1].name, quantity: 15, unit: 'g', costSnapshot: 975 },
        { ingredientId: ingredients[6].id, ingredientName: ingredients[6].name, quantity: 1, unit: 'pcs', costSnapshot: 450 },
      ],
    },
    {
      id: `${storeId}_rcp_usus_balado_v1`,
      organizationId,
      storeId,
      productId: products[2].id,
      version: 1,
      isActive: true,
      totalCost: 4425,
      items: [
        { ingredientId: ingredients[0].id, ingredientName: ingredients[0].name, quantity: 125, unit: 'g', costSnapshot: 3000 },
        { ingredientId: ingredients[1].id, ingredientName: ingredients[1].name, quantity: 15, unit: 'g', costSnapshot: 975 },
        { ingredientId: ingredients[6].id, ingredientName: ingredients[6].name, quantity: 1, unit: 'pcs', costSnapshot: 450 },
      ],
    },
    {
      id: `${storeId}_rcp_usus_keju_v1`,
      organizationId,
      storeId,
      productId: products[3].id,
      version: 1,
      isActive: true,
      totalCost: 4100,
      items: [
        { ingredientId: ingredients[0].id, ingredientName: ingredients[0].name, quantity: 125, unit: 'g', costSnapshot: 3000 },
        { ingredientId: ingredients[1].id, ingredientName: ingredients[1].name, quantity: 10, unit: 'g', costSnapshot: 650 },
        { ingredientId: ingredients[6].id, ingredientName: ingredients[6].name, quantity: 1, unit: 'pcs', costSnapshot: 450 },
      ],
    },
    {
      id: `${storeId}_rcp_usus_toples_v1`,
      organizationId,
      storeId,
      productId: products[4].id,
      version: 1,
      isActive: true,
      totalCost: 7900,
      items: [
        { ingredientId: ingredients[0].id, ingredientName: ingredients[0].name, quantity: 300, unit: 'g', costSnapshot: 7200 },
        { ingredientId: ingredients[6].id, ingredientName: ingredients[6].name, quantity: 1, unit: 'pcs', costSnapshot: 450 },
      ],
    },
    {
      id: `${storeId}_rcp_cireng_ayam_v1`,
      organizationId,
      storeId,
      productId: products[5].id,
      version: 1,
      isActive: true,
      totalCost: 4950,
      items: [
        { ingredientId: ingredients[2].id, ingredientName: ingredients[2].name, quantity: 5, unit: 'pcs', costSnapshot: 4500 },
        { ingredientId: ingredients[6].id, ingredientName: ingredients[6].name, quantity: 1, unit: 'pcs', costSnapshot: 450 },
      ],
    },
    {
      id: `${storeId}_rcp_cireng_rujak_v1`,
      organizationId,
      storeId,
      productId: products[6].id,
      version: 1,
      isActive: true,
      totalCost: 3800,
      items: [
        { ingredientId: ingredients[2].id, ingredientName: ingredients[2].name, quantity: 4, unit: 'pcs', costSnapshot: 3350 },
        { ingredientId: ingredients[6].id, ingredientName: ingredients[6].name, quantity: 1, unit: 'pcs', costSnapshot: 450 },
      ],
    },
    {
      id: `${storeId}_rcp_milidi_pedas_v1`,
      organizationId,
      storeId,
      productId: products[7].id,
      version: 1,
      isActive: true,
      totalCost: 3260,
      items: [
        { ingredientId: ingredients[3].id, ingredientName: ingredients[3].name, quantity: 120, unit: 'g', costSnapshot: 2160 },
        { ingredientId: ingredients[1].id, ingredientName: ingredients[1].name, quantity: 10, unit: 'g', costSnapshot: 650 },
        { ingredientId: ingredients[6].id, ingredientName: ingredients[6].name, quantity: 1, unit: 'pcs', costSnapshot: 450 },
      ],
    },
    {
      id: `${storeId}_rcp_milidi_jagung_v1`,
      organizationId,
      storeId,
      productId: products[8].id,
      version: 1,
      isActive: true,
      totalCost: 2610,
      items: [
        { ingredientId: ingredients[3].id, ingredientName: ingredients[3].name, quantity: 120, unit: 'g', costSnapshot: 2160 },
        { ingredientId: ingredients[6].id, ingredientName: ingredients[6].name, quantity: 1, unit: 'pcs', costSnapshot: 450 },
      ],
    },
    {
      id: `${storeId}_rcp_basreng_pedas_v1`,
      organizationId,
      storeId,
      productId: products[9].id,
      version: 1,
      isActive: true,
      totalCost: 4225,
      items: [
        { ingredientId: ingredients[4].id, ingredientName: ingredients[4].name, quantity: 100, unit: 'g', costSnapshot: 2800 },
        { ingredientId: ingredients[1].id, ingredientName: ingredients[1].name, quantity: 15, unit: 'g', costSnapshot: 975 },
        { ingredientId: ingredients[6].id, ingredientName: ingredients[6].name, quantity: 1, unit: 'pcs', costSnapshot: 450 },
      ],
    },
    {
      id: `${storeId}_rcp_makaroni_pedas_v1`,
      organizationId,
      storeId,
      productId: products[10].id,
      version: 1,
      isActive: true,
      totalCost: 2800,
      items: [
        { ingredientId: ingredients[5].id, ingredientName: ingredients[5].name, quantity: 100, unit: 'g', costSnapshot: 1700 },
        { ingredientId: ingredients[1].id, ingredientName: ingredients[1].name, quantity: 10, unit: 'g', costSnapshot: 650 },
        { ingredientId: ingredients[6].id, ingredientName: ingredients[6].name, quantity: 1, unit: 'pcs', costSnapshot: 450 },
      ],
    },
  ];

  return { categories, ingredients, inventory, products, recipes };
}

export function buildDemoOrdersAndSession(): { orders: Order[]; cashSession: CashSession } {
  const now = Date.now();
  const orgId = 'demo_org';
  const storeId = 'demo_store_jkt';
  const sessionId = 'demo_shift_01';

  const cashSession: CashSession = {
    id: sessionId,
    organizationId: orgId,
    storeId,
    cashierUid: 'demo_owner',
    cashierName: 'Budi Santoso (Demo)',
    openingCash: 500000,
    expectedCash: 580500,
    status: 'OPEN',
    openedAt: new Date(now - 3 * 3600 * 1000),
  };

  const orders: Order[] = [
    {
      id: 'demo_ord_01',
      organizationId: orgId,
      storeId,
      orderNumber: 'RH-261214-A102',
      orderType: 'DINE_IN',
      tableId: `${storeId}_tbl_02`,
      tableNumber: 'Meja 02',
      customerName: 'Meja 02',
      items: [
        {
          productId: `${storeId}_prd_kopi_aren`,
          productName: 'Es Kopi Susu Gula Aren',
          sku: 'COF-001',
          quantity: 2,
          basePrice: 25000,
          variantId: 'var_reg',
          variantName: 'Regular',
          variantPriceDelta: 0,
          modifiers: [{ groupId: 'mod_sugar', optionId: 'sugar_less', name: 'Less Sugar', priceDelta: 0 }],
          unitPrice: 25000,
          lineTotal: 50000,
          recipeCostSnapshot: 8450,
        },
        {
          productId: `${storeId}_prd_nasgor`,
          productName: 'Nasi Goreng Spesial Sate',
          sku: 'FOD-001',
          quantity: 1,
          basePrice: 45000,
          variantId: 'var_std',
          variantName: 'Regular',
          variantPriceDelta: 0,
          modifiers: [],
          unitPrice: 45000,
          lineTotal: 45000,
          recipeCostSnapshot: 15800,
        },
      ],
      subtotal: 95000,
      discountAmount: 0,
      serviceChargeAmount: 0,
      taxAmount: 0,
      grandTotal: 95000,
      totalCostSnapshot: 32700,
      kitchenStatus: 'PREPARING',
      paymentStatus: 'PAID',
      cashSessionId: sessionId,
      cashierUid: 'demo_owner',
      cashierName: 'Budi Santoso (Demo)',
      createdAt: new Date(now - 25 * 60 * 1000),
    },
    {
      id: 'demo_ord_02',
      organizationId: orgId,
      storeId,
      orderNumber: 'RH-261214-A101',
      orderType: 'TAKEAWAY',
      customerName: 'Anisa Putri',
      items: [
        {
          productId: `${storeId}_prd_matcha`,
          productName: 'Iced Matcha Latte',
          sku: 'NCF-001',
          quantity: 1,
          basePrice: 32000,
          variantId: 'var_lrg',
          variantName: 'Large',
          variantPriceDelta: 6000,
          modifiers: [{ groupId: 'mod_addon', optionId: 'addon_cheese', name: 'Cheese Foam', priceDelta: 7000 }],
          unitPrice: 45000,
          lineTotal: 45000,
          recipeCostSnapshot: 9800,
        },
        {
          productId: `${storeId}_prd_croissant`,
          productName: 'French Butter Croissant',
          sku: 'SNK-001',
          quantity: 1,
          basePrice: 26000,
          variantId: 'var_plain',
          variantName: 'Original Butter',
          variantPriceDelta: 0,
          modifiers: [],
          unitPrice: 26000,
          lineTotal: 26000,
          recipeCostSnapshot: 10000,
        },
      ],
      subtotal: 71000,
      discountAmount: 0,
      serviceChargeAmount: 0,
      taxAmount: 0,
      grandTotal: 71000,
      totalCostSnapshot: 19800,
      kitchenStatus: 'SERVED',
      paymentStatus: 'PAID',
      cashSessionId: sessionId,
      cashierUid: 'demo_owner',
      cashierName: 'Budi Santoso (Demo)',
      createdAt: new Date(now - 95 * 60 * 1000),
    },
  ];

  return { orders, cashSession };
}

export async function seedStoreWithSampleMenu(
  db: Firestore,
  organizationId: string,
  storeId: string
) {
  const data = buildSampleDataset(organizationId, storeId);
  const ts = { createdAt: serverTimestamp(), updatedAt: serverTimestamp() };

  try {
    // Batch 1: Categories, suppliers, ingredients, inventory, tables, customers
    const batch1 = writeBatch(db);
    for (const cat of data.categories) {
      batch1.set(doc(db, 'categories', cat.id), {
        organizationId: cat.organizationId,
        storeId: cat.storeId,
        name: cat.name,
        sortOrder: cat.sortOrder,
        status: cat.status,
        ...ts,
      });
    }
    for (const sup of data.suppliers) {
      batch1.set(doc(db, 'suppliers', sup.id), {
        organizationId: sup.organizationId,
        storeId: sup.storeId,
        name: sup.name,
        contactPerson: sup.contactPerson || '',
        phone: sup.phone || '',
        status: sup.status,
        ...ts,
      });
    }
    for (const ing of data.ingredients) {
      batch1.set(doc(db, 'ingredients', ing.id), {
        organizationId: ing.organizationId,
        storeId: ing.storeId,
        sku: ing.sku,
        name: ing.name,
        baseUnit: ing.baseUnit,
        purchaseUnit: ing.purchaseUnit,
        conversionFactor: ing.conversionFactor,
        currentCost: ing.currentCost,
        minStock: ing.minStock,
        supplierId: ing.supplierId || '',
        supplierName: ing.supplierName || '',
        status: ing.status,
        ...ts,
      });
    }
    for (const inv of data.inventory) {
      batch1.set(doc(db, 'inventory', inv.id), {
        organizationId: inv.organizationId,
        storeId: inv.storeId,
        ingredientId: inv.ingredientId,
        ingredientName: inv.ingredientName,
        baseUnit: inv.baseUnit,
        currentStock: inv.currentStock,
        minStock: inv.minStock,
        ...ts,
      });
    }
    for (const tbl of data.tables) {
      batch1.set(doc(db, 'tables', tbl.id), {
        organizationId: tbl.organizationId,
        storeId: tbl.storeId,
        number: tbl.number,
        area: tbl.area || '',
        capacity: tbl.capacity,
        status: tbl.status,
        currentOrderId: '',
        ...ts,
      });
    }
    for (const cst of data.customers) {
      batch1.set(doc(db, 'customers', cst.id), {
        organizationId: cst.organizationId,
        storeId: cst.storeId,
        name: cst.name,
        phone: cst.phone || '',
        address: cst.address || '',
        points: cst.points,
        ...ts,
      });
    }
    await batch1.commit();

    // Batch 2: Products (depends on committed categories)
    const batch2 = writeBatch(db);
    for (const prd of data.products) {
      batch2.set(doc(db, 'products', prd.id), {
        organizationId: prd.organizationId,
        storeId: prd.storeId,
        sku: prd.sku,
        barcode: prd.barcode || '',
        name: prd.name,
        description: prd.description || '',
        categoryId: prd.categoryId,
        categoryName: prd.categoryName,
        imageUrl: prd.imageUrl || '',
        price: prd.price,
        recipeCost: prd.recipeCost || 0,
        status: prd.status,
        variants: prd.variants,
        modifierGroups: prd.modifierGroups,
        ...ts,
      });
    }
    await batch2.commit();

    // Batch 3: Recipes (depends on committed products)
    const batch3 = writeBatch(db);
    for (const rcp of data.recipes) {
      batch3.set(doc(db, 'recipes', rcp.id), {
        organizationId: rcp.organizationId,
        storeId: rcp.storeId,
        productId: rcp.productId,
        version: rcp.version,
        items: rcp.items,
        totalCost: rcp.totalCost,
        isActive: rcp.isActive,
        ...ts,
      });
    }
    await batch3.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seed_sample_store');
  }
}

export async function seedJemberUmkmMenu(
  db: Firestore,
  organizationId: string,
  storeId: string
): Promise<number> {
  const data = buildJemberUmkmDataset(organizationId, storeId);
  const ts = { createdAt: serverTimestamp(), updatedAt: serverTimestamp() };

  try {
    const qCol = (colName: string) =>
      getDocs(
        query(
          collection(db, colName),
          where('organizationId', '==', organizationId),
          where('storeId', '==', storeId),
          limit(200)
        )
      );

    const [catSnap, ingSnap, invSnap, prdSnap, rcpSnap] = await Promise.all([
      qCol('categories'),
      qCol('ingredients'),
      qCol('inventory'),
      qCol('products'),
      qCol('recipes'),
    ]);

    const existingCats = new Set(catSnap.docs.map((d) => d.id));
    const existingIngs = new Set(ingSnap.docs.map((d) => d.id));
    const existingInvs = new Set(invSnap.docs.map((d) => d.id));
    const existingPrds = new Set(prdSnap.docs.map((d) => d.id));
    const existingRcps = new Set(rcpSnap.docs.map((d) => d.id));

    const batch1 = writeBatch(db);
    let batch1Count = 0;

    for (const cat of data.categories) {
      if (existingCats.has(cat.id)) continue;
      batch1.set(doc(db, 'categories', cat.id), {
        organizationId: cat.organizationId,
        storeId: cat.storeId,
        name: cat.name,
        sortOrder: cat.sortOrder,
        status: cat.status,
        ...ts,
      });
      batch1Count++;
    }
    for (const ing of data.ingredients) {
      if (existingIngs.has(ing.id)) continue;
      batch1.set(doc(db, 'ingredients', ing.id), {
        organizationId: ing.organizationId,
        storeId: ing.storeId,
        sku: ing.sku,
        name: ing.name,
        baseUnit: ing.baseUnit,
        purchaseUnit: ing.purchaseUnit,
        conversionFactor: ing.conversionFactor,
        currentCost: ing.currentCost,
        minStock: ing.minStock,
        supplierId: '',
        supplierName: '',
        status: ing.status,
        ...ts,
      });
      batch1Count++;
    }
    for (const inv of data.inventory) {
      if (existingInvs.has(inv.id)) continue;
      batch1.set(doc(db, 'inventory', inv.id), {
        organizationId: inv.organizationId,
        storeId: inv.storeId,
        ingredientId: inv.ingredientId,
        ingredientName: inv.ingredientName,
        baseUnit: inv.baseUnit,
        currentStock: inv.currentStock,
        minStock: inv.minStock,
        ...ts,
      });
      batch1Count++;
    }
    if (batch1Count > 0) {
      await batch1.commit();
    }

    const batch2 = writeBatch(db);
    let addedProducts = 0;
    for (const prd of data.products) {
      if (existingPrds.has(prd.id)) continue;
      batch2.set(doc(db, 'products', prd.id), {
        organizationId: prd.organizationId,
        storeId: prd.storeId,
        sku: prd.sku,
        barcode: prd.barcode || '',
        name: prd.name,
        description: prd.description || '',
        categoryId: prd.categoryId,
        categoryName: prd.categoryName,
        imageUrl: prd.imageUrl || '',
        price: prd.price,
        recipeCost: prd.recipeCost || 0,
        status: prd.status,
        variants: prd.variants,
        modifierGroups: prd.modifierGroups,
        ...ts,
      });
      addedProducts++;
    }
    if (addedProducts > 0) {
      await batch2.commit();
    }

    const batch3 = writeBatch(db);
    let batch3Count = 0;
    for (const rcp of data.recipes) {
      if (existingRcps.has(rcp.id)) continue;
      batch3.set(doc(db, 'recipes', rcp.id), {
        organizationId: rcp.organizationId,
        storeId: rcp.storeId,
        productId: rcp.productId,
        version: rcp.version,
        items: rcp.items,
        totalCost: rcp.totalCost,
        isActive: rcp.isActive,
        ...ts,
      });
      batch3Count++;
    }
    if (batch3Count > 0) {
      await batch3.commit();
    }

    return addedProducts;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seed_jember_umkm_menu');
    return 0;
  }
}
