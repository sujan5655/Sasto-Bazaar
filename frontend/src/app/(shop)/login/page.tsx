"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import { saveTokens } from "../../../utils/auth";
import { useRouter } from "next/navigation";
import { useCart } from "../../../hooks/useCart";
import { useAuth } from "../../../hooks/useAuth";
import type { User } from "../../../types";
function Login() {
  const BASEURL = process.env.NEXT_PUBLIC_DJANGO_BASE_URL;
  const { fetchCart } = useCart();
  const { setUser } = useAuth();

  const [form, setForm] = useState({ username: "", password: "" });
  const [msg, setMsg] = useState("");
  const router = useRouter();
  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };
  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMsg("");
    try {
      const response = await fetch(`${BASEURL}/api/token/`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(form),
      });
      const data = await response.json();
      if (response.ok) {
        saveTokens(data);
        const user = data.user as User | undefined;
        if (user) setUser(user);

        // Fetch the logged-in user's saved cart
        await fetchCart();

        setMsg("Login Successful! Redirecting...");

        // Go back to where the visitor was heading; staff land on the dashboard
        const next = new URLSearchParams(window.location.search).get("next");
        const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : null;
        setTimeout(() => {
          router.push(safeNext ?? (user?.is_staff ? "/admin" : "/"));
        }, 600);
      } else {
        setMsg(data.detail || "Login Failed. Please try again.");
      }
    } catch (error) {
      setMsg("An error occured.Please try again");
    }
  };
  return (
    <div className="min-h-[70vh] flex items-center justify-center bg-paper px-4">
      <div className="w-full max-w-md rounded-[2rem] bg-white p-8 sm:p-10">
        <h1 className="mb-2 text-center text-3xl font-bold text-ink">
          Welcome Back
        </h1>

        <p className="mb-6 text-center text-ink-500">Login to your account</p>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label
              htmlFor="username"
              className="mb-1 block text-sm font-medium text-ink"
            >
              Username
            </label>

            <input
              id="username"
              type="text"
              name="username"
              placeholder="Enter your username"
              value={form.username}
              onChange={handleChange}
              required
              autoComplete="username"
              className="w-full rounded-xl border border-ink-200 px-4 py-3 outline-none transition focus:border-ink focus:ring-2 focus:ring-marigold/60"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-1 block text-sm font-medium text-ink"
            >
              Password
            </label>

            <input
              id="password"
              type="password"
              name="password"
              placeholder="Enter your password"
              value={form.password}
              onChange={handleChange}
              required
              autoComplete="current-password"
              className="w-full rounded-xl border border-ink-200 px-4 py-3 outline-none transition focus:border-ink focus:ring-2 focus:ring-marigold/60"
            />
          </div>

          <button
            type="submit"
            className="w-full rounded-full bg-ink py-3 font-semibold text-white transition hover:bg-ink-700"
          >
            Login
          </button>
        </form>
        {msg && (
          <p className="text-center text-sm text-rhodo" role="alert">
            {msg}
          </p>
        )}
        <p className="mt-6 text-center text-sm text-ink-500">
          Don't have an account?{" "}
          <button
            type="button"
            onClick={() => router.push("/signup")}
            className="font-semibold text-ink hover:text-ink-700 hover:underline"
          >
            Sign up
          </button>
        </p>
      </div>
    </div>
  );
}

export default Login;
