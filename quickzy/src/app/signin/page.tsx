'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { signIn } from 'next-auth/react';
import { useSearchParams } from 'next/navigation';
import { DEFAULT_AUTH_BACKGROUND, useBackgroundUrl } from '@/lib/backgroundConfig';

function SignInContent() {
  const { backgroundUrl: BACKGROUND_IMAGE_URL } = useBackgroundUrl();
  const [formData, setFormData] = useState({
    emailOrUsername: '',
    password: '',
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get('callbackUrl') || '/dashboard';

  // Handle auth provider conflict errors from Google callback
  const urlError = searchParams.get('error');
  const conflictEmail = searchParams.get('email');
  const providerConflictMessage =
    urlError === 'CredentialsAccountExists'
      ? `The email ${conflictEmail || ''} is registered with a password. Please enter your password to sign in.`
      : null;

  const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];
  const EASE_IN_OUT: [number, number, number, number] = [0.42, 0, 0.58, 1];
  const EASE_IN: [number, number, number, number] = [0.42, 0, 1, 1];
  const EASE_LINEAR: [number, number, number, number] = [0, 0, 1, 1];

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    // Validation
    if (!formData.emailOrUsername || !formData.password) {
      setError('Email/username and password are required');
      setIsLoading(false);
      return;
    }

    if (formData.password.length < 6) {
      setError('Password must be at least 6 characters');
      setIsLoading(false);
      return;
    }

    try {
      const result = await signIn('credentials', {
        emailOrUsername: formData.emailOrUsername,
        password: formData.password,
        callbackUrl,
        redirect: false,
      });

      if (!result?.ok) {
        let errorMessage = result?.error || 'Invalid credentials';

        // Handle auth provider conflict
        if (errorMessage.startsWith('GOOGLE_ACCOUNT|')) {
          errorMessage = errorMessage.replace('GOOGLE_ACCOUNT|', '');
        }

        setError(errorMessage);
        setIsLoading(false);
        return;
      }

      setFormData({ emailOrUsername: '', password: '' });
      window.location.assign(result.url || callbackUrl);
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'An error occurred. Please try again.';
      setError(errorMsg);
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    try {
      setError('');
      await signIn('google', { redirect: true, callbackUrl });
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Google sign-in failed';
      setError(errorMsg);
    }
  };

  const containerVariants = {
    visible: {
      transition: {
        staggerChildren: 0.1,
        delayChildren: 0.3,
      },
    },
  };

  const fieldVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.5,
        ease: EASE_OUT,
      },
    },
  };

  const buttonVariants = {
    hover: {
      scale: 1.03,
      transition: { duration: 0.3, ease: EASE_IN_OUT },
    },
    tap: {
      scale: 0.97,
      transition: { duration: 0.1 },
    },
  };

  const socialButtonVariants = {
    hidden: { opacity: 0, y: 30 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.5,
        ease: EASE_OUT,
      },
    },
    hover: {
      scale: 1.05,
      transition: { duration: 0.2 },
    },
  };

  const errorVariants = {
    hidden: { opacity: 0, height: 0 },
    visible: {
      opacity: 1,
      height: 'auto',
      transition: {
        duration: 0.4,
        ease: EASE_OUT,
      },
    },
    exit: {
      opacity: 0,
      height: 0,
      transition: {
        duration: 0.3,
        ease: EASE_IN,
      },
    },
  };

  return (
    <div
      className="min-h-screen w-screen overflow-hidden flex items-center justify-center relative"
      style={{
        backgroundImage: BACKGROUND_IMAGE_URL ? `url(${BACKGROUND_IMAGE_URL})` : DEFAULT_AUTH_BACKGROUND,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed',
      }}
    >
      {/* Animated Background Blobs - Only show if no custom background */}
      {!BACKGROUND_IMAGE_URL && (
        <div className="fixed inset-0 pointer-events-none">
          <motion.div
            className="absolute top-10 -left-20 w-80 h-80 bg-purple-500 rounded-full mix-blend-multiply filter blur-3xl opacity-15"
            animate={{ y: [0, -20, 0] }}
            transition={{ duration: 8, repeat: Infinity, ease: EASE_IN_OUT }}
          />
          <motion.div
            className="absolute -bottom-20 right-10 w-80 h-80 bg-blue-500 rounded-full mix-blend-multiply filter blur-3xl opacity-15"
            animate={{ y: [0, 20, 0] }}
            transition={{ duration: 10, repeat: Infinity, ease: EASE_IN_OUT }}
          />
        </div>
      )}

      {/* Card Container */}
      <motion.div
        className="relative z-10 w-full max-w-md mx-4 h-fit"
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.5, ease: EASE_OUT }}
      >
        {/* Glassmorphism Card */}
        <motion.div className="backdrop-blur-xl bg-white/10 border border-white/20 rounded-3xl p-8 shadow-2xl shadow-purple-500/20">
          {/* Header */}
          <motion.div
            className="mb-8 text-center"
            variants={fieldVariants}
            initial="hidden"
            animate="visible"
          >
            <h1 className="text-4xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-white via-blue-100 to-purple-200 mb-2">
              Welcome Back
            </h1>
            <p className="text-white/70">Sign in to your Freshiby account</p>
          </motion.div>

          {/* Provider Conflict Message */}
          {providerConflictMessage && (
            <motion.div
              className="mb-4 overflow-hidden"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
            >
              <div className="bg-amber-500/20 border border-amber-500/50 backdrop-blur-sm rounded-lg p-3">
                <p className="text-amber-200 text-sm font-medium">{providerConflictMessage}</p>
              </div>
            </motion.div>
          )}

          {/* Error Message */}
          <AnimatePresence mode="wait">
            {error && (
              <motion.div
                className="mb-4 overflow-hidden"
                variants={errorVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
              >
                <div className="bg-red-500/20 border border-red-500/50 backdrop-blur-sm rounded-lg p-3">
                  <p className="text-red-200 text-sm font-medium">{error}</p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Form */}
          <motion.form onSubmit={handleSubmit} className="space-y-4">
            <motion.div
              className="space-y-4"
              variants={containerVariants}
              initial="hidden"
              animate="visible"
            >
              {/* Email or Username Field */}
              <motion.div variants={fieldVariants}>
                <label className="block text-sm font-medium text-white/90 mb-2">
                  Email or Username
                </label>
                <motion.input
                  type="text"
                  name="emailOrUsername"
                  value={formData.emailOrUsername}
                  onChange={handleChange}
                  placeholder="you@example.com or john_doe"
                  className="w-full px-4 py-3 bg-white/10 backdrop-blur-md border border-white/20 rounded-lg text-white placeholder-white/40 focus:outline-none focus:border-white/40 focus:bg-white/15 transition-all duration-300"
                  whileFocus={{
                    boxShadow: '0 0 20px rgba(168, 85, 247, 0.3)',
                  }}
                />
              </motion.div>

              {/* Password Field */}
              <motion.div variants={fieldVariants}>
                <div className="flex justify-between items-center mb-2">
                  <label className="block text-sm font-medium text-white/90">
                    Password
                  </label>
                  <Link
                    href="/forgot-password"
                    className="text-xs text-blue-300 hover:text-blue-200 transition-colors"
                  >
                    Forgot?
                  </Link>
                </div>
                <div className="relative">
                  <motion.input
                    type={showPassword ? 'text' : 'password'}
                    name="password"
                    value={formData.password}
                    onChange={handleChange}
                    placeholder="••••••••"
                    className="w-full px-4 py-3 pr-12 bg-white/10 backdrop-blur-md border border-white/20 rounded-lg text-white placeholder-white/40 focus:outline-none focus:border-white/40 focus:bg-white/15 transition-all duration-300"
                    whileFocus={{
                      boxShadow: '0 0 20px rgba(168, 85, 247, 0.3)',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 transform -translate-y-1/2 text-white/60 hover:text-white/90 transition-colors duration-200"
                  >
                    {showPassword ? (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                      </svg>
                    ) : (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-4.803m5.596-3.856a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      </svg>
                    )}
                  </button>
                </div>
              </motion.div>
            </motion.div>

            {/* Sign In Button */}
            <motion.button
              type="submit"
              disabled={isLoading}
              className="w-full mt-6 relative group"
              variants={buttonVariants}
              whileHover="hover"
              whileTap="tap"
            >
              <div className="absolute inset-0 bg-gradient-to-r from-purple-600 to-blue-600 rounded-lg blur group-hover:blur-md transition-all duration-300 group-disabled:opacity-50" />
              <div className="relative px-4 py-3 bg-gradient-to-r from-purple-600 to-blue-600 rounded-lg">
                <span className="font-semibold text-white relative flex items-center justify-center gap-2">
                  {isLoading ? (
                    <>
                      <motion.div
                        className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full"
                        animate={{ rotate: 360 }}
                        transition={{
                          duration: 1,
                          repeat: Infinity,
                          ease: EASE_LINEAR,
                        }}
                      />
                      Signing in...
                    </>
                  ) : (
                    'Sign In'
                  )}
                </span>
              </div>
            </motion.button>
          </motion.form>

          {/* Divider */}
          <motion.div
            className="flex items-center gap-4 my-8"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.5, duration: 0.5 }}
          >
            <div className="flex-1 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent" />
            <span className="text-white/60 text-sm font-medium">or continue with</span>
            <div className="flex-1 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent" />
          </motion.div>

          {/* Social Buttons */}
          <div className="grid grid-cols-2 gap-4">
            <motion.button
              type="button"
              onClick={handleGoogleSignIn}
              className="relative group overflow-hidden rounded-lg p-3 bg-white/10 border border-white/20 hover:bg-white/15 transition-all duration-300"
              variants={socialButtonVariants}
              initial="hidden"
              animate="visible"
              transition={{ delay: 0.6 }}
              whileHover="hover"
            >
              <div className="relative z-10 flex items-center justify-center gap-2">
                <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                </svg>
                <span className="text-white/90 text-sm font-medium hidden sm:inline">Google</span>
              </div>
            </motion.button>

            <motion.button
              type="button"
              className="relative group overflow-hidden rounded-lg p-3 bg-white/10 border border-white/20 hover:bg-white/15 transition-all duration-300"
              variants={socialButtonVariants}
              initial="hidden"
              animate="visible"
              transition={{ delay: 0.7 }}
              whileHover="hover"
            >
              <div className="relative z-10 flex items-center justify-center gap-2">
                <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v 3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" />
                </svg>
                <span className="text-white/90 text-sm font-medium hidden sm:inline">GitHub</span>
              </div>
            </motion.button>
          </div>

          {/* Sign Up Link */}
          <motion.p
            className="text-center text-white/70 text-sm mt-6"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.8, duration: 0.5 }}
          >
            Don&apos;t have an account?{' '}
            <Link
              href="/register"
              className="text-blue-300 hover:text-blue-200 font-semibold transition-colors duration-300"
            >
              Sign Up
            </Link>
          </motion.p>
        </motion.div>
      </motion.div>
    </div>
  );
}

export default function SignIn() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#0b1110]" />}>
      <SignInContent />
    </Suspense>
  );
}
