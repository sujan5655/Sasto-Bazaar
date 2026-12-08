"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Dumbbell, Lamp, Package, Shirt, Smartphone, Sofa, Sparkles, Watch, type LucideIcon } from "lucide-react";
import SectionHeading from "../SectionHeading";
import { api } from "../../utils/api";
import { imageUrl } from "../../utils/format";
import type { Category } from "../../types";

const TINTS = ["bg-marigold-100", "bg-ink-100", "bg-rhodo-100"];

// Pick a friendly icon from the category name; unknown names get a generic one.
const ICONS: [RegExp, LucideIcon][] = [
  [/fashion|cloth|wear|shirt/i, Shirt],
  [/electr|phone|gadget/i, Smartphone],
  [/home|house|furnit|wood|table/i, Sofa],
  [/beauty|perfume|care/i, Sparkles],
  [/sport|ball|fitness/i, Dumbbell],
  [/access|watch|iron/i, Watch],
  [/light|lamp|bulb/i, Lamp],
];
const iconFor = (name: string): LucideIcon => ICONS.find(([re]) => re.test(name))?.[1] ?? Package;

export default function FeaturedCategories({ active }: { active?: string | null }) {
  const [categories, setCategories] = useState<Category[]>([]);

  useEffect(() => {
    api
      .get<Category[]>("/api/categories/")
      .then(setCategories)
      .catch(() => setCategories([]));
  }, []);

  if (categories.length === 0) return null;

  return (
    <section id="categories" className="mx-auto max-w-6xl px-5 py-12">
      <SectionHeading
        title="Shop by category"
        description="Start with what you are looking for."
      />
      <ul className="grid grid-cols-3 gap-y-6 sm:grid-cols-6">
        {categories.slice(0, 6).map(({ id, name, slug, image }, i) => {
          const Icon = iconFor(name);
          const isActive = active?.toLowerCase() === name.toLowerCase() || active?.toLowerCase() === slug;
          return (
            <li key={id}>
              <Link
                href={`/?category=${encodeURIComponent(slug)}#products`}
                className="group flex flex-col items-center gap-3"
              >
                <span
                  className={`flex h-20 w-20 items-center justify-center overflow-hidden rounded-full transition duration-300 group-hover:-translate-y-1 group-hover:scale-105 ${TINTS[i % TINTS.length]} ${
                    isActive ? "ring-2 ring-ink ring-offset-2 ring-offset-paper" : ""
                  }`}
                >
                  {image ? (
                     
                    <img src={imageUrl(image)} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <Icon size={28} className="text-ink" strokeWidth={1.75} />
                  )}
                </span>
                <span className="text-sm font-semibold">{name}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
