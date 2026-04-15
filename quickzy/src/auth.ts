import NextAuth from "next-auth"
import Credentials from "next-auth/providers/credentials"
import connectDB from "./lib/db"
import User from "./models/user.model"
import bcrypt from "bcryptjs"
import Google from "next-auth/providers/google"
import { redisGet, redisDel } from "./lib/redis"
import { generateUniqueUsername, addUsernameToBloom } from "./lib/usernameService"

const normalizeRole = (role: unknown): string =>
  role === "deliveryBoy" ? "deliveryboy" : typeof role === "string" ? role : "user"

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    // ── Provider 1: Password-based login (username OR email) ──
    Credentials({
      id: "credentials",
      credentials: {
        emailOrUsername: { label: "Email or Username", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials.emailOrUsername || !credentials.password) {
          throw new Error("Email/username and password are required")
        }

        if ((credentials.password as string).length < 6) {
          throw new Error("Password must be at least 6 characters")
        }

        await connectDB()
        const input = (credentials.emailOrUsername as string).trim().toLowerCase()
        const password = credentials.password as string

        // Detect if input is email or username
        const isEmail = input.includes("@")
        const query = isEmail ? { email: input } : { username: input }
        const user = await User.findOne(query)

        if (!user) {
          throw new Error("User does not exist")
        }

        // ── Auth provider conflict: Google-registered user trying email/password login ──
        if (user.authProvider === "google") {
          throw new Error("GOOGLE_ACCOUNT|This account uses Google Sign-In. Please sign in with Google.")
        }

        if (!user.password) {
          throw new Error("GOOGLE_ACCOUNT|This account uses Google Sign-In. Please sign in with Google.")
        }

        const isMatch = await bcrypt.compare(password, user.password)
        if (!isMatch) {
          throw new Error("Incorrect password")
        }

        return {
          id: user._id.toString(),
          email: user.email,
          name: user.name,
          role: normalizeRole(user.role),
          username: user.username,
          authProvider: user.authProvider,
        }
      },
    }),

    // ── Provider 2: OTP-based deferred login (PRD §4.2) ──
    Credentials({
      id: "otp-login",
      credentials: {
        email: { label: "Email", type: "email" },
        otp: { label: "OTP", type: "text" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.otp) {
          throw new Error("Email and OTP are required")
        }

        const normalizedEmail = (credentials.email as string).trim().toLowerCase()
        const otpKey = `otp:${normalizedEmail}`

        // Verify OTP against Redis
        const storedOtp = await redisGet(otpKey)
        if (!storedOtp) {
          throw new Error("OTP expired. Please request a new one.")
        }
        if (storedOtp !== (credentials.otp as string).trim()) {
          throw new Error("Invalid OTP")
        }

        // OTP valid — delete so it can't be reused
        await redisDel(otpKey)

        // Upsert user in MongoDB
        await connectDB()
        let user = await User.findOne({ email: normalizedEmail })

        if (!user) {
          const username = await generateUniqueUsername(normalizedEmail.split("@")[0])
          user = await User.create({
            email: normalizedEmail,
            name: normalizedEmail.split("@")[0],
            username,
            role: "user",
            isVerified: true,
            authProvider: "otp",
            password: Math.random().toString(36).substring(7),
          })
          await addUsernameToBloom(username)
        } else {
          user.lastLogin = new Date()
          user.updatedAt = new Date()
          await user.save()
        }

        return {
          id: user._id.toString(),
          email: user.email,
          name: user.name,
          role: normalizeRole(user.role),
          username: user.username,
          authProvider: user.authProvider,
        }
      },
    }),

    // ── Provider 3: Google OAuth ──
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      allowDangerousEmailAccountLinking: false,
    }),
  ],

  callbacks: {
    async signIn({ user, account }) {
      try {
        if (account?.provider === "google") {
          await connectDB()
          // Use .lean() to get raw MongoDB document — bypasses cached Mongoose defaults
          let dbUser = await User.findOne({ email: user.email }).lean()

          if (dbUser) {
            // ── Auth provider conflict: credentials user trying Google login ──
            // Only block if authProvider is EXPLICITLY "credentials" in the raw DB document
            if (dbUser.authProvider === "credentials") {
              return `/signin?error=CredentialsAccountExists&email=${encodeURIComponent(user.email || "")}`
            }

            // Backfill authProvider for old users who don't have the field
            if (!dbUser.authProvider) {
              await User.updateOne({ _id: dbUser._id }, { $set: { authProvider: "google" } })
              dbUser.authProvider = "google"
            }

            user.id = dbUser._id.toString()
            user.role = normalizeRole(dbUser.role)
            user.username = dbUser.username
            user.authProvider = dbUser.authProvider || "google"
          } else {
            // New user via Google — create with auto-generated username
            const baseName = (user.name || user.email?.split("@")[0] || "user")
            const username = await generateUniqueUsername(baseName)

            dbUser = await User.create({
              name: user.name,
              email: user.email,
              image: user.image,
              username,
              authProvider: "google",
              password: Math.random().toString(36).substring(7),
            })
            await addUsernameToBloom(username)

            user.id = dbUser._id.toString()
            user.role = normalizeRole(dbUser.role)
            user.username = username
            user.authProvider = "google"
          }
        }
        return true
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error)
        console.error("SignIn callback error:", message)
        if (message.includes("Could not connect")) {
          console.error("MongoDB Connection Failed - IP whitelisting issue")
          console.error("Fix: Add 0.0.0.0/0 to MongoDB Atlas IP Whitelist")
        }
        return false
      }
    },

    jwt({ token, user, trigger, session }) {
      if (user) {
        token.id = user.id
        token.name = user.name
        token.email = user.email
        token.role = normalizeRole(user.role)
        token.username = user.username
        token.authProvider = user.authProvider
      }
      if (trigger === "update") {
        token.role = normalizeRole(session.role)
      }
      return token
    },

    session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string
        session.user.name = token.name as string
        session.user.email = token.email as string
        session.user.role = normalizeRole(token.role) as string
        session.user.username = token.username as string
        session.user.authProvider = token.authProvider as string
      }
      return session
    },
  },

  pages: {
    signIn: "/signin",
    error: "/signin",
  },

  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },

  secret: process.env.NEXTAUTH_SECRET,
  trustHost: true,
})
