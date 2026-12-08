import Link from "next/link";
import { Sparkles, Truck } from "lucide-react";

export default function PromoBanners() {
  return (
    <section
      aria-label="Promotions"
      className="mx-auto grid max-w-6xl gap-4 px-5 py-6 md:grid-cols-3 md:grid-rows-2"
    >
      {/* Sale */}
      <div className="relative overflow-hidden rounded-[2rem] bg-ink p-8 text-white md:col-span-2 md:row-span-2 md:p-12">
        <div className="absolute -bottom-14 -right-14 h-40 w-40 rounded-full bg-marigold md:-right-16 md:-top-16 md:bottom-auto md:h-64 md:w-64" />
        <div className="absolute -bottom-20 right-24 hidden h-44 w-44 rounded-full bg-rhodo md:block" />
        <div className="relative max-w-sm">
          <h2 className="text-3xl font-extrabold leading-tight sm:text-4xl">
            Season sale: up to 30% off
          </h2>
          <p className="mt-3 text-white/70">
            Selected picks from every category, while stock lasts.
          </p>
          <Link
            href="/#products"
            className="mt-8 inline-flex h-12 items-center rounded-full bg-marigold px-7 font-semibold text-ink transition hover:bg-marigold-600"
          >
            Shop the sale
          </Link>
        </div>
      </div>

      {/* New arrivals */}
      <Link
        href="/#fresh"
        className="group flex flex-col justify-between rounded-3xl bg-marigold-100 p-6 transition hover:bg-marigold/40"
      >
        <Sparkles size={26} className="text-ink" />
        <div className="mt-8">
          <h3 className="text-xl font-bold">New arrivals</h3>
          <p className="mt-1 text-sm text-ink-500">
            Just landed. See what is new in the shop.
          </p>
        </div>
      </Link>

      {/* Delivery */}
      <div className="flex flex-col justify-between rounded-3xl bg-rhodo-100 p-6">
        <Truck size={26} className="text-rhodo" />
        <div className="mt-8">
          <h3 className="text-xl font-bold">Free delivery</h3>
          <p className="mt-1 text-sm text-ink-500">On every order above Rs. 5,000.</p>
        </div>
      </div>
    </section>
  );
}
