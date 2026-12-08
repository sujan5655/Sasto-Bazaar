"use client";

import { Shapes } from "lucide-react";
import TaxonomyPage from "../../../components/admin/TaxonomyPage";

export default function AdminCategories() {
  return <TaxonomyPage kind="category" icon={Shapes} />;
}
