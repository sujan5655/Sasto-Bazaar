import Link from "next/link";
import {
  ArrowRight,
  ShoppingBag,
  Truck,
  ShieldCheck,
  RefreshCw,
  Star,
  Sparkles,
} from "lucide-react";
import type { Product } from "../../types";
import { formatPrice } from "../../utils/format";
import ProductImage from "../ProductImage";

export default function Hero({ featured }: { featured?: Product }) {
  return (
    <section className="relative overflow-hidden bg-[#FFF9EF]">
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-14 sm:px-8 lg:grid-cols-2 lg:gap-16 lg:py-20">
        {/* Left content */}
        <div className="relative z-10">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full bg-orange-100 px-4 py-2 text-sm font-semibold text-orange-700">
            <Sparkles size={16} />
            Your everyday shopping destination
          </div>

          <h1 className="max-w-xl text-5xl font-extrabold leading-[1.08] tracking-tight text-gray-900 sm:text-6xl lg:text-7xl">
            Everything You Need,
            <span className="block text-orange-500">All in One Place.</span>
          </h1>

          <p className="mt-6 max-w-lg text-lg leading-relaxed text-gray-600">
            Discover quality products at prices you'll love. Shop your favorites
            and get everything delivered right to your doorstep.
          </p>

          <div className="mt-8 flex flex-wrap gap-4">
            <Link
              href="/#products"
              className="inline-flex h-14 items-center gap-3 rounded-xl bg-orange-500 px-8 font-bold text-white shadow-lg shadow-orange-500/20 transition hover:-translate-y-1 hover:bg-orange-600"
            >
              Shop Now
              <ArrowRight size={19} />
            </Link>

            <Link
              href="/#categories"
              className="inline-flex h-14 items-center rounded-xl border border-gray-300 bg-white px-8 font-semibold text-gray-800 transition hover:border-orange-500 hover:text-orange-600"
            >
              Explore Categories
            </Link>
          </div>

          {/* Trust indicators */}
          <div className="mt-12 grid grid-cols-3 gap-4 border-t border-orange-200 pt-7">
            <div>
              <Truck size={23} className="mb-2 text-orange-500" />
              <p className="text-sm font-bold text-gray-900">Fast Delivery</p>
              <p className="mt-1 text-xs text-gray-500">To your doorstep</p>
            </div>

            <div>
              <ShieldCheck size={23} className="mb-2 text-orange-500" />
              <p className="text-sm font-bold text-gray-900">Secure Payment</p>
              <p className="mt-1 text-xs text-gray-500">Safe checkout</p>
            </div>

            <div>
              <RefreshCw size={23} className="mb-2 text-orange-500" />
              <p className="text-sm font-bold text-gray-900">Easy Returns</p>
              <p className="mt-1 text-xs text-gray-500">Hassle-free</p>
            </div>
          </div>
        </div>

        {/* Right product showcase */}
        <div className="relative mx-auto w-full max-w-xl">
          <div className="absolute -right-10 -top-10 h-72 w-72 rounded-full bg-orange-200/60 blur-3xl" />
          <div className="absolute -bottom-10 -left-10 h-72 w-72 rounded-full bg-yellow-200/60 blur-3xl" />

          <div className="relative flex aspect-square items-center justify-center overflow-hidden rounded-[2rem] bg-gradient-to-br from-orange-200 via-orange-100 to-yellow-100 p-8 sm:p-12">
            {/* Decorative circles */}
            <div className="absolute h-[80%] w-[80%] rounded-full border border-white/70" />
            <div className="absolute h-[65%] w-[65%] rounded-full border border-white/70" />

            {featured ? (
              <ProductImage
                src={featured.image}
                alt={featured.name}
                className="relative z-10 h-[80%] w-[80%] object-contain drop-shadow-2xl"
              />
            ) : (
              <ShoppingBag
                size={120}
                strokeWidth={1}
                className="relative z-10 text-orange-600"
              />
            )}

            {/* Offer badge */}
            <div className="absolute right-5 top-5 z-20 flex h-24 w-24 flex-col items-center justify-center rounded-full bg-orange-500 text-white shadow-xl sm:right-8 sm:top-8">
              <span className="text-xs font-medium">Special</span>
              <span className="text-xl font-extrabold">DEALS</span>
            </div>

            {/* Product information */}
            {featured && (
              <Link
                href={`/product/${featured.id}`}
                className="absolute bottom-5 left-5 right-5 z-20 flex items-center justify-between gap-3 rounded-2xl border border-white/70 bg-white/95 p-4 shadow-xl backdrop-blur sm:bottom-8 sm:left-8 sm:right-8"
              >
                <div className="min-w-0">
                  <div className="mb-1 flex items-center gap-1 text-xs font-semibold text-orange-500">
                    <Star size={13} fill="currentColor" />
                    FEATURED PRODUCT
                  </div>
                  <p className="truncate font-bold text-gray-900">
                    {featured.name}
                  </p>
                  <p className="mt-1 font-bold text-orange-600">
                    {formatPrice(featured.price)}
                  </p>
                </div>

                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-500 text-white">
                  <ArrowRight size={20} />
                </div>
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
