import connectDB from "@/lib/db";
import User from "@/models/user.model";
import bcrypt from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import { isValidUsername, isUsernameTaken, addUsernameToBloom } from "@/lib/usernameService";

 export async function POST(request:NextRequest){
    try{
        await connectDB()
        const {name,email,password,username}=await request.json()
        
        // Validate required fields
        if(!name || !email || !password || !username){
            return NextResponse.json(
                {message:"All fields are required!"},
                {status:400}
            )
        }
        
        // Validate password length
        if(password.length < 6){
            return NextResponse.json(
                {message:"Password must be at least 6 characters!"},
                {status:400}
            )
        }

        // Validate username format
        const usernameValidation = isValidUsername(username)
        if (!usernameValidation.valid) {
            return NextResponse.json(
                {message: usernameValidation.error},
                {status:400}
            )
        }

        // Check if username is taken (Bloom filter + DB)
        const usernameTaken = await isUsernameTaken(username.toLowerCase().trim())
        if (usernameTaken) {
            return NextResponse.json(
                {message:"Username is already taken!"},
                {status:400}
            )
        }
        
        // Check if email already exists
        const existUser=await User.findOne({email})
        if(existUser){
            // Check if they registered via Google
            if(existUser.authProvider === "google"){
                return NextResponse.json(
                    {message:"This email is linked to a Google account. Please sign in with Google."},
                    {status:400}
                )
            }
            return NextResponse.json(
                {message:"Email already exists!"},
                {status:400}
            )
        }
        
        const hashedPassword=await bcrypt.hash(password,10)
        const normalizedUsername = username.toLowerCase().trim()
        const user=await User.create({
            name,
            email,
            password:hashedPassword,
            username: normalizedUsername,
            authProvider: "credentials"
        })

        // Add username to Bloom filter
        await addUsernameToBloom(normalizedUsername)

         return NextResponse.json(
                {message:"User registered successfully", user},
                {status:200}
            )
    } catch(error) {
         return NextResponse.json(
                {message:`Registration error: ${error}`},
                {status:500}
            )
    }
 }