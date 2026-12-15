import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  Camera,
  Layers,
  PackageCheck,
  Plus,
  RefreshCw,
  Save,
  Scale,
  Search,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useApp } from '../context/AppContext';
import {
  BaseUnit,
  Ingredient,
  ModifierGroup,
  Product,
  ProductVariant,
  PurchaseUnit,
  RecipeItem,
} from '../types';
import { computeRecipeCostPerServing, formatIDR, getDefaultConversion, makeId } from '../lib/format';
import {
  captureVideoFrameToDataUrl,
  compressImageFileToDataUrl,
  MAX_PRODUCT_IMAGE_CHARS,
} from '../lib/imageUpload';
import { buildJemberUmkmDataset, GENERATED_MENU_IMAGES, seedJemberUmkmMenu } from '../lib/sampleData';
import { ProductArtwork } from '../components/ProductArtwork';

type MasterTab = 'products' | 'categories' | 'ingredients' | 'recipes';

const IMAGE_PRESETS = [
  { label: 'Tanpa Foto (Ikon Otomatis)', url: '' },
  { label: 'Usus Krispi Original', url: GENERATED_MENU_IMAGES.ususKrispi },
  { label: 'Usus Pedas Daun Jeruk', url: GENERATED_MENU_IMAGES.ususPedas },
  { label: 'Cireng Isi Ayam Suwir', url: GENERATED_MENU_IMAGES.cirengIsi },
  { label: 'Mi Lidi Pedas Chili Oil', url: GENERATED_MENU_IMAGES.miLidi },
  { label: 'Basreng & Makaroni Pedas', url: GENERATED_MENU_IMAGES.basrengPedas },
  { label: 'Es Kopi Susu Gula Aren', url: GENERATED_MENU_IMAGES.esKopiSusu },
  { label: 'Iced Matcha Latte', url: GENERATED_MENU_IMAGES.matchaLatte },
  { label: 'Nasi Goreng Spesial', url: GENERATED_MENU_IMAGES.nasiGoreng },
  { label: 'Chicken Rice Bowl', url: GENERATED_MENU_IMAGES.chickenRicebowl },
  { label: 'Butter Croissant', url: GENERATED_MENU_IMAGES.croissant },
  { label: 'Chocolate Lava Cake', url: GENERATED_MENU_IMAGES.chocolateLava },
];

