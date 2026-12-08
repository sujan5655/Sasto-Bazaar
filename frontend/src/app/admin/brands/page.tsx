"use client";

import { Tag } from "lucide-react";
import TaxonomyPage from "../../../components/admin/TaxonomyPage";

export default function AdminBrands() {
  return <TaxonomyPage kind="brand" icon={Tag} />;
}
