import mongoose from "mongoose";

const siteSettingSchema = new mongoose.Schema({
    key: {
        type: String,
        required: true,
        unique: true,
    },
    value: {
        type: String,
        default: null,
    },
}, { timestamps: true });

const SiteSetting = mongoose.models.SiteSetting || mongoose.model("SiteSetting", siteSettingSchema);

export default SiteSetting;