export const ProductsPage: React.FC = () => {
  const {
    userProfile,
    activeStore,
    categories,
    products,
    ingredients,
    recipes,
    suppliers,
    isDemoMode,
    setDemoProducts,
    setDemoCategories,
    setDemoIngredients,
    setDemoRecipes,
    setDemoInventory,
    refreshStoreData,
  } = useApp();

  const [tab, setTab] = useState<MasterTab>('products');
  const [saving, setSaving] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [productCatFilter, setProductCatFilter] = useState('ALL');

  // Category Form
  const [catName, setCatName] = useState('');

  // Product Form Modal
  const [showProductModal, setShowProductModal] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [pName, setPName] = useState('');
  const [pSku, setPSku] = useState('');
  const [pBarcode, setPBarcode] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pCategoryId, setPCategoryId] = useState('');
  const [pPrice, setPPrice] = useState('25000');
  const [pImageUrl, setPImageUrl] = useState('');
  const [pStatus, setPStatus] = useState<'ACTIVE' | 'OUT_OF_STOCK' | 'ARCHIVED'>('ACTIVE');
  const [pVariants, setPVariants] = useState<ProductVariant[]>([
    { id: 'var_reg', name: 'Regular', priceDelta: 0 },
  ]);
  const [pModGroups, setPModGroups] = useState<ModifierGroup[]>([]);
  const [photoProcessing, setPhotoProcessing] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [productError, setProductError] = useState('');

  // Camera Modal State
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<'environment' | 'user'>('environment');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState('');

  const fileUploadInputRef = useRef<HTMLInputElement | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);

  // Ingredient Form Modal
  const [showIngModal, setShowIngModal] = useState(false);
  const [editingIngId, setEditingIngId] = useState<string | null>(null);
  const [iName, setIName] = useState('');
  const [iSku, setISku] = useState('');
  const [iPurchaseUnit, setIPurchaseUnit] = useState<PurchaseUnit>('kg');
  const [iBaseUnit, setIBaseUnit] = useState<BaseUnit>('g');
  const [iConversion, setIConversion] = useState('1000');
  const [iCost, setICost] = useState('100000');
  const [iMinStock, setIMinStock] = useState('1000');
  const [iSupplierId, setISupplierId] = useState('');

  // Recipe BOM Editor
  const [recipeProductId, setRecipeProductId] = useState<string>('');
  const [recipeItems, setRecipeItems] = useState<RecipeItem[]>([]);

  const canEdit = Boolean(userProfile?.role);
  const hasJemberSnacks = products.some((p) => p.sku.startsWith('USS-'));

  const filteredProductsList = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (productCatFilter !== 'ALL' && p.categoryId !== productCatFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q)
      );
    });
  }, [products, productSearch, productCatFilter]);

  const handleImportJemberSnacks = async () => {
    if (!userProfile || !activeStore) return;
    if (isDemoMode) {
      const pack = buildJemberUmkmDataset(userProfile.organizationId, activeStore.id);
      setDemoCategories((prev) => [
        ...prev,
        ...pack.categories.filter((c) => !prev.some((x) => x.id === c.id)),
      ]);
      setDemoIngredients((prev) => [
        ...prev,
        ...pack.ingredients.filter((i) => !prev.some((x) => x.id === i.id)),
      ]);
      setDemoInventory((prev) => [
        ...prev,
        ...pack.inventory.filter((i) => !prev.some((x) => x.id === i.id)),
      ]);
      setDemoProducts((prev) => [
        ...prev,
        ...pack.products.filter((p) => !prev.some((x) => x.id === p.id)),
      ]);
      setDemoRecipes((prev) => [
        ...prev,
        ...pack.recipes.filter((r) => !prev.some((x) => x.id === r.id)),
      ]);
      return;
    }

    setSaving(true);
    try {
      await seedJemberUmkmMenu(db, userProfile.organizationId, activeStore.id);
      await refreshStoreData();
    } finally {
      setSaving(false);
    }
  };

  const stopCameraStream = () => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
  };

  useEffect(() => {
    return () => {
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach((track) => track.stop());
        cameraStreamRef.current = null;
      }
    };
  }, []);

  const startCameraStream = async (facing: 'environment' | 'user') => {
    stopCameraStream();
    setCameraError('');
    setCameraReady(false);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Browser atau tampilan ini tidak mendukung kamera langsung. Gunakan tombol Buka Kamera Perangkat di bawah.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facing },
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      });
      cameraStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      setCameraReady(true);
    } catch {
      setCameraError(
        'Izin kamera ditolak atau perangkat tidak memiliki kamera aktif. Anda tetap bisa memakai tombol Buka Kamera Perangkat.'
      );
    }
  };

  const handleOpenCamera = () => {
    setPhotoError('');
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      nativeCameraInputRef.current?.click();
      return;
    }
    setShowCameraModal(true);
    void startCameraStream(cameraFacing);
  };

  const handleCloseCamera = () => {
    stopCameraStream();
    setShowCameraModal(false);
    setCameraError('');
  };

  const handleToggleCameraFacing = () => {
    const next = cameraFacing === 'environment' ? 'user' : 'environment';
    setCameraFacing(next);
    void startCameraStream(next);
  };

  const handleCaptureCameraFrame = () => {
    if (!videoRef.current) return;
    setPhotoError('');
    try {
      const dataUrl = captureVideoFrameToDataUrl(videoRef.current);
      setPImageUrl(dataUrl);
      handleCloseCamera();
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Gagal mengambil foto dari kamera.');
    }
  };

  const handleFilePhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setPhotoError('');
    setProductError('');
    setPhotoProcessing(true);
    try {
      const compressed = await compressImageFileToDataUrl(file);
      setPImageUrl(compressed);
      if (showCameraModal) {
        handleCloseCamera();
      }
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Gagal memproses foto yang dipilih.');
    } finally {
      setPhotoProcessing(false);
    }
  };

  const openNewProductModal = () => {
    setEditingProductId(null);
    setPName('');
    setPSku(`SKU-${Math.floor(100 + Math.random() * 900)}`);
    setPBarcode('');
    setPDesc('');
    setPCategoryId(categories[0]?.id || '');
    setPPrice('25000');
    setPImageUrl('');
    setPStatus('ACTIVE');
    setPVariants([{ id: 'var_reg', name: 'Regular', priceDelta: 0 }]);
    setPModGroups([]);
    setPhotoError('');
    setProductError('');
    setShowProductModal(true);
  };

  const openEditProductModal = (p: Product) => {
    setEditingProductId(p.id);
    setPName(p.name);
    setPSku(p.sku);
    setPBarcode(p.barcode || '');
    setPDesc(p.description || '');
    setPCategoryId(p.categoryId);
    setPPrice(String(p.price));
    setPImageUrl(p.imageUrl || '');
    setPStatus(p.status);
    setPVariants(p.variants?.length ? p.variants : [{ id: 'var_reg', name: 'Regular', priceDelta: 0 }]);
    setPModGroups(p.modifierGroups || []);
    setPhotoError('');
    setProductError('');
    setShowProductModal(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim() || !userProfile || !activeStore) return;
    const newId = makeId('cat');
    const sortOrder = categories.length + 1;
    if (isDemoMode) {
      setDemoCategories((prev) => [
        ...prev,
        {
          id: newId,
          organizationId: userProfile.organizationId,
          storeId: activeStore.id,
          name: catName.trim(),
          sortOrder,
          status: 'ACTIVE',
        },
      ]);
      setCatName('');
      return;
    }

    setSaving(true);
    try {
      await setDoc(doc(db, 'categories', newId), {
        organizationId: userProfile.organizationId,
        storeId: activeStore.id,
        name: catName.trim().slice(0, 80),
        sortOrder,
        status: 'ACTIVE',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setCatName('');
      await refreshStoreData();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `categories/${newId}`);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile || !activeStore || !pCategoryId) return;
    setProductError('');

    const cleanImageUrl = pImageUrl.trim();
    if (cleanImageUrl.length > MAX_PRODUCT_IMAGE_CHARS) {
      setProductError('Ukuran foto terlalu besar. Silakan upload atau ambil ulang foto produk.');
      return;
    }

    const cat = categories.find((c) => c.id === pCategoryId);
    const priceInt = Math.max(0, Math.round(Number(pPrice || 0)));

    const payload = {
      organizationId: userProfile.organizationId,
      storeId: activeStore.id,
      sku: pSku.trim().slice(0, 50),
      barcode: pBarcode.trim().slice(0, 64),
      name: pName.trim().slice(0, 120),
      description: pDesc.trim().slice(0, 500),
      categoryId: pCategoryId,
      categoryName: cat?.name || 'Menu',
      imageUrl: cleanImageUrl,
      price: priceInt,
      status: pStatus,
      variants: pVariants.filter((v) => v.name.trim()),
      modifierGroups: pModGroups,
    };

    if (isDemoMode) {
      if (editingProductId) {
        setDemoProducts((prev) =>
          prev.map((x) => (x.id === editingProductId ? { ...x, ...payload } : x))
        );
      } else {
        setDemoProducts((prev) => [
          ...prev,
          { id: makeId('prd'), ...payload, recipeCost: 0 },
        ]);
      }
      handleCloseCamera();
      setShowProductModal(false);
      return;
    }

    setSaving(true);
    try {
      if (editingProductId) {
        await updateDoc(doc(db, 'products', editingProductId), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        const newId = makeId('prd');
        await setDoc(doc(db, 'products', newId), {
          ...payload,
          recipeCost: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      handleCloseCamera();
      setShowProductModal(false);
      await refreshStoreData();
    } catch (err) {
      setProductError(err instanceof Error ? err.message : 'Gagal menyimpan produk ke database.');
      handleFirestoreError(err, OperationType.WRITE, 'products');
    } finally {
      setSaving(false);
    }
  };

  const openNewIngredientModal = () => {
    setEditingIngId(null);
    setIName('');
    setISku(`ING-${Math.floor(100 + Math.random() * 900)}`);
    setIPurchaseUnit('kg');
    setIBaseUnit('g');
    setIConversion('1000');
    setICost('100000');
    setIMinStock('1000');
    setISupplierId(suppliers[0]?.id || '');
    setShowIngModal(true);
  };

  const openEditIngredientModal = (ing: Ingredient) => {
    setEditingIngId(ing.id);
    setIName(ing.name);
    setISku(ing.sku);
    setIPurchaseUnit(ing.purchaseUnit);
    setIBaseUnit(ing.baseUnit);
    setIConversion(String(ing.conversionFactor));
    setICost(String(ing.currentCost));
    setIMinStock(String(ing.minStock));
    setISupplierId(ing.supplierId || '');
    setShowIngModal(true);
  };

  const handleSaveIngredient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile || !activeStore) return;
    const conv = Math.max(0.01, Number(iConversion || 1));
    const costInt = Math.max(0, Math.round(Number(iCost || 0)));
    const minStockNum = Math.max(0, Number(iMinStock || 0));
    const sup = suppliers.find((s) => s.id === iSupplierId);

    const payload = {
      organizationId: userProfile.organizationId,
      storeId: activeStore.id,
      sku: iSku.trim().slice(0, 50),
      name: iName.trim().slice(0, 120),
      baseUnit: iBaseUnit,
      purchaseUnit: iPurchaseUnit,
      conversionFactor: conv,
      currentCost: costInt,
      minStock: minStockNum,
      supplierId: sup?.id || '',
      supplierName: sup?.name || '',
      status: 'ACTIVE' as const,
    };

    if (isDemoMode) {
      if (editingIngId) {
        setDemoIngredients((prev) =>
          prev.map((x) => (x.id === editingIngId ? { ...x, ...payload } : x))
        );
      } else {
        const newId = makeId('ing');
        setDemoIngredients((prev) => [...prev, { id: newId, ...payload }]);
        setDemoInventory((prev) => [
          ...prev,
          {
            id: makeId('inv'),
            organizationId: userProfile.organizationId,
            storeId: activeStore.id,
            ingredientId: newId,
            ingredientName: payload.name,
            baseUnit: payload.baseUnit,
            currentStock: 0,
            minStock: payload.minStock,
          },
        ]);
      }
      setShowIngModal(false);
      return;
    }

    setSaving(true);
    try {
      if (editingIngId) {
        await updateDoc(doc(db, 'ingredients', editingIngId), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        const ingId = makeId('ing');
        const invId = makeId('inv');
        const batch = writeBatch(db);
        batch.set(doc(db, 'ingredients', ingId), {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'inventory', invId), {
          organizationId: userProfile.organizationId,
          storeId: activeStore.id,
          ingredientId: ingId,
          ingredientName: payload.name,
          baseUnit: payload.baseUnit,
          currentStock: 0,
          minStock: payload.minStock,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      }
      setShowIngModal(false);
      await refreshStoreData();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'ingredients');
    } finally {
      setSaving(false);
    }
  };

  // Recipe BOM helpers
  const activeRecipeForSelected = useMemo(
    () => recipes.find((r) => r.productId === recipeProductId && r.isActive) || null,
    [recipes, recipeProductId]
  );

  const selectProductForRecipe = (pid: string) => {
    setRecipeProductId(pid);
    const existing = recipes.find((r) => r.productId === pid && r.isActive);
    setRecipeItems(existing ? [...existing.items] : []);
  };

  const addRecipeIngredientRow = () => {
    const first = ingredients[0];
    if (!first) return;
    const costPerBase = first.currentCost / (first.conversionFactor || 1);
    const defaultQty = 10;
    setRecipeItems((prev) => [
      ...prev,
      {
        ingredientId: first.id,
        ingredientName: first.name,
        quantity: defaultQty,
        unit: first.baseUnit,
        costSnapshot: Math.round(costPerBase * defaultQty),
      },
    ]);
  };

  const calculatedRecipeTotal = useMemo(() => {
    return computeRecipeCostPerServing(
      recipeItems.map((ri) => {
        const ing = ingredients.find((i) => i.id === ri.ingredientId);
        const costPerBase = ing ? ing.currentCost / (ing.conversionFactor || 1) : 0;
        return { quantity: ri.quantity, costPerBaseUnit: costPerBase };
      })
    );
  }, [ingredients, recipeItems]);

  const handleSaveRecipeVersion = async () => {
    if (!userProfile || !activeStore || !recipeProductId) return;
    const productRecipes = recipes.filter((r) => r.productId === recipeProductId);
    const nextVersion =
      productRecipes.reduce((max, r) => Math.max(max, r.version), 0) + 1;
    const newRecipeId = makeId('rcp');

    const snapshotItems: RecipeItem[] = recipeItems.map((ri) => {
      const ing = ingredients.find((i) => i.id === ri.ingredientId);
      const costPerBase = ing ? ing.currentCost / (ing.conversionFactor || 1) : 0;
      return {
        ingredientId: ri.ingredientId,
        ingredientName: ing?.name || ri.ingredientName,
        quantity: ri.quantity,
        unit: ing?.baseUnit || ri.unit,
        costSnapshot: Math.round(costPerBase * ri.quantity),
      };
    });

    if (isDemoMode) {
      setDemoRecipes((prev) => [
        ...prev.map((r) =>
          r.productId === recipeProductId ? { ...r, isActive: false } : r
        ),
        {
          id: newRecipeId,
          organizationId: userProfile.organizationId,
          storeId: activeStore.id,
          productId: recipeProductId,
          version: nextVersion,
          items: snapshotItems,
          totalCost: calculatedRecipeTotal,
          isActive: true,
        },
      ]);
      setDemoProducts((prev) =>
        prev.map((p) =>
          p.id === recipeProductId ? { ...p, recipeCost: calculatedRecipeTotal } : p
        )
      );
      return;
    }

    setSaving(true);
    try {
      const batch = writeBatch(db);
      for (const oldR of productRecipes.filter((r) => r.isActive)) {
        batch.update(doc(db, 'recipes', oldR.id), {
          isActive: false,
          updatedAt: serverTimestamp(),
        });
      }
      batch.set(doc(db, 'recipes', newRecipeId), {
        organizationId: userProfile.organizationId,
        storeId: activeStore.id,
        productId: recipeProductId,
        version: nextVersion,
        items: snapshotItems,
        totalCost: calculatedRecipeTotal,
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'products', recipeProductId), {
        recipeCost: calculatedRecipeTotal,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      await refreshStoreData();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'recipes');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white border border-neutral-200/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div>
          <h2 className="text-base font-bold text-[#18181B]">
            Katalog Produk, Bahan Baku &amp; Resep BOM
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Kelola menu jual, foto produk, varian, bahan baku, dan perhitungan HPP resep.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-neutral-100 rounded-xl overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'products', label: 'Produk', icon: UtensilsCrossed },
              { id: 'categories', label: 'Kategori', icon: Tag },
              { id: 'ingredients', label: 'Bahan Baku', icon: Scale },
              { id: 'recipes', label: 'Resep BOM', icon: Layers },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition ${
                  tab === t.id ? 'bg-white text-[#EE4D2D] shadow-sm' : 'text-neutral-600 hover:text-[#18181B]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: PRODUCTS */}
      {tab === 'products' && (
        <div className="space-y-3.5">
          <div className="rounded-2xl bg-white border border-neutral-200/80 p-3.5 space-y-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Cari nama produk, SKU, atau kategori..."
                  className="w-full min-h-[42px] rounded-xl bg-neutral-100/80 pl-10 pr-8 text-xs sm:text-sm focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#EE4D2D]/25 transition"
                />
                {productSearch && (
                  <button
                    type="button"
                    onClick={() => setProductSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-neutral-700"
                    aria-label="Hapus pencarian"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {canEdit && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {!hasJemberSnacks && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleImportJemberSnacks()}
                      className="min-h-[42px] px-4 rounded-xl bg-orange-50 border border-orange-200 text-[#EE4D2D] text-xs font-semibold hover:bg-orange-100 inline-flex items-center gap-1.5 disabled:opacity-50 transition"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>{saving ? 'Menambahkan...' : 'Menu Usus & Gen Z'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={openNewProductModal}
                    disabled={categories.length === 0}
                    className="min-h-[42px] px-4 rounded-xl bg-[#EE4D2D] text-white text-xs font-bold hover:bg-[#d94124] shadow-sm shadow-[#EE4D2D]/20 inline-flex items-center gap-1.5 disabled:opacity-50 transition active:scale-[0.98]"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tambah Produk</span>
                  </button>
                </div>
              )}
            </div>

            {categories.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => setProductCatFilter('ALL')}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                    productCatFilter === 'ALL'
                      ? 'bg-[#EE4D2D] text-white'
                      : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                  }`}
                >
                  Semua ({products.length})
                </button>
                {categories.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setProductCatFilter(c.id)}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                      productCatFilter === c.id
                        ? 'bg-[#EE4D2D] text-white'
                        : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                    }`}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          {filteredProductsList.length === 0 ? (
            <div className="rounded-2xl bg-white border border-neutral-200/80 p-10 text-center space-y-2.5">
              <p className="text-sm font-semibold text-[#18181B]">
                {products.length === 0 ? 'Belum ada produk terdaftar' : 'Produk tidak ditemukan'}
              </p>
              <p className="text-xs text-neutral-500">
                {products.length === 0
                  ? 'Buat kategori terlebih dahulu lalu tambahkan menu F&B Anda.'
                  : 'Coba kata kunci atau filter kategori lain.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredProductsList.map((p) => {
                const margin = p.price - (p.recipeCost || 0);
                return (
                  <div
                    key={p.id}
                    className="rounded-2xl bg-white border border-neutral-200/80 p-3.5 flex gap-3.5 items-start hover:border-[#EE4D2D]/40 transition shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
                  >
                    <div className="w-22 h-22 rounded-xl overflow-hidden bg-neutral-100 shrink-0 border border-neutral-100">
                      <ProductArtwork
                        src={p.imageUrl}
                        alt={p.name}
                        categoryName={p.categoryName}
                        className="w-full h-full"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[11px] text-neutral-500 truncate">
                        {p.categoryName} · {p.sku}
                        {p.status !== 'ACTIVE' && (
                          <span className="text-[#DC2626] font-semibold">
                            {' '}· {p.status === 'OUT_OF_STOCK' ? 'Habis' : 'Arsip'}
                          </span>
                        )}
                      </p>
                      <h3 className="text-sm font-bold text-[#18181B] truncate mt-0.5">{p.name}</h3>
                      <p className="text-sm font-extrabold text-[#EE4D2D] tabular-nums mt-0.5">
                        {formatIDR(p.price)}
                      </p>
                      <p className="text-[11px] text-neutral-500 tabular-nums mt-0.5">
                        HPP: {formatIDR(p.recipeCost || 0)} · Laba: {formatIDR(margin)}
                      </p>
                      <div className="mt-2.5 flex items-center gap-2">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEditProductModal(p)}
                            className="min-h-[34px] px-3 rounded-lg bg-orange-50 text-xs font-semibold text-[#EE4D2D] hover:bg-orange-100 transition"
                          >
                            Edit Menu
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setTab('recipes');
                            selectProductForRecipe(p.id);
                          }}
                          className="min-h-[34px] px-3 rounded-lg border border-neutral-200 text-xs font-medium text-neutral-700 hover:bg-neutral-50 transition"
                        >
                          Atur Resep
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CATEGORIES */}
      {tab === 'categories' && (
        <div className="rounded-2xl bg-white border border-neutral-200 p-5 space-y-4">
          {canEdit && (
            <form onSubmit={(e) => void handleSaveCategory(e)} className="flex gap-2">
              <input
                type="text"
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="Nama kategori baru (misal: Coffee, Dessert, Bundling)"
                className="flex-1 min-h-[44px] rounded-xl border border-neutral-200 px-3.5 text-sm focus:outline-none focus:border-[#EE4D2D]"
              />
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-4 rounded-xl bg-[#EE4D2D] text-white text-xs font-semibold hover:bg-[#d94124] whitespace-nowrap"
              >
                + Tambah Kategori
              </button>
            </form>
          )}
          <div className="divide-y divide-neutral-100">
            {categories.map((cat) => (
              <div key={cat.id} className="py-3 flex items-center justify-between text-sm">
                <span className="font-medium text-[#222222]">
                  {cat.sortOrder}. {cat.name}
                </span>
                <span className="text-xs text-[#16A34A] font-medium">{cat.status}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: INGREDIENTS */}
      {tab === 'ingredients' && (
        <div className="space-y-3">
          {canEdit && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={openNewIngredientModal}
                className="min-h-[42px] px-4 rounded-xl bg-[#EE4D2D] text-white text-xs font-semibold hover:bg-[#d94124] inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Bahan Baku</span>
              </button>
            </div>
          )}

          <div className="rounded-2xl bg-white border border-neutral-200 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Bahan &amp; SKU</th>
                  <th className="px-4 py-3 font-semibold">Konversi Satuan</th>
                  <th className="px-4 py-3 font-semibold text-right">Harga Beli</th>
                  <th className="px-4 py-3 font-semibold text-right">Biaya / Unit Dasar</th>
                  <th className="px-4 py-3 font-semibold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {ingredients.map((ing) => {
                  const perBase = Math.round(ing.currentCost / (ing.conversionFactor || 1));
                  return (
                    <tr key={ing.id} className="hover:bg-neutral-50/60">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#222222]">{ing.name}</p>
                        <p className="text-[11px] text-neutral-500">
                          {ing.sku} · {ing.supplierName || 'Tanpa Supplier'}
                        </p>
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        1 {ing.purchaseUnit} = {ing.conversionFactor} {ing.baseUnit}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">
                        {formatIDR(ing.currentCost)} / {ing.purchaseUnit}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-[#EE4D2D] font-semibold">
                        {formatIDR(perBase)} / {ing.baseUnit}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEditIngredientModal(ing)}
                            className="text-xs font-semibold text-[#EE4D2D] hover:underline"
                          >
                            Edit
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: RECIPES (BOM) */}
      {tab === 'recipes' && (
        <div className="rounded-2xl bg-white border border-neutral-200 p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">
                Pilih Produk untuk Atur Resep (BOM)
              </label>
              <select
                value={recipeProductId}
                onChange={(e) => selectProductForRecipe(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-neutral-200 px-3 text-sm bg-white"
              >
                <option value="">-- Pilih Menu --</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatIDR(p.price)})
                  </option>
                ))}
              </select>
            </div>
            {recipeProductId && (
              <div className="rounded-xl bg-orange-50 border border-orange-200 px-4 py-2.5 flex items-center justify-between text-xs">
                <div>
                  <p className="text-neutral-600">
                    Versi Aktif: <strong>v{activeRecipeForSelected?.version || 0}</strong>
                  </p>
                  <p className="text-neutral-500">Perubahan resep membuat versi baru (riwayat aman)</p>
                </div>
                <div className="text-right">
                  <p className="text-neutral-500">Total HPP Resep</p>
                  <p className="text-base font-bold text-[#EE4D2D] tabular-nums">
                    {formatIDR(calculatedRecipeTotal)}
                  </p>
                </div>
              </div>
            )}
          </div>

          {recipeProductId && (
            <div className="space-y-3 pt-2 border-t border-neutral-100">
              {recipeItems.map((ri, idx) => {
                const ing = ingredients.find((i) => i.id === ri.ingredientId);
                const costPerBase = ing ? ing.currentCost / (ing.conversionFactor || 1) : 0;
                const rowCost = Math.round(costPerBase * ri.quantity);
                return (
                  <div
                    key={idx}
                    className="grid grid-cols-12 gap-2 items-center bg-neutral-50 p-2.5 rounded-xl"
                  >
                    <div className="col-span-12 sm:col-span-6">
                      <select
                        value={ri.ingredientId}
                        onChange={(e) => {
                          const found = ingredients.find((i) => i.id === e.target.value);
                          if (!found) return;
                          const next = [...recipeItems];
                          next[idx] = {
                            ...next[idx],
                            ingredientId: found.id,
                            ingredientName: found.name,
                            unit: found.baseUnit,
                          };
                          setRecipeItems(next);
                        }}
                        className="w-full min-h-[40px] rounded-xl border border-neutral-200 bg-white px-2.5 text-xs"
                      >
                        {ingredients.map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.name} ({i.baseUnit})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-span-5 sm:col-span-3 flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0.1}
                        step="0.1"
                        value={ri.quantity}
                        onChange={(e) => {
                          const next = [...recipeItems];
                          next[idx] = {
                            ...next[idx],
                            quantity: Math.max(0, Number(e.target.value || 0)),
                          };
                          setRecipeItems(next);
                        }}
                        className="w-full min-h-[40px] rounded-xl border border-neutral-200 bg-white px-2.5 text-xs tabular-nums"
                      />
                      <span className="text-xs text-neutral-600 shrink-0">{ri.unit}</span>
                    </div>
                    <div className="col-span-5 sm:col-span-2 text-right text-xs font-bold tabular-nums">
                      {formatIDR(rowCost)}
                    </div>
                    <div className="col-span-2 sm:col-span-1 text-right">
                      <button
                        type="button"
                        onClick={() => setRecipeItems((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-2 text-neutral-400 hover:text-[#DC2626]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={addRecipeIngredientRow}
                  disabled={ingredients.length === 0}
                  className="min-h-[40px] px-3.5 rounded-xl border border-neutral-200 text-xs font-semibold hover:bg-neutral-50"
                >
                  + Tambah Komponen Bahan
                </button>
                {canEdit && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveRecipeVersion()}
                    className="min-h-[44px] px-5 rounded-xl bg-[#EE4D2D] text-white text-xs font-bold hover:bg-[#d94124] inline-flex items-center gap-1.5"
                  >
                    <Save className="w-4 h-4" />
                    <span>Simpan Versi Resep Baru</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* PRODUCT MODAL */}
      {showProductModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4">
          <form
            onSubmit={(e) => void handleSaveProduct(e)}
            className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl bg-white p-5 max-h-[90vh] overflow-y-auto space-y-3.5 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#222222]">
                {editingProductId ? 'Edit Produk Menu' : 'Tambah Produk Baru'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  handleCloseCamera();
                  setShowProductModal(false);
                }}
                className="p-2 text-neutral-400 hover:text-neutral-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {productError && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                {productError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-medium text-neutral-700 mb-1">Nama Produk</label>
                <input
                  type="text"
                  required
                  value={pName}
                  onChange={(e) => setPName(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-neutral-200 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">SKU</label>
                <input
                  type="text"
                  required
                  value={pSku}
                  onChange={(e) => setPSku(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-neutral-200 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">Barcode</label>
                <input
                  type="text"
                  value={pBarcode}
                  onChange={(e) => setPBarcode(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-neutral-200 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">Kategori</label>
                <select
                  required
                  value={pCategoryId}
                  onChange={(e) => setPCategoryId(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-neutral-200 px-3 text-sm bg-white"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">Harga Jual (Rp)</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={pPrice}
                  onChange={(e) => setPPrice(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-neutral-200 px-3 text-sm font-bold tabular-nums"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-neutral-700 mb-1">Status</label>
                <select
                  value={pStatus}
                  onChange={(e) => setPStatus(e.target.value as 'ACTIVE' | 'OUT_OF_STOCK' | 'ARCHIVED')}
                  className="w-full min-h-[42px] rounded-xl border border-neutral-200 px-3 text-sm bg-white"
                >
                  <option value="ACTIVE">Aktif (Dijual)</option>
                  <option value="OUT_OF_STOCK">Habis</option>
                  <option value="ARCHIVED">Arsip</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">Foto Menu</label>
                <div className="rounded-2xl border border-neutral-200 bg-neutral-50/70 p-3 space-y-2.5">
                  <div className="flex items-center gap-3">
                    <div className="w-20 h-20 rounded-xl overflow-hidden border border-neutral-200 bg-white shrink-0">
                      <ProductArtwork
                        src={pImageUrl}
                        alt={pName || 'Preview Foto Menu'}
                        categoryName={categories.find((c) => c.id === pCategoryId)?.name || ''}
                        className="w-full h-full"
                      />
                    </div>
                    <div className="flex-1 min-w-0 space-y-2">
                      <select
                        value={IMAGE_PRESETS.some((img) => img.url === pImageUrl) ? pImageUrl : '__custom__'}
                        onChange={(e) => {
                          if (e.target.value !== '__custom__') {
                            setPhotoError('');
                            setPImageUrl(e.target.value);
                          }
                        }}
                        className="w-full min-h-[38px] rounded-xl border border-neutral-200 px-3 text-xs bg-white"
                      >
                        {!IMAGE_PRESETS.some((img) => img.url === pImageUrl) && (
                          <option value="__custom__">Foto Kustom (Upload / Kamera)</option>
                        )}
                        {IMAGE_PRESETS.map((img) => (
                          <option key={img.label} value={img.url}>
                            {img.label}
                          </option>
                        ))}
                      </select>
                      <p className="text-[11px] text-neutral-500 leading-snug">
                        {photoProcessing
                          ? 'Mengompres foto agar ringan...'
                          : pImageUrl.startsWith('data:image/')
                            ? `Foto kustom siap disimpan (~${Math.max(1, Math.round((pImageUrl.length * 0.75) / 1024))} KB)`
                            : pImageUrl
                              ? 'Menggunakan foto contoh bawaan.'
                              : 'Pilih foto contoh, upload galeri, atau foto langsung pakai kamera.'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={photoProcessing}
                      onClick={() => fileUploadInputRef.current?.click()}
                      className="flex-1 min-w-[130px] min-h-[40px] px-3 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-[#222222] hover:bg-neutral-100 inline-flex items-center justify-center gap-1.5"
                    >
                      <Upload className="w-3.5 h-3.5 text-[#EE4D2D]" />
                      <span>Upload Foto</span>
                    </button>
                    <button
                      type="button"
                      disabled={photoProcessing}
                      onClick={handleOpenCamera}
                      className="flex-1 min-w-[130px] min-h-[40px] px-3 rounded-xl bg-orange-50 border border-orange-200 text-xs font-semibold text-[#EE4D2D] hover:bg-orange-100 inline-flex items-center justify-center gap-1.5"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Ambil Foto (Kamera)</span>
                    </button>
                    {pImageUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setPhotoError('');
                          setPImageUrl('');
                        }}
                        className="min-h-[40px] px-3 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-600 hover:text-red-600 hover:border-red-200 inline-flex items-center justify-center gap-1"
                        title="Hapus Foto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Hapus</span>
                      </button>
                    )}
                  </div>

                  {photoError && (
                    <p className="text-[11px] font-medium text-red-600">{photoError}</p>
                  )}

                  <input
                    ref={fileUploadInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleFilePhotoSelected(e)}
                    className="hidden"
                  />
                  <input
                    ref={nativeCameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) => void handleFilePhotoSelected(e)}
                    className="hidden"
                  />
                </div>
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-neutral-700 mb-1">Deskripsi</label>
                <textarea
                  rows={2}
                  value={pDesc}
                  onChange={(e) => setPDesc(e.target.value)}
                  className="w-full rounded-xl border border-neutral-200 p-3 text-xs"
                />
              </div>
            </div>

            {/* Variants Editor */}
            <div className="pt-2 border-t border-neutral-100 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#222222]">Varian Menu</span>
                <button
                  type="button"
                  onClick={() =>
                    setPVariants((prev) => [
                      ...prev,
                      { id: makeId('var'), name: 'Large', priceDelta: 5000 },
                    ])
                  }
                  className="text-xs font-semibold text-[#EE4D2D]"
                >
                  + Varian
                </button>
              </div>
              {pVariants.map((v, idx) => (
                <div key={v.id} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={v.name}
                    onChange={(e) => {
                      const next = [...pVariants];
                      next[idx] = { ...next[idx], name: e.target.value };
                      setPVariants(next);
                    }}
                    placeholder="Nama varian (e.g. Hot / Ice / Large)"
                    className="flex-1 min-h-[38px] rounded-xl border border-neutral-200 px-2.5 text-xs"
                  />
                  <input
                    type="number"
                    value={v.priceDelta}
                    onChange={(e) => {
                      const next = [...pVariants];
                      next[idx] = {
                        ...next[idx],
                        priceDelta: Math.round(Number(e.target.value || 0)),
                      };
                      setPVariants(next);
                    }}
                    placeholder="+Harga"
                    className="w-24 min-h-[38px] rounded-xl border border-neutral-200 px-2.5 text-xs tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => setPVariants((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1.5 text-neutral-400 hover:text-[#DC2626]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <button
              type="submit"
              disabled={saving || photoProcessing}
              className="w-full min-h-[46px] rounded-xl bg-[#EE4D2D] text-white text-sm font-bold hover:bg-[#d94124] disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : 'Simpan Produk'}
            </button>
          </form>
        </div>
      )}

      {/* LIVE CAMERA CAPTURE MODAL */}
      {showCameraModal && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-white p-4 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Camera className="w-4 h-4 text-[#EE4D2D]" />
                <h4 className="text-sm font-bold text-[#222222]">Ambil Foto Produk</h4>
              </div>
              <button
                type="button"
                onClick={handleCloseCamera}
                className="p-2 text-neutral-400 hover:text-neutral-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-neutral-900 flex items-center justify-center">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${cameraError ? 'hidden' : 'block'}`}
              />
              {!cameraReady && !cameraError && (
                <p className="absolute text-xs text-white/80">Menyalakan kamera perangkat...</p>
              )}
              {cameraError && (
                <div className="p-5 text-center space-y-3">
                  <p className="text-xs text-white/90 leading-relaxed">{cameraError}</p>
                  <button
                    type="button"
                    onClick={() => nativeCameraInputRef.current?.click()}
                    className="min-h-[42px] px-4 rounded-xl bg-[#EE4D2D] text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Buka Kamera Perangkat</span>
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleCameraFacing}
                className="min-h-[44px] px-3.5 rounded-xl border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Putar Kamera</span>
              </button>
              <button
                type="button"
                onClick={() => nativeCameraInputRef.current?.click()}
                className="min-h-[44px] px-3.5 rounded-xl border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
              >
                Kamera Sistem
              </button>
              <button
                type="button"
                disabled={!cameraReady || Boolean(cameraError)}
                onClick={handleCaptureCameraFrame}
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#EE4D2D] text-white text-xs font-bold hover:bg-[#d94124] disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
              >
                <Camera className="w-4 h-4" />
                <span>Jepret Foto</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* INGREDIENT MODAL */}
      {showIngModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4">
          <form
            onSubmit={(e) => void handleSaveIngredient(e)}
            className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-white p-5 max-h-[90vh] overflow-y-auto space-y-3 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#222222]">
                {editingIngId ? 'Edit Bahan Baku' : 'Tambah Bahan Baku'}
              </h3>
              <button
                type="button"
                onClick={() => setShowIngModal(false)}
                className="p-2 text-neutral-400 hover:text-neutral-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">Nama Bahan</label>
              <input
                type="text"
                required
                value={iName}
                onChange={(e) => setIName(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-neutral-200 px-3 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">SKU Bahan</label>
                <input
                  type="text"
                  required
                  value={iSku}
                  onChange={(e) => setISku(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-neutral-200 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">Supplier</label>
                <select
                  value={iSupplierId}
                  onChange={(e) => setISupplierId(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-neutral-200 px-3 text-xs bg-white"
                >
                  <option value="">-- Opsional --</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">Satuan Beli</label>
                <select
                  value={iPurchaseUnit}
                  onChange={(e) => {
                    const pu = e.target.value as PurchaseUnit;
                    setIPurchaseUnit(pu);
                    const nextBase: BaseUnit =
                      pu === 'kg' || pu === 'g' ? 'g' : pu === 'L' || pu === 'ml' ? 'ml' : 'pcs';
                    setIBaseUnit(nextBase);
                    setIConversion(String(getDefaultConversion(pu, nextBase)));
                  }}
                  className="w-full min-h-[42px] rounded-xl border border-neutral-200 px-3 text-sm bg-white"
                >
                  <option value="kg">Kilogram (kg)</option>
                  <option value="g">Gram (g)</option>
                  <option value="L">Liter (L)</option>
                  <option value="ml">Mililiter (ml)</option>
                  <option value="box">Box / Karton</option>
                  <option value="pcs">Pcs</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">Satuan Dasar Resep</label>
                <select
                  value={iBaseUnit}
                  onChange={(e) => setIBaseUnit(e.target.value as BaseUnit)}
                  className="w-full min-h-[42px] rounded-xl border border-neutral-200 px-3 text-sm bg-white"
                >
                  <option value="g">Gram (g)</option>
                  <option value="ml">Mililiter (ml)</option>
                  <option value="pcs">Pcs</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Konversi (1 {iPurchaseUnit} = ? {iBaseUnit})
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={iConversion}
                  onChange={(e) => setIConversion(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-neutral-200 px-3 text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Harga Beli / {iPurchaseUnit} (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={iCost}
                  onChange={(e) => setICost(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-neutral-200 px-3 text-sm font-bold tabular-nums"
                />
              </div>

              <div className="col-span-2">
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Stok Minimum Peringatan ({iBaseUnit})
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={iMinStock}
                  onChange={(e) => setIMinStock(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-neutral-200 px-3 text-sm tabular-nums"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[46px] rounded-xl bg-[#EE4D2D] text-white text-sm font-bold hover:bg-[#d94124]"
            >
              {saving ? 'Menyimpan...' : 'Simpan Bahan Baku'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
