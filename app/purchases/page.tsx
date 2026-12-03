"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import {
  Plus,
  Trash2,
  Pencil,
  Truck,
  RotateCcw,
  Search,
  ShieldCheck,
  Clock,
  X,
  CheckCircle2,
  FileSearch,
  Keyboard,
  MoveHorizontal,
  MoveVertical,
  TrendingUp,
  Barcode,
} from "lucide-react";

let rowSeq = 0;
function nextRowId(): string {
  rowSeq += 1;
  return `row-${rowSeq}`;
}

interface Product {
  id: string;
  name: string;
  brand: string | null;
  category: string;
  sku: string | null;
  barcode: string | null;
  unit: string;
  pack_size: string | null;
  cost_price: number;
  wholesale_price: number;
  sale_price: number;
  qty_on_hand: number;
  expiry_date: string | null;
}

interface GridRow {
  id: string;
  barcode: string;
  productQuery: string;
  matchedProduct: Product | null;
  category: string;
  unit: string;
  packSizeQty: string;
  packsOrdered: string;
  costPerPack: string;
  salePerPack: string;
  rowTotalCost: string;
  expiryDate: string;
}

interface PurchaseItemDetail {
  id: string;
  product_id: string;
  qty: number;
  unit_cost: number;
  expiry_date: string | null;
  line_total: number;
  products?: { name: string; unit: string; sale_price?: number; barcode?: string | null } | null;
}

interface PurchaseRecord {
  id: string;
  bill_no: string;
  supplier_name: string;
  operator_name: string;
  transaction_type: "purchase" | "purchase_return";
  total: number;
  paid_amount: number;
  payment_method: string;
  notes: string | null;
  created_at: string;
  purchase_items: PurchaseItemDetail[];
}

interface MatchedSaleItem {
  id: string;
  product_id: string;
  qty: number;
  unit_cost: number;
  unit_price: number;
  line_total: number;
  products?: { name: string; unit: string } | null;
}

interface MatchedSale {
  id: string;
  invoice_no: string;
  customer_name: string;
  customer_phone: string | null;
  operator_name: string;
  total: number;
  payment_method: string;
  created_at: string;
  sale_items: MatchedSaleItem[];
}

// 0: Barcode, 1: Product, 2: Category, 3: Unit, 4: Pack Size, 5: Packs Qty, 6: Cost/Pack, 7: Sale/Pack, 8: Row Cost, 9: Expiry
const COLS_PER_ROW = 10;

function createEmptyRow(): GridRow {
  return {
    id: nextRowId(),
    barcode: "",
    productQuery: "",
    matchedProduct: null,
    category: "General Store",
    unit: "ml",
    packSizeQty: "1000",
    packsOrdered: "1",
    costPerPack: "",
    salePerPack: "",
    rowTotalCost: "",
    expiryDate: "",
  };
}

