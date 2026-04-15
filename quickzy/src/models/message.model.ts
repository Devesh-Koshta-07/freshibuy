import mongoose from "mongoose";

interface IMessage{
    _id?:mongoose.Types.ObjectId,
    roomId:mongoose.Types.ObjectId,
    text?:string,
    gifUrl?:string,
    senderId:mongoose.Types.ObjectId,
    time:string,
    seenBy?:mongoose.Types.ObjectId[],
    seenAt?:Map<string, Date>,
    replyTo?:mongoose.Types.ObjectId | null,
    isPinned?:boolean,
    pinnedAt?:Date | null,
    pinnedBy?:mongoose.Types.ObjectId | null,
    createdAt?:Date,
    updatedAt?:Date
}

const messageSchema=new mongoose.Schema<IMessage>({
    roomId:{
        type:mongoose.Schema.Types.ObjectId,
        ref:"ChatRoom"
    },
    text:{
        type:String,
        trim:true,
        maxlength:1000,
        default:""
    },
    gifUrl:{
        type:String,
        trim:true,
        maxlength:1500,
        default:""
    },
     senderId:{
        type:mongoose.Schema.Types.ObjectId,
        ref:"User"
     },
     time:String,
     seenBy:[{
        type:mongoose.Schema.Types.ObjectId,
        ref:"User"
     }],
     seenAt:{
        type:Map,
        of:Date,
        default:{}
     },
     replyTo:{
        type:mongoose.Schema.Types.ObjectId,
        ref:"Message",
        default:null
     },
     isPinned:{
        type:Boolean,
        default:false
     },
     pinnedAt:{
        type:Date,
        default:null
     },
     pinnedBy:{
        type:mongoose.Schema.Types.ObjectId,
        ref:"User",
        default:null
     }

},{timestamps:true})

messageSchema.index({ roomId: 1, createdAt: 1 })
messageSchema.index({ senderId: 1, createdAt: -1 })
messageSchema.index({ roomId: 1, isPinned: -1, pinnedAt: -1, createdAt: -1 })

// In dev mode, delete the cached model so schema changes (like new fields) take effect on hot reload.
if (process.env.NODE_ENV !== 'production' && mongoose.models.Message) {
  delete mongoose.models.Message
}

const Message = mongoose.models.Message || mongoose.model("Message", messageSchema)
export default Message
