import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import type { Role } from "@/lib/rbac";

export interface IUser {
  _id?: string;
  name: string;
  email: string;
  password?: string;
  mobile?: string;
  role: Role;
  image?: string;
  deliveryPayoutPreference?: "daily" | "weekly" | "monthly";
}

interface IUserSlice {
  userData: IUser | null;
}

const initialState: IUserSlice = {
  userData: null,
};

const userSlice = createSlice({
  name: "user",
  initialState,
  reducers: {
    setUserData: (state, action: PayloadAction<IUser | null>) => {
      state.userData = action.payload;
    },
  },
});

export const { setUserData } = userSlice.actions;
export default userSlice.reducer;
