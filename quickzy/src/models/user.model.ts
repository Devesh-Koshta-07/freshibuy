import mongoose from "mongoose";
import type { DeliveryPayoutPreference } from "@/lib/deliveryFinance";
import type { Role } from "@/lib/rbac";
interface IUser {
    _id?:mongoose.Types.ObjectId;
    addresses?: Array<{
        _id?: mongoose.Types.ObjectId;
        label?: string;
        fullName: string;
        mobile: string;
        city: string;
        state: string;
        pincode: string;
        fullAddress: string;
        latitude: number;
        longitude: number;
    }>;
    name: string;
    username?: string;
    email: string;
    password?: string;
    mobile?: string;
    role: Role
    image?:string;
    authProvider?: "credentials" | "google" | "otp";
    deliveryPayoutPreference?: DeliveryPayoutPreference;
    locationAccuracyMeters?: number;
    locationUpdatedAt?: Date;
    location?: {
    type: {
        type: StringConstructor;
        enum: string[];
        default: string;
    };
    coordinates: {
        type: NumberConstructor[];
        default: number[];
    };
},
 
socketId:string | null
isOnline:boolean
    
    storeProfile?:{
        name?:string;
        logo?:string;
        banner?:string;
        address?:string;
        about?:string;
        phone?:string;
        email?:string;
        businessHours?:string;
        website?:string;
        latitude?:number;
        longitude?:number;
        radiusKm?:number;
        baseEtaMinutes?:number;
    }
    sellerStatus?:{
        isSuspended?:boolean;
        suspendedAt?:Date;
        suspendedReason?:string;
        isVerified?:boolean;
        verifiedAt?:Date;
        ratingAvg?:number;
        ratingCount?:number;
    }
    sellerTier?: "gold" | "silver" | "new";
    wishlist?: mongoose.Types.ObjectId[];
    demandLevel?: number;
    policyViolations?: number;
    demandPrivilegesSuspendedUntil?: Date;
    proSubscription?: {
        active?: boolean;
        startDate?: Date;
        endDate?: Date;
        creditMultiplier?: number;
        stripeSessionId?: string;
        stripeSubscriptionId?: string;
    };
    mfa?: {
        secret?: string;
        enabled?: boolean;
        enabledAt?: Date;
        recoveryCodes?: string[];
    };
    stripeConnectedAccountId?: string;
    stripeConnectStatus?: {
        payoutsEnabled?: boolean;
        chargesEnabled?: boolean;
        detailsSubmitted?: boolean;
        updatedAt?: Date;
    };
    deliveryMetrics?: {
        avgRating?: number;
        totalDeliveries?: number;
        cancelledCount?: number;
        lastActiveAt?: Date;
    };
    isBlocked?: boolean;
}
const userSchema = new mongoose.Schema<IUser>({
name:{
    type:String

},
username:{
    type:String,
    unique:true,
    sparse:true,
    lowercase:true,
    trim:true,
    minlength:3,
    maxlength:20,
    match:[/^[a-z0-9_]+$/, "Username can only contain lowercase letters, numbers, and underscores"]
},
email:{
    type:String,
    unique:true,
    required:true

},
password:{
    type:String,
     required:false

},
mobile:{
    type:String,
    required:false

},
role:{
    type:String,
    enum:["user","deliveryboy","admin","moderator","superadmin"],
    default:"user"

},
image:{
    type:String
},
authProvider:{
    type:String,
    enum:["credentials","google","otp"]
},
deliveryPayoutPreference:{
    type:String,
    enum:["daily","weekly","monthly"],
    default:"weekly"
},
locationAccuracyMeters:{
    type:Number,
    required:false
},
locationUpdatedAt:{
    type:Date,
    required:false
},
location:{
    type:{
        type:String,
        enum:["Point"],
        default:"Point"
    },
    coordinates:{
        type:[Number],
        default:[0,0]
    }
},
socketId:{
    type:String,
    default:null
},
isOnline:{
    type:Boolean,
    default:false
},
addresses: [
    {
        label: { type: String, default: "Saved Address" },
        fullName: { type: String, required: true },
        mobile: { type: String, required: true },
        city: { type: String, required: true },
        state: { type: String, required: true },
        pincode: { type: String, required: true },
        fullAddress: { type: String, required: true },
        latitude: { type: Number, required: true },
        longitude: { type: Number, required: true },
    },
],
storeProfile:{
    name:{type:String, trim:true},
    logo:{type:String},
    banner:{type:String},
    address:{type:String},
    about:{type:String},
    phone:{type:String},
    email:{type:String},
    businessHours:{type:String},
    website:{type:String},
    latitude:{type:Number},
    longitude:{type:Number},
    radiusKm:{type:Number, min:0, default:10},
    baseEtaMinutes:{type:Number, min:0, default:15}
},
sellerStatus:{
    isSuspended:{type:Boolean, default:false},
    suspendedAt:{type:Date},
    suspendedReason:{type:String, trim:true, maxlength:600},
    isVerified:{type:Boolean, default:false},
    verifiedAt:{type:Date},
    ratingAvg:{type:Number, min:0, max:5, default:0},
    ratingCount:{type:Number, min:0, default:0}
},
sellerTier: {
    type: String,
    enum: ["gold", "silver", "new"],
    default: "new",
},
wishlist: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Grocery' }],
demandLevel: { type: Number, default: 1, min: 1, max: 5 },
policyViolations: { type: Number, default: 0, min: 0 },
demandPrivilegesSuspendedUntil: { type: Date },
proSubscription: {
    active: { type: Boolean, default: false },
    startDate: { type: Date },
    endDate: { type: Date },
    creditMultiplier: { type: Number, default: 1, min: 1, max: 5 },
    stripeSessionId: { type: String, trim: true },
    stripeSubscriptionId: { type: String, trim: true },
},
mfa: {
    secret: { type: String, trim: true },
    enabled: { type: Boolean, default: false },
    enabledAt: { type: Date },
    recoveryCodes: [{ type: String }]
},
stripeConnectedAccountId: { type: String, trim: true, maxlength: 255 },
stripeConnectStatus: {
    payoutsEnabled: { type: Boolean, default: false },
    chargesEnabled: { type: Boolean, default: false },
    detailsSubmitted: { type: Boolean, default: false },
    updatedAt: { type: Date },
},
deliveryMetrics: {
    avgRating: { type: Number, min: 0, max: 5, default: 0 },
    totalDeliveries: { type: Number, default: 0, min: 0 },
    cancelledCount: { type: Number, default: 0, min: 0 },
    lastActiveAt: { type: Date },
},
isBlocked: { type: Boolean, default: false }

},{timestamps: true})
userSchema.index({location:"2dsphere"})
userSchema.index({username: 1}, {unique: true, sparse: true})

delete mongoose.models.User;
delete mongoose.connection.models["User"];

const User = mongoose.model("User", userSchema);
export default User
