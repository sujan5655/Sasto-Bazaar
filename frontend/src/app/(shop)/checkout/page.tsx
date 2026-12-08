"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft, ArrowRight, Banknote, Check, CircleAlert, LoaderCircle, MapPin, Tag, Truck, UserRound, X,
} from "lucide-react";
import { useCart } from "../../../hooks/useCart";
import { useToast } from "../../../hooks/useToast";
import { useApi } from "../../../hooks/useApi";
import { useAuth } from "../../../hooks/useAuth";
import { api, ApiError } from "../../../utils/api";
import { formatPrice } from "../../../utils/format";
import ProductImage from "../../../components/ProductImage";
import AddressBook from "../../../components/checkout/AddressBook";
import AddressForm from "../../../components/checkout/AddressForm";
import FormField, { inputClass, inputErrorClass, accentButton, outlineButton, primaryButton } from "../../../components/ui/FormField";
import { ErrorState } from "../../../components/ui/States";
import { Skeleton } from "../../../components/Skeletons";
import EmptyCart from "../../../components/EmptyCart";
import type { Address, AddressInput, CheckoutOptions, Order, Quote } from "../../../types";

const STEPS = [
  { title: "Contact & address", icon: MapPin },
  { title: "Delivery", icon: Truck },
  { title: "Review & place order", icon: Banknote },
];

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PHONE_RE = /^\+?\d{7,15}$/;

type ContactErrors = Partial<Record<"full_name" | "email" | "phone", string>>;

