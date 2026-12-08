import { useCallback } from "react";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import {
  addToCart as addToCartThunk,
  type AddToCartArgs,
  clearCart as clearCartAction,
  fetchCart as fetchCartThunk,
  removeFromCart as removeFromCartThunk,
  updateQuantity as updateQuantityThunk,
} from "../store/cartSlice";

// Re-throw as a normal Error so callers behave exactly like before
async function run<T>(action: { unwrap: () => Promise<T> }): Promise<void> {
  try {
    await action.unwrap();
  } catch (e) {
    throw new Error((e as { message?: string }).message);
  }
}

export const useCart = () => {
  const dispatch = useAppDispatch();
  const cartItems = useAppSelector((state) => state.cart.items);
  const total = useAppSelector((state) => state.cart.total);

  const fetchCart = useCallback(async () => {
    await dispatch(fetchCartThunk());
  }, [dispatch]);

  const addToCart = useCallback(
    (arg: number | AddToCartArgs) => run(dispatch(addToCartThunk(arg))),
    [dispatch],
  );

  const removeFromCart = useCallback(
    (itemId: number) => run(dispatch(removeFromCartThunk(itemId))),
    [dispatch],
  );

  const updateQuantity = useCallback(
    (itemId: number, quantity: number) =>
      run(dispatch(updateQuantityThunk({ itemId, quantity }))),
    [dispatch],
  );

  const clearCart = useCallback(() => {
    dispatch(clearCartAction());
  }, [dispatch]);

  return {
    cartItems,
    total,
    fetchCart,
    addToCart,
    removeFromCart,
    updateQuantity,
    clearCart,
  };
};
