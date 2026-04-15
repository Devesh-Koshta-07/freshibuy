import mongoose from "mongoose";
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
    role:"user"|"deliveryboy"|"admin"
    image?:string;
    authProvider?: "credentials" | "google" | "otp";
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
        address?:string;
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
    wishlist?: mongoose.Types.ObjectId[];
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
    enum:["user","deliveryboy","admin"],
    default:"user"

},
image:{
    type:String
},
authProvider:{
    type:String,
    enum:["credentials","google","otp"]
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
    address:{type:String},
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
wishlist: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Grocery' }]

},{timestamps: true})
userSchema.index({location:"2dsphere"})
userSchema.index({username: 1}, {unique: true, sparse: true})

const User=mongoose.models.User || mongoose.model<IUser>("User",userSchema);
export default User


