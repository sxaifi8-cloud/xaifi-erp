"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import {
  Search,
  Plus,
  Minus,
  Trash2,
  ShoppingCart,
  RotateCcw,
  CheckCircle2,
  Printer,
  User,
  Phone,
  ShieldCheck,
  History,
  Pencil,
  X,
  TrendingUp,
  Barcode,
  Layers,
} from "lucide-react";

type PrintPaperFormat = "universal" | "58mm" | "half" | "a4";

interface Product {
  id: string;
  sku: string | null;
  barcode: string | null;
  name: string;
  category: string;
  unit: string;
  pack_size: string | null;
  cost_price: number;
  sale_price: number;
  qty_on_hand: number;
}

interface StaffProfile {
  id: string;
  full_name: string;
  email: string | null;
  role: "admin" | "cashier" | "order_booker" | "rider";
  is_active: boolean;
}

interface PackVariant {
  id: string;
  label: string;
  multiplier: number;
  unitCost: number;
  unitPrice: number;
}

interface Party {
  id: string;
  name: string;
  phone: string | null;
  current_balance: number;
}

interface CartItem {
  lineKey: string;
  product: Product;
  variantLabel: string;
  baseMultiplier: number;
  qty: number;
  unit_cost: number;
  unit_price: number;
}

interface ReceiptSnapshot {
  invoice_no: string;
  transaction_type: "sale" | "sale_return";
  date_time: string;
  customer_name: string;
  customer_phone: string;
  operator_name: string;
  payment_method: string;
  items: CartItem[];
  subtotal: number;
  discount: number;
  total: number;
  paid_amount: number;
  gross_profit: number;
}

function normalizeUnit(
  rawUnit: string | null | undefined
): "g" | "kg" | "ml" | "l" | "pcs" {
  const u = (rawUnit || "pcs").trim().toLowerCase();
  if (["g", "gm", "gms", "gram", "grams"].includes(u)) return "g";
  if (["kg", "kgs", "kilo", "kilos", "kilogram", "kilograms"].includes(u))
    return "kg";
  if (
    [
      "ml",
      "mls",
      "milliliter",
      "milliliters",
      "millilitre",
      "millilitres",
    ].includes(u)
  )
    return "ml";
  if (["l", "ltr", "ltrs", "liter", "liters", "litre", "litres"].includes(u))
    return "l";
  return "pcs";
}

function buildVariantsForProduct(product: Product): PackVariant[] {
  const baseCost = Number(product.cost_price) || 0;
  const baseSale = Number(product.sale_price) || 0;
  const normUnit = normalizeUnit(product.unit);
  const nameLower = product.name.toLowerCase();

  const variants: PackVariant[] = [];
  const parsedPackNum = product.pack_size ? parseFloat(product.pack_size) : NaN;
  const hasPackSize = !Number.isNaN(parsedPackNum) && parsedPackNum > 1;

  if (normUnit === "ml" || normUnit === "l" || nameLower.includes("oil")) {
    const mult1L = normUnit === "ml" ? 1000 : 1;
    const mult500ml = normUnit === "ml" ? 500 : 0.5;
    const mult250ml = normUnit === "ml" ? 250 : 0.25;

    if (
      hasPackSize &&
      normUnit === "ml" &&
      parsedPackNum !== 1000 &&
      parsedPackNum !== 500
    ) {
      variants.push({
        id: "catalog-pack",
        label: `Pack (${product.pack_size})`,
        multiplier: parsedPackNum,
        unitCost: Number((baseCost * parsedPackNum).toFixed(2)),
        unitPrice: Number((baseSale * parsedPackNum).toFixed(2)),
      });
    }

    variants.push(
      {
        id: "1l-pack",
        label: "1 Litre Pack (1000 ml)",
        multiplier: mult1L,
        unitCost: Number((baseCost * mult1L).toFixed(2)),
        unitPrice: Number((baseSale * mult1L).toFixed(2)),
      },
      {
        id: "500ml-pack",
        label: "1/2 Litre (500 ml)",
        multiplier: mult500ml,
        unitCost: Number((baseCost * mult500ml).toFixed(2)),
        unitPrice: Number((baseSale * mult500ml).toFixed(2)),
      },
      {
        id: "250ml-pack",
        label: "1/4 Litre (250 ml)",
        multiplier: mult250ml,
        unitCost: Number((baseCost * mult250ml).toFixed(2)),
        unitPrice: Number((baseSale * mult250ml).toFixed(2)),
      }
    );

    return variants;
  }

  if (normUnit === "g" || normUnit === "kg") {
    const mult1Kg = normUnit === "g" ? 1000 : 1;
    const multHalfKg = normUnit === "g" ? 500 : 0.5;
    const multQuarterKg = normUnit === "g" ? 250 : 0.25;
    const mult100g = normUnit === "g" ? 100 : 0.1;

    if (
      hasPackSize &&
      normUnit === "g" &&
      ![1000, 500, 250, 100].includes(parsedPackNum)
    ) {
      variants.push({
        id: "catalog-pack",
        label: `Pack (${product.pack_size})`,
        multiplier: parsedPackNum,
        unitCost: Number((baseCost * parsedPackNum).toFixed(2)),
        unitPrice: Number((baseSale * parsedPackNum).toFixed(2)),
      });
    }

    variants.push(
      {
        id: "1kg",
        label: "1 kg (1000 g)",
        multiplier: mult1Kg,
        unitCost: Number((baseCost * mult1Kg).toFixed(2)),
        unitPrice: Number((baseSale * mult1Kg).toFixed(2)),
      },
      {
        id: "half-kg",
        label: "1/2 kg (500 g)",
        multiplier: multHalfKg,
        unitCost: Number((baseCost * multHalfKg).toFixed(2)),
        unitPrice: Number((baseSale * multHalfKg).toFixed(2)),
      },
      {
        id: "quarter-kg",
        label: "1/4 kg (250 g)",
        multiplier: multQuarterKg,
        unitCost: Number((baseCost * multQuarterKg).toFixed(2)),
        unitPrice: Number((baseSale * multQuarterKg).toFixed(2)),
      },
      {
        id: "100g",
        label: "100 g Pack",
        multiplier: mult100g,
        unitCost: Number((baseCost * mult100g).toFixed(2)),
        unitPrice: Number((baseSale * mult100g).toFixed(2)),
      }
    );

    return variants;
  }

  variants.push({
    id: "single-unit",
    label: product.pack_size
      ? `1 ${product.unit} (${product.pack_size})`
      : `1 ${product.unit}`,
    multiplier: 1,
    unitCost: Number(baseCost.toFixed(2)),
    unitPrice: Number(baseSale.toFixed(2)),
  });

  return variants;
}

