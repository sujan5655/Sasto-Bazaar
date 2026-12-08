"use client";

import ProductForm from "../../../../components/admin/ProductForm";
import { PageHeader } from "../../../../components/admin/ui";

export default function NewProduct() {
  return (
    <div>
      <PageHeader title="Add product" description="Create a new product for your shop." />
      <ProductForm />
    </div>
  );
}
