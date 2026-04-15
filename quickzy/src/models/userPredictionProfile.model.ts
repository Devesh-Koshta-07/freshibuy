import mongoose from "mongoose";

interface IUserPredictionProfile {
  _id?: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  onboardingCompleted: boolean;
  householdSize?: number;
  dietaryPreferences?: string[];
  monthlyGroceryBudget?: number;
  // Inferred behavioral patterns (updated by ML service)
  avgDaysBetweenOrders?: number;
  avgMonthlySpend?: number;
  topProducts?: string[];
  categoryLoyalty?: Record<string, number>;
  churnRiskScore?: number;
  predictedNextOrderDate?: Date;
  // Conversation context (lightweight memory for chatbot)
  conversationNotes?: string[];
  createdAt?: Date;
  updatedAt?: Date;
}

const userPredictionProfileSchema =
  new mongoose.Schema<IUserPredictionProfile>(
    {
      userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        unique: true,
        index: true,
      },
      onboardingCompleted: {
        type: Boolean,
        default: false,
      },
      householdSize: {
        type: Number,
        min: 1,
        max: 20,
      },
      dietaryPreferences: {
        type: [String],
        default: [],
      },
      monthlyGroceryBudget: {
        type: Number,
        min: 0,
      },
      // ML-computed fields
      avgDaysBetweenOrders: { type: Number },
      avgMonthlySpend: { type: Number },
      topProducts: { type: [String], default: [] },
      categoryLoyalty: {
        type: mongoose.Schema.Types.Mixed,
        default: {},
      },
      churnRiskScore: {
        type: Number,
        min: 0,
        max: 100,
        default: 0,
      },
      predictedNextOrderDate: { type: Date },
      conversationNotes: {
        type: [String],
        default: [],
      },
    },
    { timestamps: true }
  );

const UserPredictionProfile =
  mongoose.models.UserPredictionProfile ||
  mongoose.model<IUserPredictionProfile>(
    "UserPredictionProfile",
    userPredictionProfileSchema
  );

export default UserPredictionProfile;
