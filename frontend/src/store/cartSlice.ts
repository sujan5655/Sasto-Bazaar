import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import { authFetch, getAccessToken } from "../utils/auth";
import type { CartItem } from "../types";

interface CartState {
  items: CartItem[];
  total: number;
}

interface CartPayload {
  items: CartItem[];
  total: number;
}

const initialState: CartState = {
  items: [],
  total: 0,
};

const BASEURL = process.env.NEXT_PUBLIC_DJANGO_BASE_URL;

// Fetch the logged-in user's saved cart
export const fetchCart = createAsyncThunk<CartPayload | null>(
  "cart/fetchCart",
  async () => {
    if (!getAccessToken()) {
      return { items: [], total: 0 };
    }

    try {
      const res = await authFetch(`${BASEURL}/api/cart/`);

      if (!res.ok) {
        throw new Error(`Failed to fetch cart: ${res.status}`);
      }

      const data = await res.json();

      return { items: data.items || [], total: data.total || 0 };
    } catch (error) {
      console.error("Error fetching cart:", error);
      return null; // keep the current cart on failure
    }
  },
);

export interface AddToCartArgs {
  productId: number;
  quantity?: number;
  variantId?: number | null;
}

// Add product to cart (one request, optional quantity + variant)
export const addToCart = createAsyncThunk<void, AddToCartArgs | number>(
  "cart/addToCart",
  async (arg, { dispatch }) => {
    if (!getAccessToken()) {
      throw new Error("Please log in to add items to your cart.");
    }
    const { productId, quantity = 1, variantId = null } =
      typeof arg === "number" ? ({ productId: arg } as AddToCartArgs) : arg;

    const res = await authFetch(`${BASEURL}/api/cart/add/`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        product_id: productId,
        quantity,
        ...(variantId ? { variant_id: variantId } : {}),
      }),
    });

    if (!res.ok) {
      let message = "Failed to add product to cart.";
      try {
        const data = await res.json();
        if (data?.error) message = data.error;
      } catch {
        // keep the default message
      }
      throw new Error(message);
    }

    await dispatch(fetchCart());
  },
);

// Remove product from cart
export const removeFromCart = createAsyncThunk<void, number>(
  "cart/removeFromCart",
  async (itemId, { dispatch }) => {
    const res = await authFetch(`${BASEURL}/api/cart/remove/`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ item_id: itemId }),
    });

    if (!res.ok) {
      throw new Error("Failed to remove product from cart.");
    }

    await dispatch(fetchCart());
  },
);

// Update product quantity
export const updateQuantity = createAsyncThunk<
  void,
  { itemId: number; quantity: number }
>("cart/updateQuantity", async ({ itemId, quantity }, { dispatch }) => {
  if (quantity < 1) {
    await dispatch(removeFromCart(itemId)).unwrap();
    return;
  }

  const res = await authFetch(`${BASEURL}/api/cart/update/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      item_id: itemId,
      quantity,
    }),
  });

  if (!res.ok) {
    throw new Error("Failed to update cart quantity.");
  }

  await dispatch(fetchCart());
});

const cartSlice = createSlice({
  name: "cart",
  initialState,
  reducers: {
    // Clear frontend state only; do not delete database items
    clearCart: (state) => {
      state.items = [];
      state.total = 0;
    },
  },
  extraReducers: (builder) => {
    builder.addCase(fetchCart.fulfilled, (state, action) => {
      if (action.payload) {
        state.items = action.payload.items;
        state.total = action.payload.total;
      }
    });
  },
});

export const { clearCart } = cartSlice.actions;
export default cartSlice.reducer;
