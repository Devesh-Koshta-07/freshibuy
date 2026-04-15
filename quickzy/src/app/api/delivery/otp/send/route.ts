import connectDB from "@/lib/db";
import { sendMail } from "@/lib/mailer";
import Order from "@/models/order.model";
import { NextRequest, NextResponse } from "next/server";

export async function POST(request:NextRequest){
    try{
        await connectDB()
        const {orderId}=await request.json()
        const order=await Order.findById(orderId).populate("user")
        if(!order){
            return NextResponse.json(
                {message:"order not found"},
                {status:400}
            )
        }
        const otp=Math.floor(1000+Math.random()*9000).toString()
        order.deliveryOtp=otp
        await order.save()

        await sendMail(order.user.email,"Your FRESHIBY Delivery OTP – Secure Delivery Confirmation",
            `  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f4;padding:20px 0;font-family:Arial,sans-serif;">
    <tr>
      <td align="center">
        
        <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:12px;overflow:hidden;">
          
          <tr>
            <td style="background:linear-gradient(135deg,#00c853,#64dd17);color:#ffffff;text-align:center;padding:25px;">
              <h1 style="margin:0;font-size:24px;">FRESHIBY</h1>
              <p style="margin:5px 0 0;font-size:14px;">Fast • Fresh • Reliable</p>
            </td>
          </tr>

          <tr>
            <td style="padding:30px;text-align:center;color:#333;">
              <h2>Your Delivery is Here! 🚀</h2>
              <p>Please share this OTP with your delivery partner.</p>

              <div style="margin:25px auto;padding:15px 25px;background:#000;color:#00ff9c;font-size:28px;letter-spacing:6px;border-radius:10px;font-weight:bold;">
                ${otp}
              </div>

              <p style="font-size:14px;color:#666;">
                Do not share this OTP with anyone except delivery partner.
              </p>

              <a href="#" style="display:inline-block;margin-top:20px;padding:12px 24px;background:#00c853;color:#fff;text-decoration:none;border-radius:6px;">
                Track Order
              </a>
            </td>
          </tr>

          <tr>
            <td style="text-align:center;padding:20px;font-size:12px;color:#999;">
              © 2026 FRESHIBY
            </td>
          </tr>

        </table>

      </td>
    </tr>
  </table>
`)

return NextResponse.json(
{message:"OTP sent successfully"},
{status:200}
)
    }catch (error){
return NextResponse.json(
{message:`send otp error ${error}`},
{status:500}
)
    }
}