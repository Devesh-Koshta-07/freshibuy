import mongoose from "mongoose";

interface IOrder{
    _id?:mongoose.Types.ObjectId
    user:mongoose.Types.ObjectId
    groupId?:mongoose.Types.ObjectId
    store?:mongoose.Types.ObjectId
    items:[
        {
            grocery:mongoose.Types.ObjectId,
            name:string,
            price:string,
            unit:string,
            image:string,
            quantity:number,
            seller?:mongoose.Types.ObjectId,
            storeCommissionPercent?:number,
            platformCommissionPercent?:number,
            fulfillmentMethod?: "store_fulfilled" | "seller_pickup",
            sellerRequest?: mongoose.Types.ObjectId
        }
    ],
    isPaid:boolean
    totalAmount:number,
    paymentMethod:"cod" | "online"
    address:{
        fullName:string,
        mobile:string,
        city:string,
        state:string,
        pincode:string,
        fullAddress:string,
        latitude:number,
        longitude:number

    }
    assignment?:mongoose.Types.ObjectId
    assignedDeliveryBoy?:mongoose.Types.ObjectId
    status:"pending" | "preparing" | "packed" | "out for delivery" | "delivered" | "cancelled",
    createdAt?:Date
    updatedAt?:Date
    deliveryOtp:string | null
    deliveryOtpVerification:boolean
    deliveryAt:Date
    deliveryRating?:{
        score: number
        review?: string
        ratedAt?: Date
    }
}

const orderSchema=new mongoose.Schema<IOrder>({
    user:{
        type:mongoose.Schema.Types.ObjectId,
        ref:"User",
        required:true
    },
    groupId:{
        type:mongoose.Schema.Types.ObjectId,
        required:true,
        index:true,
        default:()=>new mongoose.Types.ObjectId()
    },
    store:{
        type:mongoose.Schema.Types.ObjectId,
        ref:"User",
        required:true,
        index:true
    },
    items:[
        {
            grocery:{
                type:mongoose.Schema.Types.ObjectId,
                ref:"Grocery",
                required:true
            },
            name:String,
            price:String,
            unit:String,
            image:String,
            quantity:Number,
            seller:{
                type:mongoose.Schema.Types.ObjectId,
                ref:"User",
                required:false,
                index:true
            },
            storeCommissionPercent:{
                type:Number,
                required:false,
                min:0,
                max:90
            },
            platformCommissionPercent:{
                type:Number,
                required:false,
                min:0,
                max:30
            },
            fulfillmentMethod:{
                type:String,
                enum:["store_fulfilled","seller_pickup"],
                default:"store_fulfilled"
            },
            sellerRequest:{
                type:mongoose.Schema.Types.ObjectId,
                ref:"SellerRequest"
            }

        }
    ],
    paymentMethod:{
        type:String,
        enum:["cod","online"],
        default:"cod"
    },
    isPaid:{
    type:Boolean,
    default:false
    },
    totalAmount:Number,
    address:{
        fullName:String,
        mobile:String,
        city:String,
        state:String,
        pincode:String,
        fullAddress:String,
        latitude:Number,
        longitude:Number
    },
  assignment:{
        type:mongoose.Schema.Types.ObjectId,
        ref:"DeliveryAssignment",
        default:null
  },
    assignedDeliveryBoy:{
        type:mongoose.Schema.Types.ObjectId,
        ref:"User"
    },
    status:{
        type:String,
        enum:["pending","preparing","packed","out for delivery","delivered","cancelled"],
        default:"pending"
    },
    deliveryOtp:{
        type:String,
        default:null
    },
    deliveryOtpVerification:{
        type:Boolean,
        default:false
    },
    deliveryAt:{
        type:Date
    },
    deliveryRating:{
        score:{ type:Number, min:1, max:5 },
        review:{ type:String, maxlength:500, trim:true },
        ratedAt:{ type:Date }
    }

},{timestamps:true, versionKey: false})

// ── Performance Indexes ──
orderSchema.index({ user: 1, createdAt: -1 })
orderSchema.index({ groupId: 1, createdAt: -1 })
orderSchema.index({ store: 1, status: 1, createdAt: -1 })
orderSchema.index({ assignedDeliveryBoy: 1, status: 1 })
orderSchema.index({ 'items.grocery': 1, createdAt: -1 })

const Order=mongoose.models.Order || mongoose.model("Order",orderSchema)
export default Order