function getPrintPageCss(format: PrintPaperFormat): string {
  switch (format) {
    case "58mm":
      return `
        @media print {
          @page { size: 58mm auto; margin: 2mm; }
          body * { visibility: hidden; }
          #xaifi-print-area, #xaifi-print-area * { visibility: visible; }
          #xaifi-print-area {
            position: fixed;
            left: 0;
            top: 0;
            width: 54mm !important;
            max-width: 54mm !important;
            padding: 1mm !important;
            margin: 0 !important;
            box-shadow: none !important;
            border: none !important;
            font-size: 10px !important;
          }
        }
      `;
    case "half":
      return `
        @media print {
          @page { size: 148mm 210mm; margin: 8mm; }
          body * { visibility: hidden; }
          #xaifi-print-area, #xaifi-print-area * { visibility: visible; }
          #xaifi-print-area {
            position: fixed;
            left: 0;
            top: 0;
            width: 132mm !important;
            max-width: 132mm !important;
            padding: 4mm !important;
            margin: 0 auto !important;
            box-shadow: none !important;
            border: none !important;
            font-size: 12px !important;
          }
        }
      `;
    case "a4":
      return `
        @media print {
          @page { size: A4 portrait; margin: 12mm; }
          body * { visibility: hidden; }
          #xaifi-print-area, #xaifi-print-area * { visibility: visible; }
          #xaifi-print-area {
            position: fixed;
            left: 0;
            top: 0;
            width: 186mm !important;
            max-width: 186mm !important;
            padding: 8mm !important;
            margin: 0 auto !important;
            box-shadow: none !important;
            border: none !important;
            font-size: 13px !important;
          }
        }
      `;
    case "universal":
    default:
      return `
        @media print {
          @page { size: auto; margin: 6mm; }
          body * { visibility: hidden; }
          #xaifi-print-area, #xaifi-print-area * { visibility: visible; }
          #xaifi-print-area {
            position: fixed;
            left: 0;
            top: 0;
            width: 100% !important;
            max-width: 100% !important;
            padding: 4mm !important;
            margin: 0 !important;
            box-shadow: none !important;
            border: none !important;
          }
        }
      `;
  }
}

