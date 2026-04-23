import mongoose from 'mongoose'

export interface IAdminAuditLog {
  _id?: mongoose.Types.ObjectId
  actor: mongoose.Types.ObjectId
  action: string
  targetType: string
  targetId?: mongoose.Types.ObjectId
  details?: Record<string, unknown>
  ipAddress?: string
  createdAt?: Date
}

const adminAuditLogSchema = new mongoose.Schema<IAdminAuditLog>(
  {
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    action: { type: String, required: true, trim: true, maxlength: 80 },
    targetType: { type: String, required: true, trim: true, maxlength: 40 },
    targetId: { type: mongoose.Schema.Types.ObjectId },
    details: { type: mongoose.Schema.Types.Mixed },
    ipAddress: { type: String, trim: true, maxlength: 45 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)

adminAuditLogSchema.index({ actor: 1, createdAt: -1 })
adminAuditLogSchema.index({ targetId: 1 })
adminAuditLogSchema.index({ createdAt: -1 })

const AdminAuditLog =
  mongoose.models.AdminAuditLog || mongoose.model<IAdminAuditLog>('AdminAuditLog', adminAuditLogSchema)

export default AdminAuditLog