export default function PurchasesPage() {
  const supabase = useMemo(() => createClient(), []);

  const [products, setProducts] = useState<Product[]>([]);
  const [history, setHistory] = useState<PurchaseRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [txType, setTxType] = useState<"purchase" | "purchase_return">(
    "purchase"
  );

  const [billNo, setBillNo] = useState("");
  const [supplierName, setSupplierName] = useState("");
  const [operatorName, setOperatorName] = useState("Store Manager");
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "bank" | "credit">(
    "cash"
  );
  const [paidAmount, setPaidAmount] = useState("0.00");
  const [notes, setNotes] = useState("");

  const [rows, setRows] = useState<GridRow[]>(() => [createEmptyRow()]);
  const [activeSuggestionRow, setActiveSuggestionRow] = useState<number | null>(
    null
  );
  const [highlightedSuggestionIdx, setHighlightedSuggestionIdx] =
    useState<number>(0);

  const gridContainerRef = useRef<HTMLDivElement | null>(null);
  const cellRefs = useRef<(HTMLInputElement | null)[][]>([]);
  const [scrollPos, setScrollPos] = useState({ left: 0, top: 0 });
  const [scrollBounds, setScrollBounds] = useState({
    maxLeft: 0,
    maxTop: 0,
  });

  // Customer Sale Return Lookup
  const [showReturnLookup, setShowReturnLookup] = useState(false);
  const [lookupQuery, setLookupQuery] = useState("");
  const [lookupLoading, setLookupLoading] = useState(false);
  const [matchedSales, setMatchedSales] = useState<MatchedSale[]>([]);
  const [returningSaleId, setReturningSaleId] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<PurchaseRecord | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [prodRes, purRes] = await Promise.all([
      supabase
        .from("products")
        .select(
          "id, name, brand, category, sku, barcode, unit, pack_size, cost_price, wholesale_price, sale_price, qty_on_hand, expiry_date"
        )
        .order("name", { ascending: true }),
      supabase
        .from("purchases")
        .select(
          `
          *,
          purchase_items (
            id,
            product_id,
            qty,
            unit_cost,
            expiry_date,
            line_total,
            products ( name, unit, sale_price, barcode )
          )
        `
        )
        .order("created_at", { ascending: false }),
    ]);

    setProducts((prodRes.data as Product[]) ?? []);
    setHistory((purRes.data as unknown as PurchaseRecord[]) ?? []);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const syncScrollBounds = useCallback(() => {
    const el = gridContainerRef.current;
    if (!el) return;
    setScrollBounds({
      maxLeft: Math.max(0, el.scrollWidth - el.clientWidth),
      maxTop: Math.max(0, el.scrollHeight - el.clientHeight),
    });
    setScrollPos({
      left: el.scrollLeft,
      top: el.scrollTop,
    });
  }, []);

  useEffect(() => {
    syncScrollBounds();
    window.addEventListener("resize", syncScrollBounds);
    return () => window.removeEventListener("resize", syncScrollBounds);
  }, [rows.length, syncScrollBounds]);

  const handleHorizontalSlider = (val: number) => {
    const el = gridContainerRef.current;
    if (!el) return;
    el.scrollLeft = val;
    setScrollPos((p) => ({ ...p, left: val }));
  };

  const handleVerticalSlider = (val: number) => {
    const el = gridContainerRef.current;
    if (!el) return;
    el.scrollTop = val;
    setScrollPos((p) => ({ ...p, top: val }));
  };

  const focusCell = (rIdx: number, cIdx: number) => {
    const target = cellRefs.current[rIdx]?.[cIdx];
    if (target) {
      target.focus();
      target.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "nearest",
      });
      if (target.type === "text" || target.type === "number") {
        target.select();
      }
      setTimeout(syncScrollBounds, 60);
    }
  };

  const getSuggestionsForRow = (query: string) => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.sku && p.sku.toLowerCase().includes(q)) ||
          (p.barcode && p.barcode.toLowerCase().includes(q))
      )
      .slice(0, 6);
  };

  const updateRow = (rowIdx: number, patch: Partial<GridRow>) => {
    setRows((prev) =>
      prev.map((r, i) => {
        if (i !== rowIdx) return r;
        const next = { ...r, ...patch };
        const packs = Math.max(0, Number(next.packsOrdered) || 0);

        if ("packsOrdered" in patch || "costPerPack" in patch) {
          const perPack = Number(next.costPerPack);
          if (!Number.isNaN(perPack) && next.costPerPack !== "") {
            next.rowTotalCost = (packs * perPack).toFixed(2);
          }
        } else if ("rowTotalCost" in patch) {
          const tot = Number(next.rowTotalCost);
          if (!Number.isNaN(tot) && next.rowTotalCost !== "" && packs > 0) {
            next.costPerPack = (tot / packs).toFixed(2);
          }
        }
        return next;
      })
    );
  };

  const applyProductToRow = (rowIdx: number, prod: Product) => {
    const currentRow = rows[rowIdx];
    const parsedPackSize = prod.pack_size ? parseFloat(prod.pack_size) : NaN;
    const packQty =
      !Number.isNaN(parsedPackSize) && parsedPackSize > 0
        ? String(parsedPackSize)
        : currentRow?.packSizeQty || "1000";
    const packs = Math.max(1, Number(currentRow?.packsOrdered) || 1);
    const defaultPerPackCost = Number(prod.cost_price) || 0;
    const defaultPerPackSale = Number(prod.sale_price) || 0;

    updateRow(rowIdx, {
      barcode: prod.barcode || currentRow?.barcode || "",
      productQuery: prod.name,
      matchedProduct: prod,
      category: prod.category || "General Store",
      unit: prod.unit || "ml",
      packSizeQty: packQty,
      costPerPack:
        defaultPerPackCost > 0 ? defaultPerPackCost.toFixed(2) : "",
      salePerPack:
        defaultPerPackSale > 0 ? defaultPerPackSale.toFixed(2) : "",
      rowTotalCost:
        defaultPerPackCost > 0
          ? (packs * defaultPerPackCost).toFixed(2)
          : "",
      expiryDate: prod.expiry_date || "",
    });
    setActiveSuggestionRow(null);
    setHighlightedSuggestionIdx(0);
    setTimeout(() => focusCell(rowIdx, 5), 0);
  };

  // Lookup by scanned barcode: if found, fill product & jump to Packs Qty; if new barcode, move to Product Name
  const handleBarcodeLookup = (rowIdx: number, codeValue: string) => {
    const trimmed = codeValue.trim();
    if (!trimmed) {
      focusCell(rowIdx, 1);
      return;
    }
    const found = products.find(
      (p) =>
        p.barcode?.toLowerCase() === trimmed.toLowerCase() ||
        p.sku?.toLowerCase() === trimmed.toLowerCase()
    );
    if (found) {
      applyProductToRow(rowIdx, found);
    } else {
      focusCell(rowIdx, 1);
    }
  };

  const addNewRowAndFocus = (afterRowIdx: number) => {
    const nextIdx = afterRowIdx + 1;
    setRows((prev) => {
      const copy = [...prev];
      copy.splice(nextIdx, 0, createEmptyRow());
      return copy;
    });
    setTimeout(() => {
      focusCell(nextIdx, 0);
      syncScrollBounds();
    }, 30);
  };

  const removeRow = (rowIdx: number) => {
    setRows((prev) => {
      if (prev.length === 1) return [createEmptyRow()];
      return prev.filter((_, i) => i !== rowIdx);
    });
  };

  const handleCellKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    rowIdx: number,
    colIdx: number
  ) => {
    const input = e.currentTarget;
    const suggestions =
      colIdx === 1 ? getSuggestionsForRow(rows[rowIdx].productQuery) : [];
    const showingSuggestions =
      colIdx === 1 && activeSuggestionRow === rowIdx && suggestions.length > 0;

    if (e.key === "ArrowDown") {
      if (showingSuggestions) {
        e.preventDefault();
        setHighlightedSuggestionIdx((prev) =>
          prev + 1 < suggestions.length ? prev + 1 : 0
        );
        return;
      }
      e.preventDefault();
      if (rowIdx + 1 < rows.length) {
        focusCell(rowIdx + 1, colIdx);
      } else {
        addNewRowAndFocus(rowIdx);
      }
      return;
    }

    if (e.key === "ArrowUp") {
      if (showingSuggestions) {
        e.preventDefault();
        setHighlightedSuggestionIdx((prev) =>
          prev - 1 >= 0 ? prev - 1 : suggestions.length - 1
        );
        return;
      }
      if (rowIdx - 1 >= 0) {
        e.preventDefault();
        focusCell(rowIdx - 1, colIdx);
      }
      return;
    }

    if (e.key === "ArrowRight") {
      if (input.type === "text" || input.type === "number") {
        const atEnd =
          input.selectionStart === null ||
          input.selectionStart === input.value.length;
        if (!atEnd) return;
      }
      e.preventDefault();
      if (colIdx + 1 < COLS_PER_ROW) {
        focusCell(rowIdx, colIdx + 1);
      } else {
        addNewRowAndFocus(rowIdx);
      }
      return;
    }

    if (e.key === "ArrowLeft") {
      if (input.type === "text" || input.type === "number") {
        const atStart =
          input.selectionStart === null || input.selectionStart === 0;
        if (!atStart) return;
      }
      if (colIdx - 1 >= 0) {
        e.preventDefault();
        focusCell(rowIdx, colIdx - 1);
      }
      return;
    }

    if (e.key === "Enter") {
      e.preventDefault();
      if (colIdx === 0) {
        handleBarcodeLookup(rowIdx, rows[rowIdx].barcode);
        return;
      }
      if (showingSuggestions) {
        const chosen =
          suggestions[highlightedSuggestionIdx] || suggestions[0];
        if (chosen) {
          applyProductToRow(rowIdx, chosen);
          return;
        }
      }
      if (colIdx + 1 < COLS_PER_ROW) {
        focusCell(rowIdx, colIdx + 1);
      } else {
        addNewRowAndFocus(rowIdx);
      }
    }
  };

  const computedRows = useMemo(() => {
    return rows.map((r) => {
      const packSizeNum = Math.max(0.001, Number(r.packSizeQty) || 1);
      const packsNum = Math.max(0, Number(r.packsOrdered) || 0);
      const totalStockUnits = packsNum * packSizeNum;

      const perPackCostNum = Math.max(0, Number(r.costPerPack) || 0);
      const rowCostNum =
        r.rowTotalCost !== ""
          ? Math.max(0, Number(r.rowTotalCost) || 0)
          : packsNum * perPackCostNum;

      const perPackSaleNum = Math.max(0, Number(r.salePerPack) || 0);
      const rowSaleTotal = packsNum * perPackSaleNum;
      const rowProfit = rowSaleTotal - rowCostNum;

      const unitCostPerBase =
        totalStockUnits > 0 ? rowCostNum / totalStockUnits : 0;
      const unitSalePerBase =
        totalStockUnits > 0 ? rowSaleTotal / totalStockUnits : 0;

      return {
        ...r,
        packSizeNum,
        packsNum,
        totalStockUnits,
        perPackCostNum,
        rowCostNum,
        perPackSaleNum,
        rowSaleTotal,
        rowProfit,
        unitCostPerBase,
        unitSalePerBase,
      };
    });
  }, [rows]);

  const columnTotals = useMemo(() => {
    return computedRows.reduce(
      (acc, r) => {
        if (!r.productQuery.trim() && !r.barcode.trim()) return acc;
        return {
          packs: acc.packs + r.packsNum,
          stock: acc.stock + r.totalStockUnits,
          cost: acc.cost + r.rowCostNum,
          sale: acc.sale + r.rowSaleTotal,
          profit: acc.profit + r.rowProfit,
        };
      },
      { packs: 0, stock: 0, cost: 0, sale: 0, profit: 0 }
    );
  }, [computedRows]);

  const grandTotal = columnTotals.cost;

  useEffect(() => {
    setPaidAmount(grandTotal.toFixed(2));
  }, [grandTotal]);

  const handleSavePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    const activeRows = computedRows.filter(
      (r) => r.productQuery.trim() && r.totalStockUnits > 0
    );

    if (activeRows.length === 0) {
      alert("Enter at least one product with packs and volume/weight.");
      return;
    }
    if (!operatorName.trim()) {
      alert("Enter the operator name recording this bill.");
      return;
    }

    setSubmitting(true);

    const resolvedItems: {
      product_id: string;
      qty: number;
      unit_cost: number;
      expiry_date: string | null;
      line_total: number;
    }[] = [];

    for (const r of activeRows) {
      const cleanBarcode = r.barcode.trim() || null;
      let prod =
        r.matchedProduct ||
        products.find(
          (p) =>
            (cleanBarcode &&
              p.barcode?.toLowerCase() === cleanBarcode.toLowerCase()) ||
            p.name.toLowerCase() === r.productQuery.trim().toLowerCase()
        ) ||
        null;

      if (!prod) {
        const { data: createdProd, error: createErr } = await supabase
          .from("products")
          .insert({
            barcode: cleanBarcode,
            name: r.productQuery.trim(),
            category: r.category.trim() || "General Store",
            unit: r.unit.trim() || "ml",
            pack_size: `${r.packSizeNum} ${r.unit.trim() || "ml"}`,
            cost_price: r.unitCostPerBase,
            wholesale_price: r.unitCostPerBase,
            sale_price: r.unitSalePerBase,
            qty_on_hand: 0,
            min_stock_alert: 500,
            expiry_date: r.expiryDate || null,
          })
          .select()
          .single();

        if (createErr || !createdProd) {
          setSubmitting(false);
          alert(
            `Could not register "${r.productQuery}": ${
              createErr?.message || "Unknown error"
            }`
          );
          return;
        }
        prod = createdProd as Product;
      } else {
        const updatePayload: { sale_price?: number; barcode?: string } = {};
        if (r.unitSalePerBase > 0) updatePayload.sale_price = r.unitSalePerBase;
        if (cleanBarcode && !prod.barcode) updatePayload.barcode = cleanBarcode;
        if (Object.keys(updatePayload).length > 0) {
          await supabase
            .from("products")
            .update(updatePayload)
            .eq("id", prod.id);
        }
      }

      if (
        txType === "purchase_return" &&
        r.totalStockUnits > Number(prod.qty_on_hand)
      ) {
        setSubmitting(false);
        alert(
          `Cannot return ${r.totalStockUnits} ${prod.unit} of "${prod.name}". Available stock is ${prod.qty_on_hand}.`
        );
        return;
      }

      resolvedItems.push({
        product_id: prod.id,
        qty: r.totalStockUnits,
        unit_cost: r.unitCostPerBase,
        expiry_date: r.expiryDate || null,
        line_total: r.rowCostNum,
      });
    }

    const billCode = `PUR-${(history.length + 1)
      .toString()
      .padStart(4, "0")}-${activeRows.length}`;
    const finalBillNo = billNo.trim() || billCode;
    const paidNum =
      paymentMethod === "credit" ? 0 : Math.max(0, Number(paidAmount) || 0);

    const { data: purData, error: purErr } = await supabase
      .from("purchases")
      .insert({
        bill_no: finalBillNo,
        supplier_name: supplierName.trim() || "Cash Supplier",
        operator_name: operatorName.trim(),
        transaction_type: txType,
        total: grandTotal,
        paid_amount: paidNum,
        payment_method: paymentMethod,
        notes: notes.trim() || null,
      })
      .select()
      .single();

    if (purErr || !purData) {
      setSubmitting(false);
      alert(`Failed to save bill: ${purErr?.message}`);
      return;
    }

    const itemsPayload = resolvedItems.map((item) => ({
      ...item,
      purchase_id: purData.id,
    }));

    const { error: itemErr } = await supabase
      .from("purchase_items")
      .insert(itemsPayload);

    setSubmitting(false);

    if (itemErr) {
      alert(`Error saving items: ${itemErr.message}`);
      return;
    }

    setRows([createEmptyRow()]);
    setBillNo("");
    setNotes("");
    alert(
      txType === "purchase"
        ? `Bill ${finalBillNo} saved. Stock increased by ${columnTotals.stock} units; expected gross profit: ${columnTotals.profit.toFixed(2)}.`
        : `Return ${finalBillNo} saved. Stock deducted by ${columnTotals.stock} units.`
    );
    await loadAll();
  };

  // Search past sales by Invoice #, Customer Name, or Phone Number for Sale Return
  const handleLookupSale = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const q = lookupQuery.trim();
    if (!q) {
      setMatchedSales([]);
      return;
    }

    setLookupLoading(true);
    const { data } = await supabase
      .from("sales")
      .select(
        `
        id,
        invoice_no,
        customer_name,
        customer_phone,
        operator_name,
        total,
        payment_method,
        created_at,
        sale_items (
          id,
          product_id,
          qty,
          unit_cost,
          unit_price,
          line_total,
          products ( name, unit )
        )
      `
      )
      .eq("transaction_type", "sale")
      .or(
        `invoice_no.ilike.%${q}%,customer_name.ilike.%${q}%,customer_phone.ilike.%${q}%`
      )
      .order("created_at", { ascending: false })
      .limit(10);

    setMatchedSales((data as unknown as MatchedSale[]) ?? []);
    setLookupLoading(false);
  };

  const handleConfirmSaleReturn = async (sale: MatchedSale) => {
    if (!sale.sale_items || sale.sale_items.length === 0) {
      alert("This invoice has no items to return.");
      return;
    }

    setReturningSaleId(sale.id);
    const returnNo = `RET-${sale.invoice_no}`;

    const { data: retSale, error: retErr } = await supabase
      .from("sales")
      .insert({
        invoice_no: returnNo,
        customer_name: sale.customer_name,
        customer_phone: sale.customer_phone,
        operator_name: operatorName.trim() || "Store Manager",
        transaction_type: "sale_return",
        returned_from_sale_id: sale.id,
        subtotal: sale.total,
        discount: 0,
        total: sale.total,
        paid_amount: sale.total,
        payment_method: sale.payment_method,
        notes: `Return fetched for ${sale.invoice_no}`,
      })
      .select()
      .single();

    if (retErr || !retSale) {
      setReturningSaleId(null);
      alert(`Return failed: ${retErr?.message}`);
      return;
    }

    const returnItems = sale.sale_items.map((item) => ({
      sale_id: retSale.id,
      product_id: item.product_id,
      qty: item.qty,
      unit_cost: item.unit_cost,
      unit_price: item.unit_price,
      line_total: item.line_total,
    }));

    const { error: itemsErr } = await supabase
      .from("sale_items")
      .insert(returnItems);

    setReturningSaleId(null);

    if (itemsErr) {
      alert(`Error restoring stock: ${itemsErr.message}`);
      return;
    }

    alert(
      `Return ${returnNo} completed for ${sale.invoice_no}. Returned items have been added back to inventory stock.`
    );
    await loadAll();
    await handleLookupSale();
  };

  const handleDelete = async (rec: PurchaseRecord) => {
    const ok = window.confirm(
      `Delete ${rec.bill_no}? Inventory stock will be reversed automatically.`
    );
    if (!ok) return;

    const { error } = await supabase.from("purchases").delete().eq("id", rec.id);
    if (error) {
      alert(`Delete failed: ${error.message}`);
      return;
    }
    setHistory((prev) => prev.filter((item) => item.id !== rec.id));
    await loadAll();
  };

  const handleUpdateEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSavingEdit(true);

    const { error } = await supabase
      .from("purchases")
      .update({
        supplier_name: editing.supplier_name.trim() || "Cash Supplier",
        operator_name: editing.operator_name.trim() || "Admin",
        paid_amount: Number(editing.paid_amount) || 0,
        payment_method: editing.payment_method,
        notes: editing.notes?.trim() || null,
      })
      .eq("id", editing.id);

    setSavingEdit(false);
    if (error) {
      alert(`Update failed: ${error.message}`);
      return;
    }
    setHistory((prev) => prev.map((r) => (r.id === editing.id ? editing : r)));
    setEditing(null);
  };

  const filteredHistory = useMemo(() => {
    if (!search.trim()) return history;
    const q = search.toLowerCase();
    return history.filter(
      (h) =>
        h.bill_no.toLowerCase().includes(q) ||
        h.supplier_name.toLowerCase().includes(q) ||
        h.operator_name.toLowerCase().includes(q)
    );
  }, [history, search]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Purchases & Barcode Stock Grid
          </h1>
          <p className="text-sm text-slate-500">
            Scan or enter barcodes for fast stock intake, pricing & profit calculation
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowReturnLookup((prev) => !prev)}
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition sm:text-sm ${
              showReturnLookup
                ? "border-amber-600 bg-amber-600 text-white"
                : "border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
            }`}
          >
            <FileSearch className="h-4 w-4" />
            Return Lookup
          </button>

          <Link
            href="/inventory/add"
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 sm:text-sm"
          >
            <Plus className="h-4 w-4" />
            Add Catalog Item
          </Link>
        </div>
      </div>

      {/* Expected Profit & Cost Summary Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-[11px] font-semibold uppercase text-slate-500">
            Purchase Cost (Total)
          </p>
          <p className="mt-1 text-xl font-bold text-slate-900">
            {columnTotals.cost.toFixed(2)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-[11px] font-semibold uppercase text-slate-500">
            Expected Sale Value
          </p>
          <p className="mt-1 text-xl font-bold text-blue-700">
            {columnTotals.sale.toFixed(2)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="flex items-center gap-1 text-[11px] font-semibold uppercase text-slate-500">
            <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
            Expected Gross Profit
          </p>
          <p
            className={`mt-1 text-xl font-bold ${
              columnTotals.profit >= 0 ? "text-emerald-700" : "text-rose-600"
            }`}
          >
            {columnTotals.profit >= 0 ? "+" : ""}
            {columnTotals.profit.toFixed(2)}
          </p>
        </div>
      </div>

      {/* Customer Return Lookup Panel */}
      {showReturnLookup && (
        <div className="space-y-4 rounded-2xl border border-amber-200 bg-amber-50/60 p-4 shadow-xs sm:p-6">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <RotateCcw className="h-4 w-4 text-amber-700" />
                Fetch Sold Products by Invoice #, Customer Name, or Phone
              </h2>
              <p className="text-xs text-slate-600">
                Confirming a return restores sold quantities directly into inventory stock.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowReturnLookup(false)}
              className="rounded-lg p-1 text-slate-500 hover:bg-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form
            onSubmit={handleLookupSale}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <input
              type="text"
              value={lookupQuery}
              onChange={(e) => setLookupQuery(e.target.value)}
              placeholder="Enter Invoice #, Customer Name, or Phone Number..."
              className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
            />
            <button
              type="submit"
              disabled={lookupLoading}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
            >
              <Search className="h-4 w-4" />
              {lookupLoading ? "Searching..." : "Fetch Sale"}
            </button>
          </form>

          {matchedSales.length > 0 && (
            <div className="space-y-3">
              {matchedSales.map((sale) => (
                <div
                  key={sale.id}
                  className="rounded-xl border border-slate-200 bg-white p-4"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          {sale.invoice_no}
                        </span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                          {sale.customer_name}
                        </span>
                        {sale.customer_phone && (
                          <span className="text-xs text-slate-500">
                            {sale.customer_phone}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {new Date(sale.created_at).toLocaleString()} · Operator:{" "}
                        <strong>{sale.operator_name}</strong> · Total:{" "}
                        <strong>{Number(sale.total).toFixed(2)}</strong>
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={returningSaleId === sale.id}
                      onClick={() => handleConfirmSaleReturn(sale)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {returningSaleId === sale.id
                        ? "Restocking..."
                        : "Return Items (+Stock)"}
                    </button>
                  </div>

                  <div className="mt-3 divide-y divide-slate-100 rounded-lg bg-slate-50 px-3 py-2 text-xs">
                    {sale.sale_items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between py-1"
                      >
                        <span className="font-medium text-slate-800">
                          {item.products?.name || "Product"} × {item.qty}{" "}
                          {item.products?.unit || "pcs"}
                        </span>
                        <span className="text-slate-600">
                          @ {Number(item.unit_price).toFixed(2)} ={" "}
                          <strong className="text-slate-900">
                            {Number(item.line_total).toFixed(2)}
                          </strong>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main Excel-Style Purchase Form */}
      <form
        onSubmit={handleSavePurchase}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6"
      >
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
              <Truck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Bulk Purchase, Barcode & Profit Sheet
              </h2>
              <p className="flex items-center gap-1.5 text-xs text-slate-500">
                <Keyboard className="h-3.5 w-3.5 text-slate-400" />
                Scan barcode + <strong>Enter</strong> to match product; use{" "}
                <strong>← / → / ↑ / ↓</strong> to navigate
              </p>
            </div>
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => {
                setTxType("purchase");
                setRows([createEmptyRow()]);
              }}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                txType === "purchase"
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:bg-white"
              }`}
            >
              Stock Purchase (+Stock)
            </button>
            <button
              type="button"
              onClick={() => {
                setTxType("purchase_return");
                setRows([createEmptyRow()]);
              }}
              className={`inline-flex items-center gap-1 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                txType === "purchase_return"
                  ? "bg-amber-600 text-white"
                  : "text-amber-700 hover:bg-amber-50"
              }`}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Purchase Return (-Stock)
            </button>
          </div>
        </div>

        {/* Bill Header Row */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Bill / Invoice #
            </label>
            <input
              type="text"
              value={billNo}
              onChange={(e) => setBillNo(e.target.value)}
              placeholder="Auto-generated if blank"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Supplier Name *
            </label>
            <input
              type="text"
              required
              value={supplierName}
              onChange={(e) => setSupplierName(e.target.value)}
              placeholder="e.g. Nawaz Traders"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Received By (Operator) *
            </label>
            <input
              type="text"
              required
              value={operatorName}
              onChange={(e) => setOperatorName(e.target.value)}
              placeholder="Operator name"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Payment Method
            </label>
            <input
              type="text"
              list="payment-methods-list"
              value={paymentMethod}
              onChange={(e) =>
                setPaymentMethod(
                  (e.target.value.toLowerCase() as "cash" | "bank" | "credit") ||
                    "cash"
                )
              }
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
            />
            <datalist id="payment-methods-list">
              <option value="cash" />
              <option value="bank" />
              <option value="credit" />
            </datalist>
          </div>
        </div>

        {/* Horizontal & Vertical Slider Controls */}
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 sm:grid-cols-2">
          <div className="flex items-center gap-2.5">
            <MoveHorizontal className="h-4 w-4 shrink-0 text-slate-500" />
            <span className="text-[11px] font-semibold text-slate-600">
              Horizontal
            </span>
            <input
              type="range"
              min={0}
              max={scrollBounds.maxLeft}
              value={scrollPos.left}
              onChange={(e) => handleHorizontalSlider(Number(e.target.value))}
              className="h-1.5 flex-1 cursor-pointer accent-slate-900"
              aria-label="Horizontal grid slider"
            />
          </div>

          <div className="flex items-center gap-2.5">
            <MoveVertical className="h-4 w-4 shrink-0 text-slate-500" />
            <span className="text-[11px] font-semibold text-slate-600">
              Vertical
            </span>
            <input
              type="range"
              min={0}
              max={scrollBounds.maxTop}
              value={scrollPos.top}
              onChange={(e) => handleVerticalSlider(Number(e.target.value))}
              className="h-1.5 flex-1 cursor-pointer accent-slate-900"
              aria-label="Vertical grid slider"
            />
          </div>
        </div>

        {/* Excel-Style Scrollable Grid with Barcode Column */}
        <div
          ref={gridContainerRef}
          onScroll={syncScrollBounds}
          className="max-h-[420px] overflow-auto rounded-xl border border-slate-300"
        >
          <table className="w-full min-w-[1300px] border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10 bg-slate-100">
              <tr className="border-b border-slate-300 font-bold text-slate-700">
                <th className="w-9 border-r border-slate-300 px-2 py-2.5 text-center">
                  #
                </th>
                <th className="w-36 border-r border-slate-300 px-2.5 py-2.5">
                  <span className="inline-flex items-center gap-1">
                    <Barcode className="h-3.5 w-3.5 text-slate-500" />
                    Barcode
                  </span>
                </th>
                <th className="w-44 border-r border-slate-300 px-2.5 py-2.5">
                  Product Name
                </th>
                <th className="w-28 border-r border-slate-300 px-2.5 py-2.5">
                  Category
                </th>
                <th className="w-20 border-r border-slate-300 px-2.5 py-2.5">
                  Unit
                </th>
                <th className="w-24 border-r border-slate-300 px-2.5 py-2.5">
                  Pack Size
                </th>
                <th className="w-20 border-r border-slate-300 px-2.5 py-2.5">
                  Packs Qty
                </th>
                <th className="w-24 border-r border-slate-300 px-2.5 py-2.5">
                  Cost / Pack
                </th>
                <th className="w-24 border-r border-slate-300 px-2.5 py-2.5">
                  Sale / Pack
                </th>
                <th className="w-28 border-r border-slate-300 px-2.5 py-2.5">
                  Row Cost
                </th>
                <th className="w-28 border-r border-slate-300 px-2.5 py-2.5">
                  Expiry
                </th>
                <th className="w-36 border-r border-slate-300 px-2.5 py-2.5 text-right">
                  Stock & Row Profit
                </th>
                <th className="w-10 px-2 py-2.5 text-center">Del</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {computedRows.map((row, rIdx) => {
                if (!cellRefs.current[rIdx]) cellRefs.current[rIdx] = [];
                const suggestions = getSuggestionsForRow(row.productQuery);
                const showPop =
                  activeSuggestionRow === rIdx && suggestions.length > 0;

                return (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="border-r border-slate-200 bg-slate-50/60 px-2 py-1.5 text-center font-semibold text-slate-500">
                      {rIdx + 1}
                    </td>

                    {/* Col 0: Barcode */}
                    <td className="border-r border-slate-200 p-1">
                      <input
                        ref={(el) => {
                          cellRefs.current[rIdx][0] = el;
                        }}
                        type="text"
                        value={row.barcode}
                        onChange={(e) => {
                          const val = e.target.value;
                          const matched = products.find(
                            (p) =>
                              p.barcode &&
                              p.barcode.toLowerCase() ===
                                val.trim().toLowerCase()
                          );
                          if (matched) {
                            applyProductToRow(rIdx, matched);
                          } else {
                            updateRow(rIdx, { barcode: val });
                          }
                        }}
                        onKeyDown={(e) => handleCellKeyDown(e, rIdx, 0)}
                        placeholder="Scan / enter barcode"
                        className="w-full rounded border border-transparent px-2 py-1.5 font-mono text-xs text-slate-800 focus:border-slate-900 focus:bg-white focus:outline-none"
                      />
                    </td>

                    {/* Col 1: Product Name */}
                    <td className="relative border-r border-slate-200 p-1">
                      <input
                        ref={(el) => {
                          cellRefs.current[rIdx][1] = el;
                        }}
                        type="text"
                        value={row.productQuery}
                        onFocus={() => {
                          setActiveSuggestionRow(rIdx);
                          setHighlightedSuggestionIdx(0);
                        }}
                        onBlur={() => {
                          setTimeout(() => {
                            setActiveSuggestionRow((curr) =>
                              curr === rIdx ? null : curr
                            );
                          }, 150);
                        }}
                        onChange={(e) => {
                          updateRow(rIdx, {
                            productQuery: e.target.value,
                            matchedProduct: null,
                          });
                          setActiveSuggestionRow(rIdx);
                          setHighlightedSuggestionIdx(0);
                        }}
                        onKeyDown={(e) => handleCellKeyDown(e, rIdx, 1)}
                        placeholder="e.g. Cooking Oil / Ghee"
                        className="w-full rounded border border-transparent px-2 py-1.5 text-xs font-medium text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
                      />
                      {showPop && (
                        <div className="fixed z-40 mt-0.5 w-64 rounded-xl border border-slate-200 bg-white shadow-xl">
                          {suggestions.map((s, sIdx) => (
                            <button
                              key={s.id}
                              type="button"
                              onMouseDown={() => applyProductToRow(rIdx, s)}
                              className={`flex w-full items-center justify-between border-b border-slate-100 px-3 py-2 text-left text-xs last:border-b-0 ${
                                sIdx === highlightedSuggestionIdx
                                  ? "bg-slate-900 text-white"
                                  : "text-slate-800 hover:bg-slate-50"
                              }`}
                            >
                              <div>
                                <p className="font-semibold">{s.name}</p>
                                <p
                                  className={`text-[10px] ${
                                    sIdx === highlightedSuggestionIdx
                                      ? "text-slate-300"
                                      : "text-slate-500"
                                  }`}
                                >
                                  {s.barcode ? `${s.barcode} · ` : ""}Cost:{" "}
                                  {Number(s.cost_price).toFixed(2)} · Sale:{" "}
                                  {Number(s.sale_price).toFixed(2)}
                                </p>
                              </div>
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-800">
                                {Number(s.qty_on_hand)} {s.unit}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </td>

                    {/* Col 2: Category */}
                    <td className="border-r border-slate-200 p-1">
                      <input
                        ref={(el) => {
                          cellRefs.current[rIdx][2] = el;
                        }}
                        type="text"
                        value={row.category}
                        onChange={(e) =>
                          updateRow(rIdx, { category: e.target.value })
                        }
                        onKeyDown={(e) => handleCellKeyDown(e, rIdx, 2)}
                        className="w-full rounded border border-transparent px-2 py-1.5 text-xs text-slate-700 focus:border-slate-900 focus:bg-white focus:outline-none"
                      />
                    </td>

                    {/* Col 3: Unit */}
                    <td className="border-r border-slate-200 p-1">
                      <input
                        ref={(el) => {
                          cellRefs.current[rIdx][3] = el;
                        }}
                        type="text"
                        list="unit-suggestions"
                        value={row.unit}
                        onChange={(e) =>
                          updateRow(rIdx, { unit: e.target.value })
                        }
                        onKeyDown={(e) => handleCellKeyDown(e, rIdx, 3)}
                        className="w-full rounded border border-transparent px-2 py-1.5 text-xs text-slate-700 focus:border-slate-900 focus:bg-white focus:outline-none"
                      />
                    </td>

                    {/* Col 4: Pack Size */}
                    <td className="border-r border-slate-200 p-1">
                      <input
                        ref={(el) => {
                          cellRefs.current[rIdx][4] = el;
                        }}
                        type="number"
                        step="0.001"
                        min="0.001"
                        value={row.packSizeQty}
                        onChange={(e) =>
                          updateRow(rIdx, { packSizeQty: e.target.value })
                        }
                        onKeyDown={(e) => handleCellKeyDown(e, rIdx, 4)}
                        className="w-full rounded border border-transparent px-2 py-1.5 text-xs text-slate-700 focus:border-slate-900 focus:bg-white focus:outline-none"
                      />
                    </td>

                    {/* Col 5: Packs Ordered */}
                    <td className="border-r border-slate-200 p-1">
                      <input
                        ref={(el) => {
                          cellRefs.current[rIdx][5] = el;
                        }}
                        type="number"
                        step="0.001"
                        min="0"
                        value={row.packsOrdered}
                        onChange={(e) =>
                          updateRow(rIdx, { packsOrdered: e.target.value })
                        }
                        onKeyDown={(e) => handleCellKeyDown(e, rIdx, 5)}
                        className="w-full rounded border border-transparent px-2 py-1.5 text-xs font-semibold text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
                      />
                    </td>

                    {/* Col 6: Cost Per Pack */}
                    <td className="border-r border-slate-200 p-1">
                      <input
                        ref={(el) => {
                          cellRefs.current[rIdx][6] = el;
                        }}
                        type="number"
                        step="0.01"
                        min="0"
                        value={row.costPerPack}
                        onChange={(e) =>
                          updateRow(rIdx, { costPerPack: e.target.value })
                        }
                        onKeyDown={(e) => handleCellKeyDown(e, rIdx, 6)}
                        placeholder="0.00"
                        className="w-full rounded border border-transparent px-2 py-1.5 text-xs font-semibold text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
                      />
                    </td>

                    {/* Col 7: Sale Price Per Pack */}
                    <td className="border-r border-slate-200 p-1">
                      <input
                        ref={(el) => {
                          cellRefs.current[rIdx][7] = el;
                        }}
                        type="number"
                        step="0.01"
                        min="0"
                        value={row.salePerPack}
                        onChange={(e) =>
                          updateRow(rIdx, { salePerPack: e.target.value })
                        }
                        onKeyDown={(e) => handleCellKeyDown(e, rIdx, 7)}
                        placeholder="0.00"
                        className="w-full rounded border border-transparent px-2 py-1.5 text-xs font-semibold text-blue-800 focus:border-slate-900 focus:bg-white focus:outline-none"
                      />
                    </td>

                    {/* Col 8: Row Total Cost */}
                    <td className="border-r border-slate-200 p-1">
                      <input
                        ref={(el) => {
                          cellRefs.current[rIdx][8] = el;
                        }}
                        type="number"
                        step="0.01"
                        min="0"
                        value={row.rowTotalCost}
                        onChange={(e) =>
                          updateRow(rIdx, { rowTotalCost: e.target.value })
                        }
                        onKeyDown={(e) => handleCellKeyDown(e, rIdx, 8)}
                        placeholder="0.00"
                        className="w-full rounded border border-transparent px-2 py-1.5 text-xs font-bold text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
                      />
                    </td>

                    {/* Col 9: Expiry Date */}
                    <td className="border-r border-slate-200 p-1">
                      <input
                        ref={(el) => {
                          cellRefs.current[rIdx][9] = el;
                        }}
                        type="date"
                        value={row.expiryDate}
                        onChange={(e) =>
                          updateRow(rIdx, { expiryDate: e.target.value })
                        }
                        onKeyDown={(e) => handleCellKeyDown(e, rIdx, 9)}
                        className="w-full rounded border border-transparent px-1.5 py-1 text-xs text-slate-700 focus:border-slate-900 focus:bg-white focus:outline-none"
                      />
                    </td>

                    {/* Row-wise Stock & Expected Profit */}
                    <td className="border-r border-slate-200 px-2.5 py-1.5 text-right text-[11px]">
                      <div className="font-bold text-slate-900">
                        {row.totalStockUnits} {row.unit}
                      </div>
                      <div
                        className={`font-semibold ${
                          row.rowProfit >= 0
                            ? "text-emerald-700"
                            : "text-rose-600"
                        }`}
                      >
                        Profit: {row.rowProfit >= 0 ? "+" : ""}
                        {row.rowProfit.toFixed(2)}
                      </div>
                    </td>

                    <td className="px-1.5 py-1.5 text-center">
                      <button
                        type="button"
                        onClick={() => removeRow(rIdx)}
                        className="rounded p-1 text-rose-600 hover:bg-rose-50"
                        aria-label="Remove row"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>

            {/* Column-wise Totals Row */}
            <tfoot className="sticky bottom-0 z-10 border-t-2 border-slate-300 bg-slate-100 font-bold text-slate-900">
              <tr>
                <td
                  colSpan={6}
                  className="border-r border-slate-300 px-3 py-2 text-right text-xs"
                >
                  Column Totals:
                </td>
                <td className="border-r border-slate-300 px-2.5 py-2 text-xs">
                  {columnTotals.packs} packs
                </td>
                <td className="border-r border-slate-300 px-2.5 py-2 text-xs text-slate-500">
                  —
                </td>
                <td className="border-r border-slate-300 px-2.5 py-2 text-xs text-blue-800">
                  Sale: {columnTotals.sale.toFixed(2)}
                </td>
                <td className="border-r border-slate-300 px-2.5 py-2 text-xs text-slate-900">
                  Cost: {columnTotals.cost.toFixed(2)}
                </td>
                <td className="border-r border-slate-300 px-2.5 py-2 text-xs text-slate-500">
                  —
                </td>
                <td className="border-r border-slate-300 px-2.5 py-2 text-right text-xs">
                  <div>{columnTotals.stock} units</div>
                  <div
                    className={
                      columnTotals.profit >= 0
                        ? "text-emerald-700"
                        : "text-rose-600"
                    }
                  >
                    Profit: {columnTotals.profit >= 0 ? "+" : ""}
                    {columnTotals.profit.toFixed(2)}
                  </div>
                </td>
                <td />
              </tr>
            </tfoot>
          </table>

          <datalist id="unit-suggestions">
            <option value="ml" />
            <option value="g" />
            <option value="kg" />
            <option value="L" />
            <option value="pcs" />
            <option value="pack" />
          </datalist>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => addNewRowAndFocus(rows.length - 1)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Row
          </button>

          <p className="text-xs text-slate-500">
            Row Profit = <strong>(Sale / Pack − Cost / Pack) × Packs Qty</strong>.
          </p>
        </div>

        {/* Settlement & Confirm Row */}
        <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Amount Paid
            </label>
            <input
              type="number"
              step="0.01"
              disabled={paymentMethod === "credit"}
              value={paymentMethod === "credit" ? "0.00" : paidAmount}
              onChange={(e) => setPaidAmount(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm disabled:bg-slate-100"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700">
              Delivery / Audit Notes
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional bulk bill notes..."
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="flex flex-col justify-end">
            <button
              type="submit"
              disabled={submitting}
              className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition disabled:opacity-50 ${
                txType === "purchase"
                  ? "bg-slate-900 hover:bg-slate-800"
                  : "bg-amber-600 hover:bg-amber-700"
              }`}
            >
              <CheckCircle2 className="h-4 w-4" />
              {submitting
                ? "Saving..."
                : `${
                    txType === "purchase" ? "Confirm Stock In" : "Confirm Return"
                  } (${grandTotal.toFixed(2)})`}
            </button>
          </div>
        </div>
      </form>

      {/* Purchase & Stock Intake History */}
      <div className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-bold text-slate-900">
            Purchase & Stock Intake History
          </h2>
          <div className="relative w-full sm:w-72">
            <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search bill #, supplier, operator..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm"
            />
          </div>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            Loading purchase bills...
          </div>
        ) : filteredHistory.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            No purchase records found yet.
          </div>
        ) : (
          filteredHistory.map((rec) => {
            const dt = new Date(rec.created_at);
            const isReturn = rec.transaction_type === "purchase_return";
            return (
              <div
                key={rec.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900">
                        {rec.bill_no}
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                          isReturn
                            ? "bg-amber-50 text-amber-700 ring-1 ring-amber-200"
                            : "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                        }`}
                      >
                        {isReturn
                          ? "PURCHASE RETURN (-Stock)"
                          : "STOCK RECEIVED (+Stock)"}
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] uppercase text-slate-600">
                        {rec.payment_method}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        {dt.toLocaleDateString()} ·{" "}
                        {dt.toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                      <span>
                        Supplier: <strong>{rec.supplier_name}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
                        Received by: <strong>{rec.operator_name}</strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
                    <div className="text-left sm:text-right">
                      <p className="text-base font-bold text-slate-900">
                        {Number(rec.total).toFixed(2)}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Paid: {Number(rec.paid_amount).toFixed(2)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditing({ ...rec })}
                        className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(rec)}
                        className="rounded-lg border border-rose-200 p-2 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {rec.purchase_items && rec.purchase_items.length > 0 && (
                  <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                    {rec.purchase_items.map((item) => (
                      <div
                        key={item.id}
                        className="flex justify-between py-0.5"
                      >
                        <span>
                          {item.products?.barcode ? `[${item.products.barcode}] ` : ""}
                          {item.products?.name || "Item"} × {item.qty}{" "}
                          {item.products?.unit || ""} @ Cost{" "}
                          {Number(item.unit_cost).toFixed(2)}
                          {item.expiry_date ? ` (Exp: ${item.expiry_date})` : ""}
                        </span>
                        <span className="font-medium text-slate-800">
                          {Number(item.line_total).toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Edit Purchase Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4">
          <form
            onSubmit={handleUpdateEdit}
            className="w-full max-w-md space-y-3 rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Edit {editing.bill_no}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg p-1 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Supplier Name
              </label>
              <input
                type="text"
                value={editing.supplier_name}
                onChange={(e) =>
                  setEditing({ ...editing, supplier_name: e.target.value })
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Operator Name
              </label>
              <input
                type="text"
                value={editing.operator_name}
                onChange={(e) =>
                  setEditing({ ...editing, operator_name: e.target.value })
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Payment Method
                </label>
                <input
                  type="text"
                  value={editing.payment_method}
                  onChange={(e) =>
                    setEditing({ ...editing, payment_method: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Paid Amount
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={editing.paid_amount}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      paid_amount: Number(e.target.value),
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white"
              >
                {savingEdit ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}