export default function PosPage() {
  const supabase = useMemo(() => createClient(), []);
  const barcodeInputRef = useRef<HTMLInputElement | null>(null);
  const cartCellRefs = useRef<(HTMLInputElement | null)[][]>([]);

  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Party[]>([]);
  const [staffProfiles, setStaffProfiles] = useState<StaffProfile[]>([]);
  const [loggedInStaff, setLoggedInStaff] = useState<StaffProfile | null>(null);
  const [totalExpenses, setTotalExpenses] = useState<number>(0);
  const [loading, setLoading] = useState(true);

  const [txType, setTxType] = useState<"sale" | "sale_return">("sale");
  const [barcodeScan, setBarcodeScan] = useState("");
  const [scanFeedback, setScanFeedback] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [mobileView, setMobileView] = useState<"products" | "cart">("products");

  // Print format selector (Universal, 58mm, Half Page, A4)
  const [printFormat, setPrintFormat] = useState<PrintPaperFormat>("universal");

  // Variant selector modal
  const [variantModalProd, setVariantModalProd] = useState<Product | null>(
    null
  );

  // Customer Details (Above POS Cart Grid)
  const [selectedPartyId, setSelectedPartyId] = useState<string>("");
  const [customerName, setCustomerName] = useState("Walk-in Customer");
  const [customerPhone, setCustomerPhone] = useState("");

  // Operator & Settlement Details (Below POS Cart Grid)
  const [operatorName, setOperatorName] = useState("Cashier 1");
  const [discount, setDiscount] = useState("0");
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "bank" | "credit">(
    "cash"
  );
  const [paidAmount, setPaidAmount] = useState("");
  const [notes, setNotes] = useState("");

  // Price / Cost Revaluation Modal for existing stock
  const [priceModalProd, setPriceModalProd] = useState<Product | null>(null);
  const [editCostPrice, setEditCostPrice] = useState("");
  const [editSalePrice, setEditSalePrice] = useState("");
  const [editRevalNote, setEditRevalNote] = useState("");
  const [savingPrice, setSavingPrice] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<ReceiptSnapshot | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    const [authRes, prodRes, partyRes, staffRes, expRes, salRes] =
      await Promise.all([
        supabase.auth.getUser(),
        supabase.from("products").select("*").order("name", { ascending: true }),
        supabase
          .from("parties")
          .select("id, name, phone, current_balance")
          .eq("party_type", "customer")
          .order("name", { ascending: true }),
        supabase
          .from("profiles")
          .select("id, full_name, email, role, is_active")
          .eq("is_active", true)
          .order("full_name", { ascending: true }),
        supabase.from("expenses").select("amount"),
        supabase.from("salary_slips").select("net_paid"),
      ]);

    const loadedStaff = (staffRes.data as StaffProfile[]) ?? [];
    setStaffProfiles(loadedStaff);

    const authUser = authRes.data?.user;
    if (authUser) {
      const matchedProfile =
        loadedStaff.find(
          (st) =>
            st.id === authUser.id ||
            (authUser.email &&
              st.email?.toLowerCase() === authUser.email.toLowerCase())
        ) || null;

      if (matchedProfile) {
        setLoggedInStaff(matchedProfile);
        setOperatorName(matchedProfile.full_name);
      } else {
        const fallbackName =
          (authUser.user_metadata?.full_name as string) ||
          authUser.email ||
          "Logged-in Staff";
        setOperatorName(fallbackName);
      }
    } else if (loadedStaff.length > 0) {
      setOperatorName(loadedStaff[0].full_name);
    }

    setProducts((prodRes.data as Product[]) ?? []);
    setCustomers((partyRes.data as Party[]) ?? []);

    const expSum = ((expRes.data as { amount: number }[]) ?? []).reduce(
      (s, r) => s + Number(r.amount || 0),
      0
    );
    const salSum = ((salRes.data as { net_paid: number }[]) ?? []).reduce(
      (s, r) => s + Number(r.net_paid || 0),
      0
    );
    setTotalExpenses(expSum + salSum);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    barcodeInputRef.current?.focus();
  }, []);

  const triggerPrintWithFormat = (format?: PrintPaperFormat) => {
    if (format) {
      setPrintFormat(format);
    }
    setTimeout(() => {
      window.print();
    }, 60);
  };

  const focusCartCell = (rIdx: number, cIdx: number) => {
    const target = cartCellRefs.current[rIdx]?.[cIdx];
    if (target) {
      target.focus();
      target.select();
    }
  };

  const handleCartCellKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    rIdx: number,
    cIdx: number
  ) => {
    if (e.key === "ArrowDown" && rIdx + 1 < cart.length) {
      e.preventDefault();
      focusCartCell(rIdx + 1, cIdx);
    } else if (e.key === "ArrowUp" && rIdx - 1 >= 0) {
      e.preventDefault();
      focusCartCell(rIdx - 1, cIdx);
    } else if (e.key === "ArrowRight" || e.key === "Enter") {
      e.preventDefault();
      if (cIdx + 1 <= 2) {
        focusCartCell(rIdx, cIdx + 1);
      } else if (rIdx + 1 < cart.length) {
        focusCartCell(rIdx + 1, 0);
      } else {
        barcodeInputRef.current?.focus();
      }
    } else if (e.key === "ArrowLeft" && cIdx - 1 >= 0) {
      e.preventDefault();
      focusCartCell(rIdx, cIdx - 1);
    }
  };

  const openPriceModal = (e: React.MouseEvent, prod: Product) => {
    e.stopPropagation();
    setPriceModalProd(prod);
    setEditCostPrice(String(prod.cost_price ?? 0));
    setEditSalePrice(String(prod.sale_price ?? 0));
    setEditRevalNote("");
  };

  const handleSavePriceChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!priceModalProd) return;
    setSavingPrice(true);

    const nextCost = Math.max(0, Number(editCostPrice) || 0);
    const nextSale = Math.max(0, Number(editSalePrice) || 0);

    const { error } = await supabase
      .from("products")
      .update({
        cost_price: nextCost,
        sale_price: nextSale,
        revaluation_notes:
          editRevalNote.trim() ||
          `Updated existing stock prices (Cost: ${nextCost}, Sale: ${nextSale})`,
      })
      .eq("id", priceModalProd.id);

    setSavingPrice(false);

    if (error) {
      alert(`Failed to update price: ${error.message}`);
      return;
    }

    setProducts((prev) =>
      prev.map((p) =>
        p.id === priceModalProd.id
          ? { ...p, cost_price: nextCost, sale_price: nextSale }
          : p
      )
    );

    setPriceModalProd(null);
  };

  const handleSelectCustomer = (partyId: string) => {
    setSelectedPartyId(partyId);
    if (!partyId) {
      setCustomerName("Walk-in Customer");
      setCustomerPhone("");
      return;
    }
    const found = customers.find((c) => c.id === partyId);
    if (found) {
      setCustomerName(found.name);
      setCustomerPhone(found.phone ?? "");
    }
  };

  const addVariantToCart = (
    product: Product,
    variant: PackVariant,
    incrementPacks = 1
  ): boolean => {
    const requiredBaseStock = incrementPacks * variant.multiplier;
    if (txType === "sale" && requiredBaseStock > Number(product.qty_on_hand)) {
      setScanFeedback(
        `Insufficient stock for ${product.name} (${variant.label}). Need ${requiredBaseStock} ${product.unit}, available ${product.qty_on_hand} ${product.unit}.`
      );
      return false;
    }

    const lineKey = `${product.id}::${variant.id}`;
    let added = false;

    setCart((prev) => {
      const existing = prev.find((i) => i.lineKey === lineKey);
      if (existing) {
        const nextPacks = existing.qty + incrementPacks;
        const nextBaseRequired = nextPacks * existing.baseMultiplier;
        if (
          txType === "sale" &&
          nextBaseRequired > Number(product.qty_on_hand)
        ) {
          setScanFeedback(
            `Max stock reached for ${product.name} (${product.qty_on_hand} ${product.unit} available).`
          );
          return prev;
        }
        added = true;
        return prev.map((i) =>
          i.lineKey === lineKey ? { ...i, qty: nextPacks } : i
        );
      }

      added = true;
      return [
        ...prev,
        {
          lineKey,
          product,
          variantLabel: variant.label,
          baseMultiplier: variant.multiplier,
          qty: incrementPacks,
          unit_cost: variant.unitCost,
          unit_price: variant.unitPrice,
        },
      ];
    });

    if (added) {
      setScanFeedback(
        `Added ${incrementPacks} × ${product.name} [${variant.label}] @ ${variant.unitPrice.toFixed(2)}`
      );
    }
    return added;
  };

  const handleProductClick = (product: Product) => {
    if (txType === "sale" && Number(product.qty_on_hand) <= 0) {
      setScanFeedback(`"${product.name}" is out of stock.`);
      return;
    }
    const variants = buildVariantsForProduct(product);
    if (variants.length > 1) {
      setVariantModalProd(product);
    } else {
      addVariantToCart(product, variants[0], 1);
    }
  };

  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = barcodeScan.trim();
    if (!raw) return;

    let qtyToAdd = 1;
    let code = raw;

    if (raw.includes("*")) {
      const [qtyPart, codePart] = raw.split("*");
      const parsedQty = Number(qtyPart);
      if (!Number.isNaN(parsedQty) && parsedQty > 0 && codePart) {
        qtyToAdd = parsedQty;
        code = codePart.trim();
      }
    }

    const match = products.find(
      (p) =>
        p.barcode?.toLowerCase() === code.toLowerCase() ||
        p.sku?.toLowerCase() === code.toLowerCase()
    );

    if (!match) {
      setScanFeedback(`No product found with barcode "${code}".`);
      setBarcodeScan("");
      return;
    }

    const variants = buildVariantsForProduct(match);
    addVariantToCart(match, variants[0], qtyToAdd);
    setBarcodeScan("");
    barcodeInputRef.current?.focus();
  };

  const updateLineQty = (lineKey: string, newQty: number) => {
    if (newQty <= 0) {
      setCart((prev) => prev.filter((i) => i.lineKey !== lineKey));
      return;
    }
    setCart((prev) =>
      prev.map((i) => {
        if (i.lineKey !== lineKey) return i;
        const neededBase = newQty * i.baseMultiplier;
        if (txType === "sale" && neededBase > Number(i.product.qty_on_hand)) {
          alert(
            `Max stock available: ${i.product.qty_on_hand} ${i.product.unit} (${neededBase} ${i.product.unit} needed).`
          );
          return i;
        }
        return { ...i, qty: newQty };
      })
    );
  };

  const updateCartItemPrice = (
    lineKey: string,
    field: "unit_cost" | "unit_price",
    val: number
  ) => {
    setCart((prev) =>
      prev.map((i) =>
        i.lineKey === lineKey ? { ...i, [field]: Math.max(0, val) } : i
      )
    );
  };

  const filteredProducts = useMemo(() => {
    if (!search.trim()) return products;
    const q = search.toLowerCase();
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.barcode && p.barcode.toLowerCase().includes(q)) ||
        (p.sku && p.sku.toLowerCase().includes(q)) ||
        p.category.toLowerCase().includes(q)
    );
  }, [products, search]);

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.qty * item.unit_price, 0),
    [cart]
  );

  const totalCostOfCart = useMemo(
    () => cart.reduce((sum, item) => sum + item.qty * item.unit_cost, 0),
    [cart]
  );

  const discountNum = Math.max(0, Number(discount) || 0);
  const grandTotal = Math.max(0, subtotal - discountNum);

  const grossProfit = useMemo(() => {
    const rawProfit = subtotal - totalCostOfCart - discountNum;
    return txType === "sale" ? rawProfit : -rawProfit;
  }, [subtotal, totalCostOfCart, discountNum, txType]);

  const netProfitAfterExpenses = grossProfit - totalExpenses;

  useEffect(() => {
    setPaidAmount(grandTotal.toFixed(2));
  }, [grandTotal]);

  const totalItemsCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.qty, 0),
    [cart]
  );

  const handleCheckout = async () => {
    if (cart.length === 0) {
      alert("Add at least one item to the cart.");
      return;
    }
    if (!operatorName.trim()) {
      alert("Operator / cashier name is required.");
      return;
    }

    setSubmitting(true);

    const prefix = txType === "sale" ? "INV" : "RET";
    const invoiceNo = `${prefix}-${Date.now().toString().slice(-6)}`;
    const paidNum =
      paymentMethod === "credit" ? 0 : Math.max(0, Number(paidAmount) || 0);

    const { data: saleData, error: saleError } = await supabase
      .from("sales")
      .insert({
        invoice_no: invoiceNo,
        customer_id: selectedPartyId || null,
        customer_name: customerName.trim() || "Walk-in Customer",
        customer_phone: customerPhone.trim() || null,
        operator_name: operatorName.trim(),
        transaction_type: txType,
        subtotal,
        discount: discountNum,
        total: grandTotal,
        paid_amount: paidNum,
        payment_method: paymentMethod,
        delivery_status: "delivered",
        notes: notes.trim() || null,
      })
      .select()
      .single();

    if (saleError || !saleData) {
      setSubmitting(false);
      alert(`Checkout failed: ${saleError?.message || "Unknown error"}`);
      return;
    }

    const itemsPayload = cart.map((item) => {
      const totalBaseQty = item.qty * item.baseMultiplier;
      const lineTotal = item.qty * item.unit_price;
      const perBaseCost =
        totalBaseQty > 0 ? (item.qty * item.unit_cost) / totalBaseQty : 0;
      const perBasePrice = totalBaseQty > 0 ? lineTotal / totalBaseQty : 0;

      return {
        sale_id: saleData.id,
        product_id: item.product.id,
        qty: totalBaseQty,
        unit_cost: perBaseCost,
        unit_price: perBasePrice,
        line_total: lineTotal,
      };
    });

    const { error: itemsError } = await supabase
      .from("sale_items")
      .insert(itemsPayload);

    if (itemsError) {
      setSubmitting(false);
      alert(`Error saving line items: ${itemsError.message}`);
      return;
    }

    if (selectedPartyId) {
      const due = grandTotal - paidNum;
      const party = customers.find((c) => c.id === selectedPartyId);
      const currentBal = Number(party?.current_balance || 0);
      const nextBalance =
        txType === "sale" ? currentBal + due : currentBal - grandTotal;

      await Promise.all([
        supabase
          .from("parties")
          .update({ current_balance: nextBalance })
          .eq("id", selectedPartyId),
        supabase.from("ledger_entries").insert({
          party_id: selectedPartyId,
          reference_type: txType === "sale" ? "sale" : "sale_return",
          reference_id: saleData.id,
          debit: txType === "sale" ? grandTotal : 0,
          credit: txType === "sale" ? paidNum : grandTotal,
          notes: `${invoiceNo} (${txType}) recorded by ${operatorName.trim()}`,
        }),
      ]);
    }

    setReceipt({
      invoice_no: invoiceNo,
      transaction_type: txType,
      date_time: new Date().toLocaleString(),
      customer_name: customerName.trim() || "Walk-in Customer",
      customer_phone: customerPhone.trim(),
      operator_name: operatorName.trim(),
      payment_method: paymentMethod,
      items: [...cart],
      subtotal,
      discount: discountNum,
      total: grandTotal,
      paid_amount: paidNum,
      gross_profit: grossProfit,
    });

    setCart([]);
    setDiscount("0");
    setNotes("");
    setScanFeedback(null);
    setSubmitting(false);
    await loadData();
    barcodeInputRef.current?.focus();
  };

  return (
    <div className="space-y-4 pb-16 lg:pb-0">
      {/* Dynamic Print Page Size CSS for 58mm, Half Page, A4 & Universal */}
      <style>{getPrintPageCss(printFormat)}</style>

      {/* Top Header Bar */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            POS Billing Sheet
          </h1>
          <p className="text-xs text-slate-500">
            Excel-style product catalog (left) & live billing sheet with customer & profit rows (right)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={() => {
                setTxType("sale");
                setCart([]);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                txType === "sale"
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              New Sale (-Stock)
            </button>
            <button
              type="button"
              onClick={() => {
                setTxType("sale_return");
                setCart([]);
              }}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                txType === "sale_return"
                  ? "bg-amber-600 text-white"
                  : "text-amber-700 hover:bg-amber-50"
              }`}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Sale Return (+Stock)
            </button>
          </div>

          <Link
            href="/sales"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <History className="h-3.5 w-3.5" />
            Sales History
          </Link>
        </div>
      </div>

      {/* Split Screen: LEFT = Products Excel Table | RIGHT = POS Cart Excel Sheet */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* LEFT COLUMN (5 cols): Barcode Scan + Filter + Excel Product Table */}
        <div
          className={`space-y-3 lg:col-span-5 ${
            mobileView === "cart" ? "hidden lg:block" : "block"
          }`}
        >
          <form
            onSubmit={handleBarcodeSubmit}
            className="rounded-xl border border-slate-300 bg-white p-2.5 shadow-2xs"
          >
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white">
                <Barcode className="h-4 w-4" />
              </div>
              <input
                ref={barcodeInputRef}
                type="text"
                value={barcodeScan}
                onChange={(e) => setBarcodeScan(e.target.value)}
                placeholder="Scan barcode + Enter (e.g. 2*890123)..."
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs focus:border-slate-900 focus:outline-none"
              />
              <button
                type="submit"
                className="shrink-0 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Add
              </button>
            </div>
            {scanFeedback && (
              <p className="mt-1.5 text-[11px] font-medium text-slate-700">
                {scanFeedback}
              </p>
            )}
          </form>

          <div className="relative">
            <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products by name, barcode, category..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-xs shadow-2xs focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="max-h-[560px] overflow-auto rounded-xl border border-slate-300 bg-white shadow-2xs">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 border-b border-slate-300 bg-slate-100 font-bold text-slate-700">
                <tr>
                  <th className="border-r border-slate-300 px-2.5 py-2">
                    Product Name
                  </th>
                  <th className="border-r border-slate-300 px-2 py-2">
                    Pack / Unit
                  </th>
                  <th className="border-r border-slate-300 px-2 py-2 text-right">
                    Stock
                  </th>
                  <th className="border-r border-slate-300 px-2 py-2 text-right">
                    Cost
                  </th>
                  <th className="border-r border-slate-300 px-2 py-2 text-right">
                    Sale
                  </th>
                  <th className="px-2 py-2 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {loading ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-3 py-8 text-center text-slate-500"
                    >
                      Loading catalog...
                    </td>
                  </tr>
                ) : filteredProducts.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-3 py-8 text-center text-slate-500"
                    >
                      No products found.{" "}
                      <Link
                        href="/inventory/add"
                        className="font-semibold underline"
                      >
                        Add product
                      </Link>
                    </td>
                  </tr>
                ) : (
                  filteredProducts.map((p) => {
                    const outOfStock =
                      txType === "sale" && Number(p.qty_on_hand) <= 0;
                    const variants = buildVariantsForProduct(p);
                    const primaryVariant = variants[0];

                    return (
                      <tr
                        key={p.id}
                        onClick={() => !outOfStock && handleProductClick(p)}
                        className={`transition ${
                          outOfStock
                            ? "cursor-not-allowed bg-slate-50 opacity-55"
                            : "cursor-pointer hover:bg-slate-100/80"
                        }`}
                      >
                        <td className="border-r border-slate-200 px-2.5 py-2">
                          <p className="font-semibold text-slate-900">
                            {p.name}
                          </p>
                          <p className="text-[10px] text-slate-500">
                            {p.barcode ? `${p.barcode} · ` : ""}
                            {p.category}
                          </p>
                        </td>
                        <td className="border-r border-slate-200 px-2 py-2 text-[11px] text-slate-700">
                          <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 font-medium">
                            {variants.length > 1 && (
                              <Layers className="h-2.5 w-2.5 text-slate-500" />
                            )}
                            {primaryVariant.label}
                          </span>
                        </td>
                        <td
                          className={`border-r border-slate-200 px-2 py-2 text-right font-medium ${
                            Number(p.qty_on_hand) <= 5
                              ? "text-amber-700"
                              : "text-slate-700"
                          }`}
                        >
                          {Number(p.qty_on_hand)} {p.unit}
                        </td>
                        <td className="border-r border-slate-200 px-2 py-2 text-right text-slate-600">
                          {primaryVariant.unitCost.toFixed(2)}
                        </td>
                        <td className="border-r border-slate-200 px-2 py-2 text-right font-bold text-slate-900">
                          {primaryVariant.unitPrice.toFixed(2)}
                        </td>
                        <td className="px-2 py-2 text-center">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={outOfStock}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (!outOfStock) handleProductClick(p);
                              }}
                              className="rounded bg-slate-900 px-2 py-1 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                            >
                              + Add
                            </button>
                            <button
                              type="button"
                              onClick={(e) => openPriceModal(e, p)}
                              title="Edit Cost/Sale Price"
                              className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-200"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* RIGHT COLUMN (7 cols): Customer Info ABOVE -> Excel Cart Rows & Columns -> Totals & Checkout BELOW */}
        <div
          className={`space-y-3 lg:col-span-7 ${
            mobileView === "products" ? "hidden lg:block" : "block"
          }`}
        >
          <div className="space-y-3 rounded-xl border border-slate-300 bg-white p-3.5 shadow-2xs sm:p-4">
            <div className="grid grid-cols-1 gap-2.5 border-b border-slate-200 pb-3 sm:grid-cols-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600">
                  Saved Customer (Optional)
                </label>
                <select
                  value={selectedPartyId}
                  onChange={(e) => handleSelectCustomer(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-slate-900 focus:outline-none"
                >
                  <option value="">-- Walk-in Customer --</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.phone ? `(${c.phone})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                  <User className="h-3 w-3 text-slate-400" />
                  Customer Name
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Enter customer name"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                  <Phone className="h-3 w-3 text-slate-400" />
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="0300-1234567"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium focus:border-slate-900 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                <ShoppingCart className="h-4 w-4" />
                {txType === "sale"
                  ? `Invoice Lines (${cart.length})`
                  : `Return Lines (${cart.length})`}
              </span>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart([])}
                  className="text-xs font-semibold text-rose-600 hover:underline"
                >
                  Clear Sheet
                </button>
              )}
            </div>

            <div className="max-h-[300px] overflow-auto rounded-lg border border-slate-300">
              <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                <thead className="sticky top-0 z-10 border-b border-slate-300 bg-slate-100 font-bold text-slate-700">
                  <tr>
                    <th className="w-8 border-r border-slate-300 px-2 py-2 text-center">
                      #
                    </th>
                    <th className="border-r border-slate-300 px-2.5 py-2">
                      Product Name
                    </th>
                    <th className="border-r border-slate-300 px-2 py-2">
                      Pack / Weight
                    </th>
                    <th className="w-28 border-r border-slate-300 px-2 py-2 text-center">
                      Qty (- / +)
                    </th>
                    <th className="w-20 border-r border-slate-300 px-2 py-2 text-right">
                      Cost
                    </th>
                    <th className="w-24 border-r border-slate-300 px-2 py-2 text-right">
                      Sale Price
                    </th>
                    <th className="w-24 border-r border-slate-300 px-2 py-2 text-right">
                      Total
                    </th>
                    <th className="w-20 border-r border-slate-300 px-2 py-2 text-right">
                      Profit
                    </th>
                    <th className="w-9 px-1.5 py-2 text-center">Del</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {cart.length === 0 ? (
                    <tr>
                      <td
                        colSpan={9}
                        className="px-3 py-10 text-center text-xs text-slate-400"
                      >
                        Click any product row on the left or scan a barcode to populate this sheet.
                      </td>
                    </tr>
                  ) : (
                    cart.map((item, rIdx) => {
                      if (!cartCellRefs.current[rIdx])
                        cartCellRefs.current[rIdx] = [];
                      const lineTotal = item.qty * item.unit_price;
                      const lineProfit =
                        (item.unit_price - item.unit_cost) * item.qty;
                      const stockImpact = item.qty * item.baseMultiplier;

                      return (
                        <tr key={item.lineKey} className="hover:bg-slate-50">
                          <td className="border-r border-slate-200 bg-slate-50 px-2 py-1.5 text-center font-semibold text-slate-500">
                            {rIdx + 1}
                          </td>

                          <td className="border-r border-slate-200 px-2.5 py-1.5">
                            <p className="font-semibold text-slate-900">
                              {item.product.name}
                            </p>
                            <p className="text-[10px] text-slate-500">
                              Stock: {stockImpact} {item.product.unit}
                            </p>
                          </td>

                          <td className="border-r border-slate-200 px-2 py-1.5 text-[11px] font-medium text-slate-700">
                            {item.variantLabel}
                          </td>

                          <td className="border-r border-slate-200 px-1.5 py-1.5">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  updateLineQty(item.lineKey, item.qty - 1)
                                }
                                className="rounded border border-slate-300 bg-slate-50 p-1 text-slate-700 hover:bg-slate-200"
                                aria-label="Decrease quantity"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <input
                                ref={(el) => {
                                  cartCellRefs.current[rIdx][0] = el;
                                }}
                                type="number"
                                min="1"
                                step="1"
                                value={item.qty}
                                onChange={(e) =>
                                  updateLineQty(
                                    item.lineKey,
                                    Number(e.target.value)
                                  )
                                }
                                onKeyDown={(e) =>
                                  handleCartCellKeyDown(e, rIdx, 0)
                                }
                                className="w-10 rounded border border-slate-200 py-0.5 text-center text-xs font-bold text-slate-900 focus:border-slate-900 focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  updateLineQty(item.lineKey, item.qty + 1)
                                }
                                className="rounded border border-slate-300 bg-slate-50 p-1 text-slate-700 hover:bg-slate-200"
                                aria-label="Increase quantity"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>
                          </td>

                          <td className="border-r border-slate-200 p-1">
                            <input
                              ref={(el) => {
                                cartCellRefs.current[rIdx][1] = el;
                              }}
                              type="number"
                              step="0.01"
                              value={item.unit_cost}
                              onChange={(e) =>
                                updateCartItemPrice(
                                  item.lineKey,
                                  "unit_cost",
                                  Number(e.target.value)
                                )
                              }
                              onKeyDown={(e) =>
                                handleCartCellKeyDown(e, rIdx, 1)
                              }
                              className="w-full rounded border border-transparent px-1.5 py-1 text-right text-xs text-slate-700 focus:border-slate-900 focus:outline-none"
                            />
                          </td>

                          <td className="border-r border-slate-200 p-1">
                            <input
                              ref={(el) => {
                                cartCellRefs.current[rIdx][2] = el;
                              }}
                              type="number"
                              step="0.01"
                              value={item.unit_price}
                              onChange={(e) =>
                                updateCartItemPrice(
                                  item.lineKey,
                                  "unit_price",
                                  Number(e.target.value)
                                )
                              }
                              onKeyDown={(e) =>
                                handleCartCellKeyDown(e, rIdx, 2)
                              }
                              className="w-full rounded border border-transparent px-1.5 py-1 text-right text-xs font-bold text-slate-900 focus:border-slate-900 focus:outline-none"
                            />
                          </td>

                          <td className="border-r border-slate-200 px-2 py-1.5 text-right font-bold text-slate-900">
                            {lineTotal.toFixed(2)}
                          </td>

                          <td
                            className={`border-r border-slate-200 px-2 py-1.5 text-right font-semibold ${
                              lineProfit >= 0
                                ? "text-emerald-700"
                                : "text-rose-600"
                            }`}
                          >
                            {lineProfit >= 0 ? "+" : ""}
                            {lineProfit.toFixed(2)}
                          </td>

                          <td className="px-1 py-1.5 text-center">
                            <button
                              type="button"
                              onClick={() => updateLineQty(item.lineKey, 0)}
                              className="rounded p-1 text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {cart.length > 0 && (
                  <tfoot className="border-t-2 border-slate-300 bg-slate-100 font-bold text-slate-900">
                    <tr>
                      <td
                        colSpan={3}
                        className="border-r border-slate-300 px-2.5 py-2 text-right"
                      >
                        Sheet Totals:
                      </td>
                      <td className="border-r border-slate-300 px-2 py-2 text-center">
                        {totalItemsCount}
                      </td>
                      <td className="border-r border-slate-300 px-2 py-2 text-right text-slate-600">
                        {totalCostOfCart.toFixed(2)}
                      </td>
                      <td className="border-r border-slate-300 px-2 py-2 text-right">
                        —
                      </td>
                      <td className="border-r border-slate-300 px-2 py-2 text-right">
                        {subtotal.toFixed(2)}
                      </td>
                      <td
                        className={`border-r border-slate-300 px-2 py-2 text-right ${
                          grossProfit >= 0
                            ? "text-emerald-700"
                            : "text-rose-600"
                        }`}
                      >
                        {grossProfit >= 0 ? "+" : ""}
                        {grossProfit.toFixed(2)}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>

            <div className="grid grid-cols-1 gap-2.5 border-t border-slate-200 pt-3 sm:grid-cols-4">
              <div>
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                    <ShieldCheck className="h-3 w-3 text-slate-500" />
                    Cashier / Staff *
                  </label>
                  {loggedInStaff && (
                    <span className="rounded bg-emerald-50 px-1 text-[9px] font-bold text-emerald-700">
                      {loggedInStaff.role.toUpperCase()}
                    </span>
                  )}
                </div>
                {staffProfiles.length > 0 &&
                (!loggedInStaff || loggedInStaff.role === "admin") ? (
                  <select
                    value={operatorName}
                    onChange={(e) => setOperatorName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
                  >
                    {staffProfiles.map((st) => (
                      <option key={st.id} value={st.full_name}>
                        {st.full_name} ({st.role})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    readOnly={Boolean(loggedInStaff)}
                    value={operatorName}
                    onChange={(e) => setOperatorName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-medium"
                  />
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600">
                  Discount
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600">
                  Payment Method
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) =>
                    setPaymentMethod(
                      e.target.value as "cash" | "bank" | "credit"
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="cash">Cash</option>
                  <option value="bank">Bank / Card</option>
                  <option value="credit">Credit (Khata)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600">
                  {txType === "sale" ? "Amount Paid" : "Refunded"}
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  disabled={paymentMethod === "credit"}
                  value={paymentMethod === "credit" ? "0" : paidAmount}
                  onChange={(e) => setPaidAmount(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs disabled:bg-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
              <div className="sm:col-span-6">
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional invoice note / return reason..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 text-xs sm:col-span-6">
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                  <TrendingUp className="h-3.5 w-3.5" />
                  Gross Profit: {grossProfit >= 0 ? "+" : ""}
                  {grossProfit.toFixed(2)}
                </span>
                <span className="text-[11px] text-slate-500">
                  Net: {netProfitAfterExpenses.toFixed(2)}
                </span>
              </div>
            </div>

            <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 pt-3 sm:flex-row">
              <div>
                <span className="text-xs font-semibold uppercase text-slate-500">
                  {txType === "sale" ? "Grand Total" : "Total Refund"}
                </span>
                <p className="text-2xl font-bold text-slate-900">
                  {grandTotal.toFixed(2)}
                </p>
              </div>

              <button
                type="button"
                disabled={submitting || cart.length === 0}
                onClick={handleCheckout}
                className={`w-full rounded-xl px-6 py-3 text-sm font-semibold text-white transition disabled:opacity-50 sm:w-auto ${
                  txType === "sale"
                    ? "bg-slate-900 hover:bg-slate-800"
                    : "bg-amber-600 hover:bg-amber-700"
                }`}
              >
                {submitting
                  ? "Processing..."
                  : txType === "sale"
                  ? `Complete Sale (${grandTotal.toFixed(2)})`
                  : `Process Sale Return (${grandTotal.toFixed(2)})`}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Pack / Weight Variant Selector Modal */}
      {variantModalProd && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4">
          <div className="w-full max-w-md space-y-3 rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Select Pack / Weight — {variantModalProd.name}
                </h3>
                <p className="text-xs text-slate-500">
                  Available Stock: {Number(variantModalProd.qty_on_hand)}{" "}
                  {variantModalProd.unit}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVariantModalProd(null)}
                className="rounded-lg p-1 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2">
              {buildVariantsForProduct(variantModalProd).map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    addVariantToCart(variantModalProd, v, 1);
                    setVariantModalProd(null);
                  }}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-200 p-3 text-left transition hover:border-slate-900 hover:bg-slate-50"
                >
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      {v.label}
                    </p>
                    <p className="text-xs text-slate-500">
                      Deducts {v.multiplier} {variantModalProd.unit} · Cost:{" "}
                      {v.unitCost.toFixed(2)}
                    </p>
                  </div>
                  <span className="text-sm font-bold text-emerald-700">
                    Sale: {v.unitPrice.toFixed(2)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Price / Cost Revaluation Modal for Existing Stock */}
      {priceModalProd && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4">
          <form
            onSubmit={handleSavePriceChange}
            className="w-full max-w-md space-y-3 rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Update Existing Stock Prices
                </h3>
                <p className="text-xs text-slate-500">
                  {priceModalProd.name} · Base Unit: {priceModalProd.unit} (
                  {Number(priceModalProd.qty_on_hand)} {priceModalProd.unit} in
                  stock)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPriceModalProd(null)}
                className="rounded-lg p-1 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Cost Price (per {priceModalProd.unit})
                </label>
                <input
                  type="number"
                  step="0.0001"
                  min="0"
                  required
                  value={editCostPrice}
                  onChange={(e) => setEditCostPrice(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Sale Price (per {priceModalProd.unit})
                </label>
                <input
                  type="number"
                  step="0.0001"
                  min="0"
                  required
                  value={editSalePrice}
                  onChange={(e) => setEditSalePrice(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Reason (Optional)
              </label>
              <input
                type="text"
                value={editRevalNote}
                onChange={(e) => setEditRevalNote(e.target.value)}
                placeholder="e.g. Market cost increased on existing stock"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPriceModalProd(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingPrice}
                className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white"
              >
                {savingPrice ? "Updating..." : "Apply Price Change"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Mobile Sticky Toggle Bar */}
      <div className="fixed inset-x-0 bottom-14 z-20 border-t border-slate-200 bg-white px-4 py-2.5 shadow-lg lg:hidden">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] text-slate-500">
              {totalItemsCount} item(s) · Profit: {grossProfit.toFixed(2)}
            </p>
            <p className="text-sm font-bold text-slate-900">
              {grandTotal.toFixed(2)}
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setMobileView((v) => (v === "products" ? "cart" : "products"))
            }
            className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
          >
            {mobileView === "products"
              ? `View Sheet (${totalItemsCount})`
              : "Back to Products"}
          </button>
        </div>
      </div>

      {/* Receipt Modal with Universal, 58mm, Half Page & A4 Print Controls */}
      {receipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
            {/* Format Selector Bar (Hidden on Print) */}
            <div className="mb-3 border-b border-slate-100 pb-3 print:hidden">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">
                  Select Receipt Size / Printer Mode:
                </span>
                <button
                  type="button"
                  onClick={() => setReceipt(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {(
                  [
                    { id: "universal", label: "Universal (Auto)" },
                    { id: "58mm", label: "58 mm Thermal" },
                    { id: "half", label: "Half Page" },
                    { id: "a4", label: "A4 Full Page" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPrintFormat(opt.id)}
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                      printFormat === opt.id
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Printable Receipt Container */}
            <div
              id="xaifi-print-area"
              className={`mx-auto rounded-xl border border-slate-200 bg-white ${
                printFormat === "58mm"
                  ? "max-w-[240px] p-2 font-mono text-[10px]"
                  : printFormat === "half"
                  ? "max-w-[420px] p-4 text-xs"
                  : printFormat === "a4"
                  ? "max-w-full p-6 text-sm"
                  : "max-w-sm p-4 text-xs"
              }`}
            >
              <div className="flex items-center gap-2 text-emerald-600 print:hidden">
                <CheckCircle2 className="h-4 w-4" />
                <span className="text-xs font-bold text-slate-900">
                  {receipt.transaction_type === "sale"
                    ? "Sale Recorded & Stock Deducted"
                    : "Return Recorded & Stock Restored"}
                </span>
              </div>

              <div className="mt-2 border-b border-dashed border-slate-300 pb-2 text-center">
                <p className="text-sm font-bold text-slate-900">Xaifi ERP</p>
                <p className="text-[10px] text-slate-500">
                  Format: {printFormat.toUpperCase()} · {receipt.date_time}
                </p>
              </div>

              <div className="mt-2 space-y-1 border-b border-dashed border-slate-300 pb-2 text-slate-700">
                <div className="flex justify-between">
                  <span className="font-semibold">Invoice #:</span>
                  <span>{receipt.invoice_no}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-semibold">Customer:</span>
                  <span>{receipt.customer_name}</span>
                </div>
                {receipt.customer_phone && (
                  <div className="flex justify-between">
                    <span className="font-semibold">Phone:</span>
                    <span>{receipt.customer_phone}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="font-semibold">Cashier:</span>
                  <span>{receipt.operator_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-semibold">Payment:</span>
                  <span className="uppercase">{receipt.payment_method}</span>
                </div>
              </div>

              <div className="my-2.5 space-y-1.5">
                {receipt.items.map((item) => (
                  <div
                    key={item.lineKey}
                    className="flex items-start justify-between gap-2 text-slate-800"
                  >
                    <span>
                      {item.product.name} [{item.variantLabel}] × {item.qty}
                    </span>
                    <span className="font-semibold">
                      {(item.qty * item.unit_price).toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="space-y-1 border-t border-slate-300 pt-2">
                {receipt.discount > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Discount</span>
                    <span>-{receipt.discount.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-bold text-slate-900">
                  <span>Total</span>
                  <span>{receipt.total.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Paid</span>
                  <span>{receipt.paid_amount.toFixed(2)}</span>
                </div>
              </div>

              <p className="mt-3 text-center text-[10px] text-slate-400">
                Powered by Xaifi Digital Marketing Agency
              </p>
            </div>

            <div className="mt-4 flex flex-wrap gap-2 print:hidden">
              <button
                type="button"
                onClick={() => triggerPrintWithFormat(printFormat)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Printer className="h-3.5 w-3.5" />
                Print ({printFormat.toUpperCase()})
              </button>
              <button
                type="button"
                onClick={() => setReceipt(null)}
                className="flex-1 rounded-xl border border-slate-300 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                New Order
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}