function Stepper({ step }: { step: number }) {
  return (
    <ol className="flex items-center gap-2 sm:gap-4" aria-label="Checkout progress">
      {STEPS.map(({ title, icon: Icon }, i) => {
        const n = i + 1;
        const done = step > n;
        const current = step === n;
        return (
          <li key={title} className="flex flex-1 items-center gap-2 sm:gap-3" aria-current={current ? "step" : undefined}>
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold transition ${
                done ? "bg-leaf text-white" : current ? "bg-ink text-marigold" : "bg-ink-100 text-ink-500"
              }`}
            >
              {done ? <Check size={18} /> : <Icon size={18} />}
            </span>
            <span className={`hidden text-sm font-semibold sm:block ${current ? "text-ink" : "text-ink-500"}`}>{title}</span>
            {n < STEPS.length && <span className={`h-0.5 flex-1 rounded-full ${done ? "bg-leaf" : "bg-ink-100"}`} />}
          </li>
        );
      })}
    </ol>
  );
}

export default function CheckoutPage() {
  const router = useRouter();
  const toast = useToast();
  const { user } = useAuth();
  const { cartItems, fetchCart, clearCart } = useCart();

  const [cartReady, setCartReady] = useState(false);
  const [step, setStep] = useState(1);

  // step 1
  const [contact, setContact] = useState({ full_name: "", email: "", phone: "" });
  const [contactErrors, setContactErrors] = useState<ContactErrors>({});
  const [addressId, setAddressId] = useState<number | null>(null);
  const [addressError, setAddressError] = useState<string | null>(null);
  const prefilled = useRef(false);

  // step 2/3
  const [deliveryCode, setDeliveryCode] = useState<string | null>(null);
  const [couponInput, setCouponInput] = useState("");
  const [appliedCode, setAppliedCode] = useState<string | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [notes, setNotes] = useState("");

  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  // one key per checkout session: double clicks / retries can never create two orders
  const [idempotencyKey] = useState<string>(() => crypto.randomUUID());

  const options = useApi<CheckoutOptions>("/api/checkout/options/");
  const addresses = useApi<Address[]>("/api/addresses/");

  useEffect(() => {
    fetchCart().finally(() => setCartReady(true));
  }, [fetchCart]);

  // prefill contact once from the profile
  useEffect(() => {
    if (user && !prefilled.current) {
      prefilled.current = true;
      setContact({
        full_name: `${user.first_name} ${user.last_name}`.trim(),
        email: user.email,
        phone: user.phone,
      });
    }
  }, [user]);

  // default selections
  useEffect(() => {
    if (addresses.data && addressId === null && addresses.data.length) {
      setAddressId((addresses.data.find((a) => a.is_default) ?? addresses.data[0]).id);
    }
  }, [addresses.data, addressId]);
  useEffect(() => {
    if (options.data && !deliveryCode && options.data.delivery_methods.length) {
      setDeliveryCode(options.data.delivery_methods[0].code);
    }
  }, [options.data, deliveryCode]);

  // Totals ALWAYS come from the server.
  const hasItems = cartItems.length > 0;
  useEffect(() => {
    if (!hasItems || !deliveryCode) return;
    let alive = true;
    setQuoteLoading(true);
    api
      .post<Quote>("/api/checkout/quote/", { delivery_method: deliveryCode, coupon_code: appliedCode ?? "" })
      .then((q) => {
        if (!alive) return;
        setQuote(q);
        if (q.coupon_error) {
          setCouponError(q.coupon_error);
          setAppliedCode(null);
        } else if (appliedCode) {
          setCouponError(null);
        }
      })
      .catch((e: Error) => alive && toast.error(e.message))
      .finally(() => alive && setQuoteLoading(false));
    return () => { alive = false; };
  }, [hasItems, deliveryCode, appliedCode, cartItems, toast]);

  const selectedAddress = useMemo(
    () => addresses.data?.find((a) => a.id === addressId) ?? null,
    [addresses.data, addressId],
  );
  const selectedDelivery = options.data?.delivery_methods.find((m) => m.code === deliveryCode);

  const setC = (k: keyof typeof contact, v: string) => {
    setContact((c) => ({ ...c, [k]: v }));
    setContactErrors((e) => ({ ...e, [k]: undefined }));
  };

  const goNext = () => {
    if (step === 1) {
      const e: ContactErrors = {};
      if (contact.full_name.trim().length < 2) e.full_name = "Enter your full name.";
      if (!EMAIL_RE.test(contact.email.trim())) e.email = "Enter a valid email address.";
      if (!PHONE_RE.test(contact.phone.replace(/[\s\-()]/g, ""))) e.phone = "Enter a valid phone number (7-15 digits).";
      setContactErrors(e);
      const noAddress = !selectedAddress;
      setAddressError(noAddress ? addresses.data && addresses.data.length === 0 ? "Press “Save and use this address” to continue." : "Choose or add a shipping address." : null);
      if (Object.keys(e).length || noAddress) return;
    }
    setStep((s) => Math.min(3, s + 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const applyCoupon = () => {
    const code = couponInput.trim();
    if (!code) { setCouponError("Enter a coupon code."); return; }
    setCouponError(null);
    setAppliedCode(code.toUpperCase());
  };
  const removeCoupon = () => { setAppliedCode(null); setCouponError(null); setCouponInput(""); toast.info("Coupon removed"); };

  const blocked = (quote?.issues.length ?? 0) > 0;

  const placeOrder = useCallback(async () => {
    if (placing || !selectedAddress || !deliveryCode) return;
    setPlacing(true);
    setSubmitError(null);
    try {
      const order = await api.post<Order>("/api/orders/", {
        contact: { ...contact, phone: contact.phone.replace(/[\s\-()]/g, "") },
        address_id: selectedAddress.id,
        delivery_method: deliveryCode,
        payment_method: "COD",
        coupon_code: appliedCode ?? "",
        notes,
        idempotency_key: idempotencyKey,
      });
      clearCart();
      toast.success("Order placed successfully");
      router.replace(`/order-confirmation/${order.order_number}`);
    } catch (e) {
      const err = e as ApiError;
      setSubmitError(err.message);
      toast.error(err.message);
      if (err.field === "delivery_method") setStep(2);
      fetchCart();
      setPlacing(false);
    }
  }, [idempotencyKey, placing, selectedAddress, deliveryCode, contact, appliedCode, notes, clearCart, toast, router, fetchCart]);

  // ----------------------------------------------------------- render states
  if (!cartReady) {
    return (
      <div className="mx-auto max-w-6xl px-5 py-10" aria-busy="true">
        <Skeleton className="h-10 w-48" />
        <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_24rem]">
          <Skeleton className="h-96 rounded-[2rem]" />
          <Skeleton className="h-80 rounded-[2rem]" />
        </div>
      </div>
    );
  }
  if (!hasItems) {
    return (
      <div className="mx-auto max-w-6xl px-5 py-10">
        <h1 className="text-4xl font-extrabold">Checkout</h1>
        <EmptyCart />
      </div>
    );
  }
  if (options.error) {
    return <ErrorState message={options.error} onRetry={options.reload} className="py-24" />;
  }

  const card = "rounded-[2rem] bg-white p-6 sm:p-8";

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 lg:py-14">
      <h1 className="text-4xl font-extrabold">Checkout</h1>
      <div className="mt-6 max-w-2xl"><Stepper step={step} /></div>

      <div className="mt-8 grid items-start gap-10 lg:grid-cols-[1fr_24rem]">
        <div className="space-y-6">
          {step === 1 && (
            <>
              <section className={card} aria-labelledby="contact-h">
                <h2 id="contact-h" className="flex items-center gap-2 text-xl font-bold"><UserRound size={20} /> Contact information</h2>
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <FormField id="c-name" label="Full name" required error={contactErrors.full_name} className="sm:col-span-2">
                    <input id="c-name" className={`${inputClass} ${contactErrors.full_name ? inputErrorClass : ""}`} value={contact.full_name} onChange={(e) => setC("full_name", e.target.value)} autoComplete="name" aria-describedby="c-name-error" />
                  </FormField>
                  <FormField id="c-email" label="Email" required error={contactErrors.email}>
                    <input id="c-email" type="email" className={`${inputClass} ${contactErrors.email ? inputErrorClass : ""}`} value={contact.email} onChange={(e) => setC("email", e.target.value)} autoComplete="email" aria-describedby="c-email-error" />
                  </FormField>
                  <FormField id="c-phone" label="Phone" required error={contactErrors.phone}>
                    <input id="c-phone" type="tel" className={`${inputClass} ${contactErrors.phone ? inputErrorClass : ""}`} value={contact.phone} onChange={(e) => setC("phone", e.target.value)} autoComplete="tel" placeholder="98XXXXXXXX" aria-describedby="c-phone-error" />
                  </FormField>
                </div>
              </section>

              <section className={card} aria-labelledby="addr-h">
                <h2 id="addr-h" className="flex items-center gap-2 text-xl font-bold"><MapPin size={20} /> Shipping address</h2>
                <div className="mt-5">
                  {addresses.loading ? (
                    <Skeleton className="h-32" />
                  ) : addresses.error ? (
                    <ErrorState message={addresses.error} onRetry={addresses.reload} className="py-6" />
                  ) : (addresses.data ?? []).length === 0 ? (
                    <AddressFormFirst
                      defaultName={contact.full_name}
                      defaultPhone={contact.phone}
                      onSaved={(a) => { setAddressId(a.id); setAddressError(null); addresses.reload(); }}
                    />
                  ) : (
                    <AddressBook
                      addresses={addresses.data ?? []}
                      selectedId={addressId}
                      onSelect={(id) => { setAddressId(id); setAddressError(null); }}
                      onChanged={addresses.reload}
                    />
                  )}
                  {addressError && <p role="alert" className="mt-3 text-sm font-medium text-rhodo">{addressError}</p>}
                </div>
              </section>
            </>
          )}

          {step === 2 && (
            <section className={card} aria-labelledby="del-h">
              <h2 id="del-h" className="flex items-center gap-2 text-xl font-bold"><Truck size={20} /> Delivery method</h2>
              {options.loading ? (
                <Skeleton className="mt-5 h-40" />
              ) : (
                <fieldset className="mt-5 space-y-3">
                  <legend className="sr-only">Choose a delivery method</legend>
                  {options.data?.delivery_methods.map((m) => {
                    const free = m.free_over !== null && quote && Number(quote.subtotal) - Number(quote.discount) >= Number(m.free_over);
                    const charge = free ? 0 : Number(m.price);
                    return (
                      <label key={m.code} className="flex cursor-pointer items-start gap-4 rounded-2xl border border-ink-200 p-4 transition hover:border-ink has-[:checked]:border-ink has-[:checked]:bg-marigold-100/60 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink">
                        <input type="radio" name="delivery" className="sr-only" checked={deliveryCode === m.code} onChange={() => setDeliveryCode(m.code)} />
                        <Truck size={22} className="mt-0.5 shrink-0" />
                        <span className="flex-1">
                          <span className="block font-semibold">{m.name}</span>
                          <span className="block text-sm text-ink-500">{m.description}{m.estimated_days ? ` · ${m.estimated_days}` : ""}</span>
                          {m.free_over !== null && <span className="mt-1 block text-xs font-medium text-leaf">Free on orders of {formatPrice(m.free_over)}+</span>}
                        </span>
                        <span className="font-display font-bold">{charge === 0 ? "Free" : formatPrice(charge)}</span>
                      </label>
                    );
                  })}
                </fieldset>
              )}
            </section>
          )}

          {step === 3 && (
            <>
              <section className={card} aria-labelledby="rev-h">
                <h2 id="rev-h" className="text-xl font-bold">Review your order</h2>
                <dl className="mt-5 grid gap-5 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="flex items-center justify-between font-semibold">Contact <button type="button" onClick={() => setStep(1)} className="text-xs underline">Edit</button></dt>
                    <dd className="mt-1 text-ink-500">{contact.full_name}<br />{contact.email}<br />{contact.phone}</dd>
                  </div>
                  <div>
                    <dt className="flex items-center justify-between font-semibold">Ship to <button type="button" onClick={() => setStep(1)} className="text-xs underline">Edit</button></dt>
                    <dd className="mt-1 text-ink-500">{selectedAddress?.address_line}<br />{selectedAddress?.city}, {selectedAddress?.state} {selectedAddress?.postal_code}<br />{selectedAddress?.country}</dd>
                  </div>
                  <div>
                    <dt className="flex items-center justify-between font-semibold">Delivery <button type="button" onClick={() => setStep(2)} className="text-xs underline">Edit</button></dt>
                    <dd className="mt-1 text-ink-500">{selectedDelivery?.name}{selectedDelivery?.estimated_days ? ` · ${selectedDelivery.estimated_days}` : ""}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold">Payment</dt>
                    <dd className="mt-1 flex items-center gap-1.5 text-ink-500"><Banknote size={16} /> Cash on Delivery</dd>
                  </div>
                </dl>
              </section>

              <section className={card} aria-labelledby="cp-h">
                <h2 id="cp-h" className="flex items-center gap-2 text-xl font-bold"><Tag size={20} /> Coupon code</h2>
                {quote?.coupon ? (
                  <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-leaf-100 px-4 py-3 text-leaf">
                    <p className="text-sm font-semibold">
                      <Check size={16} className="mr-1.5 inline" />
                      {quote.coupon.code} applied — you save {formatPrice(quote.discount)}
                    </p>
                    <button type="button" onClick={removeCoupon} className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-semibold hover:bg-white/60">
                      <X size={14} /> Remove
                    </button>
                  </div>
                ) : (
                  <div className="mt-4">
                    <div className="flex gap-2">
                      <input
                        aria-label="Coupon code"
                        className={`${inputClass} uppercase ${couponError ? inputErrorClass : ""}`}
                        placeholder="Enter code"
                        value={couponInput}
                        onChange={(e) => { setCouponInput(e.target.value); setCouponError(null); }}
                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); applyCoupon(); } }}
                      />
                      <button type="button" onClick={applyCoupon} disabled={quoteLoading} className={`${primaryButton} !h-auto shrink-0 !px-6`}>
                        {quoteLoading && appliedCode ? <LoaderCircle size={16} className="animate-spin" /> : "Apply"}
                      </button>
                    </div>
                    {couponError && <p role="alert" className="mt-2 flex items-start gap-1.5 text-sm font-medium text-rhodo"><CircleAlert size={16} className="mt-0.5 shrink-0" />{couponError}</p>}
                  </div>
                )}
              </section>

              <section className={card}>
                <FormField id="notes" label="Order notes (optional)" hint="Delivery instructions, landmark, preferred time…">
                  <textarea id="notes" rows={3} maxLength={500} className={inputClass} value={notes} onChange={(e) => setNotes(e.target.value)} />
                </FormField>
                <div className="mt-5 flex items-start gap-3 rounded-2xl bg-ink-50 p-4 text-sm">
                  <Banknote size={22} className="mt-0.5 shrink-0" />
                  <p><span className="font-semibold">Cash on Delivery.</span> You pay in cash when your order arrives. No online payment is needed.</p>
                </div>
              </section>
            </>
          )}

          {quote && quote.issues.length > 0 && (
            <div role="alert" className="rounded-2xl bg-rhodo-100 p-4 text-sm text-rhodo">
              <p className="font-semibold">Some items need your attention</p>
              <ul className="mt-1 list-disc pl-5">{quote.issues.map((i) => <li key={i.item_id}>{i.message}</li>)}</ul>
              <Link href="/cart" className="mt-2 inline-block font-semibold underline">Update your cart</Link>
            </div>
          )}
          {submitError && <p role="alert" className="rounded-2xl bg-rhodo-100 p-4 text-sm font-semibold text-rhodo">{submitError}</p>}

          <div className="flex items-center justify-between gap-3">
            {step > 1 ? (
              <button type="button" onClick={() => setStep(step - 1)} disabled={placing} className={outlineButton}>
                <ArrowLeft size={16} /> Back
              </button>
            ) : (
              <Link href="/cart" className={outlineButton}><ArrowLeft size={16} /> Back to cart</Link>
            )}
            {step < 3 ? (
              <button type="button" onClick={goNext} className={accentButton}>Continue <ArrowRight size={16} /></button>
            ) : (
              <button type="button" onClick={placeOrder} disabled={placing || blocked || quoteLoading || !quote} className={`${primaryButton} !h-14 min-w-48`}>
                {placing && <LoaderCircle size={18} className="animate-spin" />}
                {placing ? "Placing order…" : `Place order · ${quote ? formatPrice(quote.total) : ""}`}
              </button>
            )}
          </div>
        </div>

        {/* summary */}
        <aside className="rounded-[2rem] bg-ink-100 p-6 sm:p-8 lg:sticky lg:top-28" aria-label="Order summary">
          <h2 className="text-xl font-bold">Your order</h2>
          <ul className="mt-5 space-y-4">
            {cartItems.map((item) => {
              const price = Number(item.product_price ?? item.price ?? item._price ?? 0);
              const quantity = Number(item.quantity ?? item._quantity ?? 1);
              return (
                <li key={item.id} className="flex items-center gap-3">
                  <div className="relative h-16 w-16 shrink-0 rounded-xl bg-white">
                    <ProductImage src={item.product_image} alt={item.product_name || "Product"} className="h-full w-full rounded-xl object-contain p-1.5" />
                    <span className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-ink px-1 text-xs font-bold text-white">{quantity}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{item.product_name}</p>
                    {item.variant_name && <p className="truncate text-xs text-ink-500">{item.variant_name}</p>}
                  </div>
                  <p className="text-sm font-medium">{formatPrice(price * quantity)}</p>
                </li>
              );
            })}
          </ul>
          <dl className={`mt-6 space-y-2 border-t border-ink-200 pt-5 text-sm transition-opacity ${quoteLoading ? "opacity-60" : ""}`}>
            <div className="flex justify-between text-ink-500"><dt>Subtotal</dt><dd>{quote ? formatPrice(quote.subtotal) : "—"}</dd></div>
            {quote && Number(quote.discount) > 0 && (
              <div className="flex justify-between text-leaf"><dt>Discount ({quote.coupon?.code})</dt><dd>− {formatPrice(quote.discount)}</dd></div>
            )}
            <div className="flex justify-between text-ink-500"><dt>Shipping</dt><dd>{quote ? (Number(quote.shipping) === 0 ? "Free" : formatPrice(quote.shipping)) : "—"}</dd></div>
            <div className="flex items-baseline justify-between border-t border-ink-200 pt-3">
              <dt className="text-base font-bold">Total</dt>
              <dd className="font-display text-2xl font-extrabold">{quote ? formatPrice(quote.total) : "—"}</dd>
            </div>
          </dl>
        </aside>
      </div>
    </div>
  );
}

/** Shown when the customer has no saved address yet: a single form that saves to their address book. */
function AddressFormFirst({ defaultName, defaultPhone, onSaved }: { defaultName: string; defaultPhone: string; onSaved: (a: Address) => void }) {
  const toast = useToast();
  const [serverError, setServerError] = useState<{ field?: string; message: string } | null>(null);
  const initial = { id: 0, label: "Home", full_name: defaultName, phone: defaultPhone, email: "", address_line: "", city: "", state: "", postal_code: "", country: "Nepal", is_default: true } as Address;
  const submit = async (value: AddressInput) => {
    setServerError(null);
    try {
      const a = await api.post<Address>("/api/addresses/", { ...value, is_default: true });
      toast.success("Address saved");
      onSaved(a);
    } catch (e) {
      const err = e as ApiError;
      setServerError({ field: err.field, message: err.message });
    }
  };
  return (
    <div>
      <p className="mb-4 text-sm text-ink-500">Add where we should deliver. It is saved to your address book for next time.</p>
      <AddressForm initial={initial} showDefault={false} submitLabel="Save and use this address" onSubmit={submit} serverError={serverError} />
    </div>
  );
}
