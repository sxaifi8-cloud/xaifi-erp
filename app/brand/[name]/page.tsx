// src/app/brand/[name]/page.tsx
import { Suspense } from "react";
import StorefrontPage from "../../store/page";

export default function BrandPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-xs text-slate-500">
          Loading store...
        </div>
      }
    >
      <StorefrontPage />
    </Suspense>
  );
}