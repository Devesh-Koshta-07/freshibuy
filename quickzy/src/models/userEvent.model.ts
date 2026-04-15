import mongoose from "mongoose";

interface IUserEvent {
  _id?: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  eventType:
    | "view"
    | "click"
    | "add_to_cart"
    | "remove_from_cart"
    | "search"
    | "purchase"
    | "hover";
  productId?: mongoose.Types.ObjectId;
  sessionId: string;
  metadata?: {
    searchQuery?: string;
    hoverDurationMs?: number;
    quantity?: number;
    category?: string;
    source?: string; // e.g. "homepage", "search", "recommendation"
    position?: number; // position in the list where clicked
    orderId?: string;
    orderTotal?: number;
  };
  createdAt?: Date;
}

const userEventSchema = new mongoose.Schema<IUserEvent>(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    eventType: {
      type: String,
      enum: [
        "view",
        "click",
        "add_to_cart",
        "remove_from_cart",
        "search",
        "purchase",
        "hover",
      ],
      required: true,
      index: true,
    },
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Grocery",
      index: true,
    },
    sessionId: {
      type: String,
      required: true,
      index: true,
    },
    metadata: {
      searchQuery: { type: String },
      hoverDurationMs: { type: Number },
      quantity: { type: Number },
      category: { type: String },
      source: { type: String },
      position: { type: Number },
      orderId: { type: String },
      orderTotal: { type: Number },
    },
  },
  { timestamps: true }
);

// Compound indexes for efficient querying by ML models
userEventSchema.index({ userId: 1, createdAt: -1 });
userEventSchema.index({ userId: 1, eventType: 1, createdAt: -1 });
userEventSchema.index({ productId: 1, eventType: 1, createdAt: -1 });

// TTL index: auto-delete events older than 180 days to manage storage
userEventSchema.index({ createdAt: 1 }, { expireAfterSeconds: 180 * 24 * 60 * 60 });

const UserEvent =
  mongoose.models.UserEvent ||
  mongoose.model<IUserEvent>("UserEvent", userEventSchema);

export default UserEvent;
