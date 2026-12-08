"use client";

import { useParams } from "next/navigation";
import ProductForm from "../../../../components/admin/ProductForm";
import { PageHeader } from "../../../../components/admin/ui";
import { ErrorState } from "../../../../components/ui/States";
import { Skeleton } from "../../../../components/Skeletons";
import { useApi } from "../../../../hooks/useApi";
import type { AdminProduct } from "../../../../types";

export default function EditProduct() {
  const { id } = useParams<{ id: string }>();
  const { data, loading, error, reload } = useApi<AdminProduct>(`/api/admin/products/${id}/`);
  if (loading) return <Skeleton className="h-96 rounded-2xl" />;
  if (error || !data) return <ErrorState message={error ?? "Product not found."} onRetry={reload} />;
  return (
    <div>
      <PageHeader title={data.name} description="Edit product details, images and variations." />
      <ProductForm initial={data} />
    </div>
  );
}
