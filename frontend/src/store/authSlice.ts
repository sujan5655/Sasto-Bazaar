import { createAsyncThunk, createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { api, ApiError } from "../utils/api";
import { clearTokens, getAccessToken } from "../utils/auth";
import type { User } from "../types";

interface AuthState {
  user: User | null;
  /** "idle" until the first check finishes, so guards don't flash a redirect. */
  status: "idle" | "loading" | "ready";
}

const initialState: AuthState = { user: null, status: "idle" };

export const fetchMe = createAsyncThunk<User | null>("auth/fetchMe", async () => {
  if (!getAccessToken()) return null;
  try {
    return await api.get<User>("/api/auth/me/");
  } catch (err) {
    if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
      clearTokens();
    }
    return null;
  }
});

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    setUser(state, action: PayloadAction<User | null>) {
      state.user = action.payload;
      state.status = "ready";
    },
    clearUser(state) {
      state.user = null;
      state.status = "ready";
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchMe.pending, (state) => {
        if (state.status === "idle") state.status = "loading";
      })
      .addCase(fetchMe.fulfilled, (state, action) => {
        state.user = action.payload;
        state.status = "ready";
      });
  },
});

export const { setUser, clearUser } = authSlice.actions;
export default authSlice.reducer;
