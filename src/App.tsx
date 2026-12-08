/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { Upload, Camera, Scissors, Star, Info, ChevronRight, Loader2, CheckCircle2, RefreshCcw, Download, Lock, ShoppingBag, FileText, Sparkles, User, LogOut, History, Bookmark, BookmarkCheck, Mail, Eye, EyeOff, UserPlus, X, XCircle, Trash2, ShieldCheck, AlertCircle, Bell, Settings, Users, MessageSquare, Shield, Scale, ArrowRightLeft, Heart, Zap, Target, Calendar, RefreshCw, Check, Share2, LayoutGrid, Plus, Clock, Scan, Columns, Lightbulb, Sun, Moon, Palette, Maximize2, TrendingUp, Award, Instagram, ExternalLink, AlertTriangle, Save, HelpCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { analyzeFaceAndSuggestStyles, generateHairstyleImage, generateBaseAvatarSketch, generateFashionSketch, GeneratedResult, HairstyleSuggestion, getAIPoweredStylingMetadata, HairAnalysisResult } from './services/geminiService';
import { compressBase64Image, fastResizeImage } from './services/imageUtils';

// Global cache for in-flight compression promises to prevent redundant concurrent canvas compressions for the same image
const compressionCache = new Map<string, Promise<string>>();

const cachedCompressBase64Image = (base64: string, mimeType: string, targetBytes: number): Promise<string> => {
  if (!base64) return Promise.resolve('');
  // Build a highly-unique cache key combining the start, end, and size of the base64, plus the targetBytes
  const key = `${base64.substring(0, 500)}_${base64.substring(base64.length - 500)}_${targetBytes}`;
  
  const existing = compressionCache.get(key);
  if (existing) {
    console.log(`[cachedCompressBase64Image] Reusing active compression promise for target ${targetBytes} bytes`);
    return existing;
  }
  
  console.log(`[cachedCompressBase64Image] Triggering fresh canvas compression for target ${targetBytes} bytes`);
  const promise = compressBase64Image(base64, mimeType, targetBytes);
  compressionCache.set(key, promise);
  
  // Prune on error so a temporary failure doesn't permanently brick future requests
  promise.catch(() => {
    compressionCache.delete(key);
  });
  
  return promise;
};

import { HAIRSTYLE_LIBRARY, HAIR_COLORS, HAIR_TECHNOLOGIES, LIGHTING_SIMULATIONS } from './constants';
import { LegalModal, ImpressumContent, DatenschutzContent, AGBContent, WiderrufContent, AboutContent } from './components/LegalModals';
import { CookieBanner } from './components/CookieBanner';
import StylingStudio from './components/StylingStudio';
import defaultTemplates from './template_sketches.json';
import UserDashboard from './components/UserDashboard';
import AdminDashboard from './components/AdminDashboard';
import PollCreator from './components/PollCreator';
import SupportModal from './components/SupportModal';
import SeoLandingPage from './components/SeoLandingPage';
import FreeAppLandingPage from './components/FreeAppLandingPage';
import HairstyleQuizLandingPage from './components/HairstyleQuizLandingPage';
import NoAppOnlineTestingLandingPage from './components/NoAppOnlineTestingLandingPage';
import FreeHairstyleTestingLandingPage from './components/FreeHairstyleTestingLandingPage';
import PhotoTestingLandingPage from './components/PhotoTestingLandingPage';
import HairstyleSimulatorLandingPage from './components/HairstyleSimulatorLandingPage';

declare global {
  interface Window {
    aistudio: {
      hasSelectedApiKey: () => Promise<boolean>;
      openSelectKey: () => Promise<void>;
    };
  }
}

import ReactGA from 'react-ga4';
import { jsPDF } from 'jspdf';
import confetti from 'canvas-confetti';
import { 
  auth, 
  googleProvider, 
  signInWithPopup, 
  signOut, 
  onAuthStateChanged, 
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  sendPasswordResetEmail,
  sendEmailVerification,
  deleteUser,
  db, 
  doc, 
  setDoc, 
  getDoc, 
  getDocs,
  updateDoc,
  increment,
  arrayUnion,
  addDoc,
  collection, 
  query, 
  where,
  orderBy, 
  onSnapshot, 
  serverTimestamp,
  Timestamp,
  deleteDoc,
  FirebaseUser,
  handleFirestoreError,
  OperationType
} from './firebase';

// Helper to safely verify guest paid status without false positives
function checkInitialGuestPaid(): boolean {
  if (typeof window === 'undefined') return false;
  const isPaidStr = localStorage.getItem('frisurenai_guest_is_paid');
  if (isPaidStr !== 'true') return false;
  
  const guestPlan = localStorage.getItem('frisurenai_guest_plan') || 'single';
  const paidAtStr = localStorage.getItem('frisurenai_guest_paid_at');
  if (!paidAtStr) return true;
  
  const paidAt = parseInt(paidAtStr, 10);
  if (isNaN(paidAt)) return true;
  
  const now = Date.now();
  let durationMs = 24 * 60 * 60 * 1000; // 24 hours for Tagespass (single)
  if (guestPlan === 'monthly' || guestPlan === 'upsell') durationMs = 30 * 24 * 60 * 60 * 1000;
  if (guestPlan === 'yearly') durationMs = 365 * 24 * 60 * 60 * 1000;
  
  if (now - paidAt > durationMs) {
    localStorage.removeItem('frisurenai_guest_is_paid');
    localStorage.removeItem('frisurenai_guest_plan');
    localStorage.removeItem('frisurenai_guest_paid_at');
    return false;
  }
  return true;
}

export default function App() {
  const [image, setImage] = useState<string | null>(() => localStorage.getItem('frisurenai_pending_image'));
  const [hdImage, setHdImage] = useState<string | null>(() => localStorage.getItem('frisurenai_pending_hd_image'));

  const [pendingPayment, setPendingPayment] = useState<{
    plan: string;
    uid: string | null;
    sessionId?: string | null;
    subscriptionId?: string | null;
    customerId?: string | null;
    currentPeriodEnd?: number | null;
  } | null>(null);
  const pendingPaymentRef = useRef(pendingPayment);
  pendingPaymentRef.current = pendingPayment;
  const [pendingStudioSelection, setPendingStudioSelection] = useState<{styleId: string, colorId: string, techId: string} | null>(() => {
    const saved = localStorage.getItem('frisurenai_pending_studio_selection');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        return null;
      }
    }
    return null;
  });
  const [isAutoGeneratingFromStripe, setIsAutoGeneratingFromStripe] = useState(false);
  const [stripeGenerationError, setStripeGenerationError] = useState<string | null>(null);
  const [pendingCheckoutPlan, setPendingCheckoutPlan] = useState<'single' | 'monthly' | 'yearly' | 'upsell' | null>(null);
  const [mimeType, setMimeType] = useState<string>(() => localStorage.getItem('frisurenai_pending_mime_type') || '');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatingResultId, setGeneratingResultId] = useState<string | null>(null);
  const [results, setResults] = useState<GeneratedResult[]>(() => {
    const saved = localStorage.getItem('frisurenai_pending_results');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error("Failed to parse pending results", e);
      }
    }
    return [];
  });
  const [selectedResult, setSelectedResult] = useState<GeneratedResult | null>(() => {
    const saved = localStorage.getItem('frisurenai_pending_selected_result');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error("Failed to parse pending selected result", e);
      }
    }
    return null;
  });
  const [isFullscreenImageOpen, setIsFullscreenImageOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generationProgress, setGenerationProgress] = useState(0);
  const [isPremium, setIsPremium] = useState<boolean>(() => {
    // Only initialize as premium if guest has an active, verified, unexpired paid pass.
    // NEVER grant premium merely from an uncompleted checkout attempt or pending_plan!
    return checkInitialGuestPaid();
  });
  const [userPlan, setUserPlan] = useState<string | null>(() => {
    if (checkInitialGuestPaid()) {
      return localStorage.getItem('frisurenai_guest_plan') || 'single';
    }
    return null;
  });
  const [premiumExpiresAt, setPremiumExpiresAt] = useState<any>(null);
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmationText, setDeleteConfirmationText] = useState('');
  const [showPricingModal, setShowPricingModal] = useState(false);
  const [pricingSource, setPricingSource] = useState<'general' | 'styling_studio'>('general');
  const [selectedPlanId, setSelectedPlanId] = useState<'yearly' | 'monthly' | 'single' | 'studio-single' | null>(null);
  const [expandedEnhancerId, setExpandedEnhancerId] = useState<string | null>(null);
  const savingIdsRef = useRef<Map<string, string | null>>(new Map());
  const activeSavesRef = useRef<Map<string, Promise<any>>>(new Map());
  const [showAdminDashboard, setShowAdminDashboard] = useState(false);
  const [showSupportModal, setShowSupportModal] = useState(false);
  const [supportInitialCategory, setSupportInitialCategory] = useState<'general' | 'payment' | 'bug' | 'feedback'>('general');
  const [avatarSketch, setAvatarSketch] = useState<string | null>(() => localStorage.getItem('frisurenai_pending_avatar_sketch'));
  const [baseSketch, setBaseSketch] = useState<string | null>(() => localStorage.getItem('frisurenai_pending_base_sketch'));
  const [sketchReferenceImage, setSketchReferenceImage] = useState<string | null>(() => localStorage.getItem('frisurenai_pending_sketch_ref_image'));
  const [sketchReferenceMimeType, setSketchReferenceMimeType] = useState<string | null>(() => localStorage.getItem('frisurenai_pending_sketch_ref_mime'));
  const [hairstyleSketches, setHairstyleSketches] = useState<Record<string, string>>({});
  const [templateSketches, setTemplateSketches] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    try {
      if (Array.isArray(defaultTemplates)) {
        defaultTemplates.forEach((t: any) => {
          if (t.id && t.data) {
            initial[t.id] = t.data;
          }
        });
      }
    } catch (e) {
      console.warn("Failed to load local template sketches fallback:", e);
    }
    return initial;
  });
  const [isTemplateSketchesLoading, setIsTemplateSketchesLoading] = useState(true);
  const [isGeneratingBackground, setIsGeneratingBackground] = useState(false);
  const backgroundGenQueueRef = useRef<boolean>(false);
  const [showUpsellModal, setShowUpsellModal] = useState(false);
  const [timeLeft, setTimeLeft] = useState(900); // 15 minutes countdown
  const [selectedLibraryStyle, setSelectedLibraryStyle] = useState<typeof HAIRSTYLE_LIBRARY[0] | null>(null);
  const [selectedColor, setSelectedColor] = useState<typeof HAIR_COLORS[0] | null>(null);
  const [isGeneratingCustom, setIsGeneratingCustom] = useState(false);
  const [lastCustomResult, setLastCustomResult] = useState<GeneratedResult | null>(null);
  const [customResults, setCustomResults] = useState<GeneratedResult[]>(() => {
    const saved = localStorage.getItem('frisurenai_pending_custom_results');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error("Failed to parse pending custom results", e);
      }
    }
    return [];
  });
  const [needsApiKey, setNeedsApiKey] = useState(false);
  
  const isPaymentProcessingRef = useRef(false);
  
  // Legal Modals State
  const [activeLegalModal, setActiveLegalModal] = useState<'impressum' | 'datenschutz' | 'agb' | 'widerruf' | 'about' | null>(null);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [agreedToWiderruf, setAgreedToWiderruf] = useState(false);
  const [isQuickCheckout, setIsQuickCheckout] = useState(false);
  
  // GA4 Initialization
  const trackEvent = (action: string, category: string = 'User', label?: string, value?: number, params?: any) => {
    try {
      ReactGA.event({
        category,
        action,
        label,
        value,
        ...params
      });
    } catch (err) {
      console.warn("GA Tracking failed", err);
    }
  };

  const handleShowPricing = (source: 'general' | 'styling_studio' | 'quick_single' = 'general') => {
    setPricingSource(source === 'quick_single' ? 'general' : source);
    if (source === 'quick_single') {
      setIsQuickCheckout(true);
      setSelectedPlanId('single');
    } else {
      setIsQuickCheckout(false);
      setSelectedPlanId(null);
    }
    setShowPricingModal(true);
    trackEvent('paywall_viewed', 'Revenue', source);
  };

  useEffect(() => {
    const gaId = (import.meta as any).env.VITE_GA_MEASUREMENT_ID;
    if (gaId) {
      ReactGA.initialize(gaId);
      ReactGA.send("pageview");
    }

    const onShowPricingModal = (e: any) => handleShowPricing(e.detail?.source || 'general');
    window.addEventListener('show-pricing-modal', onShowPricingModal as any);
    return () => window.removeEventListener('show-pricing-modal', onShowPricingModal as any);
  }, []);

  // Firebase State
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [userData, setUserData] = useState<any>(null);
  const [savedResults, setSavedResults] = useState<GeneratedResult[]>([]);
  const [showGallery, setShowGallery] = useState(false);
  const [isSaving, setIsSaving] = useState<string | null>(null);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginName, setLoginName] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authInitializing, setAuthInitializing] = useState(true);
  const [isSyncingCheckout, setIsSyncingCheckout] = useState(false);
  const isSyncingCheckoutRef = useRef(false);
  const [authMessage, setAuthMessage] = useState<{ type: 'success' | 'error' | 'info', text: string } | null>(null);
  const [faceAnalysis, setFaceAnalysis] = useState<any>(() => {
    const saved = localStorage.getItem('frisurenai_pending_face_analysis');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        return null;
      }
    }
    return null;
  });
  const [hairAnalysis, setHairAnalysis] = useState<HairAnalysisResult | null>(() => {
    const saved = localStorage.getItem('frisurenai_pending_hair_analysis');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        return null;
      }
    }
    return null;
  });
  const [isGeneratingSketch, setIsGeneratingSketch] = useState(false);
  const [usageCount, setUsageCount] = useState(0);
  const [studioCredits, setStudioCredits] = useState(() => {
    const pending = localStorage.getItem('frisurenai_pending_studio_credits');
    return pending ? parseInt(pending) : 0;
  });
  const studioCreditsRef = useRef(studioCredits);
  const checkGuestPaidActive = (): boolean => checkInitialGuestPaid();

  const isPaid = isPremium || checkGuestPaidActive();
  const isPro = (isPremium && (userPlan === 'monthly' || userPlan === 'yearly' || userPlan === 'upsell'));
  const canUseStudio = isPaid || studioCredits > 0;
  const [clientIp, setClientIp] = useState<string | null>(null);

  const [pendingTab, setPendingTab] = useState<'overview' | 'studio' | 'gallery' | 'polls' | 'account' | null>(null);
  const [activePoll, setActivePoll] = useState<any>(null);
  const [isPollSyncing, setIsPollSyncing] = useState(() => new URLSearchParams(window.location.search).has('poll'));
  const [votedId, setVotedId] = useState<string | null>(null);
  const [isCreatingPoll, setIsCreatingPoll] = useState(false);
  const [pollShareUrl, setPollShareUrl] = useState<string | null>(null);
  const [userPolls, setUserPolls] = useState<any[]>([]);
  const [showPollCreator, setShowPollCreator] = useState(false);
  const [pollInitialSelectedIds, setPollInitialSelectedIds] = useState<string[]>([]);
  const [dashboardTab, setDashboardTab] = useState<'overview' | 'studio' | 'gallery' | 'polls' | 'hairAnalysis' | 'account'>('overview');
  const [currentPath, setCurrentPath] = useState(() => window.location.pathname);
  const [activeCategory, setActiveCategory] = useState<string>('short');

  const [showExitConfirmation, setShowExitConfirmation] = useState(false);
  const isExitingRef = useRef(false);
  const isCleaningUpModalHistoryRef = useRef(false);

  // Track modal states in refs so the popstate listeners can access the latest values
  // without triggering redundant effect cleanup/re-run cycles.
  const selectedResultRef = useRef(selectedResult);
  const isFullscreenImageOpenRef = useRef(isFullscreenImageOpen);

  useEffect(() => {
    selectedResultRef.current = selectedResult;
    isFullscreenImageOpenRef.current = isFullscreenImageOpen;
  }, [selectedResult, isFullscreenImageOpen]);

  const isModalActive = !!selectedResult || isFullscreenImageOpen;

  // Verlaufssperre (Prevent exits of results page and prompt saving)
  useEffect(() => {
    if (results.length > 0 && !isExitingRef.current) {
      const handlePopState = (event: PopStateEvent) => {
        if (isExitingRef.current) return;
        
        // If we are currently cleaning up modal history state, skip warning
        if (isCleaningUpModalHistoryRef.current) {
          isCleaningUpModalHistoryRef.current = false;
          return;
        }

        // If a modal or lightbox is open, handle popstate closing via the dedicated effect
        if (selectedResultRef.current || isFullscreenImageOpenRef.current) {
          return;
        }
        
        // Push dummy state back onto the stack to lock back behavior
        window.history.pushState({ isResults: true }, '', window.location.href);
        
        // Open custom confirmation dialog
        setShowExitConfirmation(true);
      };

      // Ensure we have a dummy state on top of the stack
      if (!window.history.state || !window.history.state.isResults) {
        window.history.pushState({ isResults: true }, '', window.location.href);
      }

      window.addEventListener('popstate', handlePopState);
      return () => {
        window.removeEventListener('popstate', handlePopState);
      };
    }
  }, [results.length]);

  // Handle closing detail modal or fullscreen lightbox on browser back click (popstate)
  useEffect(() => {
    if (isModalActive) {
      // Push a dummy detail state to history so there is something to "go back" from
      window.history.pushState({ isModalOpen: true }, '');

      const handlePopState = (e: PopStateEvent) => {
        if (isCleaningUpModalHistoryRef.current) {
          return;
        }
        const isFullscreen = isFullscreenImageOpenRef.current;
        const currentResult = selectedResultRef.current;

        // If fullscreen is open, close it first
        if (isFullscreen) {
          setIsFullscreenImageOpen(false);
          // Put the modal state back if the detail modal is still open
          if (currentResult) {
            window.history.pushState({ isModalOpen: true }, '');
          }
        } else if (currentResult) {
          // Otherwise close the detail modal
          setSelectedResult(null);
        }
      };

      window.addEventListener('popstate', handlePopState);

      return () => {
        window.removeEventListener('popstate', handlePopState);
        // If modal was closed from within the app (e.g. click on X or background),
        // we must manually pop our pushed history state so the browser back stack remains clean
        if (window.history.state?.isModalOpen) {
          isCleaningUpModalHistoryRef.current = true;
          window.history.back();
        }
      };
    }
  }, [isModalActive]);

  // Synchronize path state with popstate
  useEffect(() => {
    const handlePathChange = () => {
      setCurrentPath(window.location.pathname);
    };
    window.addEventListener('popstate', handlePathChange);
    return () => {
      window.removeEventListener('popstate', handlePathChange);
    };
  }, []);

  // Prevent accidental reload during initial analysis and registration phases
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      // Allow seamless redirection to Stripe without showing a browser exit warning dialog
      if (isCheckingOut) return;

      // Warn when user is NOT logged in and we have pending erstanalyse data or are analyzing/generating
      if (!user && (faceAnalysis || results.length > 0 || isAnalyzing || isGenerating)) {
        e.preventDefault();
        e.returnValue = "Möchtest du die Seite wirklich verlassen? Deine Erstanalyse und Skizzen gehen dabei verloren.";
        return e.returnValue;
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [user, faceAnalysis, results.length, isAnalyzing, isGenerating, isCheckingOut]);

  // Mirror critical state to localStorage for anonymous users
  useEffect(() => {
    if (user) return;
    
    const timeout = setTimeout(() => {
      try {
        if (results.length > 0) localStorage.setItem('frisurenai_pending_results', JSON.stringify(results));
        if (customResults.length > 0) localStorage.setItem('frisurenai_pending_custom_results', JSON.stringify(customResults));
        if (selectedResult) localStorage.setItem('frisurenai_pending_selected_result', JSON.stringify(selectedResult));
        if (image) localStorage.setItem('frisurenai_pending_image', image);
        if (hdImage) {
          fastResizeImage(hdImage, 1200, 0.75)
            .then(resized => localStorage.setItem('frisurenai_pending_hd_image', resized))
            .catch(() => {});
        }
        if (mimeType) localStorage.setItem('frisurenai_pending_mime_type', mimeType || '');
        if (avatarSketch) localStorage.setItem('frisurenai_pending_avatar_sketch', avatarSketch);
        if (baseSketch) localStorage.setItem('frisurenai_pending_base_sketch', baseSketch);
        if (sketchReferenceImage) localStorage.setItem('frisurenai_pending_sketch_ref_image', sketchReferenceImage);
        if (sketchReferenceMimeType) localStorage.setItem('frisurenai_pending_sketch_ref_mime', sketchReferenceMimeType || '');
        if (faceAnalysis) localStorage.setItem('frisurenai_pending_face_analysis', JSON.stringify(faceAnalysis));
        if (hairAnalysis) localStorage.setItem('frisurenai_pending_hair_analysis', JSON.stringify(hairAnalysis));
      } catch (e) {
        // Silently fail if quota exceeded
      }
    }, 500);
    
    return () => clearTimeout(timeout);
  }, [user, results, customResults, selectedResult, image, hdImage, mimeType, avatarSketch, baseSketch, sketchReferenceImage, sketchReferenceMimeType, faceAnalysis, hairAnalysis]);

  const [isCancellingSubscription, setIsCancellingSubscription] = useState(false);
  const [subscriptionStatus, setSubscriptionStatus] = useState<{
    active: boolean;
    cancel_at_period_end: boolean;
    current_period_end: number;
    plan: string;
  } | null>(null);

  const fetchSubscriptionStatus = async () => {
    if (!user) return;
    if (isPaymentProcessingRef.current || pendingPaymentRef.current) return;
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('payment') === 'success') return;

    try {
      const params = new URLSearchParams();
      if (user.email) params.set('email', user.email);
      const knownSubId = userData?.stripeSubscriptionId || localStorage.getItem('frisurenai_pending_subscription_id');
      const knownCustId = userData?.stripeCustomerId || localStorage.getItem('frisurenai_pending_customer_id');
      if (knownSubId) params.set('subscriptionId', knownSubId);
      if (knownCustId) params.set('customerId', knownCustId);

      const queryString = params.toString() ? `?${params.toString()}` : '';
      const response = await fetch(`/api/subscription-status/${user.uid}${queryString}`);
      if (response.ok) {
        const data = await response.json();
        setSubscriptionStatus(data);

        // SYNC & EXTEND: If Stripe reports an active subscription, ensure Firestore premium status and expiry date are up-to-date with Stripe's current_period_end
        if (data.active) {
          const normalizedPlan = (data.plan === 'upsell' ? 'monthly' : data.plan) || userPlan || 'monthly';
          const stripeExpiryDate = data.current_period_end
            ? new Date(data.current_period_end * 1000)
            : (() => {
                const d = new Date();
                if (normalizedPlan === 'yearly') d.setFullYear(d.getFullYear() + 1);
                else d.setMonth(d.getMonth() + 1);
                return d;
              })();
          console.log("Stripe active subscription verified. Period ends at:", stripeExpiryDate);

          const updatePayload: any = {
            isPremium: true,
            plan: normalizedPlan,
            premiumExpiresAt: Timestamp.fromDate(stripeExpiryDate)
          };
          if (data.id) updatePayload.stripeSubscriptionId = data.id;
          if (data.customerId) updatePayload.stripeCustomerId = data.customerId;

          setIsPremium(true);
          setUserPlan(normalizedPlan as any);
          setPremiumExpiresAt(Timestamp.fromDate(stripeExpiryDate));

          const userDocRef = doc(db, 'users', user.uid);
          await updateDoc(userDocRef, updatePayload).catch(err => console.warn("Failed to auto-extend subscription in Firestore:", err));
        } else if (!data.active && isPremium && (userPlan === 'monthly' || userPlan === 'yearly' || userPlan === 'upsell')) {
          // Never downgrade if the user is still inside their verified paid period unless Stripe explicitly confirmed cancellation/non-payment past period end
          const rawExpiry = premiumExpiresAt || userData?.premiumExpiresAt;
          const currentExpiryDate = rawExpiry
            ? (typeof rawExpiry.toDate === 'function' ? rawExpiry.toDate() : new Date(rawExpiry))
            : null;
          const stillWithinPaidPeriod = currentExpiryDate && !isNaN(currentExpiryDate.getTime()) && new Date() < currentExpiryDate;

          if (!data.verifiedInactive && stillWithinPaidPeriod) {
            console.log("Stripe lookup returned none, preserving active paid period until:", currentExpiryDate);
            return;
          }

          console.log("Lazy Sync: Downgrading user as subscription is no longer active in Stripe");
          const userDocRef = doc(db, 'users', user.uid);
          await updateDoc(userDocRef, {
            isPremium: false,
            plan: null,
            premiumExpiresAt: null
          }).catch(err => console.warn("Failed to downgrade user in Firestore:", err));
        }
      }
    } catch (err: any) {
      console.warn("Failed to fetch subscription status:", err?.message || err);
    }
  };

  useEffect(() => {
    if (user) {
      fetchSubscriptionStatus();
    }
  }, [user, dashboardTab]);

  // Handle post-login redirects
  useEffect(() => {
    if (user && pendingTab) {
      setDashboardTab(pendingTab);
      setPendingTab(null);
      setShowLoginModal(false);
    }
  }, [user, pendingTab]);

  // Background sketch generation for all library styles (DISABLED to use templates and save KI resources)
  useEffect(() => {
    return;
    let active = true;

    // Determine best source for background generation
    const sourceImage = sketchReferenceImage || image;
    const sourceMime = sketchReferenceMimeType || mimeType;

    // ONLY generate background sketches if user is registered/logged in and we have a source, and we are NOT currently generating or auto-generating from Stripe
    if (!user || !sourceImage || isGenerating || isAutoGeneratingFromStripe || !!pendingStudioSelection) return;

    // If we already have the baseSketch, do NOT run background sketches for other library hairstyles while inside the 'studio' tab to prevent API rate limiting / starvation of on-demand try-on requests!
    if (baseSketch && dashboardTab === 'studio') return;

    const getNextStyleToGenerate = (currentSketches: Record<string, string>, activeCat: string) => {
      const pendingStyles = HAIRSTYLE_LIBRARY.filter(s => !currentSketches[s.id]);
      if (pendingStyles.length === 0) return null;

      const categories = ['short', 'medium', 'long', 'trends', 'men'];
      const levelAIds = new Set<string>();
      
      for (const cat of categories) {
        const catStyles = HAIRSTYLE_LIBRARY.filter(s => s.category === cat);
        catStyles.slice(0, 2).forEach(s => levelAIds.add(s.id));
      }

      const pendingLevelA = pendingStyles.filter(s => levelAIds.has(s.id));
      const pendingLevelB = pendingStyles.filter(s => !levelAIds.has(s.id));

      if (pendingLevelA.length > 0) {
        const activeCatLevelA = pendingLevelA.filter(s => s.category === activeCat);
        if (activeCatLevelA.length > 0) {
          return activeCatLevelA[0];
        }
        return pendingLevelA[0];
      }

      if (pendingLevelB.length > 0) {
        const activeCatLevelB = pendingLevelB.filter(s => s.category === activeCat);
        if (activeCatLevelB.length > 0) {
          return activeCatLevelB[0];
        }
        return pendingLevelB[0];
      }

      return null;
    };

    const processQueue = async () => {
      // If there's no base sketch yet, we must generate it first (on-demand background calculation once user active in studio)
      if (!baseSketch) {
        if (dashboardTab !== 'studio') return; // only when active in style studio
        
        setIsGeneratingBackground(true);
        console.log("Generating missing base (bald) sketch in background for active studio user...");
        try {
          const base64Data = sourceImage.split(',')[1];
          const baldSketch = await generateBaseAvatarSketch(base64Data, sourceMime);
          if (!active) return;
          if (baldSketch) {
            setBaseSketch(baldSketch);
            if (auth.currentUser) {
              const userRef = doc(db, 'users', auth.currentUser.uid);
              await setDoc(userRef, { 
                baseSketch: baldSketch,
                lastActive: serverTimestamp()
              }, { merge: true }).catch(e => console.warn("Failed to persist baseSketch", e));
            }
          }
        } catch (err) {
          console.error("Base sketch generation in background failed", err);
        } finally {
          if (active) setIsGeneratingBackground(false);
        }
        return; // Trigger another run when baseSketch changes
      }

      if (!getNextStyleToGenerate(hairstyleSketches, activeCategory)) return;

      setIsGeneratingBackground(true);
      console.log(`Starting background generation... Active Category Priority: ${activeCategory}`);
      
      let localSketches = { ...hairstyleSketches };

      while (active) {
        const style = getNextStyleToGenerate(localSketches, activeCategory);
        if (!style) break;
        if (isGenerating || isAutoGeneratingFromStripe) break; // Pause if user starts a new main generation or auto-generation
        if (!active) break;
        // Double check conditions inside the loop
        if (localSketches[style.id]) continue;
        if (isGenerating || isAutoGeneratingFromStripe) break; // Pause if user starts a new main generation or auto-generation

        try {
          const base64Data = sourceImage.split(',')[1];
          const rawSketch = await generateFashionSketch(base64Data, sourceMime, style.name, baseSketch);
          
          if (!active) break;

          if (rawSketch) {
            // Compress sketch before saving to save space and bandwidth
            const compressed = await fastResizeImage(rawSketch, 512, 0.6);
            if (!active) break;
            
            localSketches = { ...localSketches, [style.id]: compressed };
            setHairstyleSketches(localSketches);

            // Save to Firestore subcollection
            if (auth.currentUser) {
              const sketchRef = doc(db, 'users', auth.currentUser.uid, 'sketches', style.id);
              await setDoc(sketchRef, { 
                id: style.id, 
                data: compressed,
                updatedAt: serverTimestamp() 
              }, { merge: true }).catch(e => console.warn(`Failed to save sketch ${style.id}`, e));
            }
          }
        } catch (err) {
          console.error(`Background gen failed for ${style.name}`, err);
          if (String(err).includes('429')) {
             // wait 60 seconds with active check
             for (let delay = 0; delay < 60; delay++) {
               if (!active) break;
               await new Promise(r => setTimeout(r, 1000));
             }
          }
        }
        
        // Wait longer between background tasks to be extremely gentle on the API
        for (let delay = 0; delay < 10; delay++) {
          if (!active || isGenerating || isAutoGeneratingFromStripe) break;
          await new Promise(r => setTimeout(r, 1000));
        }
      }
      
      if (active) {
        setIsGeneratingBackground(false);
      }
    };

    processQueue();

    return () => {
      active = false;
      setIsGeneratingBackground(false);
    };
  }, [baseSketch, image, !!user, dashboardTab, isGenerating, isAutoGeneratingFromStripe, pendingStudioSelection, activeCategory]); // Added dependencies to handle state changes

  useEffect(() => {
    if (user) {
      // Only write to Firestore if we have actual state to write!
      // If all fields are null/empty, do NOT write to Firestore on page load!
      if (!avatarSketch && !baseSketch && !sketchReferenceImage && !faceAnalysis) {
        return;
      }

      const userRef = doc(db, 'users', user.uid);
      const updateData: any = { lastActive: serverTimestamp() };
      
      if (avatarSketch) updateData.avatarSketch = avatarSketch;
      if (baseSketch) updateData.baseSketch = baseSketch;
      if (sketchReferenceImage) updateData.sketchReferenceImage = sketchReferenceImage;
      if (sketchReferenceMimeType) updateData.sketchReferenceMimeType = sketchReferenceMimeType;
      if (faceAnalysis) updateData.faceAnalysis = faceAnalysis;

      setDoc(userRef, updateData, { merge: true })
        .catch(err => console.warn("Failed to sync profile data to user", err));
    }
  }, [user, !!avatarSketch, !!baseSketch, !!sketchReferenceImage, !!faceAnalysis]);

  // Manage body overflow for full-screen modals - only for actual fixed overlays
  useEffect(() => {
    const isModalOpen = 
      showLoginModal || 
      showPricingModal || 
      showUpsellModal || 
      showAdminDashboard || 
      showDeleteConfirm || 
      activeLegalModal || 
      selectedResult ||
      showExitConfirmation;

    if (isModalOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'auto';
    }

    // Cleanup: always restore overflow when component unmounts
    return () => {
      document.body.style.overflow = 'auto';
    };
  }, [showLoginModal, showPricingModal, showUpsellModal, showAdminDashboard, showDeleteConfirm, activeLegalModal, selectedResult, showExitConfirmation]);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Sync usage count
    let unsubscribe: (() => void) | undefined;
    
    if (clientIp || user) {
      const usageId = user ? user.uid : (clientIp ? clientIp.split(',')[0].trim() : null);
      if (usageId && usageId !== "unknown") {
        const usageDocRef = doc(db, 'usage', usageId);
        unsubscribe = onSnapshot(usageDocRef, (docSnap) => {
          if (docSnap.exists()) {
            setUsageCount(docSnap.data().count || 0);
          } else {
            setUsageCount(0);
          }
        }, (error) => {
          const err = handleFirestoreError(error, OperationType.GET, `usage/${usageId}`);
          if (err?.error.includes('Quota') || err?.error.includes('exhausted')) {
            console.warn("Usage sync failed due to quota limits.");
          }
        });
      }
    }
    
    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [clientIp, user]);

  // Handle URL Poll ID with real-time updates
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const pollId = params.get('poll');
    let unsubscribe: (() => void) | undefined;

    if (pollId) {
      // Check local storage for previous vote on this poll
      const savedVote = localStorage.getItem(`frisurenai_vote_${pollId}`);
      if (savedVote) setVotedId(savedVote);

      const pollDocRef = doc(db, 'polls', pollId);
      unsubscribe = onSnapshot(pollDocRef, (docSnap) => {
        setIsPollSyncing(false);
        if (docSnap.exists()) {
          setActivePoll({ id: docSnap.id, ...docSnap.data() });
        }
      }, (err) => {
        setIsPollSyncing(false);
        console.error("Failed to sync poll", err);
        const message = err instanceof Error ? err.message : String(err);
        if (message.includes('Quota') || message.includes('exhausted')) {
          setError("Die Abstimmung ist momentan nicht erreichbar (Datenbank-Limit).");
        }
      });
    } else {
      setIsPollSyncing(false);
    }

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [activePoll]);

  const handleCreatePoll = async (result: GeneratedResult) => {
    if (!user) {
      setIsRegistering(true);
      setShowLoginModal(true);
      return;
    }

    setIsCreatingPoll(true);
    try {
      // Use faster compression for polls (target max ~100KB per image)
      let pollImage = image;
      if (image && image.startsWith('data:')) {
        pollImage = await fastResizeImage(image, 800, 0.6);
      }

      // Filter results to only those that have an image
      const resultsWithImages = results.filter(r => r.imageUrl);
      
      // Compress all result images in parallel using fastResizeImage
      const compressedOptions = await Promise.all(
        resultsWithImages.map(async (r) => {
          let compressedUrl = r.imageUrl;
          if (r.imageUrl && r.imageUrl.startsWith('data:')) {
            try {
              compressedUrl = await fastResizeImage(r.imageUrl, 800, 0.6);
            } catch (err) {
              console.warn(`Could not compress option image for ${r.id}`, err);
            }
          }
          return {
            resultId: r.id,
            name: r.name,
            imageUrl: compressedUrl,
            votes: 0
          };
        })
      );

      // Create a poll with the current result and a few others (A vs B or Multiple)
      const pollData = {
        creatorId: user.uid,
        creatorName: user.displayName || 'Dein Freund',
        question: "Welcher dieser Styles steht mir am besten? 🤔",
        originalImage: pollImage,
        options: compressedOptions,
        createdAt: serverTimestamp()
      };

      try {
        const docRef = await addDoc(collection(db, 'polls'), pollData);
        const url = `${window.location.origin}${window.location.pathname}?poll=${docRef.id}`;
        setPollShareUrl(url);
        
        // Try to copy to clipboard, but don't fail if it doesn't work
        try {
          await navigator.clipboard.writeText(url);
          setAuthMessage({ type: 'success', text: "Link kopiert & Umfrage im neuen Fenster geöffnet! 🗳️" });
        } catch (clipErr) {
          console.warn("Clipboard copy failed", clipErr);
          setAuthMessage({ type: 'success', text: "Umfrage bereit! Link wurde erstellt." });
        }

        // Open in new tab
        window.open(url, '_blank');
      } catch (dbErr: any) {
        console.error("Failed to create poll", dbErr);
        const errInfo = handleFirestoreError(dbErr, OperationType.CREATE, 'polls');
        if (errInfo?.error.includes('Quota')) {
          setError("Momentan können keine neuen Umfragen erstellt werden (Limit erreicht).");
        } else {
          setError("Umfrage konnte nicht erstellt werden.");
        }
      }

      // Auto-clear success message
      setTimeout(() => setAuthMessage(null), 5000);
      
      // Auto-scroll to show the sharing link if we're in results view
      if (!activePoll && !selectedResult) {
        window.scrollTo({ top: 100, behavior: 'smooth' });
      }
    } catch (err) {
      console.error("Failed to create poll", err);
      setError("Umfrage konnte nicht erstellt werden. Bitte versuche es erneut.");
    } finally {
      setIsCreatingPoll(false);
    }
  };

  const handleCreateAdvancedPoll = async (selectedItems: any[], pollQuestion: string) => {
    if (!user) {
      setIsRegistering(true);
      setShowLoginModal(true);
      return;
    }

    setIsCreatingPoll(true);
    try {
      const compressedOptions = await Promise.all(
        selectedItems.map(async (r) => {
          let compressedUrl = r.imageUrl;
          if (r.imageUrl && r.imageUrl.startsWith('data:')) {
            try {
              compressedUrl = await fastResizeImage(r.imageUrl, 800, 0.6);
            } catch (err) {
              console.warn(`Could not compress option image for ${r.id}`, err);
            }
          }
          return {
            resultId: r.id,
            name: r.name,
            imageUrl: compressedUrl,
            votes: 0
          };
        })
      );

      const pollData = {
        creatorId: user.uid,
        creatorName: user.displayName || 'Dein Freund',
        question: pollQuestion,
        originalImage: image ? await fastResizeImage(image, 800, 0.6) : null,
        options: compressedOptions,
        createdAt: serverTimestamp()
      };

      const docRef = await addDoc(collection(db, 'polls'), pollData);
      const url = `${window.location.origin}${window.location.pathname}?poll=${docRef.id}`;
      // window.open(url, '_blank'); // We now show it in the success modal
      setAuthMessage({ type: 'success', text: "Umfrage erfolgreich erstellt!" });
      return url;
    } catch (err) {
      console.error("Poll creation failed", err);
      setError("Fehler beim Erstellen der Umfrage.");
    } finally {
      setIsCreatingPoll(false);
      setTimeout(() => setAuthMessage(null), 5000);
    }
  };

  const handleVote = async (resultId: string) => {
    if (!activePoll || votedId) return;

    try {
      const pollDocRef = doc(db, 'polls', activePoll.id);
      const updatedOptions = activePoll.options.map((opt: any) => {
        if (opt.resultId === resultId) {
          return { ...opt, votes: (opt.votes || 0) + 1 };
        }
        return opt;
      });

      await updateDoc(pollDocRef, {
        options: updatedOptions
      });

      setVotedId(resultId);
      localStorage.setItem(`frisurenai_vote_${activePoll.id}`, resultId);
      confetti({
        particleCount: 150,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#FF9EBE', '#000000', '#ffffff']
      });

      // Update local state for immediate feedback
      setActivePoll({ ...activePoll, options: updatedOptions });
    } catch (err: any) {
      console.error("Failed to vote", err);
      const errorInfo = handleFirestoreError(err, OperationType.UPDATE, `polls/${activePoll.id}`);
      if (errorInfo?.error.includes('Quota') || errorInfo?.error.includes('exhausted')) {
        setError("Abstimmung momentan nicht möglich (Limit erreicht).");
      }
    }
  };

  const handleCreateInstagramStory = async (result: GeneratedResult) => {
    const sourceImage = result.sourceImageUrl || image; // Use original source image if available
    if (!sourceImage) return;

    try {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Story size (9:16)
      const width = 1080;
      const height = 1920;
      canvas.width = width;
      canvas.height = height;

      // Background
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, width, height);

      // Load images
      const loadImg = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
      });

      const [beforeImg, afterImg] = await Promise.all([
        loadImg(sourceImage),
        loadImg(result.imageUrl)
      ]);

      // Draw Before & After with "Contain" logic to show full image
      const drawContain = (img: HTMLImageElement, x: number, y: number, w: number, h: number) => {
        const imgRatio = img.width / img.height;
        const targetRatio = w / h;
        let dw, dh, dx, dy;
        
        if (imgRatio > targetRatio) {
          // Wider than target box
          dw = w;
          dh = w / imgRatio;
          dx = x;
          dy = y + (h - dh) / 2;
        } else {
          // Taller than target box (common for portraits)
          dh = h;
          dw = h * imgRatio;
          dy = y;
          dx = x + (w - dw) / 2;
        }
        
        ctx.drawImage(img, 0, 0, img.width, img.height, dx, dy, dw, dh);
      };

      // Draw top half (Before)
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, width, height / 2);
      ctx.clip();
      drawContain(beforeImg, 0, 0, width, height / 2);
      ctx.restore();

      // Draw bottom half (After)
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, height / 2, width, height / 2);
      ctx.clip();
      drawContain(afterImg, 0, height / 2, width, height / 2);
      ctx.restore();

      // Gradient overlays for better text readability at edges
      const topGradient = ctx.createLinearGradient(0, 0, 0, 200);
      topGradient.addColorStop(0, 'rgba(0,0,0,0.6)');
      topGradient.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = topGradient;
      ctx.fillRect(0, 0, width, 200);

      const bottomGradient = ctx.createLinearGradient(0, height, 0, height - 300);
      bottomGradient.addColorStop(0, 'rgba(0,0,0,0.7)');
      bottomGradient.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = bottomGradient;
      ctx.fillRect(0, height - 300, width, 300);

      // Divider line
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.fillRect(0, height / 2 - 1, width, 2);

      // Smaller Circular Badge in middle (Less obstructive)
      const badgeSize = 80;
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, badgeSize, 0, Math.PI * 2);
      ctx.fillStyle = '#FF9EBE';
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 6;
      ctx.stroke();

      // "VS" Text
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 60px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('VS', width / 2, height / 2);

      // Header Labels (Moved slightly)
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 36px sans-serif';
      ctx.fillText('VORHER', width / 2, 80);
      ctx.fillText('NACHHER', width / 2, height / 2 + 120);

      // Logo/CTA at bottom (Moved to bottom area to avoid covering the face/hair)
      ctx.fillStyle = '#FF9EBE';
      ctx.font = 'bold 60px serif';
      ctx.shadowColor = 'rgba(0,0,0,0.3)';
      ctx.shadowBlur = 10;
      ctx.fillText('Frisuren.ai KI', width / 2, height - 160);
      
      ctx.shadowBlur = 0;
      ctx.font = 'normal 32px sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText('Entdecke deinen neuen Look auf frisuren.ai', width / 2, height - 90);

      // Download
      const link = document.createElement('a');
      link.download = `Frisurenai_Story_${result.name}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch (err) {
      console.error("Failed to generate story image", err);
      alert("Bild konnte nicht erstellt werden. Bitte versuche es erneut.");
    }
  };

  const unsubsRef = useRef<(() => void)[]>([]);

  // Load global template sketches from sketches_template
  useEffect(() => {
    const unsubscribeTemplates = onSnapshot(collection(db, 'sketches_template'), (snapshot) => {
      const templates: Record<string, string> = {};
      snapshot.docs.forEach(docSnap => {
        const d = docSnap.data();
        if (d.id && d.data) {
          templates[d.id] = d.data;
        }
      });
      setTemplateSketches(prev => {
        // Only override if we received actual documents, otherwise preserve our pristine fallbacks
        if (Object.keys(templates).length === 0) return prev;
        return { ...prev, ...templates };
      });
      setIsTemplateSketchesLoading(false);
      console.log(`Loaded ${snapshot.size} global template sketches from Firestore.`);
    }, (error) => {
      console.warn("Could not load global template sketches:", error.message);
      setIsTemplateSketchesLoading(false);
    });

    return () => {
      unsubscribeTemplates();
    };
  }, []);

  // Automatic migration script to copy templates from test51@test.de if sketches_template is empty
  useEffect(() => {
    if (!user) return;

    async function checkAndMigrate() {
      try {
        const templatesRef = collection(db, 'sketches_template');
        const templatesSnap = await getDocs(templatesRef);
        
        if (templatesSnap.size >= 8) {
          console.log("[Migration] Global template sketches already populated. Skipping migration.");
          return;
        }

        console.log("[Migration] Global template sketches empty or incomplete. Copying from test51@test.de...");
        
        const usersRef = collection(db, 'users');
        const q = query(usersRef, where('email', '==', 'test51@test.de'));
        const usersSnap = await getDocs(q);

        if (usersSnap.empty) {
          console.log("[Migration] User with email 'test51@test.de' was not found in the database. Postponing migration until they register or log in.");
          return;
        }

        const test51Uid = usersSnap.docs[0].id;
        console.log(`[Migration] Found test51@test.de with UID: ${test51Uid}. Copying sketches...`);

        const test51SketchesRef = collection(db, 'users', test51Uid, 'sketches');
        const test51SketchesSnap = await getDocs(test51SketchesRef);

        if (test51SketchesSnap.empty) {
          console.log("[Migration] test51@test.de has no pre-saved sketches in their subcollection yet.");
          return;
        }

        console.log(`[Migration] Copying ${test51SketchesSnap.size} sketches to 'sketches_template' collection...`);
        for (const docSnap of test51SketchesSnap.docs) {
          const sketchData = docSnap.data();
          if (sketchData.data) {
            await setDoc(doc(db, 'sketches_template', docSnap.id), {
              id: docSnap.id,
              data: sketchData.data,
              styleName: sketchData.styleName || docSnap.id,
              updatedAt: serverTimestamp()
            });
            console.log(`[Migration] Successfully copied sketch '${docSnap.id}' to template store.`);
          }
        }
        console.log("[Migration] Finished copying all test51 template sketches!");
      } catch (err: any) {
        console.warn("[Migration] Copying sketches failed:", err.message);
      }
    }

    checkAndMigrate();
  }, [user]);

  useEffect(() => {
    // Fetch client IP for usage tracking
    let isMounted = true;
    fetch('/api/get-client-ip')
      .then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const contentType = res.headers.get("content-type");
        if (contentType && contentType.includes("application/json")) {
          return res.json();
        }
        throw new Error("Invalid response from server");
      })
      .then(data => {
        if (isMounted && data && data.ip) {
          setClientIp(data.ip);
        }
      })
      .catch(err => {
        if (isMounted) {
          setClientIp("127.0.0.1");
        }
        console.warn("Could not fetch IP, using fallback:", err?.message || err);
      });

    // Auth Listener
    const unsubscribeAuth = onAuthStateChanged(auth, (currentUser) => {
      // Cleanup previous listeners
      unsubsRef.current.forEach(unsub => unsub());
      unsubsRef.current = [];

      setUser(currentUser);
      setAuthInitializing(false);
      
      if (currentUser) {
        // Only clear guest images if this is a normal session load, and NOT part of an active checkout or successful Stripe payment return flow!
        const isStripeSuccess = new URLSearchParams(window.location.search).get('payment') === 'success';
        const hasPendingStudioSelection = localStorage.getItem('frisurenai_pending_studio_selection') !== null;
        const hasPendingCheckout = localStorage.getItem('frisurenai_pending_plan') !== null;
        
        if (!isStripeSuccess && !hasPendingStudioSelection && !hasPendingCheckout) {
          console.log("Normal login/load - starting fresh in Styling Studio");
          setImage(null);
          setHdImage(null);
          setMimeType(null);
          localStorage.removeItem('frisurenai_pending_image');
          localStorage.removeItem('frisurenai_pending_hd_image');
          localStorage.removeItem('frisurenai_pending_mime_type');
        } else {
          console.log("Preserving guest image state for active checkout / Stripe return flow");
        }

        // Sync user profile and listen for changes (like premium status)
        const userDocRef = doc(db, 'users', currentUser.uid);
        
        // Initial profile sync
        try {
          setDoc(userDocRef, {
            uid: currentUser.uid,
            email: currentUser.email,
            displayName: currentUser.displayName,
            photoURL: currentUser.photoURL,
            createdAt: serverTimestamp()
          }, { merge: true }).then(() => {
            // Load saved studio draft from Firestore only for normal login (not during active checkout or payment processing)
            if (!isStripeSuccess && !hasPendingCheckout) {
              loadStudioDraftFromFirestore(currentUser.uid);
            }
          });
        } catch (e) {
          console.warn("Initial profile sync failed", e);
        }

        const unsubscribeUser = onSnapshot(userDocRef, (docSnap) => {
          if (docSnap.exists()) {
            const data = docSnap.data();
            console.log("User profile loaded:", data);
            setUserData(data);
            
            let premiumActive = data.isPremium || false;
            if (premiumActive && data.premiumExpiresAt) {
              const expiryDate = typeof data.premiumExpiresAt.toDate === 'function'
                ? data.premiumExpiresAt.toDate()
                : new Date(data.premiumExpiresAt);
              if (!isNaN(expiryDate.getTime()) && new Date() > expiryDate) {
                premiumActive = false;
              }
            }

            // If we are currently processing a payment, don't let an inactive or expired snapshot overwrite our local premium state
            if ((isPaymentProcessingRef.current || pendingPaymentRef.current) && !premiumActive) {
              console.log("Ignoring non-premium/expired snapshot during payment processing");
              return;
            }
            
            setIsPremium(premiumActive);
            setUserPlan(data.plan === 'upsell' ? 'monthly' : (data.plan || null));
            setStudioCredits(data.studioCredits || 0);
            studioCreditsRef.current = data.studioCredits || 0;
            setPremiumExpiresAt(data.premiumExpiresAt || null);
            if (data.avatarSketch) setAvatarSketch(data.avatarSketch);
            if (data.baseSketch) setBaseSketch(data.baseSketch);
            if (data.sketchReferenceImage) {
              setSketchReferenceImage(data.sketchReferenceImage);
            }
            if (data.sketchReferenceMimeType) {
              setSketchReferenceMimeType(data.sketchReferenceMimeType);
            }
            if (data.faceAnalysis) setFaceAnalysis(data.faceAnalysis);
            if (data.hairAnalysis) setHairAnalysis(data.hairAnalysis);
          }
        }, (error) => {
          const err = handleFirestoreError(error, OperationType.GET, `users/${currentUser.uid}`);
          if (err?.error.includes('Quota') || err?.error.includes('exhausted')) {
            setError("Datenbank-Limit erreicht. Deine gespeicherten Daten sind morgen wieder verfügbar.");
          }
        });

        // Load hairstyle sketches from subcollection
        const sketchesRef = collection(db, 'users', currentUser.uid, 'sketches');
        const unsubscribeSketches = onSnapshot(sketchesRef, (snapshot) => {
          const sketches: Record<string, string> = {};
          snapshot.docs.forEach(doc => {
            const data = doc.data();
            sketches[data.id] = data.data;
          });
          setHairstyleSketches(prev => ({ ...prev, ...sketches }));
        }, (error) => {
          handleFirestoreError(error, OperationType.LIST, `users/${currentUser.uid}/sketches`);
        });

        // Load user polls
        const pollsQ = query(
          collection(db, 'polls'), 
          where('creatorId', '==', currentUser.uid),
          orderBy('createdAt', 'desc')
        );
        const unsubscribePolls = onSnapshot(pollsQ, (snapshot) => {
          const polls = snapshot.docs.map(docSnap => ({
            id: docSnap.id,
            ...docSnap.data()
          }));
          setUserPolls(polls);
        }, (err) => {
          const errorInfo = handleFirestoreError(err, OperationType.LIST, 'polls');
          if (errorInfo?.error.includes('Quota') || errorInfo?.error.includes('exhausted')) {
            setError("Deine Abstimmungen konnten nicht geladen werden (Limit erreicht).");
          }
        });

        // Load saved results
        const resultsRef = collection(db, 'users', currentUser.uid, 'results');
        const unsubscribeResults = onSnapshot(resultsRef, (snapshot) => {
          const docs = snapshot.docs.map(docSnap => ({
            id: docSnap.id,
            ...(docSnap.data() as GeneratedResult)
          }));
          // Sort in memory to be resilient against missing createdAt fields
          const sorted = docs.sort((a, b) => {
            const timeA = (a as any).createdAt?.seconds || 0;
            const timeB = (b as any).createdAt?.seconds || 0;
            return timeB - timeA;
          });
          setSavedResults(sorted as GeneratedResult[]);
        }, (error) => {
          const err = handleFirestoreError(error, OperationType.LIST, `users/${currentUser.uid}/results`);
          if (err?.error.includes('Quota') || err?.error.includes('exhausted')) {
            setError("Datenbank-Limit erreicht. Deine Ergebnisse werden morgen wieder angezeigt.");
          }
        });
        
        unsubsRef.current = [unsubscribeUser, unsubscribeResults, unsubscribeSketches, unsubscribePolls];
      } else {
        setSavedResults([]);
        setUserPolls([]);
        setUserData(null);
        // Preserve verified guest purchase / in-flight Stripe payment verification state
        if (!checkInitialGuestPaid() && !isPaymentProcessingRef.current && !pendingPaymentRef.current) {
          setIsPremium(false);
          setUserPlan(null);
          setPremiumExpiresAt(null);
        }
      }
    });

    // Check for payment status in URL
    const params = new URLSearchParams(window.location.search);
    const paymentParam = params.get('payment');

    // Restore pending results and images from localStorage for guest / unauthenticated users
    const savedResultsStr = localStorage.getItem('frisurenai_pending_results');
    if (savedResultsStr) {
      try {
        const parsed = JSON.parse(savedResultsStr);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setResults(prev => prev.length === 0 ? parsed : prev);
        }
      } catch (e) {}
    }
    const savedImg = localStorage.getItem('frisurenai_pending_image');
    if (savedImg && !image) setImage(savedImg);
    const savedHd = localStorage.getItem('frisurenai_pending_hd_image');
    if (savedHd && !hdImage) setHdImage(savedHd);

    if (paymentParam === 'cancel') {
      console.log("Stripe checkout cancelled by user.");
      localStorage.removeItem('frisurenai_pending_plan');
      localStorage.removeItem('frisurenai_pending_session_id');
      localStorage.removeItem('frisurenai_pending_uid');
      localStorage.removeItem('frisurenai_pending_subscription_id');
      localStorage.removeItem('frisurenai_pending_customer_id');
      localStorage.removeItem('frisurenai_pending_period_end');
      localStorage.removeItem('frisurenai_pending_studio_selection');
      isPaymentProcessingRef.current = false;
      setIsAutoGeneratingFromStripe(false);
      pendingPaymentRef.current = null;
      setPendingPayment(null);

      setAuthMessage({ 
        type: 'info', 
        text: "Der Bezahlvorgang wurde abgebrochen. Deine Frisuren-Vorschläge und dein Foto bleiben für dich erhalten." 
      });
      setTimeout(() => setAuthMessage(null), 6000);

      window.history.replaceState({}, document.title, window.location.pathname);
    } else if (paymentParam === 'success') {
      const sessionId = params.get('session_id');
      const urlPlan = params.get('plan') || localStorage.getItem('frisurenai_pending_plan') || 'single';
      const urlUid = params.get('uid') || localStorage.getItem('frisurenai_pending_uid');

      if (!sessionId || sessionId === '{CHECKOUT_SESSION_ID}') {
        console.warn("Payment success returned without valid session_id.");
        setAuthMessage({ 
          type: 'error', 
          text: "Zahlungssitzung ungültig oder nicht gefunden. Bitte wende dich an unseren Support." 
        });
        setTimeout(() => setAuthMessage(null), 6000);
        localStorage.removeItem('frisurenai_pending_plan');
        window.history.replaceState({}, document.title, window.location.pathname);
      } else {
        isPaymentProcessingRef.current = true;
        setAuthMessage({ type: 'info', text: "Zahlung wird verifiziert... ✨" });

        // Verify with Stripe server-side
        fetch(`/api/verify-checkout-session?session_id=${encodeURIComponent(sessionId)}`)
          .then(async res => {
            if (!res.ok) {
              const errData = await res.json().catch(() => ({}));
              throw new Error(errData.error || "Fehler bei der Verifizierung");
            }
            return res.json();
          })
          .then(data => {
            if (data.verified) {
              console.log("Stripe payment confirmed & verified:", data);
              const rawPlan = data.plan || urlPlan;
              const confirmedPlan = rawPlan === 'upsell' ? 'monthly' : rawPlan;
              const confirmedUid = data.userId || urlUid;
              const subscriptionId = data.subscriptionId || null;
              const customerId = data.customerId || null;
              const currentPeriodEnd = data.currentPeriodEnd || null;

              localStorage.setItem('frisurenai_pending_session_id', sessionId);
              localStorage.setItem('frisurenai_pending_plan', confirmedPlan);
              if (confirmedUid) localStorage.setItem('frisurenai_pending_uid', confirmedUid);
              if (subscriptionId) localStorage.setItem('frisurenai_pending_subscription_id', subscriptionId);
              if (customerId) localStorage.setItem('frisurenai_pending_customer_id', customerId);
              if (currentPeriodEnd) localStorage.setItem('frisurenai_pending_period_end', String(currentPeriodEnd));

              // Check if auto-generating in Styling Studio
              const selectionSaved = localStorage.getItem('frisurenai_pending_studio_selection');
              if (selectionSaved) {
                console.log("Pending studio selection found - showing auto-generation loader");
                if (results.length === 0) {
                  setDashboardTab('studio');
                } else {
                  setDashboardTab('overview');
                }
                setIsAutoGeneratingFromStripe(true);
              }

              // Store guest paid state so post-payment registration transfers everything
              if (confirmedPlan !== 'studio-single') {
                const expiresAt = new Date();
                if ((confirmedPlan === 'monthly' || confirmedPlan === 'yearly') && currentPeriodEnd && currentPeriodEnd * 1000 > Date.now()) {
                  expiresAt.setTime(currentPeriodEnd * 1000);
                } else if (confirmedPlan === 'monthly') {
                  expiresAt.setMonth(expiresAt.getMonth() + 1);
                } else if (confirmedPlan === 'yearly') {
                  expiresAt.setFullYear(expiresAt.getFullYear() + 1);
                } else {
                  expiresAt.setHours(expiresAt.getHours() + 24);
                }

                localStorage.setItem('frisurenai_guest_is_paid', 'true');
                localStorage.setItem('frisurenai_guest_plan', confirmedPlan);
                localStorage.setItem('frisurenai_guest_paid_at', Date.now().toString());
                setIsPremium(true);
                setUserPlan(confirmedPlan as any);
                setPremiumExpiresAt(Timestamp.fromDate(expiresAt));
                if (confirmedPlan === 'monthly' || confirmedPlan === 'yearly') {
                  setSubscriptionStatus({
                    active: true,
                    cancel_at_period_end: false,
                    current_period_end: Math.floor(expiresAt.getTime() / 1000),
                    plan: confirmedPlan
                  });
                }
              } else {
                localStorage.removeItem('frisurenai_guest_is_paid');
                localStorage.setItem('frisurenai_pending_studio_credits', '1');
              }

              // Track Purchase Event
              ReactGA.event('purchase', {
                transaction_id: sessionId,
                value: confirmedPlan === 'yearly' ? 39.99 : confirmedPlan === 'monthly' ? 14.99 : confirmedPlan === 'studio-single' ? 1.49 : 6.99,
                currency: 'EUR',
                items: [{ item_id: confirmedPlan, item_name: `Frisuren AI ${confirmedPlan}` }]
              });

              // Trigger celebration confetti
              confetti({
                particleCount: 150,
                spread: 70,
                origin: { y: 0.6 },
                colors: ['#FF9EBE', '#1a1a1a', '#ffffff']
              });

              let successMsg = "Zahlung erfolgreich! Dein Premium-Zugang ist jetzt aktiv.";
              if (confirmedPlan === 'single') successMsg = "Erfolg! Deine 8 zusätzlichen Styles wurden freigeschaltet.";
              if (confirmedPlan === 'studio-single') successMsg = "Erfolg! Dein Einzel-Look im Styling Studio wurde freigeschaltet.";
              if (confirmedPlan === 'monthly' || confirmedPlan === 'yearly') successMsg = "Willkommen bei Frisuren.ai Pro! Du hast jetzt unbegrenzten Zugriff.";

              setAuthMessage({ type: 'success', text: successMsg });
              setTimeout(() => setAuthMessage(null), 6000);

              // Set pending payment for Firestore sync
              const nextPending = {
                plan: confirmedPlan,
                uid: confirmedUid,
                sessionId,
                subscriptionId,
                customerId,
                currentPeriodEnd
              };
              pendingPaymentRef.current = nextPending;
              setPendingPayment(nextPending);
            } else {
              console.warn("Stripe session was NOT verified as paid:", data);
              isPaymentProcessingRef.current = false;
              setIsAutoGeneratingFromStripe(false);
              localStorage.removeItem('frisurenai_pending_plan');
              localStorage.removeItem('frisurenai_pending_session_id');
              localStorage.removeItem('frisurenai_pending_uid');
              localStorage.removeItem('frisurenai_pending_subscription_id');
              localStorage.removeItem('frisurenai_pending_customer_id');
              localStorage.removeItem('frisurenai_pending_period_end');
              localStorage.removeItem('frisurenai_pending_studio_selection');
              setAuthMessage({ 
                type: 'error', 
                text: "Die Zahlung wurde nicht abgeschlossen oder ist fehlgeschlagen." 
              });
              setTimeout(() => setAuthMessage(null), 6000);
            }
          })
          .catch(err => {
            console.error("Verification failed:", err);
            isPaymentProcessingRef.current = false;
            setIsAutoGeneratingFromStripe(false);
            setAuthMessage({ 
              type: 'error', 
              text: "Zahlung konnte nicht verifiziert werden. Bitte kontaktiere unseren Support." 
            });
            setTimeout(() => setAuthMessage(null), 6000);
          })
          .finally(() => {
            window.history.replaceState({}, document.title, window.location.pathname);
          });
      }
    } else {
      // Normal visit or user clicked browser "Back" from Stripe without completing checkout
      // Clean up any unverified checkout intent from localStorage so rights are never granted falsely
      localStorage.removeItem('frisurenai_pending_plan');
      localStorage.removeItem('frisurenai_pending_session_id');
      localStorage.removeItem('frisurenai_pending_uid');
      localStorage.removeItem('frisurenai_pending_subscription_id');
      localStorage.removeItem('frisurenai_pending_customer_id');
      localStorage.removeItem('frisurenai_pending_period_end');
      isPaymentProcessingRef.current = false;
      setIsAutoGeneratingFromStripe(false);
      pendingPaymentRef.current = null;
      setPendingPayment(null);
    }

    return () => {
      unsubscribeAuth();
      unsubsRef.current.forEach(unsub => unsub());
    };
  }, []);

  // Check for API key on mount - Disabled as we use server-side proxy with secure environment variables
  useEffect(() => {
    // We assume the server has the key configured via environment variables
    setNeedsApiKey(false);
  }, []);

  // Separate effect to handle pending payment once user is logged in or for guests
  useEffect(() => {
    if (authInitializing) return;

    if (user) {
      // Automatically keep login modal closed if user is already logged in
      setShowLoginModal(false);
    }

    const runAutoStudioGeneration = async (currentUid?: string) => {
      const savedSelection = localStorage.getItem('frisurenai_pending_studio_selection');
      let selectionToUse = pendingStudioSelection;
      if (!selectionToUse && savedSelection) {
        try {
          selectionToUse = JSON.parse(savedSelection);
        } catch (e) {
          console.warn("Failed to parse saved studio selection from localStorage:", e);
        }
      }

      if (selectionToUse) {
        console.log("Auto-triggering studio generation after payment success:", selectionToUse);
        const { styleId, colorId, techId } = selectionToUse;
        const style = HAIRSTYLE_LIBRARY.find(s => s.id === styleId);
        const color = HAIR_COLORS.find(c => c.id === colorId);
        const tech = HAIR_TECHNOLOGIES.find(t => t.id === techId);
        
        if (style && color) {
          if (results.length === 0) {
            setDashboardTab('studio');
          } else {
            setDashboardTab('overview');
          }
          setIsAutoGeneratingFromStripe(true);
          setStripeGenerationError(null);
          
          try {
            let draftData: any = null;
            if (currentUid) {
              console.log("Pre-loading HD draft from Firestore for UID:", currentUid);
              draftData = await loadStudioDraftFromFirestore(currentUid);
            }
            
            const imgToUse = draftData?.image || image || localStorage.getItem('frisurenai_pending_image');
            const hdToUse = draftData?.hdImage || hdImage || localStorage.getItem('frisurenai_pending_hd_image');
            const mimeToUse = draftData?.mimeType || mimeType || localStorage.getItem('frisurenai_pending_mime_type') || 'image/jpeg';
            
            if (!imgToUse) {
              throw new Error("Kein Basisbild für die Generierung im Styling Studio vorhanden.");
            }

            if (imgToUse && imgToUse !== image) setImage(imgToUse);
            if (hdToUse && hdToUse !== hdImage) setHdImage(hdToUse);
            if (mimeToUse && mimeToUse !== mimeType) setMimeType(mimeToUse);
            
            await handleStudioTryOn(
              style, 
              color, 
              tech || HAIR_TECHNOLOGIES[0], 
              LIGHTING_SIMULATIONS[0],
              imgToUse,
              mimeToUse,
              hdToUse
            );
            setIsAutoGeneratingFromStripe(false);
            setPendingStudioSelection(null);
            localStorage.removeItem('frisurenai_pending_studio_selection');

            if (results.length > 0) {
              setDashboardTab('overview');
            }

            setTimeout(() => {
              const studioEl = document.getElementById('interactive-styling-studio');
              if (studioEl) {
                studioEl.scrollIntoView({ behavior: 'smooth' });
              }
            }, 300);
          } catch (err) {
            console.error("Auto-generation failed:", err);
            setIsAutoGeneratingFromStripe(false);
            setStripeGenerationError("Dein Look konnte leider nicht automatisch erstellt werden. Bitte versuche es oben erneut.");
            setPendingStudioSelection(null);
            localStorage.removeItem('frisurenai_pending_studio_selection');
          }
        }
      }
    };

    if (user && pendingPayment) {
      // Allow matching user UID, empty UID, or a guest checkout UID transitioning to a newly signed-in/registered user
      if (!pendingPayment.uid || user.uid === pendingPayment.uid || pendingPayment.uid.startsWith('guest_')) {
        // Double-spend prevention check
        const processedSessions = userData?.processedSessions || [];
        const sessionId = pendingPayment.sessionId || localStorage.getItem('frisurenai_pending_session_id');
        
        if (sessionId && processedSessions.includes(sessionId)) {
          console.log("Stripe session has already been processed and credited:", sessionId);
          pendingPaymentRef.current = null;
          setPendingPayment(null);
          localStorage.removeItem('frisurenai_pending_plan');
          localStorage.removeItem('frisurenai_pending_uid');
          localStorage.removeItem('frisurenai_pending_session_id');
          localStorage.removeItem('frisurenai_pending_subscription_id');
          localStorage.removeItem('frisurenai_pending_customer_id');
          localStorage.removeItem('frisurenai_pending_period_end');
          localStorage.removeItem('frisurenai_guest_is_paid');
          localStorage.removeItem('frisurenai_guest_plan');
          localStorage.removeItem('frisurenai_guest_paid_at');
          isPaymentProcessingRef.current = false;
          window.history.replaceState({}, document.title, window.location.pathname);
          return;
        }

        const normalizedPlan = pendingPayment.plan === 'upsell' ? 'monthly' : pendingPayment.plan;
        console.log("Updating Firestore for pending payment for user:", user.uid, "Plan:", normalizedPlan);
        const userDocRef = doc(db, 'users', user.uid);
        
        const expiresAt = new Date();
        if (normalizedPlan === 'single') {
          expiresAt.setHours(expiresAt.getHours() + 24); // 24h Tagespass
        } else if (normalizedPlan === 'monthly') {
          if (pendingPayment.currentPeriodEnd && pendingPayment.currentPeriodEnd * 1000 > Date.now()) {
            expiresAt.setTime(pendingPayment.currentPeriodEnd * 1000);
          } else {
            expiresAt.setMonth(expiresAt.getMonth() + 1);
          }
        } else if (normalizedPlan === 'yearly') {
          if (pendingPayment.currentPeriodEnd && pendingPayment.currentPeriodEnd * 1000 > Date.now()) {
            expiresAt.setTime(pendingPayment.currentPeriodEnd * 1000);
          } else {
            expiresAt.setFullYear(expiresAt.getFullYear() + 1);
          }
        }
        
        const updateData: any = { 
          uid: user.uid,
          plan: normalizedPlan,
          premiumSince: serverTimestamp()
        };

        const subIdToSave = pendingPayment.subscriptionId || localStorage.getItem('frisurenai_pending_subscription_id');
        const custIdToSave = pendingPayment.customerId || localStorage.getItem('frisurenai_pending_customer_id');
        if (subIdToSave) updateData.stripeSubscriptionId = subIdToSave;
        if (custIdToSave) updateData.stripeCustomerId = custIdToSave;

        if (normalizedPlan !== 'studio-single') {
          updateData.isPremium = true;
          setIsPremium(true);
          setUserPlan(normalizedPlan as any);
        }

        if (normalizedPlan === 'studio-single') {
          updateData.studioCredits = increment(1);
          setStudioCredits(prev => {
            const next = prev + 1;
            studioCreditsRef.current = next;
            return next;
          });
          localStorage.removeItem('frisurenai_pending_studio_credits');
          localStorage.removeItem('frisurenai_guest_is_paid');
        }
        
        if (normalizedPlan === 'single' || normalizedPlan === 'monthly' || normalizedPlan === 'yearly') {
          updateData.premiumExpiresAt = Timestamp.fromDate(expiresAt);
          setPremiumExpiresAt(Timestamp.fromDate(expiresAt));
          if (normalizedPlan === 'monthly' || normalizedPlan === 'yearly') {
            setSubscriptionStatus({
              active: true,
              cancel_at_period_end: false,
              current_period_end: Math.floor(expiresAt.getTime() / 1000),
              plan: normalizedPlan
            });
          }
        }

        if (sessionId) {
          updateData.processedSessions = arrayUnion(sessionId);
        }

        console.log("Updating user document with data:", updateData);
        setDoc(userDocRef, updateData, { merge: true })
        .then(() => {
          console.log("Premium status successfully updated in Firestore for user:", user.uid);
          
          localStorage.removeItem('frisurenai_guest_is_paid');
          localStorage.removeItem('frisurenai_guest_plan');
          localStorage.removeItem('frisurenai_guest_paid_at');
          localStorage.removeItem('frisurenai_pending_plan');
          localStorage.removeItem('frisurenai_pending_uid');
          localStorage.removeItem('frisurenai_pending_session_id');
          localStorage.removeItem('frisurenai_pending_subscription_id');
          localStorage.removeItem('frisurenai_pending_customer_id');
          localStorage.removeItem('frisurenai_pending_period_end');

          // Keep isPaymentProcessingRef true for a bit longer to ensure snapshot doesn't revert
          setTimeout(() => {
            isPaymentProcessingRef.current = false;
          }, 5000);

          runAutoStudioGeneration(user.uid);

          // Trigger Upsell Modal if it was a single unlock
          if (normalizedPlan === 'single' || normalizedPlan === 'studio-single') {
            setTimeout(() => {
              setShowUpsellModal(true);
            }, 90000);
          }
          
          setAuthMessage({ type: 'success', text: "Zahlung erfolgreich! Dein Zugang wurde aktiviert! ✨" });
          setTimeout(() => setAuthMessage(null), 6000);
          
          pendingPaymentRef.current = null;
          setPendingPayment(null);
          
          // Clean up URL
          window.history.replaceState({}, document.title, window.location.pathname);
        })
        .catch(err => {
          console.error("Failed to update premium status in Firestore", err);
          isPaymentProcessingRef.current = false;
        });
      } else {
        console.warn("Payment UID mismatch. URL UID:", pendingPayment.uid, "Current User UID:", user.uid);
        isPaymentProcessingRef.current = false;
        setIsAutoGeneratingFromStripe(false);
        pendingPaymentRef.current = null;
        setPendingPayment(null);
        localStorage.removeItem('frisurenai_pending_studio_selection');
      }
    } else if (!user && pendingPayment) {
      const normalizedPlan = pendingPayment.plan === 'upsell' ? 'monthly' : pendingPayment.plan;
      console.log("Processing guest payment return. Plan:", normalizedPlan);
      if (normalizedPlan === 'studio-single') {
        setStudioCredits(prev => Math.max(prev, 1));
        studioCreditsRef.current = Math.max(studioCreditsRef.current, 1);
        localStorage.setItem('frisurenai_pending_studio_credits', '1');
        localStorage.removeItem('frisurenai_guest_is_paid');
        if (results.length === 0) {
          setDashboardTab('studio');
        } else {
          setDashboardTab('overview');
        }
        
        setAuthMessage({ type: 'success', text: "Zahlung erfolgreich! Dein Einzel-Look wird jetzt im Studio erstellt. ✨" });
        setTimeout(() => setAuthMessage(null), 6000);
        
        runAutoStudioGeneration();
      } else {
        const now = Date.now();
        const expiresAt = new Date(now);
        if ((normalizedPlan === 'monthly' || normalizedPlan === 'yearly') && pendingPayment.currentPeriodEnd && pendingPayment.currentPeriodEnd * 1000 > now) {
          expiresAt.setTime(pendingPayment.currentPeriodEnd * 1000);
        } else if (normalizedPlan === 'monthly') {
          expiresAt.setMonth(expiresAt.getMonth() + 1);
        } else if (normalizedPlan === 'yearly') {
          expiresAt.setFullYear(expiresAt.getFullYear() + 1);
        } else {
          expiresAt.setHours(expiresAt.getHours() + 24);
        }

        localStorage.setItem('frisurenai_guest_is_paid', 'true');
        localStorage.setItem('frisurenai_guest_plan', normalizedPlan);
        localStorage.setItem('frisurenai_guest_paid_at', now.toString());
        setIsPremium(true);
        setUserPlan(normalizedPlan as any);
        setPremiumExpiresAt(Timestamp.fromDate(expiresAt));
        
        const guestSuccessMsg =
          normalizedPlan === 'monthly'
            ? "Willkommen bei Frisuren.ai Pro! Dein Monatsabo ist jetzt 1 Monat lang aktiv. ✨"
            : normalizedPlan === 'yearly'
              ? "Willkommen bei Frisuren.ai Pro! Dein Jahresabo ist jetzt aktiv. ✨"
              : "Zahlung erfolgreich! Deine 8 zusätzlichen Styles wurden freigeschaltet.";
        setAuthMessage({ type: 'success', text: guestSuccessMsg });
        setTimeout(() => setAuthMessage(null), 6000);

        if (pendingStudioSelection || localStorage.getItem('frisurenai_pending_studio_selection')) {
          runAutoStudioGeneration();
        }
      }
      
      setTimeout(() => {
        isPaymentProcessingRef.current = false;
      }, 5000);

      pendingPaymentRef.current = null;
      setPendingPayment(null);
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, [user, pendingPayment, showLoginModal, pendingStudioSelection, authInitializing]);

  // Safety timeout for Stripe auto-generation loader to prevent getting stuck infinitely
  useEffect(() => {
    if (!isAutoGeneratingFromStripe) return;

    const timer = setTimeout(() => {
      console.warn("Safety timeout fired: isAutoGeneratingFromStripe was active for over 120 seconds. Unblocking user UI.");
      setIsAutoGeneratingFromStripe(false);
      setStripeGenerationError("Dein Studio-Credit ist aktiv! 🎨 Falls die automatische Vorschau etwas länger dauert, klicke unten einfach auf 'Generieren'.");
      localStorage.removeItem('frisurenai_pending_studio_selection');
    }, 120000);

    return () => clearTimeout(timer);
  }, [isAutoGeneratingFromStripe]);

  // Clear pending data from localStorage once everything is safely in Firestore
  useEffect(() => {
    // Check if results are synced (require all suggestions, with or without images, to be successfully saved to Firestore)
    const resultsSynced = results.length === 0 || results.every(r => isResultSaved(r.id, r.imageUrl));
    const customResultsSynced = customResults.length === 0 || customResults.every(r => !r.imageUrl || isResultSaved(r.id, r.imageUrl));
    
    // Check if sketches are synced (by checking if they exist in userData)
    const sketchesSynced = !avatarSketch || (userData && userData.avatarSketch);
    const faceAnalysisSynced = !faceAnalysis || (userData && userData.faceAnalysis);

    const isProcessingOrAutoGenerating = isAutoGeneratingFromStripe || !!pendingStudioSelection || isPaymentProcessingRef.current;

    if (user && resultsSynced && customResultsSynced && sketchesSynced && faceAnalysisSynced && !isProcessingOrAutoGenerating) {
      console.log("All data synced to Firestore. Clearing localStorage backup.");
      localStorage.removeItem('frisurenai_pending_results');
      localStorage.removeItem('frisurenai_pending_selected_result');
      localStorage.removeItem('frisurenai_pending_custom_results');
      localStorage.removeItem('frisurenai_pending_image');
      localStorage.removeItem('frisurenai_pending_hd_image');
      localStorage.removeItem('frisurenai_pending_mime_type');
      localStorage.removeItem('frisurenai_pending_plan');
      localStorage.removeItem('frisurenai_pending_uid');
      localStorage.removeItem('frisurenai_pending_avatar_sketch');
      localStorage.removeItem('frisurenai_pending_base_sketch');
      localStorage.removeItem('frisurenai_pending_sketch_ref_image');
      localStorage.removeItem('frisurenai_pending_sketch_ref_mime');
      localStorage.removeItem('frisurenai_pending_face_analysis');
    }
  }, [user, results, customResults, savedResults, userData, avatarSketch, faceAnalysis, isAutoGeneratingFromStripe, pendingStudioSelection]);

  // Trigger manual generation of missing images for premium/paid users
  const handleGenerateRemaining = async () => {
    const activeSourceImg = image || hdImage || localStorage.getItem('frisurenai_pending_image') || localStorage.getItem('frisurenai_pending_hd_image');

    if (!isPaid || results.length === 0 || isGenerating || !activeSourceImg) {
      console.warn("handleGenerateRemaining skipped:", { isPaid, resultsLength: results.length, isGenerating, hasImage: !!activeSourceImg });
      return;
    }
    
    // Track event
    ReactGA.event({
      category: 'User',
      action: 'click_generate_remaining',
      value: results.length
    });

    const missingIndices = results
      .map((r, i) => (!r.imageUrl ? i : -1))
      .filter(i => i !== -1);
      
    if (missingIndices.length === 0) return;
    
    console.log("Starting manual generation for missing premium styles:", missingIndices);
    setIsGenerating(true);
    setGenerationProgress(Math.round((results.filter(r => !!r.imageUrl).length / results.length) * 100));
    
    try {
      const withTimeout = <T,>(promise: Promise<T>, timeoutMs: number, errorMsg: string): Promise<T> => {
        return Promise.race([
          promise,
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error(errorMsg)), timeoutMs)
          )
        ]);
      };

      const generateMissingSequential = async (i: number, idx: number) => {
        const suggestion = results[i];
        try {
          console.log(`Generating manual style ${i + 1}: ${suggestion.name}`);
          
          const itemSourceImage = suggestion.sourceImageUrl || activeSourceImg;
          const itemBase64 = itemSourceImage.split(',')[1];
          const itemMimeType = itemSourceImage.split(';')[0].split(':')[1] || 'image/jpeg';

          const imageUrl = await withTimeout(
            generateHairstyleImage(itemBase64, itemMimeType, suggestion.name, suggestion.description),
            30000,
            "Timeout"
          );
          
          const updatedResult = imageUrl 
            ? { ...suggestion, imageUrl, sourceImageUrl: itemSourceImage, failed: false }
            : { ...suggestion, failed: true };

          setResults(prev => {
            const newResults = [...prev];
            newResults[i] = updatedResult;
            
            try { localStorage.setItem('frisurenai_pending_results', JSON.stringify(newResults)); } catch (e) {}

            // Auto-save to history for logged-in users
            if (user && updatedResult.imageUrl) {
              saveResult(updatedResult, true).catch(err => console.warn("Failed auto-save to history", err));
            }
            
            // Update progress
            const currentCompleted = newResults.filter(r => !!r.imageUrl || r.failed).length;
            setGenerationProgress(Math.round((Math.min(currentCompleted, results.length) / results.length) * 100));
            return newResults;
          });
        } catch (err) {
          console.error(`Failed to generate missing style ${i}`, err);
          setResults(prev => {
            const newResults = [...prev];
            newResults[i] = { ...newResults[i], failed: true };
            
            const currentCompleted = newResults.filter(r => !!r.imageUrl || r.failed).length;
            setGenerationProgress(Math.round((Math.min(currentCompleted, results.length) / results.length) * 100));
            return newResults;
          });
        }
      };

      for (let idx = 0; idx < missingIndices.length; idx++) {
        const i = missingIndices[idx];
        await generateMissingSequential(i, idx);
      }
      
      // Trigger confetti after the full unlock
      confetti({
        particleCount: 150,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#FF9EBE', '#1a1a1a', '#ffffff']
      });
    } finally {
      setIsGenerating(false);
      setGenerationProgress(100);
    }
  };

  // Keep a ref of savedResults to prevent useEffect cascading issues and parallel locks
  const savedResultsRef = useRef(savedResults);
  useEffect(() => {
    savedResultsRef.current = savedResults;
  }, [savedResults]);

  // Auto-save results when user logs in or results are generated while logged in
  useEffect(() => {
    if (user && (results.length > 0 || customResults.length > 0)) {
      const syncResults = async () => {
        // Collect all results to sync:
        // For results (the 9 suggestions), sync regardless of whether they have an image yet.
        // For customResults, only sync if they have an image.
        const allPending = [...results, ...customResults].filter(result => {
          const isFromMainResults = results.some(r => r.id === result.id);
          const hasImageOrIsMainResult = !!result.imageUrl || isFromMainResults;
          
          // Use the ref to check saved status to avoid dependency cascading
          const savedVersion = savedResultsRef.current.find(r => r.id === result.id);
          const needsSave = !savedVersion || (!savedVersion.imageUrl && !!result.imageUrl);
          
          // If we are currently saving this exact result, or have already successfully saved this exact imageUrl, skip
          const currentlySavingUrl = savingIdsRef.current.get(result.id);
          const isAlreadyInFlight = currentlySavingUrl !== undefined && currentlySavingUrl === result.imageUrl;

          return (
            hasImageOrIsMainResult &&
            needsSave &&
            !isAlreadyInFlight
          );
        });

        if (allPending.length === 0) return;

        console.log(`Syncing ${allPending.length} results to Firestore sequentially...`);
        
        // Save each one sequentially to ensure stability and wait for state updates
        for (const result of allPending) {
          savingIdsRef.current.set(result.id, result.imageUrl || null);
          try {
            await saveResult(result, true);
            console.log(`Synced look ${result.id} to user history`);
          } catch (err) {
            console.warn(`Sync failed for look ${result.id}`, err);
            // If it failed, remove from active flight tracker so it can be retried
            savingIdsRef.current.delete(result.id);
          }
        }
      };

      syncResults();
    }
  }, [user, results, customResults]);

  useEffect(() => {
    if (results.length > 0 && !isPremium) {
      const timer = setInterval(() => {
        setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [results.length, isPremium]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Helper to ensure full profile and Erstanalyse data is completely synced to Firestore before Stripe checkout redirect
  const syncAndSaveAllUserDataToFirestore = async (currentUser: FirebaseUser) => {
    console.log("[Sync] Starting full user profile and Erstanalyse sync to Firestore for UID:", currentUser.uid);
    
    // 1. Prepare main profile data
    const userRef = doc(db, 'users', currentUser.uid);
    
    const currentAvatarSketch = avatarSketch || localStorage.getItem('frisurenai_pending_avatar_sketch');
    const currentBaseSketch = baseSketch || localStorage.getItem('frisurenai_pending_base_sketch');
    const currentSketchRefImage = sketchReferenceImage || localStorage.getItem('frisurenai_pending_sketch_ref_image');
    const currentSketchRefMime = sketchReferenceMimeType || localStorage.getItem('frisurenai_pending_sketch_ref_mime');
    
    let currentFaceAnalysis = faceAnalysis;
    if (!currentFaceAnalysis) {
      const savedAnalysis = localStorage.getItem('frisurenai_pending_face_analysis');
      if (savedAnalysis) {
        try { currentFaceAnalysis = JSON.parse(savedAnalysis); } catch (e) { }
      }
    }
    let currentHairAnalysis = hairAnalysis;
    if (!currentHairAnalysis) {
      const savedHair = localStorage.getItem('frisurenai_pending_hair_analysis');
      if (savedHair) {
        try { currentHairAnalysis = JSON.parse(savedHair); } catch (e) { }
      }
    }

    const userProfileData: any = {
      uid: currentUser.uid,
      email: currentUser.email,
      displayName: currentUser.displayName || loginName.trim() || 'User',
      photoURL: currentUser.photoURL || null,
      lastLogin: serverTimestamp(),
    };

    if (currentAvatarSketch) userProfileData.avatarSketch = currentAvatarSketch;
    if (currentBaseSketch) userProfileData.baseSketch = currentBaseSketch;
    if (currentSketchRefImage) userProfileData.sketchReferenceImage = currentSketchRefImage;
    if (currentSketchRefMime) userProfileData.sketchReferenceMimeType = currentSketchRefMime;
    if (currentFaceAnalysis) userProfileData.faceAnalysis = currentFaceAnalysis;
    if (currentHairAnalysis) userProfileData.hairAnalysis = currentHairAnalysis;

    // Transfer guest paid status or active paid status to Firestore user profile
    const isGuestPaid = checkGuestPaidActive();
    const rawGuestPlan = localStorage.getItem('frisurenai_guest_plan') || userPlan || 'single';
    const guestPlan = rawGuestPlan === 'upsell' ? 'monthly' : rawGuestPlan;
    const guestPaidAtStr = localStorage.getItem('frisurenai_guest_paid_at');
    const guestPaidAt = guestPaidAtStr ? parseInt(guestPaidAtStr, 10) : Date.now();
    const pendingPeriodEndStr = localStorage.getItem('frisurenai_pending_period_end');
    const pendingPeriodEnd = pendingPeriodEndStr ? parseInt(pendingPeriodEndStr, 10) : null;
    const pendingSubId = localStorage.getItem('frisurenai_pending_subscription_id');
    const pendingCustId = localStorage.getItem('frisurenai_pending_customer_id');
    const pendingSessId = localStorage.getItem('frisurenai_pending_session_id');

    if (pendingSubId) userProfileData.stripeSubscriptionId = pendingSubId;
    if (pendingCustId) userProfileData.stripeCustomerId = pendingCustId;
    if (pendingSessId) userProfileData.processedSessions = arrayUnion(pendingSessId);

    if (isGuestPaid || isPremium) {
      const expiresAtDate = new Date(guestPaidAt);
      if ((guestPlan === 'monthly' || guestPlan === 'yearly') && pendingPeriodEnd && !isNaN(pendingPeriodEnd) && pendingPeriodEnd * 1000 > Date.now()) {
        expiresAtDate.setTime(pendingPeriodEnd * 1000);
      } else if (guestPlan === 'single') {
        expiresAtDate.setHours(expiresAtDate.getHours() + 24); // 24h Tagespass
      } else if (guestPlan === 'monthly') {
        expiresAtDate.setMonth(expiresAtDate.getMonth() + 1);
      } else if (guestPlan === 'yearly') {
        expiresAtDate.setFullYear(expiresAtDate.getFullYear() + 1);
      }

      if (new Date() < expiresAtDate) {
        userProfileData.isPremium = true;
        userProfileData.plan = guestPlan;
        userProfileData.premiumExpiresAt = Timestamp.fromDate(expiresAtDate);
        userProfileData.premiumSince = Timestamp.fromDate(new Date(guestPaidAt));

        // Update local state immediately so snapshot listener won't flicker
        setIsPremium(true);
        setUserPlan(guestPlan as any);
        setPremiumExpiresAt(Timestamp.fromDate(expiresAtDate));
        if (guestPlan === 'monthly' || guestPlan === 'yearly') {
          setSubscriptionStatus({
            active: true,
            cancel_at_period_end: false,
            current_period_end: Math.floor(expiresAtDate.getTime() / 1000),
            plan: guestPlan
          });
        }
      }
    }

    const guestStudioCredits = localStorage.getItem('frisurenai_pending_studio_credits');
    if (guestStudioCredits) {
      const credits = parseInt(guestStudioCredits, 10);
      if (!isNaN(credits) && credits > 0) {
        userProfileData.studioCredits = increment(credits);
      }
    }

    // Await user profile write
    await setDoc(userRef, userProfileData, { merge: true }).then(() => {
      if (isGuestPaid) {
        localStorage.removeItem('frisurenai_guest_is_paid');
        localStorage.removeItem('frisurenai_guest_plan');
        localStorage.removeItem('frisurenai_guest_paid_at');
        localStorage.removeItem('frisurenai_pending_session_id');
        localStorage.removeItem('frisurenai_pending_subscription_id');
        localStorage.removeItem('frisurenai_pending_customer_id');
        localStorage.removeItem('frisurenai_pending_period_end');
      }
      if (guestStudioCredits) {
        localStorage.removeItem('frisurenai_pending_studio_credits');
      }
    }).catch(err => {
      console.error("[Sync] User profile setDoc failed:", err);
    });

    // 2. Save studio draft if image or hdImage exists
    if (image || hdImage) {
      await saveStudioDraftToFirestore(currentUser.uid, {
        image,
        hdImage,
        mimeType,
        avatarSketch: currentAvatarSketch,
        baseSketch: currentBaseSketch
      }).catch(err => console.warn("[Sync] Studio draft save failed:", err));
    }

    // 3. Save all Erstanalyse & Custom results to Firestore
    const pendingResultsStr = localStorage.getItem('frisurenai_pending_results');
    let resultsToSync = [...results];
    if (resultsToSync.length === 0 && pendingResultsStr) {
      try {
        resultsToSync = JSON.parse(pendingResultsStr);
      } catch (e) {}
    }

    const pendingCustomStr = localStorage.getItem('frisurenai_pending_custom_results');
    let customToSync = [...customResults];
    if (customToSync.length === 0 && pendingCustomStr) {
      try {
        customToSync = JSON.parse(pendingCustomStr);
      } catch (e) {}
    }

    const allToSync = [...resultsToSync, ...customToSync];
    if (allToSync.length > 0) {
      console.log(`[Sync] Synchronizing ${allToSync.length} Erstanalyse looks to Firestore for user ${currentUser.uid}...`);
      for (const r of allToSync) {
        try {
          await saveResult(r, true, currentUser);
        } catch (err) {
          console.warn(`[Sync] Look ${r.id} save failed:`, err);
        }
      }
    }

    // 4. Update localStorage backups
    try {
      if (resultsToSync.length > 0) localStorage.setItem('frisurenai_pending_results', JSON.stringify(resultsToSync));
      if (image) localStorage.setItem('frisurenai_pending_image', image);
      if (mimeType) localStorage.setItem('frisurenai_pending_mime_type', mimeType);
      if (currentFaceAnalysis) localStorage.setItem('frisurenai_pending_face_analysis', JSON.stringify(currentFaceAnalysis));
      if (currentHairAnalysis) localStorage.setItem('frisurenai_pending_hair_analysis', JSON.stringify(currentHairAnalysis));
      localStorage.setItem('frisurenai_pending_uid', currentUser.uid);
    } catch (e) {}

    console.log("[Sync] User data and Erstanalyse successfully synced for UID:", currentUser.uid);
  };

  // Resume checkout after login if a plan was selected
  useEffect(() => {
    const activeUser = user || auth.currentUser;
    if (activeUser && pendingCheckoutPlan && !isSyncingCheckoutRef.current) {
      console.log("User logged in, resuming checkout for plan:", pendingCheckoutPlan);
      const planToResume = pendingCheckoutPlan;
      setPendingCheckoutPlan(null);
      handleCheckout(planToResume, pendingStudioSelection);
    }
  }, [user, pendingCheckoutPlan]);

  // Redirect to Gallery ('gallery') after registration if results exist and not checking out
  useEffect(() => {
    if (user && !pendingCheckoutPlan && !isSyncingCheckoutRef.current && !isPaymentProcessingRef.current && !isAutoGeneratingFromStripe && !pendingPayment && !pendingStudioSelection) {
      if (results.length > 0) {
        if (dashboardTab !== 'gallery') {
          setDashboardTab('gallery');
          setAuthMessage({ type: 'success', text: "Willkommen! Deine Analyse-Ergebnisse wurden erfolgreich in 'Meine Looks' gespeichert! ✨" });
          setTimeout(() => setAuthMessage(null), 5000);
        }
      } else if (image && dashboardTab !== 'studio' && dashboardTab !== 'gallery') {
        if (results.length === 0) {
          setDashboardTab('studio');
        } else {
          setDashboardTab('overview');
        }
        // Briefly show success message
        setAuthMessage({ type: 'success', text: "Willkommen! Du bist jetzt im Studio. Probiere alle Looks aus! ✨" });
        setTimeout(() => setAuthMessage(null), 5000);
      }
    }
  }, [user, results.length, image, pendingCheckoutPlan]);

  const handleLogin = async () => {
    setAuthLoading(true);
    try {
      if (pendingCheckoutPlan) {
        isSyncingCheckoutRef.current = true;
        setIsSyncingCheckout(true);
        setAuthMessage({ type: 'info', text: "Account wird eingerichtet & deine Erstanalyse wird gespeichert... Du wirst gleich zur Zahlung weitergeleitet. ⏳" });
      }

      const result = await signInWithPopup(auth, googleProvider);
      const user = result.user;
      
      await syncAndSaveAllUserDataToFirestore(user);
      
      setError(null);

      if (pendingCheckoutPlan) {
        const planToResume = pendingCheckoutPlan;
        setPendingCheckoutPlan(null);
        await handleCheckout(planToResume, pendingStudioSelection);
        setIsSyncingCheckout(false);
        isSyncingCheckoutRef.current = false;
      } else {
        setShowLoginModal(false);
      }
    } catch (err: any) {
      console.error("Login failed", err);
      setIsSyncingCheckout(false);
      isSyncingCheckoutRef.current = false;
      if (err.code === 'auth/popup-closed-by-user') return;
      if (err.code === 'auth/cancelled-popup-request') return;
      if (err.code === 'auth/operation-not-allowed') {
        setError("Google Login ist derzeit nicht verfügbar.");
      } else if (err.code === 'auth/invalid-credential') {
        setError("Die Google-Anmeldung ist fehlgeschlagen. Bitte stelle sicher, dass Drittanbieter-Cookies erlaubt sind oder versuche es mit einer E-Mail.");
      } else if (err.code === 'auth/network-request-failed') {
        setError("Netzwerkfehler. Bitte überprüfe deine Internetverbindung.");
      } else {
        setError("Die Anmeldung ist fehlgeschlagen. Bitte versuche es erneut.");
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthMessage(null);
    setError(null);
    try {
      if (isForgotPassword) {
        await sendPasswordResetEmail(auth, loginEmail.trim());
        setAuthMessage({ type: 'success', text: "E-Mail zum Zurücksetzen des Passworts wurde gesendet!" });
        setTimeout(() => setIsForgotPassword(false), 3000);
      } else if (isRegistering) {
        if (pendingCheckoutPlan) {
          isSyncingCheckoutRef.current = true;
          setIsSyncingCheckout(true);
          setAuthMessage({ type: 'info', text: "Account wird erstellt & deine Erstanalyse wird gespeichert... Du wirst gleich zur Zahlung weitergeleitet. ⏳" });
        }

        const userCredential = await createUserWithEmailAndPassword(auth, loginEmail.trim(), loginPassword);
        const displayName = loginName.trim();
        await updateProfile(userCredential.user, { displayName });
        
        // Fully sync user profile & Erstanalyse results to Firestore before Stripe redirect
        await syncAndSaveAllUserDataToFirestore(userCredential.user);

        // Track Sign Up
        trackEvent('sign_up', 'Auth', 'Email');

        await sendEmailVerification(userCredential.user);

        if (pendingCheckoutPlan) {
          const planToResume = pendingCheckoutPlan;
          setPendingCheckoutPlan(null);
          await handleCheckout(planToResume, pendingStudioSelection);
          setIsSyncingCheckout(false);
          isSyncingCheckoutRef.current = false;
        } else {
          setAuthMessage({ type: 'info', text: "Konto erstellt! Bitte bestätige deine E-Mail-Adresse." });
          setTimeout(() => setShowLoginModal(false), 4000);
        }
      } else {
        if (pendingCheckoutPlan) {
          isSyncingCheckoutRef.current = true;
          setIsSyncingCheckout(true);
          setAuthMessage({ type: 'info', text: "Anmeldung erfolgreich. Erstanalyse wird gespeichert... Du wirst gleich zur Zahlung weitergeleitet. ⏳" });
        }

        const userCredential = await signInWithEmailAndPassword(auth, loginEmail.trim(), loginPassword);
        const loggedInUser = userCredential.user;
        
        await syncAndSaveAllUserDataToFirestore(loggedInUser);

        // Track Login
        trackEvent('login', 'Auth', 'Email');

        if (pendingCheckoutPlan) {
          const planToResume = pendingCheckoutPlan;
          setPendingCheckoutPlan(null);
          await handleCheckout(planToResume, pendingStudioSelection);
          setIsSyncingCheckout(false);
          isSyncingCheckoutRef.current = false;
        } else {
          setShowLoginModal(false);
        }
      }
      setLoginEmail('');
      setLoginPassword('');
      setLoginName('');
    } catch (err: any) {
      console.error("Auth failed", err);
      setIsSyncingCheckout(false);
      isSyncingCheckoutRef.current = false;
      let message = "Authentifizierung fehlgeschlagen. Bitte versuche es später erneut.";
      
      if (err.code === 'auth/email-already-in-use') {
        message = "Diese E-Mail-Adresse wird bereits verwendet. Bitte logge dich stattdessen ein.";
      } else if (err.code === 'auth/invalid-email') {
        message = "Die eingegebene E-Mail-Adresse ist ungültig.";
      } else if (err.code === 'auth/weak-password') {
        message = "Das Passwort ist zu kurz. Es muss aus mindestens 6 Zeichen bestehen.";
      } else if (err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') {
        message = "E-Mail oder Passwort ist nicht korrekt. Bitte überprüfe deine Daten.";
      } else if (err.code === 'auth/too-many-requests') {
        message = "Zu viele fehlgeschlagene Versuche. Bitte warte einen Moment und versuche es dann erneut.";
      } else if (err.code === 'auth/operation-not-allowed') {
        message = "Diese Anmeldemethode ist derzeit nicht verfügbar.";
      } else if (err.code === 'auth/popup-closed-by-user') {
        return; // Ignore
      }
      
      setAuthMessage({ type: 'error', text: message });
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSendVerification = async () => {
    if (!user) return;
    setAuthLoading(true);
    try {
      await sendEmailVerification(user);
      setAuthMessage({ type: 'success', text: "Bestätigungs-E-Mail wurde erneut gesendet!" });
    } catch (err) {
      setAuthMessage({ type: 'error', text: "Fehler beim Senden der E-Mail." });
    } finally {
      setAuthLoading(false);
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setAuthLoading(true);
    try {
      await updateProfile(user, { displayName: loginName });
      await setDoc(doc(db, 'users', user.uid), { displayName: loginName }, { merge: true });
      setAuthMessage({ type: 'success', text: "Profil aktualisiert!" });
      setTimeout(() => setAuthMessage(null), 3000);
    } catch (err) {
      setAuthMessage({ type: 'error', text: "Update fehlgeschlagen." });
    } finally {
      setAuthLoading(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!user) return;
    
    setIsDeletingAccount(true);
    try {
      // 1. Delete all results from subcollection
      try {
        const resultsRef = collection(db, 'users', user.uid, 'results');
        const resultsSnap = await getDocs(resultsRef);
        const deleteResultsPromises = resultsSnap.docs.map(d => deleteDoc(d.ref).catch(() => null));
        await Promise.all(deleteResultsPromises);
      } catch (err) {
        console.warn("Error deleting user results subcollection:", err);
      }

      // 2. Delete all sketches from subcollection
      try {
        const sketchesRef = collection(db, 'users', user.uid, 'sketches');
        const sketchesSnap = await getDocs(sketchesRef);
        const deleteSketchesPromises = sketchesSnap.docs.map(d => deleteDoc(d.ref).catch(() => null));
        await Promise.all(deleteSketchesPromises);
      } catch (err) {
        console.warn("Error deleting user sketches subcollection:", err);
      }

      // 2b. Delete all drafts from subcollection (e.g., studio draft)
      try {
        const draftsRef = collection(db, 'users', user.uid, 'drafts');
        const draftsSnap = await getDocs(draftsRef);
        const deleteDraftsPromises = draftsSnap.docs.map(d => deleteDoc(d.ref).catch(() => null));
        await Promise.all(deleteDraftsPromises);
      } catch (err) {
        console.warn("Error deleting user drafts subcollection:", err);
      }
      
      // 3. Delete all polls created by this user
      try {
        const pollsRef = collection(db, 'polls');
        const pollsQ = query(pollsRef, where('creatorId', '==', user.uid));
        const pollsSnap = await getDocs(pollsQ);
        const deletePollsPromises = pollsSnap.docs.map(d => deleteDoc(d.ref).catch(() => null));
        await Promise.all(deletePollsPromises);
      } catch (err) {
        console.warn("Error deleting user polls:", err);
      }

      // 4. Delete user usage tracking (ignore missing permissions or missing doc)
      await deleteDoc(doc(db, 'usage', user.uid)).catch(err => {
        console.warn("Error deleting usage doc:", err);
      });

      // 5. Delete the main user document (ignore missing permissions or missing doc)
      await deleteDoc(doc(db, 'users', user.uid)).catch(err => {
        console.warn("Error deleting main user doc:", err);
      });
      
      // 6. Delete the Auth user
      await deleteUser(user);
      
      setShowDeleteConfirm(false);
      setUser(null);
      setAuthMessage({ type: 'success', text: "Dein Konto und alle deine Daten wurden erfolgreich gelöscht." });
      
      // Reset local state
      reset();
    } catch (err: any) {
      console.error("Delete failed", err);
      if (err.code === 'auth/requires-recent-login') {
        setAuthMessage({ type: 'error', text: "Aus Sicherheitsgründen musst du dich erneut anmelden, bevor du dein Konto löschen kannst." });
        setShowDeleteConfirm(false);
        // Force logout to allow re-login
        await signOut(auth);
      } else {
        setAuthMessage({ type: 'error', text: err?.message || "Fehler beim Löschen des Kontos. Bitte versuche es später erneut." });
      }
    } finally {
      setIsDeletingAccount(false);
    }
  };

  const handleManageSubscription = async () => {
    if (!user?.email && !userData?.stripeCustomerId) return;
    
    setIsCheckingOut(true);
    try {
      const response = await fetch('/api/create-portal-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          email: user?.email,
          customerId: userData?.stripeCustomerId,
          origin: window.location.origin
        }),
      });

      const data = await response.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        throw new Error(data.error || 'Portal konnte nicht geladen werden.');
      }
    } catch (err: any) {
      console.error("Stripe Portal Error:", err);
      setAuthMessage({ type: 'error', text: "Fehler beim Öffnen der Abo-Verwaltung. Bitte versuche es später erneut." });
    } finally {
      setIsCheckingOut(false);
    }
  };

  const handleLogout = async () => {
    try {
      // Clear localStorage of any potentially stale Pro/guest data BEFORE signOut
      localStorage.removeItem('frisurenai_guest_is_paid');
      localStorage.removeItem('frisurenai_guest_plan');
      localStorage.removeItem('frisurenai_guest_paid_at');
      localStorage.removeItem('frisurenai_pending_plan');
      localStorage.removeItem('frisurenai_pending_session_id');
      localStorage.removeItem('frisurenai_pending_subscription_id');
      localStorage.removeItem('frisurenai_pending_customer_id');
      localStorage.removeItem('frisurenai_pending_period_end');
      localStorage.removeItem('frisurenai_pending_studio_credits');
      localStorage.removeItem('frisurenai_pending_results');
      localStorage.removeItem('frisurenai_pending_selected_result');
      localStorage.removeItem('frisurenai_pending_custom_results');
      localStorage.removeItem('frisurenai_pending_image');
      localStorage.removeItem('frisurenai_pending_hd_image');
      localStorage.removeItem('frisurenai_pending_mime_type');
      localStorage.removeItem('frisurenai_pending_uid');

      await signOut(auth);
      setShowGallery(false);
      setDashboardTab('overview');
      setIsPremium(false);
      setUserPlan(null);
      setPremiumExpiresAt(null);
      setSubscriptionStatus(null);
      setUserData(null);
      
      reset();
    } catch (err) {
      console.error("Logout failed", err);
    }
  };

  const [failedSaves, setFailedSaves] = useState<Set<string>>(new Set());

  const compressImage = (base64: string, maxWidth = 600, quality = 0.6): Promise<string> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;

          if (width > maxWidth) {
            height = (maxWidth / width) * height;
            width = maxWidth;
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error("Could not get canvas context"));
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const compressed = canvas.toDataURL('image/jpeg', quality);
          resolve(compressed);
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = () => reject(new Error("Failed to load image for compression"));
      img.src = base64;
    });
  };

  const saveResult = async (result: GeneratedResult, silent = false, userOverride?: FirebaseUser) => {
    const activeUser = userOverride || user || auth.currentUser;
    if (!activeUser || failedSaves.has(result.id)) {
      if (!activeUser && !silent) {
        setIsRegistering(true);
        setShowLoginModal(true);
      }
      return;
    }

    const activeSaveKey = `${result.id}_${result.imageUrl || 'noimage'}`;
    const existingPromise = activeSavesRef.current.get(activeSaveKey);
    if (existingPromise) {
      console.log(`[saveResult] Deduplicating active save for result ${result.id}`);
      return existingPromise;
    }

    const runSave = async () => {
      if (!silent) setIsSaving(result.id);
      try {
        // Compress image before saving to Firestore to stay under 1MB limit
        let finalResult = { ...result };

        // Ensure sourceImageUrl is always populated so locked styles can be generated post-purchase
        if (!finalResult.sourceImageUrl) {
          finalResult.sourceImageUrl = image || hdImage || sketchReferenceImage || localStorage.getItem('frisurenai_pending_image') || localStorage.getItem('frisurenai_pending_hd_image') || undefined;
        }
        
        // Compress generated hairstyle image to ~500KB for maximum definition
        if (finalResult.imageUrl && finalResult.imageUrl.startsWith('data:image')) {
          try {
            console.log(`Compressing image for ${finalResult.id}...`);
            const mimeType = finalResult.imageUrl.split(';')[0].split(':')[1] || 'image/jpeg';
            finalResult.imageUrl = await cachedCompressBase64Image(finalResult.imageUrl, mimeType, 500000);
            console.log(`Compression successful for ${finalResult.id}. New size: ${Math.round(finalResult.imageUrl.length / 1024)}KB`);
          } catch (compressErr) {
            console.error("Compression failed", compressErr);
          }
        }

        // Compress or remove sourceImageUrl to avoid duplicate huge storage and Firestore 1MB limits - keep higher quality at 100KB
        if (finalResult.sourceImageUrl && finalResult.sourceImageUrl.startsWith('data:image')) {
          try {
            console.log(`Compressing source image for ${finalResult.id}...`);
            const mimeType = finalResult.sourceImageUrl.split(';')[0].split(':')[1] || 'image/jpeg';
            finalResult.sourceImageUrl = await cachedCompressBase64Image(finalResult.sourceImageUrl, mimeType, 100000);
            console.log(`Source image compression successful for ${finalResult.id}. New size: ${Math.round(finalResult.sourceImageUrl.length / 1024)}KB`);
          } catch (compressErr) {
            console.warn("Source image compression failed, removing to survive Firestore size limits", compressErr);
            delete finalResult.sourceImageUrl;
          }
        }

        const resultRef = doc(db, 'users', activeUser.uid, 'results', finalResult.id);
        console.log(`Saving result ${finalResult.id} to Firestore for user ${activeUser.uid}`);
        
        const saveData = {
          ...finalResult,
          userId: activeUser.uid,
          createdAt: (finalResult as any).createdAt || serverTimestamp(),
          id: finalResult.id // Explicitly ensure id is present
        };

        await setDoc(resultRef, saveData, { merge: true });
        console.log(`Successfully saved result ${finalResult.id} to Firestore.`);

        // Clear from failed saves if it was there
        if (failedSaves.has(finalResult.id)) {
          setFailedSaves(prev => {
            const next = new Set(prev);
            next.delete(finalResult.id);
            return next;
          });
        }

        // Track event
        ReactGA.event({
          category: 'User',
          action: silent ? 'Auto Save Look' : 'Save Look',
          label: finalResult.faceShape
        });

        if (!silent) {
          confetti({
            particleCount: 40,
            spread: 50,
            origin: { y: 0.8 },
            colors: ['#FF9EBE']
          });
        }
      } catch (err: any) {
        console.error("Save failed", err);
        // Log detailed error info for debugging
        handleFirestoreError(err, OperationType.WRITE, `users/${activeUser?.uid}/results/${result.id}`);
        
        const msg = err.message || String(err);
        if (msg.includes('Quota') || msg.includes('exhausted')) {
          if (!silent) setError("Datenbank-Limit erreicht. Speichern momentan nicht möglich.");
        } else if (msg.includes('exceeds the maximum allowed size')) {
          setFailedSaves(prev => new Set(prev).add(result.id));
          if (!silent) setError("Bild zu groß zum Speichern.");
        } else if (msg.includes('permission') || msg.includes('Permission')) {
          if (!silent) setError("Berechtigung verweigert beim Speichern.");
        } else {
          if (!silent) setError("Speichern fehlgeschlagen.");
        }
      } finally {
        if (!silent) setIsSaving(null);
      }
    };

    const promise = runSave();
    activeSavesRef.current.set(activeSaveKey, promise);
    try {
      await promise;
    } finally {
      activeSavesRef.current.delete(activeSaveKey);
    }
  };

  const isResultSaved = (id: string, imageUrl?: string | null) => {
    const saved = savedResults.find(r => r.id === id);
    if (!saved) return false;
    if (imageUrl && !saved.imageUrl) return false;
    return true;
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Track event
      trackEvent('click_upload_button', 'User', file.type);
 
      const reader = new FileReader();
      reader.onload = async (event) => {
        const base64 = event.target?.result as string;
        
        // Reset current generation state immediately
        setResults([]);
        setError(null);
        setMimeType(file.type);
        setAvatarSketch(null);
        setBaseSketch(null);
        localStorage.removeItem('frisurenai_pending_avatar_sketch');
        localStorage.removeItem('frisurenai_pending_base_sketch');
        
        // Detect mobile to optimize memory impact and network payload.
        // We configure premium high-quality resolutions to give users an exceptional aesthetic result.
        const isMobileDevice = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) || window.innerWidth < 768;
        const hdMaxDim = 1600;
        const stdMaxDim = 1200;
        const resizeQuality = isMobileDevice ? 0.92 : 0.95;

        // Keep high-quality HD Image
        const processedHD = await fastResizeImage(base64, hdMaxDim, resizeQuality);
        setHdImage(processedHD);
 
        // Reuse the resized image directly on mobile to avoid sequential massive canvas rendering in Safari
        const processedImage = isMobileDevice ? processedHD : await fastResizeImage(base64, stdMaxDim, resizeQuality);
        setImage(processedImage);
 
        // Track complete
        trackEvent('upload_completed', 'User', file.type);
      };
      reader.readAsDataURL(file);
    }
  };

  const getDefiniteArticle = (name: string) => {
    const lower = name.toLowerCase();
    const parts = lower.split(/[\s-]+/);
    const lastPart = parts[parts.length - 1];
    
    // Neuter
    if (lastPart === 'haar' || lastPart === 'haarschnitt') return 'Das';
    
    // Feminine
    const feminineEndings = ['frisur', 'welle', 'mähne', 'locke', 'partie', 'länge', 'seite', 'flechtfrisur'];
    if (feminineEndings.some(ending => lastPart.endsWith(ending))) return 'Die';
    
    // Default to Masculine (Bob, Lob, Pixie, Shag, Cut, Style, Look, Buzz, Fade, etc.)
    return 'Der';
  };

  const incrementUsage = async () => {
    const usageId = user ? user.uid : (clientIp ? clientIp.split(',')[0].trim() : null);
    if (!usageId || usageId === "unknown") return;

    const usageDocRef = doc(db, 'usage', usageId);
    try {
      // Use atomic increment to save a GET request and keep logic simple
      await setDoc(usageDocRef, { 
        count: increment(1),
        lastUsed: serverTimestamp(),
        isUser: !!user,
        // Ensure createdAt exists on first write
        updatedAt: serverTimestamp()
      }, { merge: true });
    } catch (error) {
      const err = handleFirestoreError(error, OperationType.WRITE, `usage/${usageId}`);
      if (err?.error.includes('Quota') || err?.error.includes('exhausted')) {
        console.warn("Usage tracking paused due to database quota.");
      }
    }
  };

  const saveResultToHistory = async (result: GeneratedResult) => {
    if (!user || !result.imageUrl) return;
    // Use the unified saveResult function to ensure consistent rules compliance
    return saveResult(result, true);
  };

  const handleOpenSelectKey = async () => {
    if (window.aistudio) {
      try {
        await window.aistudio.openSelectKey();
        setNeedsApiKey(false);
        setError(null);
      } catch (err) {
        console.error("Failed to open key selection", err);
      }
    }
  };

  const processImage = async () => {
    if (!image) return;

    // API key check removed as we use server-side proxy

    // Usage check
    const limit = isPremium ? Infinity : 100; // Increased to 100 for testing
    if (usageCount >= limit) {
      if (!user) {
        setAuthMessage({ type: 'info', text: "Du hast dein kostenloses Limit als Gast erreicht. Bitte registriere dich, um weitere Styles zu sehen!" });
        setIsRegistering(true);
        setShowLoginModal(true);
      } else {
        setAuthMessage({ type: 'info', text: "Du hast dein kostenloses Limit erreicht. Werde Premium-Mitglied für unbegrenzte Styles!" });
        handleShowPricing('general');
      }
      return;
    }

    setIsAnalyzing(true);
    setError(null);
    
    // Clear any previous pending data when starting a new analysis
    setBaseSketch(null);
    setAvatarSketch(null);
    setHairstyleSketches({});
    localStorage.removeItem('frisurenai_pending_results');
    localStorage.removeItem('frisurenai_pending_selected_result');
    localStorage.removeItem('frisurenai_pending_custom_results');
    localStorage.removeItem('frisurenai_pending_image');
    localStorage.removeItem('frisurenai_pending_plan');
    localStorage.removeItem('frisurenai_pending_uid');
    localStorage.removeItem('frisurenai_pending_base_sketch');
    localStorage.removeItem('frisurenai_pending_avatar_sketch');
    
    try {
      const sourceImageToUse = hdImage || image;
      if (!sourceImageToUse) return;
      const base64Data = sourceImageToUse.split(',')[1];
      const { suggestions, hairAnalysis: newHairAnalysis } = await analyzeFaceAndSuggestStyles(base64Data, mimeType);
      if (newHairAnalysis) {
        setHairAnalysis(newHairAnalysis);
        try { localStorage.setItem('frisurenai_pending_hair_analysis', JSON.stringify(newHairAnalysis)); } catch (e) {}
      }
      
      if (suggestions.length === 0) {
        throw new Error("Keine Frisuren-Vorschläge erhalten. Bitte versuche es mit einem anderen Bild.");
      }

      // Track event
      ReactGA.event({
        category: 'AI',
        action: 'Analyze Face Success',
        label: suggestions[0]?.faceShape
      });

      setIsAnalyzing(false);
      setIsGenerating(true);
      setGenerationProgress(0);

      // Initialize results with suggestions but no images yet to show placeholders
      const initialResults = suggestions.map(s => ({ ...s, imageUrl: null, sourceImageUrl: sourceImageToUse }));
      setResults(initialResults);
      try { localStorage.setItem('frisurenai_pending_results', JSON.stringify(initialResults)); } catch (e) {}

      const maxToGenerate = isPremium ? suggestions.length : 1;
      
      // Teaser sketch generator - will be executed after the main images to prevent API overlap
      const generateTeaserSketch = async () => {
        try {
          console.log("Starting delayed teaser sketch generation...");
          // Speed optimization: Generate first style sketch directly from the original photo without first generating a bald sketch!
          const styledSketch = await generateFashionSketch(base64Data, mimeType, suggestions[0].name, null);
          
          if (styledSketch) {
            setAvatarSketch(styledSketch);
            
            if (auth.currentUser) {
              const userRef = doc(db, 'users', auth.currentUser.uid);
              await setDoc(userRef, { 
                avatarSketch: styledSketch,
                sketchReferenceImage: sourceImageToUse, // Store the reference image used for sketches
                sketchReferenceMimeType: mimeType,
                lastActive: serverTimestamp()
              }, { merge: true }).catch(err => console.warn("Failed to persist styled sketch to user profile", err));
              setSketchReferenceImage(sourceImageToUse);
              setSketchReferenceMimeType(mimeType);
              console.log("Teaser sketch and reference image successfully persisted to user profile.");
            }
          }
        } catch (err) {
          console.warn("Teaser sketch generation failed, skipping...", err);
        }
      };

      // Parallelize image generation with stagger delays and timeouts for 3x speedup!
      const withTimeout = <T,>(promise: Promise<T>, timeoutMs: number, errorMsg: string): Promise<T> => {
        return Promise.race([
          promise,
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error(errorMsg)), timeoutMs)
          )
        ]);
      };

      const generateWithStaggerAndTimeout = async (i: number) => {
        const suggestion = suggestions[i];
        if (suggestion?.id) {
          setGeneratingResultId(suggestion.id);
        }
        try {
          console.log(`Generating image in sequential slot ${i + 1}/${maxToGenerate}: ${suggestion.name}`);
          
          const imageUrl = await withTimeout(
            generateHairstyleImage(base64Data, mimeType, suggestion.name, suggestion.description),
            60000,
            "Timeout"
          );
          
          setResults(prev => {
            const newResults = [...prev];
            if (imageUrl) {
              const updatedResult = { ...newResults[i], imageUrl, sourceImageUrl: sourceImageToUse, failed: false };
              newResults[i] = updatedResult;
              
              if (isPremium && user) {
                saveResultToHistory(updatedResult);
              }
            } else {
              newResults[i] = { ...newResults[i], failed: true, errorReason: "Keine Bilddaten erhalten" };
            }
            try { localStorage.setItem('frisurenai_pending_results', JSON.stringify(newResults)); } catch (e) {}
            return newResults;
          });
        } catch (err: any) {
          console.error(`Failed/Timeout generating sequential image for style ${i}`, err);
          setResults(prev => {
            const newResults = [...prev];
            newResults[i] = { ...newResults[i], failed: true, errorReason: err?.message || String(err) };
            return newResults;
          });
        } finally {
          setGeneratingResultId(null);
          // Update progress bar based on completed counts
          setResults(prev => {
            const completed = prev.filter(r => r.imageUrl || r.failed).length;
            setGenerationProgress(Math.min(100, Math.round((completed / maxToGenerate) * 100)));
            return prev;
          });
        }
      };

      try {
        for (let i = 0; i < maxToGenerate; i++) {
          await generateWithStaggerAndTimeout(i);
        }
      } catch (err) {
        console.error("Unexpected error in image generation loop", err);
      } finally {
        setIsGenerating(false);
        setGeneratingResultId(null);
        setGenerationProgress(100);
        // Safely generate the teaser sketch at the very end to avoid API Rate Limit / concurrent bottlenecking
        await generateTeaserSketch();
      }

      // Increment usage count
      await incrementUsage();

      // Show login modal if user is not logged in to show benefits
      if (!auth.currentUser) {
        setTimeout(() => {
          setIsRegistering(true);
          setShowLoginModal(true);
        }, 1500);
      }

    } catch (err: any) {
      console.error("Process failed", err);
      const errorMsg = (err.message || String(err)).toLowerCase();
      
      if (errorMsg.includes('429') || errorMsg.includes('rate limit') || errorMsg.includes('503') || errorMsg.includes('overloaded')) {
        setError("Der Ansturm ist gerade riesig! ✨ Unsere KI braucht eine kurze Verschnaufpause. Bitte hab einen Moment Geduld – wir versuchen es gleich automatisch noch einmal für dich.");
        
        // Automatic silent retry after a delay if it's a rate limit
        setTimeout(() => {
          if (image) {
            console.log("Retrying AI analysis automatically...");
            processImage();
          }
        }, 8000);
      } else if (errorMsg.includes("api key not valid") || errorMsg.includes("400") || errorMsg.includes("invalid_argument")) {
        setError("Der KI-Dienst ist gerade nicht erreichbar. Bitte kontaktiere unseren Support oder versuche es später erneut.");
      } else {
        setError(err.message || "Ein kleiner Fehler ist aufgetreten. Bitte versuche es mit einem anderen Foto oder lade die Seite neu.");
      }
    } finally {
      setIsAnalyzing(false);
      setIsGenerating(false);
    }
  };

  const retryStyle = async (index: number) => {
    const suggestion = results[index];
    if (!suggestion) return;
    
    const sourceImageToUse = suggestion.sourceImageUrl || image || hdImage || localStorage.getItem('frisurenai_pending_image');
    if (!sourceImageToUse) return;
    
    // Reset failed state for this style
    setResults(prev => {
      const newResults = [...prev];
      newResults[index] = { ...newResults[index], failed: false };
      return newResults;
    });

    try {
      const base64Data = sourceImageToUse.split(',')[1];
      const resMimeType = sourceImageToUse.split(';')[0].split(':')[1] || 'image/jpeg';
      
      const timeoutPromise = new Promise<null>((_, reject) => 
        setTimeout(() => reject(new Error("Timeout")), 18000)
      );
      
      const imageUrl = await Promise.race([
        generateHairstyleImage(base64Data, resMimeType, suggestion.name, suggestion.description),
        timeoutPromise
      ]);
      
      setResults(prev => {
        const newResults = [...prev];
        if (imageUrl) {
          newResults[index] = { ...newResults[index], imageUrl, sourceImageUrl: sourceImageToUse, failed: false };
        } else {
          newResults[index] = { ...newResults[index], failed: true, errorReason: "Keine Bilddaten erhalten" };
        }
        return newResults;
      });
    } catch (err: any) {
      console.error(`Failed to retry image for style ${index}`, err);
      setResults(prev => {
        const newResults = [...prev];
        newResults[index] = { ...newResults[index], failed: true, errorReason: err?.message || String(err) };
        return newResults;
      });
    }
  };

  const handleGenerateLockedResult = async (result: GeneratedResult, index?: number) => {
    const resultIdx = typeof index === 'number' ? index : results.findIndex(r => r.id === result.id);
    const isFreeSlot = resultIdx !== -1 ? resultIdx < 1 : false;

    // If not free slot and not paid, show pricing
    if (!isFreeSlot && !isPaid) {
       handleShowPricing('quick_single');
       return;
    }

    // If free slot and not logged in, prompt login
    if (isFreeSlot && !user && resultIdx > 0) {
      setIsRegistering(true);
      setShowLoginModal(true);
      return;
    }

    setIsGenerating(true);
    setGeneratingResultId(result.id);
    setError(null);

    try {
      const sourceImage = result.sourceImageUrl || image || hdImage || sketchReferenceImage || userData?.sketchReferenceImage || localStorage.getItem('frisurenai_pending_image') || localStorage.getItem('frisurenai_pending_hd_image');
      if (!sourceImage) {
        throw new Error("Originalfoto nicht gefunden. Bitte lade ein Foto hoch.");
      }
      
      const base64Data = sourceImage.split(',')[1];
      const resMimeType = sourceImage.split(';')[0].split(':')[1] || 'image/jpeg';
      const promptSupplement = result.description || result.suitabilityReason;
      
      const imageUrl = await generateHairstyleImage(
        base64Data, 
        resMimeType,
        result.name,
        promptSupplement
      );

      if (!imageUrl) throw new Error("KI konnte kein Bild generieren.");

      const updatedResult = { ...result, imageUrl, sourceImageUrl: sourceImage, failed: false };
      
      // Update ALL local React states
      setSavedResults(prev => prev.map(r => r.id === result.id ? updatedResult : r));
      setCustomResults(prev => prev.map(r => r.id === result.id ? updatedResult : r));
      setResults(prev => prev.map(r => r.id === result.id ? updatedResult : r));
      
      if (selectedResult?.id === result.id) {
        setSelectedResult(updatedResult);
      }
      
      // Update localStorage backups if they exist for consistency
      const pendingResultsStr = localStorage.getItem('frisurenai_pending_results');
      if (pendingResultsStr) {
        try {
          const pendingResults: GeneratedResult[] = JSON.parse(pendingResultsStr);
          const updatedPending = pendingResults.map(r => r.id === result.id ? updatedResult : r);
          localStorage.setItem('frisurenai_pending_results', JSON.stringify(updatedPending));
        } catch (e) {
          console.warn("Failed to update pending results in localStorage", e);
        }
      } else {
        try {
          localStorage.setItem('frisurenai_pending_results', JSON.stringify(results.map(r => r.id === result.id ? updatedResult : r)));
        } catch (e) {}
      }
      
      // Save to Firestore if user logged in
      if (user) {
        await saveResult(updatedResult, true).catch(err => console.warn("Failed saving result to Firestore", err));
      }
      
      confetti({
        particleCount: 100,
        spread: 70,
        origin: { y: 0.6 }
      });
    } catch (err: any) {
      console.error("Failed to generate locked result image", err);
      setError("Bild konnte nicht generiert werden: " + (err.message || "Unbekannter Fehler"));
      setResults(prev => {
        const newResults = [...prev];
        const idx = resultIdx !== -1 ? resultIdx : prev.findIndex(r => r.id === result.id);
        if (idx !== -1) {
          newResults[idx] = { ...newResults[idx], failed: true, errorReason: err?.message || "Fehler" };
        }
        return newResults;
      });
    } finally {
      setIsGenerating(false);
      setGeneratingResultId(null);
    }
  };

  const handleStudioTryOn = async (
    style: any, 
    color: any, 
    tech: any, 
    lighting: any,
    overrideImage?: string | null,
    overrideMimeType?: string,
    overrideHdImage?: string | null
  ) => {
    const activeImage = overrideImage || image;
    const activeMime = overrideMimeType || mimeType;
    const activeHdImage = overrideHdImage || hdImage;
    if (!activeImage) {
      console.warn("handleStudioTryOn: No active image available!");
      return;
    }
    setIsGenerating(true);
    setError(null);
    try {
      // Fast compress image to 800px max size to avoid payload timeouts
      let sourceImageToUse = activeImage;
      if (sourceImageToUse && sourceImageToUse.startsWith('data:')) {
        try {
          sourceImageToUse = await fastResizeImage(sourceImageToUse, 800, 0.75);
        } catch (resizeErr) {
          console.warn("Fast resize fallback in handleStudioTryOn", resizeErr);
        }
      }
      const base64Data = sourceImageToUse.split(',')[1];
      const isOriginalColor = color.id === 'col-original';
      const isCustomTech = tech && tech.id !== 'tech-none';
      
      let colorAndTechText = '';
      if (isOriginalColor) {
        colorAndTechText = 'natürliche Haarfarbe beibehalten (KEEP NATURAL HAIR COLOR)';
      } else {
        colorAndTechText = `Haarfarbe: ${color.name} (${color.description || ''})`;
      }

      if (isCustomTech) {
        colorAndTechText += ` gefärbt mit ${tech.name}-Technik (${tech.description})`;
      }

      const customPrompt = `Gewünschte Frisur: ${style.name}. Beschreibung der Frisur: ${style.description}. Gewünschte Haarfarbe/Färbetechnik: ${colorAndTechText}. 
WICHTIGSTE GEBOTE FÜR DIE ERSTELLUNG:
1. KEINE NEUEN LICHTEFFEKTE ODER BELICHTUNGSÄNDERUNGEN: Füge keine künstlichen Lichteffekte, Studio-Blitze, Linsenreflexionen oder veränderte Schattierungen hinzu. Behalte die originale Beleuchtung, Lichtquellen, Schatten, Kleidung und den Hintergrund des Originalbildes exakt zu 100% bei.
2. ABSOLUTER ERHALT DES GESICHTS UND DER IDENTITÄT: Das Gesicht der Person darf absolut NICHT verändert, verschönert oder neu generiert werden. Die Augen (inklusive Augenfarbe, Augenform, Wimpern, Blickrichtung), Nase, Mouth, Gesichtsform, Hautstruktur und Mimik MÜSSEN zu 100% identisch und pixelgenau wie auf dem Originalfoto beibehalten werden. Die Person muss sich sofort und perfekt wiedererkennen.
3. PRÄZISE FRISURENANPASSUNG: Passe ausschließlich die Frisur sowie die Haarfarbe und Färbetechnik exakt nach den Vorgaben an und blende diese fotorealistisch und nahtlos in das originale Foto ein.`;
      
      const imageUrl = await generateHairstyleImage(base64Data, activeMime || 'image/jpeg', style.name, customPrompt);
      if (imageUrl) {
        // Only consume credit if generation was successful
        if (studioCreditsRef.current > 0 && userPlan !== 'monthly' && userPlan !== 'yearly' && userPlan !== 'single' && !isPremium && localStorage.getItem('frisurenai_guest_is_paid') !== 'true') {
          if (user) {
            const userRef = doc(db, 'users', user.uid);
            await updateDoc(userRef, { 
              studioCredits: increment(-1)
            }).catch(err => {
              console.error("Failed to deduct studio credit after success", err);
            });
          }
          setStudioCredits(prev => {
            const next = Math.max(0, prev - 1);
            studioCreditsRef.current = next;
            localStorage.setItem('frisurenai_pending_studio_credits', next.toString());
            return next;
          });
        }

        // Generate a more emotional and face-shape specific metadata using AI
        const stylingMetadata = await getAIPoweredStylingMetadata(
          faceAnalysis?.faceShape || 'oval',
          style.name,
          color.name,
          style.description
        );

        const result: GeneratedResult = {
          id: `studio-${Date.now()}`,
          name: style.name,
          description: stylingMetadata.description,
          imageUrl,
          sourceImageUrl: activeImage,
          rating: stylingMetadata.rating,
          suitabilityReason: stylingMetadata.suitabilityReason,
          barberInstructions: stylingMetadata.barberInstructions,
          faceShape: faceAnalysis?.faceShape || 'unbekannt',
          recommendedProducts: [
            { name: "Pro-Protect Shampoo", type: "Care", reason: "Schützt die neue Nuance vor dem Verblassen." },
            { name: "Texture Clay", type: "Styling", reason: "Hält den Look den ganzen Tag in Form." }
          ]
        };
        
        setLastCustomResult(result);
        setCustomResults(prev => [result, ...prev]);

        // Backup to pending custom results in localStorage so it's safely saved for guests/registration
        try {
          const pendingCustomStr = localStorage.getItem('frisurenai_pending_custom_results');
          const existingPending = pendingCustomStr ? JSON.parse(pendingCustomStr) : [];
          const updatedPending = [result, ...existingPending.filter((r: any) => r.id !== result.id)];
          localStorage.setItem('frisurenai_pending_custom_results', JSON.stringify(updatedPending));
        } catch (e) {
          console.warn("Failed to backup pending custom result to localStorage", e);
        }
        
        // Auto-save for logged-in users
        if (user) {
          saveResultToHistory(result);
        }
        
        setSelectedResult(result);
      }
    } catch (err: any) {
      console.error("Studio Try-On failed", err);
      const errorMsg = (err.message || String(err)).toLowerCase();
      if (errorMsg.includes('429') || errorMsg.includes('rate limit') || errorMsg.includes('503') || errorMsg.includes('overloaded')) {
        setError("Der Ansturm ist gerade riesig! ✨ Unsere KI braucht eine kurze Verschnaufpause. Bitte hab einen Moment Geduld – wir versuchen es gleich automatisch noch einmal für dich.");
        setTimeout(() => {
          if (activeImage) handleStudioTryOn(style, color, tech, lighting, activeImage, activeMime, activeHdImage);
        }, 8000);
      } else {
        setError("Hoppla! ✨ Die Simulation konnte gerade nicht gestartet werden. Bitte versuche es in einem Moment noch einmal.");
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const handleAnalyzeFace = async () => {
    if (!image) return;
    setIsGenerating(true);
    setError(null);
    try {
      const sourceImageToUse = hdImage || image;
      const base64Data = sourceImageToUse.split(',')[1];
      const { suggestions: analysisSuggestions, hairAnalysis: newHairAnalysis } = await analyzeFaceAndSuggestStyles(base64Data, mimeType);
      if (newHairAnalysis) {
        setHairAnalysis(newHairAnalysis);
        try { localStorage.setItem('frisurenai_pending_hair_analysis', JSON.stringify(newHairAnalysis)); } catch (e) {}
      }
      
      const faceShape = analysisSuggestions[0]?.faceShape || 'Oval';
      setFaceAnalysis({
        faceShape,
        summary: `Basierend auf deiner ${faceShape}en Gesichtsform empfehlen wir Styles, die deine Symmetrie betonen und für ein harmonisches Gesamtbild sorgen.`,
        dos: ['Volumen am Oberkopf', 'Seitenscheitel', 'Lagen-Schnitte'],
        donts: ['Sehr harter Pony', 'Extrem flaches Volumen', 'Strenge Mittelscheitel']
      });

      // Also generate the sketches for the studio if not already done
      if (!avatarSketch) {
        setIsGeneratingSketch(true);
        try {
          const baldSketch = await generateBaseAvatarSketch(base64Data, mimeType);
          if (baldSketch) {
            setBaseSketch(baldSketch);
            
            // If we have an analysis, use the first suggestion to create a styled preview sketch
            const styleName = analysisSuggestions[0]?.name || 'Modern Hairstyle';
            const styledSketch = await generateFashionSketch(base64Data, mimeType, styleName, baldSketch);
            
            if (styledSketch) {
              setAvatarSketch(styledSketch);
              
              // Also persist to DB if user logged in
              if (auth.currentUser) {
                const userRef = doc(db, 'users', auth.currentUser.uid);
                setDoc(userRef, { 
                  avatarSketch: styledSketch, 
                  baseSketch: baldSketch,
                  lastActive: serverTimestamp() 
                }, { merge: true })
                  .catch(e => console.warn("Failed to persist sketches to Firestore", e));
              }
            } else {
              // Fallback to bald if styled fails
              setAvatarSketch(baldSketch);
            }
          }
        } catch (sketchErr) {
          console.error("Sketch generation failed", sketchErr);
        } finally {
          setIsGeneratingSketch(false);
        }
      }
    } catch (err: any) {
      console.error("Face analysis failed", err);
      const errorMsg = (err.message || String(err)).toLowerCase();
      if (errorMsg.includes('429') || errorMsg.includes('rate limit') || errorMsg.includes('503') || errorMsg.includes('overloaded')) {
        setError("Der Ansturm ist gerade riesig! ✨ Unsere KI braucht eine kurze Verschnaufpause. Bitte hab einen Moment Geduld – wir versuchen es gleich automatisch noch einmal für dich.");
        setTimeout(() => {
          if (image) handleAnalyzeFace();
        }, 8000);
      } else {
        setError("Hoppla! ✨ Die Analyse konnte gerade nicht durchgeführt werden. Bitte versuche es in einem Moment noch einmal.");
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerateFashionSketch = async (styleName: string): Promise<string | null> => {
    if (!image) return null;
    try {
      const sourceImageToUse = hdImage || image;
      const base64Data = sourceImageToUse.split(',')[1];
      return await generateFashionSketch(base64Data, mimeType, styleName, baseSketch || avatarSketch);
    } catch (err) {
      console.error("Fashion sketch generation failed", err);
      return null;
    }
  };

  const handleStylingStudioImageUpload = async (base64: string, type: string) => {
    setResults([]);
    setError(null);
    setMimeType(type);
    
    // Check if there is an existing sketch in state, Firestore or cached guest state from the first analysis
    let dbAvatarSketch: string | null = null;
    let dbBaseSketch: string | null = null;
    
    if (auth.currentUser) {
      try {
        const userDocRef = doc(db, 'users', auth.currentUser.uid);
        const docSnap = await getDoc(userDocRef);
        if (docSnap.exists()) {
          const data = docSnap.data();
          if (data.avatarSketch) dbAvatarSketch = data.avatarSketch;
          if (data.baseSketch) dbBaseSketch = data.baseSketch;
        }
      } catch (e) {
        console.warn("Direct fetch of user sketch failed", e);
      }
    }

    const existingAvatarSketch = avatarSketch || dbAvatarSketch || userData?.avatarSketch || localStorage.getItem('frisurenai_pending_avatar_sketch');
    const existingBaseSketch = baseSketch || dbBaseSketch || userData?.baseSketch || localStorage.getItem('frisurenai_pending_base_sketch');
    
    // Detect mobile to optimize memory impact and network payload.
    // We configure premium high-quality resolutions to give users an exceptional aesthetic result.
    const isMobileDevice = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) || window.innerWidth < 768;
    const hdMaxDim = 1600;
    const stdMaxDim = 1200;
    const resizeQuality = isMobileDevice ? 0.92 : 0.95;

    // Keep high-quality HD Image
    const processedHD = await fastResizeImage(base64, hdMaxDim, resizeQuality);
    setHdImage(processedHD);
 
    // Reuse the resized image directly on mobile to avoid sequential massive canvas rendering in Safari
    const processedImage = isMobileDevice ? processedHD : await fastResizeImage(base64, stdMaxDim, resizeQuality);
    setImage(processedImage);
 
    if (existingAvatarSketch) {
      console.log("Preserving original first-analysis sketch in Styling Studio. Skipping sketch regeneration.");
      setAvatarSketch(existingAvatarSketch);
      if (existingBaseSketch) setBaseSketch(existingBaseSketch);
      
      if (auth.currentUser) {
        try {
          // Save HD draft to Firestore with the new image and original sketches preserved
          await saveStudioDraftToFirestore(auth.currentUser.uid, {
            image: processedImage,
            hdImage: processedHD,
            mimeType: type,
            avatarSketch: existingAvatarSketch,
            baseSketch: existingBaseSketch
          });
        } catch (e) {
          console.warn("Failed to persist studio draft with existing sketch", e);
        }
      }
      return;
    }

    // No existing sketch found — clear old sketches and generate fresh ones
    setAvatarSketch(null);
    setBaseSketch(null);
    localStorage.removeItem('frisurenai_pending_avatar_sketch');
    localStorage.removeItem('frisurenai_pending_base_sketch');

    try {
      const base64Data = processedImage.split(',')[1];
      const baldSketch = await generateBaseAvatarSketch(base64Data, type);
      if (baldSketch) {
        setBaseSketch(baldSketch);
        
        // Find a suitable style or use default
        const styleName = results[0]?.name || 'Classic Look';
        const styledSketch = await generateFashionSketch(base64Data, type, styleName, baldSketch);
        
        if (styledSketch) {
          setAvatarSketch(styledSketch);
          if (auth.currentUser) {
            try {
              const userRef = doc(db, 'users', auth.currentUser.uid);
              await setDoc(userRef, { 
                avatarSketch: styledSketch, 
                baseSketch: baldSketch,
                sketchReferenceImage: processedImage,
                sketchReferenceMimeType: type
              }, { merge: true });
              setSketchReferenceImage(processedImage);
              setSketchReferenceMimeType(type);
              
              // Save HD draft to Firestore
              await saveStudioDraftToFirestore(auth.currentUser.uid, {
                image: processedImage,
                hdImage: processedHD,
                mimeType: type,
                avatarSketch: styledSketch,
                baseSketch: baldSketch
              });
            } catch (e) {
              console.warn("Failed to persist sketches on studio upload", e);
            }
          }
        } else {
          setAvatarSketch(baldSketch);
        }
      }
    } catch (err) {
      console.error("Studio image upload sketch gen failed", err);
    }
  };

  const saveStudioDraftToFirestore = async (
    uid: string,
    overrideValues?: {
      image?: string | null;
      hdImage?: string | null;
      mimeType?: string | null;
      avatarSketch?: string | null;
      baseSketch?: string | null;
    }
  ) => {
    try {
      if (!uid) return;
      console.log("Saving HD studio draft to Firestore...");
      const draftRef = doc(db, 'users', uid, 'drafts', 'studio');
      
      const draftData: any = {
        updatedAt: serverTimestamp()
      };
      
      const imgToUse = overrideValues?.image !== undefined ? overrideValues.image : image;
      const hdToUse = overrideValues?.hdImage !== undefined ? overrideValues.hdImage : hdImage;
      const mimeToUse = overrideValues?.mimeType !== undefined ? overrideValues.mimeType : mimeType;
      const avatarSketchToUse = overrideValues?.avatarSketch !== undefined ? overrideValues.avatarSketch : avatarSketch;
      const baseSketchToUse = overrideValues?.baseSketch !== undefined ? overrideValues.baseSketch : baseSketch;
      
      if (hdToUse) draftData.hdImage = hdToUse;
      if (imgToUse) draftData.image = imgToUse;
      if (mimeToUse) draftData.mimeType = mimeToUse;
      if (avatarSketchToUse) draftData.avatarSketch = avatarSketchToUse;
      if (baseSketchToUse) draftData.baseSketch = baseSketchToUse;
      if (sketchReferenceImage) draftData.sketchReferenceImage = sketchReferenceImage;
      if (sketchReferenceMimeType) draftData.sketchReferenceMimeType = sketchReferenceMimeType;
      if (faceAnalysis) draftData.faceAnalysis = faceAnalysis;
      if (hairAnalysis) draftData.hairAnalysis = hairAnalysis;
      
      await setDoc(draftRef, draftData, { merge: true });
      console.log("HD studio draft successfully saved to Firestore.");
    } catch (e) {
      console.warn("Failed to save studio draft to Firestore:", e);
    }
  };

  const loadStudioDraftFromFirestore = async (uid: string) => {
    try {
      if (!uid) return null;
      console.log("Loading HD studio draft from Firestore...");
      const draftRef = doc(db, 'users', uid, 'drafts', 'studio');
      const docSnap = await getDoc(draftRef);
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.hdImage) setHdImage(data.hdImage);
        if (data.image) setImage(data.image);
        if (data.mimeType) setMimeType(data.mimeType);
        // Do NOT load or overwrite first-analysis sketches from the studio draft document!
        // These must always come from the canonical user profile document.
        // if (data.avatarSketch) setAvatarSketch(data.avatarSketch);
        // if (data.baseSketch) setBaseSketch(data.baseSketch);
        if (data.sketchReferenceImage) setSketchReferenceImage(data.sketchReferenceImage);
        if (data.sketchReferenceMimeType) setSketchReferenceMimeType(data.sketchReferenceMimeType);
        if (data.faceAnalysis) setFaceAnalysis(data.faceAnalysis);
        if (data.hairAnalysis) setHairAnalysis(data.hairAnalysis);
        console.log("HD studio draft successfully loaded.");
        return data;
      }
    } catch (e) {
      console.warn("Failed to load studio draft from Firestore:", e);
    }
    return null;
  };

  const reset = () => {
    setImage(null);
    setHdImage(null);
    setResults([]);
    setCustomResults([]);
    setLastCustomResult(null);
    setSelectedResult(null);
    setError(null);
    setGenerationProgress(0);
    setAvatarSketch(null);
    setSelectedLibraryStyle(null);
    setSelectedColor(null);
    setShowGallery(false);
    
    // Clear localStorage
    localStorage.removeItem('frisurenai_pending_image');
    localStorage.removeItem('frisurenai_pending_hd_image');
  };

  const handleCustomTryOn = async () => {
    if (!image || !selectedLibraryStyle || !selectedColor) return;
    if (!canUseStudio) {
      setShowPricingModal(true);
      return;
    }
    
    setIsGeneratingCustom(true);
    setLastCustomResult(null);
    setError(null);
    
    try {
      const sourceImageToUse = hdImage || image;
      const base64Data = sourceImageToUse.split(',')[1];
      const styleWithColor = `${selectedLibraryStyle.name} in der Farbe ${selectedColor.name}`;
      const descriptionWithColor = `${selectedLibraryStyle.description} Die Haarfarbe soll ein realistisches ${selectedColor.name} sein.`;

      const imageUrl = await generateHairstyleImage(base64Data, mimeType, styleWithColor, descriptionWithColor);
      
      if (imageUrl) {
        // Only consume credit if generation was successful
        if (user && studioCreditsRef.current > 0 && userPlan !== 'monthly' && userPlan !== 'yearly' && userPlan !== 'single' && !isPremium) {
          const userRef = doc(db, 'users', user.uid);
          await updateDoc(userRef, { 
            studioCredits: increment(-1)
          }).catch(err => {
            console.error("Failed to deduct credit after custom success", err);
          });
          setStudioCredits(prev => {
            const next = Math.max(0, prev - 1);
            studioCreditsRef.current = next;
            return next;
          });
        }

        // Generate a more emotional and face-shape specific metadata using AI
        const stylingMetadata = await getAIPoweredStylingMetadata(
          results[0]?.faceShape || faceAnalysis?.faceShape || 'oval',
          selectedLibraryStyle.name,
          selectedColor.name,
          selectedLibraryStyle.description
        );

        const newResult: GeneratedResult = {
          id: `custom-${Date.now()}`,
          name: styleWithColor,
          description: stylingMetadata.description,
          rating: stylingMetadata.rating,
          barberInstructions: stylingMetadata.barberInstructions,
          suitabilityReason: stylingMetadata.suitabilityReason,
          recommendedProducts: [
            { name: "Color Protection Shampoo", type: "Pflege", reason: "Um die neue Farbe lange strahlend zu halten." }
          ],
          imageUrl,
          sourceImageUrl: image,
          faceShape: results[0]?.faceShape || faceAnalysis?.faceShape || "unbekannt"
        };
        
        setCustomResults(prev => [newResult, ...prev]);
        setLastCustomResult(newResult);
        
        // Let the auto-save effects handle the Firestore persistence
        // We add it locally to savedResults ONLY if it's not already there for immediate feedback
        if (user && !savedResults.some(sr => sr.id === newResult.id)) {
          setSavedResults(prev => [newResult, ...prev]);
        }
        
        // Only open popup if NOT Pro/Credit, otherwise show inline
        if (!canUseStudio) {
          setSelectedResult(newResult);
        }
        
        confetti({
          particleCount: 100,
          spread: 70,
          origin: { y: 0.6 }
        });
      }
    } catch (err: any) {
      console.error("Custom generation failed", err);
      const errorMsg = err.message || String(err);
      if (errorMsg.includes("API key not valid") || errorMsg.includes("API key is missing") || errorMsg.includes("400") || errorMsg.includes("INVALID_ARGUMENT") || errorMsg.includes("GEMINI_API_KEY is not configured")) {
        setError("KI-Dienst ist derzeit nicht verfügbar oder falsch konfiguriert.");
      } else {
        setError("Fehler bei der individuellen Generierung.");
      }
    } finally {
      setIsGeneratingCustom(false);
    }
  };

  const handleDownload = async (url: string, name: string) => {
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = `${name.replace(/\s+/g, '-').toLowerCase()}-hairstyle.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      console.error("Download failed", err);
    }
  };

  const handleCheckout = async (plan: 'single' | 'monthly' | 'yearly' | 'upsell' | 'studio-single' = 'single', metadata?: any, skipTermsCheck = false) => {
    console.log("Initiating checkout for plan:", plan, "metadata:", metadata, "skipTermsCheck:", skipTermsCheck);
    
    if (skipTermsCheck) {
      setAgreedToTerms(true);
      setAgreedToWiderruf(true);
    } else if (!agreedToTerms || !agreedToWiderruf) {
      setError("Bitte akzeptiere die AGB und die Widerrufsbelehrung, bevor du mit der Zahlung fortfährst.");
      setIsCheckingOut(false);
      return;
    }

    const activeMetadata = metadata || pendingStudioSelection;
    const activeUser = user || auth.currentUser;
    
    // Generate or retrieve persistent guest UID for unauthenticated payments
    let guestUid = localStorage.getItem('frisurenai_guest_uid');
    if (!guestUid) {
      guestUid = 'guest_' + Date.now() + '_' + Math.random().toString(36).substring(2, 9);
      localStorage.setItem('frisurenai_guest_uid', guestUid);
    }
    
    const effectiveUid = activeUser ? activeUser.uid : guestUid;
    const effectiveEmail = activeUser ? activeUser.email || undefined : undefined;

    setIsCheckingOut(true);
    setError(null);
    
    // Track event
    ReactGA.event('begin_checkout', {
      value: plan === 'yearly' ? 39.99 : plan === 'monthly' ? 14.99 : plan === 'studio-single' ? 1.49 : 6.99,
      currency: 'EUR',
      items: [{ item_id: plan, item_name: `Frisuren AI ${plan}` }]
    });

    // Save pending state to localStorage so guest can resume / transfer results after payment
    try {
      if (results && results.length > 0) {
        localStorage.setItem('frisurenai_pending_results', JSON.stringify(results));
      }
      if (customResults && customResults.length > 0) {
        localStorage.setItem('frisurenai_pending_custom_results', JSON.stringify(customResults));
      }
      if (image) localStorage.setItem('frisurenai_pending_image', image);
      if (hdImage) localStorage.setItem('frisurenai_pending_hd_image', hdImage);
      if (mimeType) localStorage.setItem('frisurenai_pending_mime_type', mimeType);
      if (faceAnalysis) localStorage.setItem('frisurenai_pending_face_analysis', JSON.stringify(faceAnalysis));
      if (hairAnalysis) localStorage.setItem('frisurenai_pending_hair_analysis', JSON.stringify(hairAnalysis));
      if (activeMetadata) {
        localStorage.setItem('frisurenai_pending_studio_selection', JSON.stringify(activeMetadata));
      }
      localStorage.setItem('frisurenai_pending_plan', plan);
      localStorage.setItem('frisurenai_pending_uid', effectiveUid);
    } catch (e) {
      console.warn("Could not save to localStorage before checkout:", e);
    }

    try {
      console.log("Fetching checkout session for UID:", effectiveUid);
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000); // 15s timeout

      const apiBase = window.location.origin;
      const checkoutUrl = `${apiBase}/api/create-checkout-session`;
      console.log(`[Stripe] Fetching: ${checkoutUrl}`);
      
      const response = await fetch(checkoutUrl, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({ 
          plan, 
          userId: effectiveUid,
          email: effectiveEmail 
        }),
        signal: controller.signal
      });
      
      clearTimeout(timeoutId);
      console.log(`[Stripe] Response: ${response.status} ${response.statusText}`);
      
      const contentType = response.headers.get("content-type");
      let data;
      
      if (contentType && contentType.includes("application/json")) {
        data = await response.json();
        console.log("[Stripe] JSON Data:", data);
      } else {
        const text = await response.text();
        console.error(`[Stripe] Non-JSON response (Status ${response.status}):`, text.substring(0, 500));
        
        if (response.status === 405) {
          throw new Error("Der Server erlaubt den Zahlungsvorgang aktuell nicht (Fehler 405). Dies kann an einer Fehlkonfiguration der Deployment-Umgebung liegen.");
        }
        
        throw new Error(`Der Server hat eine ungültige Antwort gesendet (${response.status}).`);
      }
      
      if (!response.ok) {
        console.error("[Stripe] API Error response:", data);
        
        let errorMsg = "Zahlungsvorgang konnte nicht gestartet werden.";
        
        if (typeof data.error === 'string') {
          errorMsg = data.error;
        } else if (data.error && typeof data.error.message === 'string') {
          errorMsg = data.error.message;
        } else if (data.message && typeof data.message === 'string') {
          errorMsg = data.message;
        } else if (data.error) {
          // If error is an object but doesn't have a message, stringify it
          try {
            errorMsg = JSON.stringify(data.error);
          } catch (e) {
            errorMsg = "Unbekannter Fehler (" + response.status + ")";
          }
        }
        
        const errorDetail = data.debug ? ` (Method: ${data.debug.method})` : "";
        throw new Error(errorMsg + errorDetail);
      }

      if (data.url) {
        console.log("Redirecting to Stripe:", data.url);
        
        // Save HD studio draft to Firestore in background (non-blocking) before redirecting
        if (activeUser) {
          saveStudioDraftToFirestore(activeUser.uid).catch(draftErr => {
            console.warn("Could not save studio draft to Firestore in background", draftErr);
          });
        }

        // Save current results to localStorage before redirecting (as backup)
        try {
          if (results && results.length > 0) {
            localStorage.setItem('frisurenai_pending_results', JSON.stringify(results));
          }
          if (customResults && customResults.length > 0) {
            localStorage.setItem('frisurenai_pending_custom_results', JSON.stringify(customResults));
          }
          if (selectedResult) {
            localStorage.setItem('frisurenai_pending_selected_result', JSON.stringify(selectedResult));
          }
          if (image) {
            localStorage.setItem('frisurenai_pending_image', image);
          }
          if (hdImage) {
            try {
              if (hdImage.length < 2500000) {
                localStorage.setItem('frisurenai_pending_hd_image', hdImage);
              }
            } catch (hdBackupErr) {
              console.warn("Failed to save HD image backup to localStorage", hdBackupErr);
            }
          }
          if (mimeType) {
            localStorage.setItem('frisurenai_pending_mime_type', mimeType);
          }
          if (avatarSketch) {
            localStorage.setItem('frisurenai_pending_avatar_sketch', avatarSketch);
          }
          if (baseSketch) {
            localStorage.setItem('frisurenai_pending_base_sketch', baseSketch);
          }
          if (sketchReferenceImage) {
            localStorage.setItem('frisurenai_pending_sketch_ref_image', sketchReferenceImage);
          }
          if (sketchReferenceMimeType) {
            localStorage.setItem('frisurenai_pending_sketch_ref_mime', sketchReferenceMimeType);
          }
          if (faceAnalysis) {
            localStorage.setItem('frisurenai_pending_face_analysis', JSON.stringify(faceAnalysis));
          }
          if (activeMetadata) {
            localStorage.setItem('frisurenai_pending_studio_selection', JSON.stringify(activeMetadata));
          }
        } catch (storageError) {
          console.warn("Could not save all data to localStorage.", storageError);
        }

        // Fire non-blocking Firestore sync before redirecting
        if (activeUser && (results.length > 0 || customResults.length > 0)) {
          const unsavedGeneratedResults = [...results, ...customResults].filter(r => !!r.imageUrl && !isResultSaved(r.id, r.imageUrl));
          if (unsavedGeneratedResults.length > 0) {
            console.log(`Starting background Firestore sync of ${unsavedGeneratedResults.length} generated results before redirect...`);
            unsavedGeneratedResults.forEach(r => saveResult(r, true).catch(err => console.warn("Save failed before checkout redirect", err)));
          }
        }

        const stripeUrl = data.url;
        
        // For mobile and desktop, same-tab redirect is often more reliable than popups
        // especially after an await which can trigger popup blockers.
        console.log("Redirecting to Stripe URL:", stripeUrl);
        window.location.href = stripeUrl;
      } else {
        throw new Error("Sitzung konnte nicht erstellt werden (keine URL).");
      }
    } catch (err: any) {
      console.error("Checkout failed details:", err);
      setIsCheckingOut(false); // Ensure loader is cleared immediately on error
      
      const errorMessage = err.message || "Unbekannter Fehler beim Checkout.";
      if (errorMessage.includes("STRIPE_SECRET_KEY")) {
        setError("Zahlungssystem nicht konfiguriert: Bitte hinterlege den Stripe Secret Key.");
      } else {
        setError(errorMessage);
      }
    } finally {
      // In success case, we are redirecting away, so current state will be lost anyway
      // But we clear it just in case redirect is delayed
      setTimeout(() => setIsCheckingOut(false), 3000);
    }
  };

  const generatePDF = (result: GeneratedResult) => {
    const doc = new jsPDF();
    const margin = 20;
    let y = margin;

    // Header
    doc.setFont("helvetica", "bold");
    doc.setFontSize(24);
    doc.setTextColor(26, 26, 26);
    doc.text("Frisuren.ai - Profi Guide", margin, y);
    y += 15;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(12);
    doc.setTextColor(100, 100, 100);
    doc.text(`Style: ${result.name || 'Frisur'}`, margin, y);
    y += 10;

    // Divider
    doc.setDrawColor(212, 175, 55);
    doc.line(margin, y, 190, y);
    y += 15;

    // Suitability
    if (result.suitabilityReason) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.setTextColor(26, 26, 26);
      doc.text("Warum dieser Look?", margin, y);
      y += 7;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(11);
      const reasonLines = doc.splitTextToSize(result.suitabilityReason, 170);
      doc.text(reasonLines, margin, y);
      y += (reasonLines.length * 6) + 10;
    }

    // Barber Instructions
    if (result.barberInstructions) {
      doc.setFillColor(253, 253, 251);
      doc.rect(margin - 5, y - 5, 180, 40, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.setTextColor(212, 175, 55);
      doc.text("Anweisungen für den Friseur", margin, y);
      y += 7;
      doc.setFont("helvetica", "italic");
      doc.setFontSize(11);
      doc.setTextColor(26, 26, 26);
      const instrLines = doc.splitTextToSize(result.barberInstructions, 170);
      doc.text(instrLines, margin, y);
      y += (instrLines.length * 6) + 15;
    }

    // Products
    if (Array.isArray(result.recommendedProducts) && result.recommendedProducts.length > 0) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.setTextColor(26, 26, 26);
      doc.text("Empfohlene Produkte", margin, y);
      y += 7;
      result.recommendedProducts.forEach((p) => {
        if (!p) return;
        const pName = typeof p === 'string' ? p : p.name || 'Produkt';
        const pType = typeof p === 'object' && p.type ? p.type : 'Pflege';
        const pReason = typeof p === 'object' && p.reason ? p.reason : '';

        doc.setFont("helvetica", "bold");
        doc.setFontSize(11);
        doc.text(`• ${pName} (${pType})`, margin + 5, y);
        y += 5;
        if (pReason) {
          doc.setFont("helvetica", "normal");
          doc.setFontSize(10);
          doc.text(pReason, margin + 10, y);
          y += 7;
        }
      });
    }

    // Footer
    doc.setFontSize(8);
    doc.setTextColor(150, 150, 150);
    doc.text("Generiert von Frisuren.ai AI - Dein persönlicher KI-Frisurenberater", margin, 285);

    doc.save(`${(result.name || 'frisur').toLowerCase().replace(/\s+/g, '-')}-guide.pdf`);
  };

  const renderStylingStudioCard = () => {
    if (isPro) return null;
    
    return (
      <motion.div
        key="styling-studio-teaser"
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        onClick={() => {
          const studioEl = document.getElementById('interactive-styling-studio');
          if (studioEl) {
            studioEl.scrollIntoView({ behavior: 'smooth' });
          } else if (!user) {
            setPendingTab('studio');
            setIsRegistering(true);
            setShowLoginModal(true);
          } else {
            setDashboardTab('studio');
          }
        }}
        className="group relative bg-white p-6 rounded-[2.5rem] border-2 border-[#FF9EBE] shadow-xl hover:shadow-2xl transition-all cursor-pointer flex flex-col items-center justify-between overflow-hidden"
      >
        <div className="absolute top-0 right-0 p-3 bg-[#FF9EBE] text-white text-[8px] font-black uppercase tracking-widest rounded-bl-2xl">
           NEU: Studio
        </div>
        
        <div className="text-center space-y-2 mb-6">
           <h4 className="font-serif font-black italic text-[#FF9EBE]">Dein persönliches Styling Studio</h4>
           <p className="text-[10px] font-black uppercase tracking-widest text-brand-primary/40">Alle Looks an dir testen</p>
        </div>

        <div className="aspect-[3/4] w-full rounded-2xl overflow-hidden shadow-inner bg-black/5 relative group-hover:scale-105 transition-transform duration-500">
           {(Object.values(hairstyleSketches)[0] || avatarSketch) ? (
              <motion.img 
                key={Object.keys(hairstyleSketches)[0] || 'sketch'}
                initial={{ opacity: 0 }}
                animate={{ opacity: 0.6 }}
                src={Object.values(hairstyleSketches)[0] || avatarSketch || undefined} 
                className="w-full h-full object-cover grayscale" 
                referrerPolicy="no-referrer" 
              />
           ) : image ? (
              <div className="absolute inset-0 bg-brand-primary/5 flex items-center justify-center">
                <motion.img 
                  src={image} 
                  className="w-full h-full object-cover grayscale opacity-20 blur-[2px]" 
                  referrerPolicy="no-referrer" 
                />
                <div className="absolute inset-0 flex flex-col items-center justify-center p-4">
                  <Loader2 className="animate-spin text-[#FF9EBE] mb-2" size={24} />
                  <span className="text-[10px] font-bold text-brand-primary/40 uppercase tracking-widest">Wird vorbereitet...</span>
                </div>
              </div>
           ) : (
              <div className="absolute inset-0 bg-brand-primary/5 flex flex-col items-center justify-center">
                <Palette size={48} className="text-brand-primary/10 mb-2" />
                <span className="text-[10px] font-bold text-brand-primary/40 uppercase tracking-widest">Wird geladen...</span>
              </div>
           )}
           <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
              <Palette size={48} className="text-brand-primary/20 mb-4" />
              <button className="px-4 py-2 bg-brand-primary text-white text-[10px] font-black uppercase tracking-widest rounded-xl shadow-lg">Jetzt entdecken</button>
           </div>
        </div>

        <div className="mt-6 text-center">
           <p className="text-[11px] font-bold text-brand-primary/60 italic leading-tight">
             "Unsere KI hat deine Gesichtsform analysiert. In deinem persönlichen Styling Studio findest du alle perfekt zu dir passenden Frisuren! ✨"
           </p>
        </div>
      </motion.div>
    );
  };

  return (
    <div className="min-h-screen flex flex-col">
      {needsApiKey && (
        <div className="bg-red-600 text-white p-3 text-center text-sm font-medium flex items-center justify-center gap-3 sticky top-0 z-[60]">
          <Lock size={16} />
          <span>API-Key erforderlich für KI-Funktionen</span>
          <button 
            onClick={handleOpenSelectKey}
            className="bg-white text-red-600 px-4 py-1 rounded-full text-xs font-bold hover:bg-red-50 transition-colors"
          >
            Jetzt auswählen
          </button>
        </div>
      )}
      {/* Header */}
      <header className="py-6 px-4 md:px-8 border-b border-black/5 bg-white/50 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-7xl mx-auto flex justify-between items-center">
          <button 
            onClick={() => {
              if (results.length > 0) {
                setShowExitConfirmation(true);
                return;
              }
              reset();
              setShowGallery(false);
              setDashboardTab('overview');
              setActivePoll(null);
              setVotedId(null);
              setIsPollSyncing(false);
              window.history.replaceState({}, '', '/');
              setCurrentPath('/');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex flex-col items-start gap-1 group text-left"
          >
            <div className="flex items-center gap-3">
              {/* Animated Icon Mark */}
              <div className="relative">
                <div className="absolute -inset-1.5 bg-gradient-to-tr from-[#FF9EBE]/40 to-[#FF9EBE]/0 rounded-[14px] blur-md opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
                <div className="relative w-10 h-10 md:w-11 md:h-11 bg-brand-primary rounded-[14px] flex items-center justify-center text-white shadow-xl overflow-hidden border border-white/5 transition-transform duration-300 active:scale-95">
                  <div className="absolute inset-0 bg-gradient-to-br from-white/10 to-transparent"></div>
                  <Scissors size={18} className="relative z-10 text-[#FF9EBE] transition-transform duration-500 group-hover:rotate-[20deg]" />
                  <Sparkles size={8} className="absolute top-1.5 right-1.5 z-10 text-[#FF9EBE]/60 animate-pulse" />
                  <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-[#FF9EBE]/10 blur-sm rounded-full"></div>
                </div>
              </div>
              
              {/* Typography Branding */}
              <div className="flex flex-col -gap-1">
                <div className="flex items-baseline gap-0.5">
                  <span className="text-xl md:text-2xl font-serif font-black tracking-tight text-brand-primary leading-tight transition-colors group-hover:text-black">
                    Frisuren
                  </span>
                  <span className="text-xl md:text-2xl font-sans font-extralight text-[#FF9EBE] italic leading-tight ml-0.5">
                    .ai
                  </span>
                </div>
                <div className="flex items-center gap-1.5 opacity-30 group-hover:opacity-60 transition-opacity duration-300">
                  <div className="h-px w-3 bg-brand-primary"></div>
                  <span className="text-[8px] md:text-[9px] font-black tracking-[0.3em] text-brand-primary uppercase">
                    Styling Studio
                  </span>
                </div>
              </div>
            </div>
            
            {/* Mobile Badge - Refined */}
            <div className="md:hidden flex flex-wrap items-center gap-1.5 mt-1">
              <div className="flex items-center gap-1.5 px-2 py-0.5 bg-brand-primary/5 rounded-full border border-brand-primary/5">
                <span className="text-[7px] font-black text-brand-primary/40 uppercase tracking-[0.15em] flex items-center gap-1">
                  Entwickelt in Deutschland
                  <div className="flex flex-col w-2.5 h-1.5 overflow-hidden rounded-[0.5px] shadow-sm shrink-0 opacity-60">
                    <div className="h-1/3 bg-black"></div>
                    <div className="h-1/3 bg-[#FF0000]"></div>
                    <div className="h-1/3 bg-[#FFCC00]"></div>
                  </div>
                  ❤️
                </span>
              </div>
              <div className="flex items-center gap-1 px-2 py-0.5 bg-emerald-500/5 rounded-full border border-emerald-500/10">
                <span className="text-[7px] font-black text-emerald-600/60 uppercase tracking-[0.15em]">
                  🔒 Maximale Datensicherheit
                </span>
              </div>
            </div>
          </button>
          
          <div className="flex items-center gap-3 md:gap-4">
            {image && (
              <button 
                onClick={() => {
                  if (results.length > 0) {
                    setShowExitConfirmation(true);
                    return;
                  }
                  reset();
                }}
                className="text-xs md:text-sm font-medium flex items-center gap-1.5 md:gap-2 hover:text-[#FF9EBE] transition-colors"
              >
                <RefreshCcw size={14} className="md:hidden" />
                <RefreshCcw size={16} className="hidden md:block" />
                <span className="hidden sm:inline">Neustart</span>
              </button>
            )}

            <div className="hidden md:flex items-center gap-3 px-4 py-1.5 bg-[#FF9EBE]/5 rounded-full border border-[#FF9EBE]/10">
              <span className="text-[10px] font-bold text-brand-primary/60 uppercase tracking-widest flex items-center gap-2">
                <span className="flex items-center gap-1.5">
                  Entwickelt in Deutschland
                  <div className="flex flex-col w-3.5 h-2.5 overflow-hidden rounded-[1px] shadow-sm shrink-0">
                    <div className="h-1/3 bg-black"></div>
                    <div className="h-1/3 bg-[#FF0000]"></div>
                    <div className="h-1/3 bg-[#FFCC00]"></div>
                  </div>
                  ❤️
                </span>
                <span className="opacity-30 hidden sm:inline">•</span>
                <span className="hidden sm:inline">Maximale Datensicherheit</span>
              </span>
            </div>

            <div className="h-6 w-px bg-black/5 hidden md:block" />

            {user ? (
              <div className="flex items-center gap-4">
                <button 
                  onClick={() => {
                    setDashboardTab('gallery');
                    setShowGallery(false); // Legacy sync
                  }}
                  className={`flex items-center gap-2 text-sm font-medium px-4 py-2 rounded-full transition-all ${dashboardTab === 'gallery' ? 'bg-brand-primary text-white' : 'hover:bg-black/5'}`}
                >
                  <History size={16} />
                  <span className="hidden sm:inline">Meine Looks</span>
                </button>
                <div className="h-8 w-px bg-black/10 hidden sm:block" />
                <button 
                  onClick={() => {
                    setDashboardTab('account');
                  }}
                  className="flex items-center gap-3 p-1 pr-3 hover:bg-black/5 rounded-full transition-all group"
                >
                  {user.photoURL ? (
                    <img src={user.photoURL || undefined} alt={user.displayName || ''} className="w-8 h-8 rounded-full object-cover shadow-sm" referrerPolicy="no-referrer" />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-[#FF9EBE]/10 text-[#FF9EBE] flex items-center justify-center">
                      <User size={16} />
                    </div>
                  )}
                  <div className="text-left hidden sm:block">
                    <p className="text-xs font-bold text-brand-primary group-hover:text-[#FF9EBE] transition-colors flex items-center gap-1">
                      {user.displayName?.split(' ')[0] || 'Profil'}
                      {isPremium && <Sparkles size={10} className="text-[#FF9EBE]" />}
                    </p>
                    <p className="text-[10px] text-brand-primary/40 uppercase tracking-tighter">
                      {isPremium ? (userPlan === 'single' ? 'Premium' : 'Pro Mitglied') : 'Mein Bereich'}
                    </p>
                  </div>
                </button>
              </div>
            ) : (
              <button 
                onClick={() => setShowLoginModal(true)}
                className="flex items-center gap-2 text-sm font-medium px-4 py-2 bg-black/5 hover:bg-black/10 rounded-full transition-all"
              >
                <User size={16} />
                Anmelden
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-grow max-w-7xl mx-auto w-full px-4 md:px-8 py-12">
        <AnimatePresence mode="wait">
          {activePoll || isPollSyncing ? (
            isPollSyncing ? (
              <div className="flex flex-col items-center justify-center py-32 space-y-4">
                <motion.div
                  animate={{ rotate: 360 }}
                  transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                  className="w-12 h-12 border-4 border-[#FF9EBE] border-t-transparent rounded-full"
                />
                <p className="text-brand-primary/40 font-bold uppercase tracking-widest text-xs">Umfrage wird geladen...</p>
              </div>
            ) : activePoll ? (
              <motion.div
                key="poll"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="max-w-4xl mx-auto space-y-12 py-8"
              >
              <div className="text-center space-y-6">
                <div className="inline-flex items-center gap-2 px-4 py-2 bg-[#FF9EBE]/10 text-[#FF9EBE] rounded-full text-xs font-bold uppercase tracking-widest">
                  <Heart size={14} className="fill-[#FF9EBE]" />
                  Hilf einem Freund!
                </div>
                <h1 className="text-3xl md:text-5xl font-serif font-bold italic leading-tight">
                  {activePoll.question || `Welche Frisur steht ${activePoll.creatorName} am besten? 💇‍♀️`}
                </h1>
                <p className="text-brand-primary/60 max-w-xl mx-auto text-lg leading-relaxed">
                  {votedId 
                    ? "Danke für dein Voting! ✨ Deine Meinung hilft sehr bei der Entscheidung." 
                    : "Wähle deinen Favoriten aus den KI-Vorschlägen unten. Klicke einfach auf das Bild zum Abstimmen!"}
                </p>
              </div>

              {activePoll.originalImage && (
                <div className="flex flex-col items-center gap-4 py-8">
                  <div className="w-32 h-32 md:w-40 md:h-40 rounded-full overflow-hidden border-4 border-white shadow-2xl">
                    <img src={activePoll.originalImage || undefined} alt="Original" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                  </div>
                  <span className="text-xs font-bold text-brand-primary/40 uppercase tracking-[0.2em]">Ausgangsfoto</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
                {activePoll.options.map((option: any) => {
                  const isWinner = votedId === option.resultId;
                  const isCreator = user && user.uid === activePoll.creatorId;
                  const showResults = votedId || isCreator;
                  const totalVotes = activePoll.options.reduce((acc: number, curr: any) => acc + (curr.votes || 0), 0);
                  const percentage = totalVotes > 0 ? Math.round(((option.votes || 0) / totalVotes) * 100) : 0;

                  return (
                    <motion.div
                      key={option.resultId}
                      whileHover={!showResults ? { y: -10 } : {}}
                      onClick={() => !showResults && handleVote(option.resultId)}
                      className={`relative group rounded-[2.5rem] overflow-hidden border-2 transition-all duration-500 ${isWinner ? 'border-[#FF9EBE] shadow-2xl scale-105 z-10' : showResults ? 'border-transparent opacity-60' : 'border-black/5 hover:border-[#FF9EBE]/50 cursor-pointer shadow-lg shadow-black/[0.02]'}`}
                    >
                      <div className="aspect-[3/4] relative">
                        <img 
                          src={option.imageUrl || undefined} 
                          alt={option.name} 
                          className="w-full h-full object-cover" 
                          referrerPolicy="no-referrer" 
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                        
                        {showResults && (
                          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 bg-white/20 backdrop-blur-[2px]">
                            <div className="text-4xl md:text-5xl font-black text-white drop-shadow-lg mb-2">
                              {percentage}%
                            </div>
                            <div className="text-sm font-bold text-white uppercase tracking-widest drop-shadow-md">
                              {option.votes || 0} Stimmen
                            </div>
                            {isWinner && (
                              <motion.div 
                                initial={{ scale: 0 }}
                                animate={{ scale: 1 }}
                                className="absolute -top-4 -right-4 w-12 h-12 bg-[#FF9EBE] rounded-full flex items-center justify-center text-white shadow-xl"
                              >
                                <Check size={24} />
                              </motion.div>
                            )}
                          </div>
                        )}
                        
                        <div className="absolute bottom-6 left-6 right-6">
                           <h3 className="text-xl font-bold text-white">{option.name}</h3>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>

              <div className="mt-24 p-12 bg-[#FF9EBE] rounded-[3rem] text-white text-center space-y-8 relative overflow-hidden shadow-2xl shadow-[#FF9EBE]/30">
                <div className="absolute top-0 right-0 w-64 h-64 bg-white/20 blur-[100px] -mr-32 -mt-32" />
                <div className="absolute bottom-0 left-0 w-64 h-64 bg-white/20 blur-[100px] -ml-32 -mb-32" />
                
                <div className="relative space-y-4">
                  <h2 className="text-3xl md:text-5xl font-serif font-bold italic text-white leading-tight">Jetzt bist du dran! ✨</h2>
                  <p className="text-white/80 max-w-xl mx-auto text-lg">
                    Willst du auch wissen, welche Frisur deine Gesichtsform perfekt betont? Unsere KI analysiert dein Foto in Sekunden.
                  </p>
                </div>
                
                <div className="relative pt-4">
                  <button 
                    onClick={() => {
                      setActivePoll(null);
                      setVotedId(null);
                      setIsPollSyncing(false);
                      const url = new URL(window.location.href);
                      url.searchParams.delete('poll');
                      window.history.replaceState({}, '', url.toString());
                      setImage(null); // Reset home
                      setResults([]);
                    }}
                    className="px-12 py-5 bg-white text-[#FF9EBE] font-black rounded-2xl hover:scale-105 transition-all shadow-xl uppercase tracking-widest text-sm flex items-center justify-center mx-auto gap-3"
                  >
                    Kostenlose Analyse starten
                    <ChevronRight size={18} />
                  </button>
                  <p className="mt-6 text-[10px] text-white/60 font-bold uppercase tracking-[0.2em] flex items-center justify-center gap-2">
                    100% Kostenlos • DSGVO-konform • 
                    <span className="flex items-center gap-1.5">
                      Entwickelt in Deutschland
                      <div className="flex flex-col w-3.5 h-2.5 overflow-hidden rounded-[1px] shadow-sm shrink-0 border border-white/20">
                        <div className="h-1/3 bg-black"></div>
                        <div className="h-1/3 bg-[#FF0000]"></div>
                        <div className="h-1/3 bg-[#FFCC00]"></div>
                      </div>
                      ❤️
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex justify-center pt-8">
                <button 
                  onClick={() => {
                    setActivePoll(null);
                    setVotedId(null);
                    setIsPollSyncing(false);
                    const url = new URL(window.location.href);
                    url.searchParams.delete('poll');
                    window.history.replaceState({}, '', url.toString());
                  }}
                  className="text-brand-primary/40 text-xs font-bold uppercase tracking-widest hover:text-[#FF9EBE] transition-colors"
                >
                  Zurück zur Startseite
                </button>
              </div>
            </motion.div>
          ) : (
             <div className="max-w-xl mx-auto text-center py-20 space-y-6">
                <div className="w-20 h-20 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto">
                   <AlertCircle size={40} />
                </div>
                <h2 className="text-2xl font-serif font-bold text-brand-primary">Umfrage nicht gefunden</h2>
                <p className="text-brand-primary/60">Dieser Link scheint ungültig zu sein oder die Umfrage wurde gelöscht.</p>
                <button 
                  onClick={() => {
                     setIsPollSyncing(false);
                     const url = new URL(window.location.href);
                     url.searchParams.delete('poll');
                     window.history.replaceState({}, '', url.toString());
                  }}
                  className="px-8 py-3 bg-brand-primary text-white rounded-xl text-xs font-black uppercase tracking-widest shadow-lg"
                >
                   Zur Startseite
                </button>
             </div>
          )) : user ? (
            <motion.div
              key="dashboard"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="w-full"
            >
              <UserDashboard
                user={user}
                activeTab={dashboardTab}
                setActiveTab={setDashboardTab}
                onLogout={handleLogout}
                onManageSubscription={handleManageSubscription}
                avatarSketch={avatarSketch}
                studioCredits={studioCredits}
                isCheckingOut={isCheckingOut}
                isPremium={isPremium}
                isPro={isPro}
              >
                {dashboardTab === 'overview' && (
                  <div className="space-y-8">
                    <div className="space-y-2">
                      <h2 className="text-3xl font-serif font-bold">Hallo, {user?.displayName?.split(' ')[0] || 'Schönheit'}! ✨</h2>
                      <p className="text-brand-primary/60">Willkommen in deinem persönlichen Frisuren.ai Bereich.</p>
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {/* Quick Actions */}
                      <button 
                        onClick={() => setDashboardTab('studio')}
                        className="p-8 bg-white rounded-[2.5rem] border border-black/5 shadow-xl shadow-black/[0.02] text-left space-y-4 hover:border-[#FF9EBE]/50 transition-all group"
                      >
                        <div className="w-12 h-12 rounded-2xl bg-[#FF9EBE]/10 flex items-center justify-center text-[#FF9EBE] group-hover:scale-110 transition-transform">
                          <Palette size={24} />
                        </div>
                        <div className="space-y-1">
                          <h4 className="font-bold text-lg text-brand-primary">Styling Studio</h4>
                          <p className="text-xs text-brand-primary/40 leading-relaxed text-balance">Experimentiere mit Schnitten & Farben in HD.</p>
                        </div>
                      </button>

                      <button 
                        onClick={() => setDashboardTab('hairAnalysis')}
                        className="p-8 bg-white rounded-[2.5rem] border border-black/5 shadow-xl shadow-black/[0.02] text-left space-y-4 hover:border-[#FF9EBE]/50 transition-all group"
                      >
                        <div className="w-12 h-12 rounded-2xl bg-[#FF9EBE]/10 flex items-center justify-center text-[#FF9EBE] group-hover:scale-110 transition-transform">
                          <Sparkles size={24} />
                        </div>
                        <div className="space-y-1">
                          <h4 className="font-bold text-lg text-brand-primary">Haaranalyse</h4>
                          <p className="text-xs text-brand-primary/40 leading-relaxed text-balance">Analyse, Pflegetipps & 3 Farbempfehlungen.</p>
                        </div>
                      </button>

                      <button 
                        onClick={() => setDashboardTab('gallery')}
                        className="p-8 bg-white rounded-[2.5rem] border border-black/5 shadow-xl shadow-black/[0.02] text-left space-y-4 hover:border-[#FF9EBE]/50 transition-all group"
                      >
                        <div className="w-12 h-12 rounded-2xl bg-[#FF9EBE]/10 flex items-center justify-center text-[#FF9EBE] group-hover:scale-110 transition-transform">
                          <History size={24} />
                        </div>
                        <div className="space-y-1">
                          <h4 className="font-bold text-lg text-brand-primary">Meine Looks</h4>
                          <p className="text-xs text-brand-primary/40 leading-relaxed text-balance">Betrachte deine gespeicherten Ergebnisse.</p>
                        </div>
                      </button>

                      <button 
                        onClick={() => setDashboardTab('polls')}
                        className="p-8 bg-white rounded-[2.5rem] border border-black/5 shadow-xl shadow-black/[0.02] text-left space-y-4 hover:border-[#FF9EBE]/50 transition-all group"
                      >
                        <div className="w-12 h-12 rounded-2xl bg-[#FF9EBE]/10 flex items-center justify-center text-[#FF9EBE] group-hover:scale-110 transition-transform">
                          <Users size={24} />
                        </div>
                        <div className="space-y-1">
                          <h4 className="font-bold text-lg text-brand-primary">Umfragen</h4>
                          <p className="text-xs text-brand-primary/40 leading-relaxed text-balance">Teile deine Looks und lass Freunde abstimmen.</p>
                        </div>
                      </button>

                      <button 
                        onClick={() => setDashboardTab('account')}
                        className="p-8 bg-white rounded-[2.5rem] border border-black/5 shadow-xl shadow-black/[0.02] text-left space-y-4 hover:border-[#FF9EBE]/50 transition-all group"
                      >
                        <div className="w-12 h-12 rounded-2xl bg-[#FF9EBE]/10 flex items-center justify-center text-[#FF9EBE] group-hover:scale-110 transition-transform">
                          <User size={24} />
                        </div>
                        <div className="space-y-1">
                          <h4 className="font-bold text-lg text-brand-primary">Mein Account</h4>
                          <p className="text-xs text-brand-primary/40 leading-relaxed text-balance">Verwalte dein Profil und deine Mitgliedschaft.</p>
                        </div>
                      </button>
                    </div>

                    {/* Promo Section */}
                    <div className="bg-brand-primary rounded-[3rem] p-12 text-center space-y-6 text-white relative overflow-hidden">
                      <div className="absolute top-0 right-0 w-64 h-64 bg-[#FF9EBE]/20 blur-[100px] -mr-32 -mt-32" />
                      <TrendingUp className="mx-auto text-[#FF9EBE]" size={40} />
                      <div className="space-y-2">
                        <h3 className="text-2xl font-serif font-bold text-white">Dein nächster Style wartet</h3>
                        <p className="text-white/60 max-w-sm mx-auto text-sm">Unsere KI erkennt jetzt auch die aktuelle Haar-Struktur. Lade ein neues Foto im Studio hoch!</p>
                      </div>
                      <button 
                        onClick={() => setDashboardTab('studio')}
                        className="px-10 py-3 bg-[#FF9EBE] text-white rounded-xl text-xs font-black uppercase tracking-widest hover:scale-105 transition-transform"
                      >
                        Studio öffnen
                      </button>
                    </div>
                  </div>
                )}

                {dashboardTab === 'account' && (
                  <motion.div 
                    key="account-tab"
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 10 }}
                    className="p-8 lg:p-12 space-y-10 bg-white rounded-[3rem] border border-black/5"
                  >
                    <div className="space-y-4">
                      <h2 className="text-3xl font-serif font-bold italic text-brand-primary">Mein Account</h2>
                      <div className="flex items-center gap-2">
                         <span className="px-3 py-1 bg-black/5 rounded-full text-[10px] font-black uppercase tracking-widest text-brand-primary/40">
                           Mitglied seit {userData?.createdAt?.toDate ? userData.createdAt.toDate().toLocaleDateString('de-DE', { month: 'long', year: 'numeric' }) : 'unbekannt'}
                         </span>
                      </div>
                    </div>

                    {/* Stats Row */}
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                      <div className="p-6 bg-black/[0.02] border border-black/5 rounded-3xl space-y-1">
                        <p className="text-[10px] font-black uppercase tracking-widest text-brand-primary/30">Gespeicherte Looks</p>
                        <p className="text-2xl font-serif font-bold">{savedResults.length}</p>
                      </div>
                      <div className="p-6 bg-black/[0.02] border border-black/5 rounded-3xl space-y-1">
                        <p className="text-[10px] font-black uppercase tracking-widest text-brand-primary/30">Umfragen</p>
                        <p className="text-2xl font-serif font-bold">{userPolls.length}</p>
                      </div>
                      <div className="hidden md:block p-6 bg-black/[0.02] border border-black/5 rounded-3xl space-y-1">
                        <p className="text-[10px] font-black uppercase tracking-widest text-brand-primary/30">Status</p>
                        <p className={`text-sm font-black uppercase tracking-widest ${isPremium ? 'text-emerald-500' : 'text-brand-primary/40'}`}>
                          {isPremium ? 'Premium' : 'Basis'}
                        </p>
                      </div>
                    </div>

                    {/* Premium Status Card */}
                    <div className={`p-8 rounded-[2.5rem] relative overflow-hidden flex flex-col justify-between min-h-[220px] ${
                      isPremium ? 'bg-gradient-to-br from-brand-primary to-[#2A2A2A] text-white shadow-2xl shadow-brand-primary/20' : 'bg-gradient-to-br from-[#FF9EBE]/5 to-[#FF9EBE]/20 text-brand-primary'
                    }`}>
                      <div className="absolute top-0 right-0 w-64 h-64 bg-white/5 rounded-full -mr-32 -mt-32 blur-3xl pointer-events-none" />
                      
                      <div className="relative z-10">
                        <div className="flex items-center justify-between mb-8">
                           <div className="flex items-center gap-3">
                              <div className={`p-2 rounded-xl ${isPremium ? 'bg-[#FF9EBE]' : 'bg-brand-primary'}`}>
                                <ShieldCheck size={24} className="text-white" />
                              </div>
                              <div>
                                <p className="text-[10px] uppercase tracking-[0.2em] font-black opacity-60">Aktueller Tarif</p>
                                <h4 className="text-xl font-bold font-serif">
                                  {isPremium ? (
                                    (userPlan === 'monthly' || userPlan === 'yearly') ? 'Pro Mitglied' : 'Premium'
                                  ) : 'Kostenloser Account'}
                                </h4>
                              </div>
                           </div>
                           {isPremium && (
                            <span className="bg-green-500/20 text-green-400 text-[10px] font-black px-4 py-1.5 rounded-full uppercase border border-green-500/30">
                              Aktiv
                            </span>
                           )}
                        </div>

                        {isPremium ? (
                          <div className="space-y-4">
                            <p className="text-xs font-bold opacity-60 flex items-center gap-2">
                              <Clock size={14} />
                              {(() => {
                                const expiryDate = premiumExpiresAt
                                  ? (typeof premiumExpiresAt.toDate === 'function' ? premiumExpiresAt.toDate() : new Date(premiumExpiresAt))
                                  : null;
                                if (!expiryDate || isNaN(expiryDate.getTime())) {
                                  return userPlan === 'yearly'
                                    ? 'Jahresabo aktiv'
                                    : userPlan === 'single'
                                      ? '24h Tagespass aktiv'
                                      : 'Monatsabo aktiv (1 Monat Zugang)';
                                }
                                const now = new Date();
                                const diffDays = Math.max(1, Math.ceil((expiryDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
                                if (userPlan === 'single') {
                                  return `Tagespass gültig bis ${expiryDate.toLocaleDateString('de-DE')}`;
                                }
                                return subscriptionStatus?.cancel_at_period_end 
                                  ? `Gekündigt zum ${expiryDate.toLocaleDateString('de-DE')}`
                                  : `Nächste Abrechnung am ${expiryDate.toLocaleDateString('de-DE')} (in ${diffDays} Tagen)`;
                              })()}
                            </p>
                            
                            {subscriptionStatus?.cancel_at_period_end && (
                              <div className="p-3 bg-white/10 rounded-xl border border-white/10">
                                <p className="text-[10px] text-white/80 font-medium">
                                  Dein Abo wurde bereits gekündigt und läuft zum Ende des Abrechnungszeitraums aus. Du kannst Pro bis dahin uneingeschränkt weiternutzen.
                                </p>
                              </div>
                            )}

                            {!userPlan?.includes('single') && (
                              <button 
                                onClick={handleManageSubscription}
                                disabled={isCheckingOut}
                                className="w-full py-4 bg-white/10 hover:bg-white/20 border border-white/20 rounded-2xl text-xs font-bold transition-all flex items-center justify-center gap-2 group/btn"
                              >
                                {isCheckingOut ? (
                                  <Loader2 className="animate-spin" size={16} />
                                ) : (
                                  <ExternalLink size={16} className="group-hover/btn:translate-x-0.5 group-hover/btn:-translate-y-0.5 transition-transform" />
                                )}
                                Abo verwalten & kündigen
                              </button>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-4">
                            <ul className="space-y-2">
                              <li className="flex items-center gap-2 text-xs font-semibold"><CheckCircle2 size={14} className="text-[#FF9EBE]" /> Unbegrenzt Frisuren-Analysen</li>
                              <li className="flex items-center gap-2 text-xs font-semibold"><CheckCircle2 size={14} className="text-[#FF9EBE]" /> Premium-Styling Studio</li>
                              <li className="flex items-center gap-2 text-xs font-semibold"><CheckCircle2 size={14} className="text-[#FF9EBE]" /> Alle Looks in der Galerie speichern</li>
                            </ul>
                            <button 
                              onClick={() => handleShowPricing('general')}
                              className="w-full py-4 bg-[#FF9EBE] text-white rounded-2xl text-sm font-black uppercase tracking-widest hover:scale-[1.02] transition-all shadow-xl shadow-[#FF9EBE]/20"
                            >
                              Jetzt zum Pro Upgrade
                            </button>
                          </div>
                        )}

                        {isPremium && (
                          <button 
                            onClick={() => {
                              setDashboardTab('studio');
                            }}
                            className="w-full mt-6 py-4 bg-[#FF9EBE] text-white rounded-2xl text-sm font-black uppercase tracking-widest hover:scale-[1.02] transition-all shadow-xl shadow-[#FF9EBE]/20 flex items-center justify-center gap-2"
                          >
                            <Palette size={18} />
                            Zum Styling Studio
                          </button>
                        )}

                        {(user?.email === 'google@diedigitaleelite.de' || user?.email === 'team@diedigitaleelite.de') && (
                          <div className="pt-8 mt-8 border-t border-black/10">
                            <button 
                              onClick={() => {
                                setShowAdminDashboard(true);
                              }}
                              className="w-full py-4 bg-brand-primary text-white rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-brand-primary/90 transition-all flex items-center justify-center gap-3 shadow-lg"
                            >
                              <ShieldCheck size={18} />
                              Admin Dashboard öffnen
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {authMessage && (
                      <motion.div 
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className={`p-5 rounded-3xl flex items-start gap-4 text-sm ${
                          authMessage.type === 'success' ? 'bg-green-50 text-green-700 border border-green-100' :
                          authMessage.type === 'error' ? 'bg-red-50 text-red-700 border border-red-100' :
                          'bg-blue-50 text-blue-700 border border-blue-100'
                        }`}
                      >
                        <Bell size={20} className="shrink-0 mt-0.5" />
                        <p className="font-medium">{authMessage.text}</p>
                      </motion.div>
                    )}

                    <div className="space-y-8">
                      {!user.emailVerified && (
                         <div className="p-6 bg-[#FF9EBE]/5 border border-[#FF9EBE]/20 rounded-3xl space-y-4">
                            <div className="flex items-center gap-3 text-[#FF9EBE] font-bold">
                              <AlertCircle size={24} />
                              E-Mail bestätigen
                            </div>
                            <p className="text-brand-primary/60 text-sm leading-relaxed">
                              Bestätige deine E-Mail-Adresse, um dein Profil zu sichern und Looks dauerhaft zu speichern.
                            </p>
                            <button 
                              onClick={handleSendVerification}
                              disabled={authLoading}
                              className="w-full py-3 bg-[#FF9EBE] text-white rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-[#FF9EBE]/90 transition-all disabled:opacity-50"
                            >
                              Bestätigungs-E-Mail senden
                            </button>
                         </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        <form onSubmit={handleUpdateProfile} className="space-y-6 p-8 bg-black/[0.02] border border-black/5 rounded-[2rem]">
                          <div className="space-y-4">
                            <div className="flex items-center gap-2 mb-2">
                              <User size={16} className="text-brand-primary/40" />
                              <h4 className="text-[10px] font-black uppercase tracking-widest text-brand-primary/40">Profil bearbeiten</h4>
                            </div>
                            <div className="space-y-1">
                              <label className="text-[10px] font-bold uppercase tracking-widest text-brand-primary/30 ml-1">Anzeigename</label>
                              <input 
                                type="text" 
                                required
                                value={loginName}
                                onChange={(e) => setLoginName(e.target.value)}
                                placeholder={user.displayName || "Dein Name"}
                                className="w-full px-6 py-4 bg-white border border-black/5 rounded-2xl focus:ring-2 focus:ring-[#FF9EBE]/20 transition-all outline-none text-sm font-bold shadow-sm"
                              />
                            </div>
                          </div>
                          <button 
                            type="submit"
                            disabled={authLoading}
                            className="w-full py-4 bg-brand-primary text-white rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-brand-primary/90 transition-all disabled:opacity-50 shadow-lg shadow-brand-primary/10 flex items-center justify-center gap-2"
                          >
                            {authLoading ? <Loader2 className="animate-spin" size={18} /> : (
                              <>
                                <Save size={16} />
                                Änderungen speichern
                              </>
                            )}
                          </button>
                        </form>

                        <div className="flex flex-col gap-8">
                           {/* Logout Section */}
                           <div className="p-8 bg-black/[0.02] border border-black/5 rounded-[2rem] space-y-4">
                             <div className="flex items-center gap-2">
                               <LogOut size={16} className="text-brand-primary/40" />
                               <h4 className="text-[10px] font-black uppercase tracking-widest text-brand-primary/40">Sitzung</h4>
                             </div>
                             <button 
                                onClick={handleLogout}
                                className="w-full py-4 bg-white border border-black/5 text-brand-primary rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-black/5 transition-all flex items-center justify-center gap-3 shadow-sm group"
                              >
                                <LogOut size={18} className="group-hover:translate-x-1 transition-transform" />
                                Sicher abmelden
                              </button>
                           </div>

                           {/* Danger Zone */}
                           <div className="p-8 bg-red-50/30 border border-red-100 rounded-[2rem] space-y-4">
                             <div className="flex items-center gap-2 text-red-500/60">
                               <AlertTriangle size={16} />
                               <h4 className="text-[10px] font-black uppercase tracking-widest">Gefahrenzone 😉</h4>
                             </div>
                             <p className="text-[11px] text-red-800/40 leading-relaxed">
                               Das Löschen deines Kontos entfernt alle deine Daten dauerhaft. Dieser Vorgang kann nicht rückgängig gemacht werden.
                             </p>
                             <button 
                                onClick={() => setShowDeleteConfirm(true)}
                                disabled={isDeletingAccount}
                                className="w-full py-4 text-red-500 border border-red-200 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-red-500 hover:text-white transition-all flex items-center justify-center gap-3"
                              >
                                {isDeletingAccount ? <Loader2 className="animate-spin" size={18} /> : <Trash2 size={18} />}
                                Konto unwiderruflich löschen
                              </button>
                           </div>
                        </div>
                      </div>

                      {user.providerData.some(p => p.providerId === 'password') && (
                        <div className="p-8 bg-black/[0.02] border border-black/5 rounded-[2rem] mt-8 flex flex-col md:flex-row items-center justify-between gap-6">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <Lock size={16} className="text-brand-primary/40" />
                              <h4 className="text-[10px] font-black uppercase tracking-widest text-brand-primary/40">Sicherheit</h4>
                            </div>
                            <h3 className="font-bold">Passwort ändern?</h3>
                            <p className="text-xs text-brand-primary/40">Wir senden dir einen Link zum Zurücksetzen an deine E-Mail-Adresse.</p>
                          </div>
                          <button 
                            onClick={async () => {
                              if (user.email) {
                                await sendPasswordResetEmail(auth, user.email);
                                setAuthMessage({ type: 'success', text: "E-Mail zum Zurücksetzen wurde gesendet!" });
                                setTimeout(() => setAuthMessage(null), 3000);
                              }
                            }}
                            className="px-8 py-3 bg-white border border-black/5 rounded-xl text-xs font-bold uppercase tracking-widest hover:bg-black/5 transition-all shadow-sm"
                          >
                            Link anfordern
                          </button>
                        </div>
                      )}
                    </div>
                    {/* Promo Section */}
                    <div className="bg-brand-primary rounded-[3rem] p-12 text-center space-y-6 text-white relative overflow-hidden">
                      <div className="absolute top-0 right-0 w-64 h-64 bg-[#FF9EBE]/20 blur-[100px] -mr-32 -mt-32" />
                      <TrendingUp className="mx-auto text-[#FF9EBE]" size={40} />
                      <div className="space-y-2">
                        <h3 className="text-2xl font-serif font-bold text-white">Dein nächster Style wartet</h3>
                        <p className="text-white/60 max-w-sm mx-auto text-sm">Unsere KI erkennt jetzt auch die aktuelle Haar-Struktur. Lade ein neues Foto im Studio hoch!</p>
                      </div>
                      <button 
                        onClick={() => setDashboardTab('studio')}
                        className="px-10 py-3 bg-[#FF9EBE] text-white rounded-xl text-xs font-black uppercase tracking-widest hover:scale-105 transition-transform"
                      >
                        Studio öffnen
                      </button>
                    </div>
                  </motion.div>
                )}

                {dashboardTab === 'hairAnalysis' && (
                  <motion.div 
                    key="hair-analysis-tab"
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 10 }}
                    className="p-8 lg:p-12 space-y-8 bg-white rounded-[3rem] border border-black/5"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <span className="p-2 rounded-xl bg-[#FF9EBE]/10 text-[#FF9EBE]">
                          <Sparkles size={20} />
                        </span>
                        <h2 className="text-3xl font-serif font-bold italic text-brand-primary">Deine KI-Haaranalyse</h2>
                      </div>
                      <p className="text-xs lg:text-sm text-brand-primary/60">
                        Hier findest du deine persönliche Haarstruktur-Analyse, Pflegetipps und abgestimmte Farbempfehlungen auf Basis deines Fotos.
                      </p>
                    </div>

                    {hairAnalysis ? (
                      <div className="space-y-6">
                        {/* Main Hair Structure Overview Card */}
                        <div className="p-8 bg-gradient-to-br from-brand-primary to-[#2A2A2A] text-white rounded-[2.5rem] space-y-4 relative overflow-hidden shadow-xl shadow-brand-primary/10">
                          <div className="absolute top-0 right-0 w-64 h-64 bg-[#FF9EBE]/10 rounded-full blur-3xl pointer-events-none -mr-32 -mt-32" />
                          <div className="flex items-center gap-3">
                            <div className="p-2.5 rounded-2xl bg-[#FF9EBE] text-white">
                              <Scissors size={20} />
                            </div>
                            <div>
                              <p className="text-[10px] font-black uppercase tracking-widest text-[#FF9EBE]">KI-Diagnose & Struktur</p>
                              <h3 className="text-xl font-serif font-bold">Deine Haarstruktur</h3>
                            </div>
                          </div>
                          <p className="text-sm text-white/90 leading-relaxed font-medium bg-white/10 p-5 rounded-2xl border border-white/10">
                            {hairAnalysis.structureAndHealthSummary}
                          </p>
                        </div>

                        {/* Pflegetipps */}
                        <div className="p-8 bg-black/[0.02] border border-black/5 rounded-[2.5rem] space-y-4">
                          <div className="flex items-center gap-3">
                            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600">
                              <Lightbulb size={20} />
                            </div>
                            <div>
                              <h4 className="font-bold text-lg text-brand-primary">Empfohlene KI-Pflegetipps</h4>
                              <p className="text-xs text-brand-primary/50">Optimal abgestimmt auf deinen Haartyp</p>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            {hairAnalysis.careTips?.map((tip, idx) => (
                              <div key={idx} className="p-5 bg-white rounded-2xl border border-black/5 shadow-sm space-y-3 flex flex-col justify-between">
                                <span className="w-8 h-8 rounded-full bg-[#FF9EBE]/15 text-[#FF9EBE] font-black text-xs flex items-center justify-center">
                                  0{idx + 1}
                                </span>
                                <p className="text-xs font-semibold text-brand-primary/90 leading-relaxed">
                                  {tip}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Farbtipps */}
                        <div className="p-8 bg-black/[0.02] border border-black/5 rounded-[2.5rem] space-y-4">
                          <div className="flex items-center gap-3">
                            <div className="p-2 rounded-xl bg-[#FF9EBE]/10 text-[#FF9EBE]">
                              <Sun size={20} />
                            </div>
                            <div>
                              <h4 className="font-bold text-lg text-brand-primary">Empfohlene Farbtipps der KI</h4>
                              <p className="text-xs text-brand-primary/50">Diese Nuancen harmonieren hervorragend mit deinem Teint</p>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            {hairAnalysis.colorTips?.map((color, idx) => (
                              <div key={idx} className="p-6 bg-white rounded-2xl border border-black/5 shadow-sm space-y-3">
                                <div className="flex items-center gap-3">
                                  <span 
                                    className="w-6 h-6 rounded-full border-2 border-white shadow-md shrink-0" 
                                    style={{ backgroundColor: color.colorHex || '#FF9EBE' }} 
                                  />
                                  <h5 className="font-bold text-sm text-brand-primary">{color.colorName}</h5>
                                </div>
                                <p className="text-xs text-brand-primary/70 leading-relaxed">
                                  {color.whyItSuits}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Disclaimer Card */}
                        <div className="p-5 bg-amber-50/60 border border-amber-200/60 rounded-2xl flex items-start gap-3 text-xs text-amber-900/80">
                          <Info size={16} className="shrink-0 mt-0.5 text-amber-600" />
                          <p className="leading-relaxed">
                            {hairAnalysis.disclaimer || "Hinweis: Dies ist keine medizinische oder dermatologische Analyse, sondern eine visuelle Stil- & Pflegeberatung auf Basis deines Fotos."}
                          </p>
                        </div>

                        {/* CTA */}
                        <div className="text-center pt-4">
                          <button 
                            onClick={() => setDashboardTab('studio')}
                            className="px-8 py-3.5 bg-brand-primary text-white rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-brand-primary/90 transition-all shadow-lg"
                          >
                            Entdecke jetzt eine neue Haarfarbe an dir
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="p-12 text-center bg-black/[0.01] border-2 border-dashed border-black/10 rounded-[2.5rem] space-y-6">
                        <div className="w-16 h-16 rounded-full bg-[#FF9EBE]/10 text-[#FF9EBE] flex items-center justify-center mx-auto">
                          <Sparkles size={32} />
                        </div>
                        <div className="max-w-md mx-auto space-y-2">
                          <h3 className="text-xl font-serif font-bold text-brand-primary">Noch keine Haaranalyse vorhanden</h3>
                          <p className="text-xs text-brand-primary/60 leading-relaxed">
                            Lade ein Foto im Styling Studio hoch, um deine automatische KI-Haaranalyse mit Pflegetipps und individuellen Farbempfehlungen freizuschalten!
                          </p>
                        </div>
                        <button 
                          onClick={() => setDashboardTab('studio')}
                          className="px-10 py-4 bg-[#FF9EBE] text-white rounded-2xl text-xs font-black uppercase tracking-widest hover:scale-105 transition-all shadow-xl shadow-[#FF9EBE]/20"
                        >
                          Jetzt Foto analysieren
                        </button>
                      </div>
                    )}
                  </motion.div>
                )}

                {dashboardTab === 'studio' && (
                  <div className="space-y-12 pb-24">
                    {customResults.length > 0 && (
                      <div className="space-y-8">
                        <div className="flex items-center justify-between">
                           <div>
                              <h3 className="text-2xl font-serif font-bold italic text-brand-primary">Deine Studio Ergebnisse</h3>
                              <p className="text-brand-primary/40 text-xs">Klicke auf ein Bild, um Details und Friseur-Tipps zu sehen.</p>
                           </div>
                           <button onClick={() => setCustomResults([])} className="text-[10px] font-black text-brand-primary/20 uppercase tracking-[0.2em] hover:text-red-500 transition-colors">Ergebnisse leeren</button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                           {customResults.map((res) => (
                             <motion.div 
                                key={res.id} 
                                initial={{ opacity: 0, scale: 0.9 }}
                                animate={{ opacity: 1, scale: 1 }}
                                onClick={() => setSelectedResult(res)} 
                                className="group cursor-pointer bg-white p-3 rounded-[2rem] border border-black/5 shadow-sm"
                             >
                                <div className="aspect-[3/4] rounded-[1.4rem] overflow-hidden shadow-md bg-black/5">
                                   <img src={res.imageUrl || undefined} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" referrerPolicy="no-referrer" />
                                </div>
                                <div className="p-3">
                                   <h4 className="font-black italic text-brand-primary truncate">{res.name}</h4>
                                </div>
                             </motion.div>
                           ))}
                        </div>
                        <div className="h-px bg-black/5" />
                        <h3 className="text-xl font-black uppercase tracking-widest text-brand-primary/40">Weitere Simulation</h3>
                      </div>
                    )}
                    <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-[3rem] overflow-hidden border border-black/5 shadow-inner">
                      <StylingStudio 
                        image={image}
                        onTryOn={handleStudioTryOn}
                        isGenerating={isGenerating}
                        onImageUpload={handleStylingStudioImageUpload}
                        avatarSketch={avatarSketch}
                        isPremium={canUseStudio}
                        preGeneratedSketches={{ ...templateSketches, ...hairstyleSketches }}
                        onCategoryChange={setActiveCategory}
                        isGeneratingBackground={isGeneratingBackground}
                        onCheckout={handleCheckout}
                        onShowPricing={() => handleShowPricing('styling_studio')}
                        onOpenLegalModal={setActiveLegalModal}
                        isAutoGeneratingFromStripe={isAutoGeneratingFromStripe}
                        stripeGenerationError={stripeGenerationError}
                        onClearStripeError={() => setStripeGenerationError(null)}
                        userName={user?.displayName?.split(' ')[0] || null}
                        isCheckingOut={isCheckingOut}
                      />
                    </div>
                  </div>
                )}

                {dashboardTab === 'gallery' && (
                  <div className="space-y-12">
                      <div className="space-y-2 text-center lg:text-left">
                        <h2 className="text-4xl font-serif font-bold italic">Gespeicherte Looks</h2>
                        <p className="text-brand-primary/60">Deine persönliche Galerie der Verwandlungen.</p>
                      </div>
                      {(() => {
                        const allGalleryResults = [...savedResults, ...results, ...customResults].filter((v, i, a) => a.findIndex(t => t.id === v.id) === i);
                        return allGalleryResults.length === 0 ? (
                          <div className="py-24 text-center space-y-4 bg-black/5 rounded-[3rem]">
                            <Bookmark className="mx-auto text-brand-primary/20" size={48} />
                            <p className="text-lg text-brand-primary/40">Du hast noch keine Looks gespeichert.</p>
                            <button onClick={() => setDashboardTab('studio')} className="text-[#FF9EBE] font-black uppercase tracking-widest text-xs pt-4">Jetzt den ersten Look erstellen</button>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                            {allGalleryResults.map((result, index) => (
                              <motion.div
                                key={result.id}
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: index * 0.1 }}
                                onClick={() => {
                                  if (result.imageUrl) {
                                    setSelectedResult(result);
                                  }
                                }}
                                className={`group space-y-4 cursor-pointer bg-white p-4 rounded-[2.5rem] border border-transparent hover:border-black/5 transition-all shadow-sm hover:shadow-xl ${!result.imageUrl ? 'cursor-default' : ''}`}
                              >
                                <div className="aspect-[3/4] rounded-[1.8rem] overflow-hidden shadow-lg relative bg-black/5">
                                  {result.imageUrl ? (
                                    <img 
                                      src={result.imageUrl || undefined} 
                                      alt={result.name} 
                                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" 
                                      referrerPolicy="no-referrer"
                                    />
                                  ) : (
                                    <div className="w-full h-full bg-brand-primary/5 flex flex-col items-center justify-center p-6 text-center space-y-4">
                                      <div className="w-16 h-16 rounded-full bg-white/50 flex items-center justify-center text-brand-primary/20">
                                        <Sparkles size={32} />
                                      </div>
                                      <div className="space-y-1 px-4">
                                        <p className="text-[8px] font-black uppercase tracking-widest text-brand-primary/40">Zusätzlicher Style</p>
                                        <p className="text-sm font-bold text-brand-primary leading-tight line-clamp-2">{result.name}</p>
                                      </div>
                                      
                                      {isGenerating && (generatingResultId === result.id || (index === 0 && !result.imageUrl)) ? (
                                        <div className="px-6 py-2.5 bg-brand-primary/10 text-brand-primary rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-2 border border-brand-primary/20 animate-pulse">
                                          <Loader2 className="animate-spin text-[#FF9EBE]" size={12} />
                                          Dein Bild wird erstellt...
                                        </div>
                                      ) : (isPremium || userPlan === 'single' || index < 1) ? (
                                        <button 
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleGenerateLockedResult(result, index);
                                          }}
                                          disabled={isGenerating}
                                          className="px-6 py-2.5 bg-brand-primary text-white rounded-full text-[10px] font-black uppercase tracking-widest hover:scale-105 transition-all shadow-lg flex items-center gap-2"
                                        >
                                          <Zap size={12} />
                                          {index < 1 ? "Gratis-Look erstellen" : "Bild erstellen"}
                                        </button>
                                      ) : (
                                        <button 
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setShowPricingModal(true);
                                          }}
                                          className="px-6 py-2.5 bg-[#FF9EBE] text-white rounded-full text-[10px] font-black uppercase tracking-widest hover:scale-105 transition-all shadow-lg flex items-center gap-2"
                                        >
                                          <Lock size={12} />
                                          Freischalten
                                        </button>
                                      )}
                                    </div>
                                  )}
                                  {result.imageUrl && (
                                    <div 
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setExpandedEnhancerId(expandedEnhancerId === (result.id || index.toString()) ? null : (result.id || index.toString()));
                                      }}
                                      className={`absolute top-4 right-4 bg-white/90 backdrop-blur-sm rounded-full flex items-center shadow-sm transition-all duration-500 overflow-hidden cursor-pointer ${(expandedEnhancerId === (result.id || index.toString())) ? 'pr-3' : 'group-hover:pr-3'}`}
                                    >
                                      <div className="flex items-center gap-1 px-3 py-1 shrink-0">
                                        <Star size={14} className="text-[#FF9EBE] font-bold fill-[#FF9EBE]" />
                                        <span className="text-sm font-bold">{result.rating || 90}% Match</span>
                                      </div>
                                      {result.emotionalEnhancer && (
                                        <div className={`flex items-center transition-all duration-500 ease-in-out ${(expandedEnhancerId === (result.id || index.toString())) ? 'max-w-[200px] opacity-100' : 'max-w-0 opacity-0 group-hover:max-w-[200px] group-hover:opacity-100'}`}>
                                          <div className="w-[1px] h-3 bg-black/10 mx-1 shrink-0" />
                                          <span className="text-[10px] font-bold text-[#FF9EBE] italic whitespace-nowrap">{result.emotionalEnhancer}</span>
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                                <div className="px-4 pb-2">
                                  <h3 className="text-xl font-black italic tracking-tight truncate text-brand-primary">{result.name}</h3>
                                  <p className="text-[10px] text-brand-primary/40 font-black uppercase tracking-widest">
                                    {result.id.includes('-') && !isNaN(parseInt(result.id.split('-')[1])) 
                                      ? new Date(parseInt(result.id.split('-')[1])).toLocaleDateString() 
                                      : new Date().toLocaleDateString()}
                                  </p>
                                </div>
                              </motion.div>
                            ))}
                          </div>
                        );
                      })()}
                  </div>
                )}

                {dashboardTab === 'polls' && (
                  <div className="space-y-12">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                        <div className="space-y-2 text-center md:text-left">
                          <h2 className="text-4xl font-serif font-bold italic">Deine Umfragen</h2>
                          <p className="text-brand-primary/60">Frag deine Freunde nach ihrer Meinung zu deinen Looks.</p>
                        </div>
                        <button 
                          onClick={() => setShowPollCreator(true)}
                          className="px-8 py-3 bg-brand-primary text-white rounded-xl text-xs font-black uppercase tracking-widest shadow-lg shadow-brand-primary/20"
                        >
                          Neue Umfrage erstellen
                        </button>
                    </div>
                    
                    {userPolls.length === 0 ? (
                      <div className="py-24 text-center space-y-4 bg-black/[0.02] rounded-[3rem] border-2 border-dashed border-black/5">
                          <Users className="mx-auto text-brand-primary/20" size={48} />
                          <p className="text-sm text-brand-primary/40 font-medium italic">Du hast noch keine Umfragen erstellt.</p>
                          <button 
                            onClick={() => setShowPollCreator(true)}
                            className="mt-4 px-8 py-3 bg-brand-primary text-white rounded-xl font-black text-xs uppercase tracking-widest shadow-lg shadow-brand-primary/20 hover:scale-[1.02] transition-all"
                          >
                            Erste Umfrage erstellen
                          </button>
                      </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        {userPolls.map(poll => {
                             const options = poll.options || [];
                             const totalVotes = options.reduce((acc: number, curr: any) => acc + (curr.votes || 0), 0);
                             const winner = options.length > 0 
                               ? options.reduce((prev: any, current: any) => (prev.votes > current.votes) ? prev : current, options[0])
                               : null;
                             return (
                               <div key={poll.id} className="p-8 bg-white rounded-[3rem] border border-black/5 shadow-sm space-y-6 group hover:shadow-xl transition-all hover:border-[#FF9EBE]/20 relative overflow-hidden">
                                 <div className="absolute top-0 right-0 p-8">
                                    <div className="px-3 py-1 bg-emerald-50 text-emerald-600 rounded-full text-[8px] font-black uppercase tracking-widest border border-emerald-100">Aktiv</div>
                                 </div>
                                 
                                 <div className="flex gap-6">
                                    <div className="relative w-24 h-32 rounded-2xl overflow-hidden bg-black/5 shrink-0 shadow-lg ring-4 ring-white">
                                       {winner?.imageUrl ? (
                                         <img src={winner.imageUrl || undefined} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                                       ) : (
                                         <div className="w-full h-full bg-black/5 flex items-center justify-center">
                                           <Users size={24} className="text-brand-primary/20" />
                                         </div>
                                       )}
                                       <div className="absolute top-2 left-2 bg-[#FF9EBE] text-white text-[8px] px-1.5 py-0.5 rounded-md font-black">WINNER</div>
                                    </div>
                                    <div className="flex-1 space-y-4">
                                       <div className="space-y-1">
                                          <p className="text-xs font-black text-brand-primary/20 uppercase tracking-widest">
                                             {poll.createdAt?.toDate().toLocaleDateString('de-DE')}
                                          </p>
                                          <h4 className="font-bold text-xl text-brand-primary leading-tight">{poll.question || "Welcher Style steht mir am besten?"}</h4>
                                       </div>
                                       
                                       <div className="flex items-center gap-4">
                                          <div className="flex -space-x-2">
                                             {poll.options.map((opt: any, i: number) => (
                                               <div key={i} className="w-8 h-8 rounded-full border-2 border-white overflow-hidden bg-white shadow-sm">
                                                  <img src={opt.imageUrl || undefined} className="w-full h-full object-cover grayscale" referrerPolicy="no-referrer" />
                                               </div>
                                             ))}
                                          </div>
                                          <span className="text-[10px] font-black text-[#FF9EBE] uppercase tracking-[0.2em] bg-[#FF9EBE]/5 px-3 py-1 rounded-full">{totalVotes} Stimmen</span>
                                       </div>
                                    </div>
                                 </div>

                                 <div className="grid grid-cols-5 gap-2 pt-2">
                                     <button 
                                       onClick={() => {
                                          const url = `${window.location.origin}${window.location.pathname}?poll=${poll.id}`;
                                          window.open(url, '_blank');
                                       }}
                                       className="flex-1 py-3 bg-black/5 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-brand-primary hover:text-white transition-all flex items-center justify-center gap-2"
                                     >
                                        <ExternalLink size={14} />
                                        Ansehen
                                     </button>
                                     <button 
                                       onClick={() => {
                                          const url = `${window.location.origin}${window.location.pathname}?poll=${poll.id}`;
                                          const text = `Welcher Look steht mir am besten? 🤔 Schau dir meine Frisuren.ai Umfrage an: ${url}`;
                                          window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
                                       }}
                                       className="flex-1 py-3 bg-emerald-50 text-emerald-600 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-emerald-500 hover:text-white transition-all flex items-center justify-center gap-2"
                                     >
                                        <MessageSquare size={14} />
                                        WhatsApp
                                     </button>
                                     <button 
                                       onClick={() => {
                                          const url = `${window.location.origin}${window.location.pathname}?poll=${poll.id}`;
                                          navigator.clipboard.writeText(url);
                                          setAuthMessage({ type: 'success', text: "Link kopiert! Öffne Instagram... 📸" });
                                          setTimeout(() => {
                                            setAuthMessage(null);
                                            window.open('https://www.instagram.com/', '_blank');
                                          }, 2000);
                                       }}
                                       className="flex-1 py-3 bg-gradient-to-tr from-[#f9ce34] via-[#ee2a7b] to-[#6228d7] text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:scale-[1.02] transition-all flex items-center justify-center gap-2"
                                     >
                                        <Instagram size={14} />
                                        Instagram
                                     </button>
                                     <button 
                                       onClick={async () => {
                                          const url = `${window.location.origin}${window.location.pathname}?poll=${poll.id}`;
                                          await navigator.clipboard.writeText(url);
                                          setAuthMessage({ type: 'success', text: "Link kopiert!" });
                                          setTimeout(() => setAuthMessage(null), 3000);
                                       }}
                                       className="flex-1 py-3 bg-[#FF9EBE]/5 text-[#FF9EBE] rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-[#FF9EBE] hover:text-white transition-all flex items-center justify-center gap-2"
                                     >
                                        <Share2 size={14} />
                                        Link
                                     </button>
                                     <button 
                                       onClick={async () => {
                                          if (confirm("Umfrage löschen?")) {
                                            await deleteDoc(doc(db, 'polls', poll.id));
                                          }
                                       }}
                                       className="w-full h-full flex items-center justify-center text-red-500/20 hover:text-red-500 hover:bg-red-50 transition-all rounded-xl"
                                     >
                                        <Trash2 size={16} />
                                     </button>
                                 </div>
                               </div>
                             );
                          })}
                      </div>
                    )}
                  </div>
                )}
              </UserDashboard>
            </motion.div>
          ) : (dashboardTab === 'studio' && results.length === 0) ? (
            <motion.div 
              key="studio"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-8 max-w-5xl mx-auto"
            >
              {customResults.length > 0 && (
                <div className="space-y-8">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-2xl font-serif font-bold italic text-brand-primary">Deine Studio Ergebnisse</h3>
                      <p className="text-brand-primary/40 text-xs">Klicke auf ein Bild, um Details und Friseur-Tipps zu sehen.</p>
                    </div>
                    <button onClick={() => setCustomResults([])} className="text-[10px] font-black text-brand-primary/20 uppercase tracking-[0.2em] hover:text-red-500 transition-colors">Ergebnisse leeren</button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {customResults.map((res) => (
                      <motion.div 
                        key={res.id} 
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        onClick={() => setSelectedResult(res)} 
                        className="group cursor-pointer bg-white p-3 rounded-[2rem] border border-black/5 shadow-sm"
                      >
                        <div className="aspect-[3/4] rounded-[1.4rem] overflow-hidden shadow-md bg-black/5">
                          <img src={res.imageUrl || undefined} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" referrerPolicy="no-referrer" />
                        </div>
                        <div className="p-3">
                          <h4 className="font-black italic text-brand-primary truncate">{res.name}</h4>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                  <div className="h-px bg-black/5" />
                  <h3 className="text-xl font-black uppercase tracking-widest text-brand-primary/40">Weitere Simulation</h3>
                </div>
              )}
              <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-[3rem] overflow-hidden border border-black/5 shadow-inner">
                <StylingStudio 
                  image={image}
                  onTryOn={handleStudioTryOn}
                  isGenerating={isGenerating}
                  onImageUpload={handleStylingStudioImageUpload}
                  avatarSketch={avatarSketch}
                  isPremium={canUseStudio}
                  preGeneratedSketches={{ ...templateSketches, ...hairstyleSketches }}
                  onCategoryChange={setActiveCategory}
                  isGeneratingBackground={isGeneratingBackground}
                  onCheckout={handleCheckout}
                  onShowPricing={() => handleShowPricing('styling_studio')}
                  onOpenLegalModal={setActiveLegalModal}
                  isAutoGeneratingFromStripe={isAutoGeneratingFromStripe}
                  stripeGenerationError={stripeGenerationError}
                  onClearStripeError={() => setStripeGenerationError(null)}
                  userName={user?.displayName?.split(' ')[0] || null}
                  isCheckingOut={isCheckingOut}
                />
              </div>
            </motion.div>
          ) : showGallery ? (
            <motion.div 
              key="gallery"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-12"
            >
              <div className="flex items-center justify-between">
                <div className="space-y-2">
                  <h2 className="text-4xl font-serif font-bold">Deine gespeicherten Looks</h2>
                  <p className="text-brand-primary/60">Hier findest du alle Frisuren, die du für später gesichert hast.</p>
                </div>
                <button 
                  onClick={() => setShowGallery(false)}
                  className="text-sm font-medium text-[#FF9EBE] hover:underline"
                >
                  Zurück zur Analyse
                </button>
              </div>

              {savedResults.length === 0 ? (
                <div className="py-24 text-center space-y-4 bg-black/5 rounded-[3rem]">
                  <Bookmark className="mx-auto text-brand-primary/20" size={48} />
                  <p className="text-lg text-brand-primary/40">Du hast noch keine Looks gespeichert.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
                  {savedResults.map((result, index) => (
                    <motion.div
                      key={result.id}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: index * 0.1 }}
                      onClick={() => setSelectedResult(result)}
                      className="group space-y-4 cursor-pointer"
                    >
                      <div className="aspect-[3/4] rounded-3xl overflow-hidden shadow-lg relative bg-black/5">
                        <img 
                          src={result.imageUrl || undefined} 
                          alt={result.name} 
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" 
                          referrerPolicy="no-referrer"
                        />
                        <div 
                          onClick={(e) => {
                            e.stopPropagation();
                            setExpandedEnhancerId(expandedEnhancerId === result.id ? null : result.id);
                          }}
                          className={`absolute top-4 right-4 bg-white/90 backdrop-blur-sm rounded-full flex items-center shadow-sm transition-all duration-500 overflow-hidden cursor-pointer ${expandedEnhancerId === result.id ? 'pr-3' : 'group-hover:pr-3'}`}
                        >
                          <div className="flex items-center gap-1 px-3 py-1 shrink-0">
                            <Star size={14} className="text-[#FF9EBE] fill-[#FF9EBE]" />
                            <span className="text-sm font-bold">{result.rating}% Match</span>
                          </div>
                          {result.emotionalEnhancer && (
                            <div className={`flex items-center transition-all duration-500 ease-in-out ${expandedEnhancerId === result.id ? 'max-w-[200px] opacity-100' : 'max-w-0 opacity-0 group-hover:max-w-[200px] group-hover:opacity-100'}`}>
                              <div className="w-[1px] h-3 bg-black/10 mx-1 shrink-0" />
                              <span className="text-[10px] font-bold text-[#FF9EBE] italic whitespace-nowrap">{result.emotionalEnhancer}</span>
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="space-y-1">
                        <h3 className="text-xl font-bold">{result.name}</h3>
                        <p className="text-sm text-brand-primary/60 line-clamp-2">{result.suitabilityReason}</p>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </motion.div>
          ) : !image ? (
            currentPath === '/frisuren-simulator' ? (
              <HairstyleSimulatorLandingPage 
                onStartAnalysis={() => {
                  window.history.pushState({}, '', '/');
                  setCurrentPath('/');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            ) : currentPath === '/frisuren-auf-foto-testen' ? (
              <PhotoTestingLandingPage 
                onStartAnalysis={() => {
                  window.history.pushState({}, '', '/');
                  setCurrentPath('/');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            ) : currentPath === '/kostenlos-frisuren-testen' ? (
              <FreeHairstyleTestingLandingPage 
                onStartAnalysis={() => {
                  window.history.pushState({}, '', '/');
                  setCurrentPath('/');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            ) : currentPath === '/frisuren-online-testen-ohne-app' ? (
              <NoAppOnlineTestingLandingPage 
                onStartAnalysis={() => {
                  window.history.pushState({}, '', '/');
                  setCurrentPath('/');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            ) : currentPath === '/test-welche-frisur-passt-zu-mir' ? (
              <HairstyleQuizLandingPage 
                onStartAnalysis={() => {
                  window.history.pushState({}, '', '/');
                  setCurrentPath('/');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            ) : currentPath === '/kostenlose-frisuren-app' ? (
              <FreeAppLandingPage 
                onStartAnalysis={() => {
                  window.history.pushState({}, '', '/');
                  setCurrentPath('/');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            ) : currentPath === '/frisuren-am-bildschirm-ausprobieren' ? (
              <SeoLandingPage 
                onStartAnalysis={() => {
                  window.history.pushState({}, '', '/');
                  setCurrentPath('/');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            ) : (
              <div className="space-y-16 md:space-y-40 pb-24">
              <motion.div 
                key="upload"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="max-w-2xl mx-auto text-center space-y-8 py-8 md:py-12 px-4"
              >
                <div className="space-y-4">
                  <h1 className="text-4xl sm:text-5xl md:text-6xl font-serif font-bold leading-tight">
                    Finde deinen <span className="italic text-[#FF9EBE]">perfekten</span> Look.
                  </h1>
                  <div className="text-base md:text-lg text-brand-primary/60 max-w-2xl mx-auto leading-relaxed space-y-2">
                    <p>Lade ein Foto hoch und lass unsere KI in Sekunden deine Gesichtsform analysieren. ✨</p>
                    <p>Entdecke 9 maßgeschneiderte Frisuren, die perfekt zu dir passen – inklusive der Top-Trends 2026: <span className="text-brand-primary font-bold">Mixie, Federschnitt und Butterfly Cut</span>. 💇‍♀️</p>
                  </div>
                </div>

                <div 
                  onClick={() => fileInputRef.current?.click()}
                  className="group relative border-2 border-dashed border-black/10 rounded-[2.5rem] p-8 sm:p-16 cursor-pointer hover:border-[#FF9EBE]/50 hover:bg-[#FF9EBE]/5 transition-all duration-300"
                >
                  <input 
                    type="file" 
                    ref={fileInputRef} 
                    onChange={handleFileUpload} 
                    accept="image/*" 
                    className="hidden" 
                  />
                  <div className="flex flex-col items-center gap-4">
                    <div className="w-16 h-16 md:w-20 md:h-20 bg-black/5 rounded-full flex items-center justify-center group-hover:scale-110 transition-transform duration-300">
                      <Upload className="text-brand-primary/40 group-hover:text-[#FF9EBE]" size={28} />
                    </div>
                    <div className="space-y-1">
                      <p className="text-lg md:text-xl font-medium">Foto hochladen</p>
                      <p className="text-xs md:text-sm text-brand-primary/40">Klicke oder ziehe ein Bild hierher</p>
                    </div>
                  </div>
                </div>

                <p className="text-[10px] text-brand-primary/40 max-w-md mx-auto leading-tight">
                  Mit dem Upload willige ich ein, dass mein Bild zur Erstellung personalisierter Haarschnitt-Vorschläge verarbeitet wird.
                </p>

                <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-[10px] md:text-xs font-bold uppercase tracking-widest text-brand-primary/40">
                  <span>Kein Account nötig</span>
                  <span className="opacity-20">•</span>
                  <span>3 Frisuren kostenlos testen</span>
                  <span className="opacity-20">•</span>
                  <span>Fotos DSGVO-konform verarbeitet</span>
                  <span className="opacity-20">•</span>
                  <span>100 % privat & sicher</span>
                </div>

                <div className="flex items-center justify-center gap-8 pt-8">
                  <div className="flex flex-col items-center gap-2">
                    <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center">
                      <CheckCircle2 size={24} />
                    </div>
                    <span className="text-xs font-medium uppercase tracking-widest opacity-50">KI Analyse</span>
                  </div>
                  <div className="w-12 h-px bg-black/10" />
                  <div className="flex flex-col items-center gap-2">
                    <div className="w-12 h-12 rounded-full bg-[#FF9EBE]/10 text-[#FF9EBE] flex items-center justify-center">
                      <Star size={24} />
                    </div>
                    <span className="text-xs font-medium uppercase tracking-widest opacity-50">9 Varianten</span>
                  </div>
                  <div className="w-12 h-px bg-black/10" />
                  <div className="flex flex-col items-center gap-2">
                    <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center">
                      <Info size={24} />
                    </div>
                    <span className="text-xs font-medium uppercase tracking-widest opacity-50">Profi-Tipps</span>
                  </div>
                </div>
              </motion.div>

              {/* Section 1: Warum unsere User Frisuren.ai lieben */}
              <section className="max-w-6xl mx-auto px-4 py-12">
                <div className="text-center space-y-4 mb-20">
                  <h2 className="text-4xl md:text-5xl font-serif font-bold">Warum unsere User Frisuren.ai lieben</h2>
                  <p className="text-brand-primary/60 text-lg">Entwickelt in Deutschland • DSGVO-konform • 100% Sicher</p>
                </div>

                <div className="grid md:grid-cols-3 gap-8">
                  <motion.div 
                    whileHover={{ y: -10 }}
                    className="bg-white p-8 rounded-[2.5rem] border border-black/5 shadow-xl shadow-black/[0.02] space-y-6 group"
                  >
                    <div className="w-16 h-16 rounded-2xl bg-[#FF9EBE]/10 flex items-center justify-center text-[#FF9EBE] group-hover:scale-110 transition-transform duration-500">
                      <Zap size={32} />
                    </div>
                    <div className="space-y-3">
                      <h4 className="font-bold text-xl">Sekundenschnelle Ergebnisse</h4>
                      <p className="text-brand-primary/60 leading-relaxed">
                        Kein langes Warten. Unsere KI analysiert dein Gesicht sofort und liefert fotorealistische Vorschläge in Echtzeit.
                      </p>
                    </div>
                  </motion.div>

                  <motion.div 
                    whileHover={{ y: -10 }}
                    className="bg-white p-8 rounded-[2.5rem] border border-black/5 shadow-xl shadow-black/[0.02] space-y-6 group"
                  >
                    <div className="w-16 h-16 rounded-2xl bg-[#FF9EBE]/10 flex items-center justify-center text-[#FF9EBE] group-hover:scale-110 transition-transform duration-500">
                      <Target size={32} />
                    </div>
                    <div className="space-y-3">
                      <h4 className="font-bold text-xl">Präzise Typ-Analyse</h4>
                      <p className="text-brand-primary/60 leading-relaxed">
                        Wir erkennen deine Gesichtsform (Oval, Herz, Eckig etc.) und schlagen nur Schnitte vor, die dir wirklich stehen.
                      </p>
                    </div>
                  </motion.div>

                  <motion.div 
                    whileHover={{ y: -10 }}
                    className="bg-white p-8 rounded-[2.5rem] border border-black/5 shadow-xl shadow-black/[0.02] space-y-6 group"
                  >
                    <div className="w-16 h-16 rounded-2xl bg-[#FF9EBE]/10 flex items-center justify-center text-[#FF9EBE] group-hover:scale-110 transition-transform duration-500">
                      <Heart size={32} />
                    </div>
                    <div className="space-y-3">
                      <h4 className="font-bold text-xl">Risikofrei ausprobieren</h4>
                      <p className="text-brand-primary/60 leading-relaxed">
                        Teste extreme Veränderungen wie Pixie-Cuts oder knallige Farben, bevor du zur Schere greifst.
                      </p>
                    </div>
                  </motion.div>
                </div>
              </section>

              {/* Section 3: Für wen ist Frisuren.ai? */}
              <section className="max-w-6xl mx-auto px-4">
                <div className="grid md:grid-cols-3 gap-12">
                  <div className="space-y-6 text-center md:text-left">
                    <div className="w-16 h-16 mx-auto md:mx-0 rounded-[2rem] bg-[#FF9EBE]/10 flex items-center justify-center text-[#FF9EBE]">
                      <Scissors size={32} />
                    </div>
                    <div className="space-y-3">
                      <h3 className="text-2xl font-serif font-bold">Der perfekte Friseurtermin</h3>
                      <p className="text-brand-primary/60 leading-relaxed">
                        Zeige deinem Friseur genau, was du willst. Keine Missverständnisse mehr durch vage Beschreibungen.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-6 text-center md:text-left">
                    <div className="w-16 h-16 mx-auto md:mx-0 rounded-[2rem] bg-[#FF9EBE]/10 flex items-center justify-center text-[#FF9EBE]">
                      <RefreshCcw size={32} />
                    </div>
                    <div className="space-y-3">
                      <h3 className="text-2xl font-serif font-bold">Mut zur Typveränderung</h3>
                      <p className="text-brand-primary/60 leading-relaxed">
                        Lust auf etwas völlig Neues? Teste Haarlängen und Farben ohne Risiko und vermeide teure Fehlfrisuren.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-6 text-center md:text-left">
                    <div className="w-16 h-16 mx-auto md:mx-0 rounded-[2rem] bg-[#FF9EBE]/10 flex items-center justify-center text-[#FF9EBE]">
                      <Camera size={32} />
                    </div>
                    <div className="space-y-3">
                      <h3 className="text-2xl font-serif font-bold">Social Media Ready</h3>
                      <p className="text-brand-primary/60 leading-relaxed">
                        Finde den Look, der auf Fotos am besten wirkt. Perfekt für Content Creator und alle, die sich gerne zeigen.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-24 p-12 bg-brand-primary rounded-[3rem] text-white text-center space-y-8 relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-64 h-64 bg-[#FF9EBE]/20 blur-[100px] -mr-32 -mt-32" />
                  <div className="absolute bottom-0 left-0 w-64 h-64 bg-[#FF9EBE]/20 blur-[100px] -ml-32 -mb-32" />
                  
                  <div className="relative space-y-4">
                    <h2 className="text-3xl md:text-5xl font-serif font-bold text-white">Bereit für deinen neuen Style?</h2>
                    <p className="text-white/70 max-w-xl mx-auto text-lg">Werde Teil unserer Community und entdecke heute noch, welche Frisuren wirklich zu dir passen.✨</p>
                  </div>
                  
                  <div className="relative flex flex-col md:flex-row items-center justify-center gap-4">
                    <button 
                      onClick={() => fileInputRef.current?.click()}
                      className="px-10 py-5 bg-[#FF9EBE] text-white font-black rounded-2xl hover:scale-105 transition-all shadow-xl shadow-[#FF9EBE]/20 uppercase tracking-widest text-sm"
                    >
                      Jetzt Analyse starten
                    </button>
                    <p className="text-xs text-white/40 font-bold uppercase tracking-widest">Kostenlos & Unverbindlich</p>
                  </div>
                </div>

                {/* FAQ Section for SEO */}
                <section className="max-w-4xl mx-auto px-4 py-24 space-y-12">
                  <div className="text-center space-y-4">
                    <h2 className="text-3xl md:text-4xl font-serif font-bold italic">Häufig gestellte Fragen (FAQ)</h2>
                    <p className="text-brand-primary/60">Alles, was du über unsere KI-Frisuren-App wissen musst.</p>
                  </div>
                  
                  <div className="space-y-6">
                    {[
                      {
                        q: "Wie funktioniert die KI-Frisuren-Analyse?",
                        a: "Frisuren.ai nutzt modernste künstliche Intelligenz, um dein hochgeladenes Foto in Sekundenschnelle zu analysieren. Wir erkennen deine Gesichtsform und gleichen sie mit Tausenden von Profi-Haarschnitten ab, um dir die besten 9 Varianten vorzuschlagen."
                      },
                      {
                        q: "Sind meine Fotos bei euch sicher?",
                        a: "Absolut. Deine Privatsphäre hat oberste Priorität. Alle Fotos werden DSGVO-konform verarbeitet und niemals ohne deine Zustimmung gespeichert oder weitergegeben. Wir nutzen verschlüsselte Serverstandorte in Deutschland."
                      },
                      {
                        q: "Kann ich die Frisuren auch in verschiedenen Haarfarben testen?",
                        a: "Ja! Unsere Premium-Funktionen ermöglichen es dir, jeden Haarschnitt mit über 20 verschiedenen Trend-Haarfarben zu kombinieren – von klassischem Blond bis hin zu modernen Balayage-Tönen."
                      },
                      {
                        q: "Muss ich ein Abo abschließen, um Frisuren.ai zu nutzen?",
                        a: "Nein. Du kannst sofort 3 Frisuren kostenlos testen. Für den vollen Zugriff auf alle 9 Styles und Profi-Anweisungen bieten wir sowohl eine günstige Einmal-Freischaltung als auch flexible Flatrate-Abos an."
                      },
                      {
                        q: "Sind die Frisuren-Vorschläge für Friseure geeignet?",
                        a: "Ja, genau dafür ist Frisuren.ai gedacht! Zu jedem Premium-Look erhältst du detaillierte Anweisungen und Tipps, die du direkt deinem Friseur zeigen kannst, um Missverständnisse zu vermeiden."
                      }
                    ].map((faq, i) => (
                      <div key={i} className="p-6 bg-white rounded-3xl border border-black/5 hover:border-[#FF9EBE]/20 transition-all space-y-2 group">
                        <h3 className="font-bold text-lg flex items-center gap-3">
                          <span className="text-[#FF9EBE]">Q:</span>
                          {faq.q}
                        </h3>
                        <p className="text-brand-primary/60 text-sm pl-8 leading-relaxed">
                          {faq.a}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* Schema.org FAQ Question Data */}
                  <script type="application/ld+json">
                    {`
                    {
                      "@context": "https://schema.org",
                      "@type": "FAQPage",
                      "mainEntity": [
                        {
                          "@type": "Question",
                          "name": "Wie funktioniert die KI-Frisuren-Analyse?",
                          "acceptedAnswer": {
                            "@type": "Answer",
                            "text": "Frisuren.ai nutzt modernste künstliche Intelligenz, um dein hochgeladenes Foto in Sekundenschnelle zu analysieren."
                          }
                        },
                        {
                          "@type": "Question",
                          "name": "Sind meine Fotos bei euch sicher?",
                          "acceptedAnswer": {
                            "@type": "Answer",
                            "text": "Absolut. Deine Privatsphäre hat oberste Priorität. Alle Fotos werden DSGVO-konform verarbeitet."
                          }
                        }
                      ]
                    }
                    `}
                  </script>
                </section>
              </section>
            </div>
            )
          ) : results.length === 0 ? (
            <motion.div 
              key="processing"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="max-w-4xl mx-auto space-y-12"
            >
              <div className="grid md:grid-cols-2 gap-12 items-center">
                <div className="aspect-[3/4] rounded-3xl overflow-hidden shadow-2xl relative">
                  <img src={image || undefined} alt="Original" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                  <div className="absolute inset-0 bg-black/20" />
                </div>

                <div className="space-y-8">
                  <div className="space-y-4">
                    <h2 className="text-2xl md:text-4xl font-serif font-bold leading-tight">
                      Perfekt! Dein Foto wurde erfolgreich hochgeladen – jetzt wird’s spannend! ✨
                    </h2>
                    <p className="text-base md:text-lg text-brand-primary/70 font-medium">
                      In wenigen Sekunden analysiert unsere KI deine Gesichtsform und zeigt dir personalisierte Frisuren, die wirklich zu dir passen.
                      <br />
                      <span className="text-[#FF9EBE]">Bereit für deinen neuen Traum-Look?</span>
                    </p>
                  </div>

                  {!isAnalyzing && !isGenerating ? (
                    <button 
                      onClick={processImage}
                      className="w-full py-4 bg-brand-primary text-white rounded-2xl font-medium text-lg hover:bg-brand-primary/90 transition-all flex items-center justify-center gap-3 shadow-xl group"
                    >
                      Zeig mir meine besten Looks! ✨
                      <ChevronRight size={20} className="group-hover:translate-x-1 transition-transform" />
                    </button>
                  ) : (
                    <div className="space-y-6">
                      <div className="space-y-4 text-center">
                        <div className="flex flex-col items-center gap-4 text-[#FF9EBE] font-medium">
                          <Loader2 className="animate-spin" size={32} />
                          <div className="space-y-1">
                            <span className="text-lg md:text-xl block font-bold">
                              Unsere KI analysiert deine Gesichtsform und erstellt gleich deine personalisierten Styles✨
                            </span>
                            <span className="text-sm opacity-60">Das dauert nur wenige Sekunden....</span>
                          </div>
                        </div>

                        {/* Animated Steps */}
                        <div className="grid grid-cols-3 gap-2 mt-8">
                          {[
                            { label: 'Gesicht erkannt', threshold: 0 },
                            { label: 'Gesichtsform analysiert', threshold: 35 },
                            { label: 'Styles werden erstellt', threshold: 70 }
                          ].map((step, i) => {
                            const isActive = generationProgress >= step.threshold;
                            return (
                              <div key={i} className="flex flex-col items-center gap-2">
                                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all duration-500 ${isActive ? 'bg-[#FF9EBE] text-white' : 'bg-black/5 text-black/20'}`}>
                                  {isActive ? <Check size={14} strokeWidth={3} /> : i + 1}
                                </div>
                                <span className={`text-[10px] font-black uppercase tracking-widest text-center transition-colors duration-500 ${isActive ? 'text-brand-primary' : 'text-brand-primary/20'}`}>
                                  {step.label}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                        
                        <div className="w-full h-1.5 bg-black/5 rounded-full overflow-hidden mt-4">
                          <motion.div 
                            className="h-full bg-[#FF9EBE]"
                            initial={{ width: 0 }}
                            animate={{ width: `${generationProgress}%` }}
                            transition={{ duration: 0.5 }}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {error && (
                    <div className="p-4 bg-red-50 text-red-600 rounded-xl text-sm border border-red-100 flex flex-col gap-3">
                      <div className="flex items-start gap-2">
                        <AlertCircle size={16} className="mt-0.5 shrink-0" />
                        <span>{error}</span>
                      </div>
                      {needsApiKey ? (
                        <button 
                          onClick={handleOpenSelectKey}
                          className="w-full py-2 bg-red-600 text-white rounded-lg font-medium hover:bg-red-700 transition-colors flex items-center justify-center gap-2"
                        >
                          <Lock size={14} />
                          API-Key auswählen
                        </button>
                      ) : (
                        <button 
                          onClick={() => {
                            setSupportInitialCategory('bug');
                            setShowSupportModal(true);
                          }}
                          className="text-xs font-bold underline text-red-600/70 hover:text-red-755 hover:scale-[1.01] flex items-center justify-start gap-1 w-fit transition-all pl-6"
                        >
                          <HelpCircle size={12} />
                          Support kontaktieren
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.div 
              key="results"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-8 md:space-y-12"
            >
              {!user && (isPremium || userPlan === 'single' || localStorage.getItem('frisurenai_guest_is_paid') === 'true') && (
                <motion.div 
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="p-6 bg-gradient-to-r from-emerald-600 to-teal-700 text-white rounded-3xl shadow-xl flex flex-col md:flex-row items-center justify-between gap-4 border border-emerald-400/30"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-white/20 rounded-2xl flex items-center justify-center shrink-0 shadow-inner">
                      <Sparkles className="animate-bounce" size={26} />
                    </div>
                    <div>
                      <h4 className="font-bold text-lg leading-snug">Zahlung erfolgreich! 🎉</h4>
                      <p className="text-xs text-white/90 leading-relaxed max-w-xl mt-0.5">
                        Deine 8 weiteren Frisuren-Ergebnisse werden freigeschaltet. Erstelle dir kostenlos ein Konto, um alle 9 Bilder dauerhaft in deinem Profil unter <strong>"Meine Looks"</strong> zu speichern!
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setIsRegistering(true);
                      setShowLoginModal(true);
                    }}
                    className="px-6 py-3.5 bg-white text-emerald-900 rounded-2xl font-black text-xs uppercase tracking-wider hover:bg-emerald-50 active:scale-95 transition-all shrink-0 shadow-lg cursor-pointer"
                  >
                    Konto erstellen & 9 Bilder speichern
                  </button>
                </motion.div>
              )}

              <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
                <div className="space-y-4 max-w-2xl">
                  <h2 className="text-3xl md:text-4xl font-serif font-bold">
                    {(isPremium || userPlan === 'single')
                      ? "Deine exklusiven Premium-Styles ✨" 
                      : "Das sind deine personalisierten Styles🔥"}
                  </h2>
                  <p className="text-brand-primary/80 text-base md:text-lg font-medium">
                    {(isPremium || userPlan === 'single') 
                      ? "Dein Zugang ist aktiv! Entdecke jetzt deine volle Typberatung."
                      : "Jeder einzelne wurde speziell für deine Gesichtsform und deinen Typ erstellt."}
                  </p>
                  <div className="space-y-2 pt-2">
                    <p className="text-brand-primary/60 font-semibold">Tippe auf einen Look und erhalte sofort:</p>
                    <ul className="text-brand-primary/60 space-y-1 list-disc list-inside ml-1">
                      <li>Genau passende Friseur-Anweisungen</li>
                      <li>Farb- & Pflege-Empfehlungen</li>
                    </ul>
                  </div>
                </div>
                <div className="flex flex-col gap-4">
                  {(isPremium || userPlan === 'single' || localStorage.getItem('frisurenai_guest_is_paid') === 'true') && results.some(r => !r.imageUrl) && (
                    <div className="p-4 bg-[#FF9EBE]/10 border border-[#FF9EBE]/30 rounded-2xl flex items-center gap-3 text-brand-primary">
                      <Sparkles className="text-[#FF9EBE] shrink-0" size={20} />
                      <span className="text-xs font-semibold">Deine weiteren Styles sind freigeschaltet. Klicke bei jedem Look auf <strong>"Jetzt erstellen"</strong>, um das Bild einzeln zu generieren.</span>
                    </div>
                  )}
                  
                  <button 
                    onClick={() => handleCreatePoll(results[0])}
                    disabled={isCreatingPoll || results.filter(r => r.imageUrl).length < 1}
                    className="px-6 py-3 bg-emerald-600 text-white rounded-2xl font-bold hover:bg-emerald-700 transition-all shadow-lg flex items-center justify-center gap-2 text-sm uppercase tracking-widest"
                  >
                    {isCreatingPoll ? <Loader2 className="animate-spin" size={16} /> : <Users size={16} />}
                    Freunde entscheiden lassen 🗳️
                  </button>
                  {pollShareUrl && (
                    <motion.div 
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      className="p-3 bg-emerald-50 border border-emerald-100 rounded-xl space-y-2"
                    >
                      <p className="text-[10px] font-bold text-emerald-800/60 uppercase tracking-widest">Ganz einfach teilen:</p>
                      <div className="text-[11px] font-mono break-all bg-white p-2 rounded border border-emerald-100 text-emerald-900/60 select-all">
                        {pollShareUrl}
                      </div>
                    </motion.div>
                  )}
                  {isGenerating && (
                    <div className="flex items-center gap-3 text-[#FF9EBE] font-medium bg-[#FF9EBE]/10 px-4 py-2 rounded-full border border-[#FF9EBE]/20">
                      <Loader2 className="animate-spin" size={18} />
                      <span className="text-sm font-bold uppercase tracking-widest">Wird generiert...</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
                {results.map((result, index) => {
                  const isFreeSlot = index < 1;
                  const isLocked = !isPaid && !isFreeSlot;
                  const isThisItemGenerating = isGenerating && (generatingResultId === result.id || (index === 0 && !result.imageUrl) || (isPremium && !result.imageUrl));
                  
                  return (
                    <React.Fragment key={result.id}>
                      {/* Miniatur Studio Preview (Hingucker) as 4th card for free/single users */}
                      {index === 3 && renderStylingStudioCard()}

                      {index === 4 && !isPaid && (
                        <motion.div 
                          initial={{ opacity: 0, scale: 0.95 }}
                          animate={{ opacity: 1, scale: 1 }}
                          className="col-span-1 sm:col-span-2 lg:col-span-3 bg-[#FF9EBE]/5 border-2 border-dashed border-[#FF9EBE]/20 rounded-[2.5rem] p-8 lg:p-12 flex flex-col items-center text-center space-y-6 my-4"
                        >
                          <div className="w-20 h-20 bg-[#FF9EBE] rounded-full flex items-center justify-center text-white shadow-xl shadow-[#FF9EBE]/20 animate-bounce">
                            <Sparkles size={40} />
                          </div>
                          <div className="space-y-4 max-w-3xl">
                            <div className="flex items-center justify-center gap-2 mb-2">
                              <div className="flex -space-x-2">
                                {[1,2,3].map(i => (
                                  <img key={i} src={`https://i.pravatar.cc/100?u=${i+10}`} className="w-6 h-6 rounded-full border-2 border-white" alt="User" referrerPolicy="no-referrer" />
                                ))}
                              </div>
                              <span className="text-[10px] font-bold text-brand-primary/60 uppercase tracking-widest">1000+ zufriedene Nutzer</span>
                            </div>
                            <h3 className="text-3xl lg:text-5xl font-serif font-bold text-brand-primary leading-tight">
                              Dein stärkster Look wartet noch 😍
                            </h3>
                            <div className="space-y-6 text-lg lg:text-xl text-brand-primary/70 font-medium max-w-2xl mx-auto mt-4">
                              <p>
                                Sichere dir jetzt deinen <span className="text-[#FF9EBE] font-black">Complete Style Report (6,99 €)</span> – inkl. allen 8 weiteren HD-Styles, Haaranalyse &amp; <span className="font-black text-brand-primary">24h Tagespass für das KI Styling-Studio</span>! 🚀
                              </p>
                              <p className="text-base lg:text-lg opacity-80 italic">
                                Perfekt, wenn du heute noch deinen Friseurtermin planen möchtest. 📅
                              </p>
                            </div>
                          </div>
                          
                          <div className="flex flex-col items-center gap-4">
                            <div className="flex items-center gap-2 text-xs font-bold text-brand-primary/60 bg-white px-4 py-2 rounded-full border border-[#FF9EBE]/10">
                              <Users size={14} className="text-[#FF9EBE]" />
                              Über 12.482 Styles heute generiert
                            </div>
                          </div>

                          <button 
                            onClick={() => handleShowPricing('quick_single')}
                            className="px-12 py-4 bg-brand-primary text-white rounded-2xl font-bold text-lg hover:bg-brand-primary/90 transition-all shadow-xl flex items-center gap-3 group"
                          >
                            Alle 9 Styles + Profi-Guide freischalten
                            <ChevronRight size={20} className="group-hover:translate-x-1 transition-transform" />
                          </button>
                          
                          <div className="flex flex-wrap justify-center gap-4 text-[10px] font-bold text-brand-primary/40 uppercase tracking-widest">
                            <span className="flex items-center gap-1 bg-[#FF9EBE]/5 px-2 py-1 rounded-md border border-[#FF9EBE]/10"><CheckCircle2 size={12} className="text-[#FF9EBE]" /> Inkl. Friseur-Guide PDF</span>
                            <span className="flex items-center gap-1 bg-blue-50 px-2 py-1 rounded-md border border-blue-100"><Users size={12} className="text-blue-500" /> Von Stylisten empfohlen</span>
                          </div>
                        </motion.div>
                      )}
                      
                      <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: index * 0.1 }}
                        onClick={() => {
                          if (isLocked) {
                            handleShowPricing('quick_single');
                          } else if (result.failed) {
                            retryStyle(index);
                          } else if (!result.imageUrl) {
                            if (isThisItemGenerating) return;
                            handleGenerateLockedResult(result, index);
                          } else {
                            setSelectedResult(result);
                          }
                        }}
                        className="group space-y-4 cursor-pointer relative"
                      >
                      <div className="aspect-[3/4] rounded-3xl overflow-hidden shadow-lg relative bg-black/5">
                        {result.imageUrl ? (
                          <>
                            <img 
                              src={result.imageUrl} 
                              alt={result.name} 
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" 
                              referrerPolicy="no-referrer"
                            />
                            <div className="absolute top-4 left-4 flex gap-2">
                              <button 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDownload(result.imageUrl!, result.name);
                                }}
                                className="w-10 h-10 bg-white/90 backdrop-blur-sm rounded-full flex items-center justify-center text-brand-primary hover:text-[#FF9EBE] shadow-sm transition-colors"
                                title="Bild herunterladen"
                              >
                                <Download size={18} />
                              </button>
                              <button 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  saveResult(result);
                                }}
                                disabled={isSaving === result.id}
                                className={`w-10 h-10 bg-white/90 backdrop-blur-sm rounded-full flex items-center justify-center shadow-sm transition-colors ${isResultSaved(result.id) ? 'text-[#FF9EBE]' : 'text-brand-primary hover:text-[#FF9EBE]'}`}
                                title={isResultSaved(result.id) ? "Gespeichert" : "Look speichern"}
                              >
                                {isSaving === result.id ? <Loader2 className="animate-spin" size={18} /> : isResultSaved(result.id) ? <BookmarkCheck size={18} /> : <Bookmark size={18} />}
                              </button>
                            </div>
                            <div 
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpandedEnhancerId(expandedEnhancerId === result.id ? null : result.id);
                              }}
                              className={`absolute top-4 right-4 bg-white/90 backdrop-blur-sm rounded-full flex items-center shadow-sm transition-all duration-500 overflow-hidden cursor-pointer ${expandedEnhancerId === result.id ? 'pr-3' : 'group-hover:pr-3'}`}
                            >
                              <div className="flex items-center gap-1 px-3 py-1 shrink-0">
                                <Star size={14} className="text-[#FF9EBE] fill-[#FF9EBE]" />
                                <span className="text-sm font-bold">{result.rating}% Match</span>
                              </div>
                              {result.emotionalEnhancer && (
                                <div className={`flex items-center transition-all duration-500 ease-in-out ${expandedEnhancerId === result.id ? 'max-w-[200px] opacity-100' : 'max-w-0 opacity-0 group-hover:max-w-[200px] group-hover:opacity-100'}`}>
                                  <div className="w-[1px] h-3 bg-black/10 mx-1 shrink-0" />
                                  <span className="text-[10px] font-bold text-[#FF9EBE] italic whitespace-nowrap">{result.emotionalEnhancer}</span>
                                </div>
                              )}
                            </div>
                            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-end p-6">
                              <span className="text-white font-medium flex items-center gap-2">
                                Details ansehen <ChevronRight size={16} />
                              </span>
                            </div>
                          </>
                        ) : isLocked ? (
                          <>
                            <img 
                              src={`https://picsum.photos/seed/hairstyle-${index}/600/800?blur=10`} 
                              alt={result.name} 
                              className="w-full h-full object-cover blur-2xl grayscale" 
                              referrerPolicy="no-referrer"
                            />
                            {/* Conversion Badges for Locked Premium Styles */}
                            {index === 3 && (
                              <div className="absolute top-4 left-4 bg-[#FF9EBE] text-white text-[10px] font-black px-3 py-1 rounded-full shadow-lg z-10 animate-bounce">
                                KI-FAVORIT (98% MATCH) ★
                              </div>
                            )}
                            {index === 5 && (
                              <div className="absolute top-4 left-4 bg-blue-600 text-white text-[10px] font-black px-3 py-1 rounded-full shadow-lg z-10">
                                TOP-BEWERTUNG (98% Match) ⭐
                              </div>
                            )}
                            {index === 6 && (
                              <div className="absolute top-4 left-4 bg-purple-600 text-white text-[10px] font-black px-3 py-1 rounded-full shadow-lg z-10">
                                TREND 2026 🔥
                              </div>
                            )}
                            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-black/40 backdrop-blur-sm">
                              <div className="w-16 h-16 bg-white/20 backdrop-blur-md rounded-full flex items-center justify-center text-white mb-4">
                                <Lock size={32} />
                              </div>
                              <h4 className="text-white font-bold text-xl mb-2">Premium Look</h4>
                              <p className="text-white/80 text-sm mb-6">Schalte alle 9 Styles & Profi-Tipps frei.</p>
                              <button 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleShowPricing('quick_single');
                                }}
                                disabled={isCheckingOut}
                                className="px-6 py-3 bg-[#FF9EBE] text-white rounded-full font-black hover:bg-[#FF9EBE]/90 transition-all flex items-center gap-2 shadow-lg shadow-[#FF9EBE]/20 group-hover:scale-105"
                              >
                                {isCheckingOut ? <Loader2 className="animate-spin" size={18} /> : <Sparkles size={18} />}
                                {result.name} jetzt freischalten
                              </button>
                            </div>
                          </>
                        ) : result.failed ? (
                          <div 
                            onClick={(e) => {
                              e.stopPropagation();
                              retryStyle(index);
                            }}
                            className="w-full h-full flex flex-col items-center justify-center gap-4 p-6 text-center bg-amber-50/30 hover:bg-amber-50/60 active:scale-[0.98] transition-all cursor-pointer border border-[#FF9EBE]/20 rounded-3xl"
                          >
                            <div className="w-12 h-12 rounded-full bg-[#FF9EBE]/10 flex items-center justify-center text-[#FF9EBE]">
                              <Sparkles size={24} className="animate-pulse" />
                            </div>
                            <div className="space-y-3">
                              <p className="text-sm font-medium text-brand-primary leading-snug">
                                Unsere KI ist gerade schwer am arbeiten;)
                              </p>
                              {result.errorReason && (
                                <p className="text-[10px] text-red-500 bg-red-100/60 font-mono py-1 px-2 rounded-lg max-w-full overflow-hidden text-center break-all leading-tight">
                                  {result.errorReason}
                                </p>
                              )}
                              <div className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#FF9EBE] text-white text-[10px] font-black uppercase tracking-widest rounded-xl shadow-md shadow-[#FF9EBE]/20 hover:bg-[#FF9EBE]/90 transition-colors">
                                <RefreshCcw size={10} />
                                Tippe hier zum Neuladen
                              </div>
                            </div>
                          </div>
                        ) : (
                          <>
                            <img 
                              src={`https://picsum.photos/seed/style-unlocked-${index}/600/800?blur=10`} 
                              alt={result.name} 
                              className="w-full h-full object-cover blur-xl grayscale opacity-40" 
                              referrerPolicy="no-referrer"
                            />
                            <div className="absolute top-4 left-4 bg-emerald-600 text-white text-[10px] font-black px-3 py-1 rounded-full shadow-lg z-10 flex items-center gap-1">
                              <Sparkles size={10} />
                              {isThisItemGenerating ? "WIRD ERSTELLT... ⏳" : "FREIGESCHALTET ✨"}
                            </div>
                            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-black/50 backdrop-blur-sm">
                              <div className="w-16 h-16 bg-white/20 backdrop-blur-md rounded-full flex items-center justify-center text-white mb-3 shadow-inner">
                                {isThisItemGenerating ? (
                                  <Loader2 className="animate-spin text-[#FF9EBE]" size={32} />
                                ) : (
                                  <Sparkles size={32} className="text-[#FF9EBE] animate-pulse" />
                                )}
                              </div>
                              <h4 className="text-white font-bold text-xl mb-1">{result.name}</h4>
                              <p className="text-white/80 text-xs mb-5 max-w-[220px]">
                                {isThisItemGenerating 
                                  ? "Dein neuer Style wird erstellt..." 
                                  : "Freigeschaltet – klicke auf 'Jetzt erstellen', um das Bild zu generieren."}
                              </p>
                              {isThisItemGenerating ? (
                                <div className="px-6 py-3.5 bg-white/20 backdrop-blur-md text-white rounded-full font-bold flex items-center gap-2 text-xs uppercase tracking-wider border border-white/20 shadow-lg animate-pulse">
                                  <Loader2 className="animate-spin text-[#FF9EBE]" size={16} />
                                  <span>Dein Bild wird erstellt...</span>
                                </div>
                              ) : (
                                <button 
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleGenerateLockedResult(result, index);
                                  }}
                                  className="px-6 py-3.5 bg-[#FF9EBE] text-white rounded-full font-black hover:bg-[#FF9EBE]/90 active:scale-95 transition-all flex items-center gap-2 shadow-xl shadow-[#FF9EBE]/30 cursor-pointer text-sm tracking-wide"
                                >
                                  <Sparkles size={18} />
                                  Jetzt erstellen
                                </button>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                      <div className="space-y-1">
                        <h3 className="text-xl font-bold">
                          {result.name}
                        </h3>
                        <p className="text-sm text-brand-primary/60 line-clamp-2">
                          {result.suitabilityReason}
                        </p>
                      </div>
                      {index === 0 && (
                        <>
                        {!isPaid && (
                          <motion.div 
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="mt-3 p-4 bg-gradient-to-br from-[#FF9EBE]/15 via-pink-50 to-amber-50/50 rounded-2xl border border-[#FF9EBE]/30 space-y-3 shadow-sm"
                          >
                            <div className="flex items-center gap-1.5 text-[#FF9EBE] text-xs font-black uppercase tracking-wider">
                              <Sparkles size={14} className="animate-pulse" />
                              <span>KI-Analyse-Empfehlung ✨</span>
                            </div>
                            <p className="text-xs text-brand-primary/90 font-medium leading-relaxed">
                              <strong className="font-bold text-brand-primary">Wow, dieser Look steht dir schon richtig gut!</strong> Unsere KI hat deine Gesichtsform analysiert und empfiehlt dir noch 8 weitere perfekt abgestimmte Styles – darunter eine echte Hingucker-Kurzhaarfrisur.
                            </p>

                            {/* List 4 of the actual AI suggested styles */}
                            {results.length > 1 && (
                              <div 
                                onClick={(e) => e.stopPropagation()}
                                className="p-2.5 bg-white/80 backdrop-blur-sm rounded-xl border border-[#FF9EBE]/20 space-y-2 cursor-default"
                              >
                                <span className="text-[10px] font-bold text-brand-primary/70 uppercase tracking-wider block">
                                  In deiner persönlichen Analyse enthalten:
                                </span>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                  {results.slice(1, 5).map((res, i) => (
                                    <div key={res.id || i} className="flex items-center gap-2 text-xs font-semibold text-brand-primary/90 bg-white p-2 rounded-lg border border-black/5 shadow-2xs">
                                      <div className="p-1 rounded-full bg-[#FF9EBE]/15 text-[#FF9EBE] shrink-0">
                                        <Lock size={12} />
                                      </div>
                                      <span className="truncate">{res.name}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {(!isPremium && userPlan !== 'single') && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleShowPricing('quick_single');
                                }}
                                className="w-full mt-2 py-3 px-4 bg-gradient-to-r from-[#FF9EBE] to-[#ff75a0] hover:from-[#ff88af] hover:to-[#ff5c8e] text-white font-black text-xs lg:text-sm uppercase tracking-wider rounded-xl shadow-md shadow-[#FF9EBE]/30 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] group"
                              >
                                <Sparkles size={15} className="group-hover:rotate-12 transition-transform" />
                                <span>Complete Style Report (6,99€) – Inkl. 24h Studio-Tagespass</span>
                                <ChevronRight size={15} className="group-hover:translate-x-0.5 transition-transform" />
                              </button>
                            )}
                          </motion.div>
                        )}

                        {/* BONUS BOX: Haaranalyse, Pflegetipps & 3 Farbtipps */}
                        {!isPaid ? (
                          <motion.div 
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.15 }}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleShowPricing('quick_single');
                            }}
                            className="mt-3 p-5 bg-gradient-to-br from-pink-500/10 via-purple-500/10 to-amber-500/10 rounded-2xl border-2 border-[#FF9EBE] space-y-4 shadow-lg text-left cursor-pointer group hover:scale-[1.01] transition-all relative overflow-hidden"
                          >
                            {/* Floating Top Badge */}
                            <div className="flex items-center justify-between border-b border-black/5 pb-3">
                              <div className="flex items-center gap-2">
                                <div className="p-2 rounded-xl bg-[#FF9EBE] text-white shadow-md shadow-[#FF9EBE]/30 group-hover:rotate-12 transition-transform">
                                  <Sparkles size={16} />
                                </div>
                                <div>
                                  <span className="text-[10px] font-black uppercase tracking-widest text-[#FF9EBE] flex items-center gap-1">
                                    <Lock size={10} /> Bonus-Analyse (Gesperrt)
                                  </span>
                                  <h4 className="text-sm font-bold text-brand-primary">
                                    Haaranalyse, Pflegetipps & 3 Farbtipps
                                  </h4>
                                </div>
                              </div>
                              <span className="px-3 py-1 bg-[#FF9EBE] text-white rounded-full text-[10px] font-black uppercase tracking-wider shadow-sm animate-pulse">
                                Inklusive
                              </span>
                            </div>

                            {/* Blurred Teaser preview with lock overlay */}
                            <div className="relative rounded-xl overflow-hidden p-4 bg-white/70 backdrop-blur-md border border-[#FF9EBE]/30 space-y-3">
                              <div className="filter blur-[3px] select-none pointer-events-none space-y-2 opacity-60">
                                <div className="flex items-center gap-2 text-xs font-bold text-brand-primary">
                                  <Scissors size={14} className="text-[#FF9EBE]" />
                                  <span>Haarstruktur-Analyse deines Fotos</span>
                                </div>
                                <p className="text-xs text-brand-primary/80">
                                  Feines, glattes Haar mit mittlerer Dichte & Glanz.
                                </p>
                                <div className="space-y-1 pt-1">
                                  <div className="h-4 bg-[#FF9EBE]/20 rounded w-3/4"></div>
                                  <div className="h-4 bg-[#FF9EBE]/20 rounded w-2/3"></div>
                                  <div className="h-4 bg-[#FF9EBE]/20 rounded w-5/6"></div>
                                </div>
                              </div>

                              {/* Lock CTA overlay over teaser */}
                              <div className="absolute inset-0 bg-white/60 backdrop-blur-[2px] flex flex-col items-center justify-center p-4 text-center">
                                <div className="w-10 h-10 rounded-full bg-[#FF9EBE] text-white flex items-center justify-center shadow-lg mb-2 group-hover:scale-110 transition-transform">
                                  <Lock size={18} />
                                </div>
                                <p className="text-xs font-black text-brand-primary uppercase tracking-wider mb-1">
                                  Freischalten nach Bezahlung ✨
                                </p>
                                <p className="text-[11px] text-brand-primary/70 max-w-[240px] leading-tight mb-3 font-medium">
                                  Erhalte deine persönliche Haarstruktur-Einschätzung, 3 KI-Pflegetipps & 3 Farbtipps inkl. Begründung.
                                </p>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleShowPricing('quick_single');
                                  }}
                                  className="px-5 py-2.5 bg-gradient-to-r from-[#FF9EBE] to-[#ff75a0] text-white rounded-full text-xs font-black uppercase tracking-wider shadow-md shadow-[#FF9EBE]/30 hover:scale-105 active:scale-95 transition-all flex items-center gap-1.5"
                                >
                                  <Sparkles size={14} />
                                  <span>Inklusive Bonus-Analyse freischalten</span>
                                  <ChevronRight size={14} />
                                </button>
                              </div>
                            </div>
                          </motion.div>
                        ) : (
                          hairAnalysis && (
                            <motion.div 
                              initial={{ opacity: 0, y: 10 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ delay: 0.15 }}
                              onClick={(e) => e.stopPropagation()}
                              className="mt-3 p-5 bg-gradient-to-br from-white via-pink-50/50 to-purple-50/30 rounded-2xl border-2 border-[#FF9EBE]/40 space-y-4 shadow-sm text-left cursor-default"
                            >
                              {/* Header Badge */}
                              <div className="flex items-center justify-between border-b border-black/5 pb-3">
                                <div className="flex items-center gap-2">
                                  <div className="p-2 rounded-xl bg-[#FF9EBE] text-white shadow-sm shadow-[#FF9EBE]/20">
                                    <Sparkles size={16} />
                                  </div>
                                  <div>
                                    <span className="text-[10px] font-black uppercase tracking-widest text-[#FF9EBE] block">
                                      Bonus-Analyse ✨
                                    </span>
                                    <h4 className="text-sm font-bold text-brand-primary">
                                      Haaranalyse & Pflegetipps
                                    </h4>
                                  </div>
                                </div>
                                <span className="px-2.5 py-1 bg-[#FF9EBE]/15 text-[#FF9EBE] rounded-full text-[10px] font-black uppercase tracking-wider">
                                  Freigeschaltet
                                </span>
                              </div>

                              {/* Section 1: Haarstruktur Beobachtung */}
                              {hairAnalysis.structureAndHealthSummary && (
                                <div className="p-3 bg-white/90 rounded-xl border border-black/5 space-y-1">
                                  <div className="flex items-center gap-1.5 text-xs font-bold text-brand-primary">
                                    <Scissors size={14} className="text-[#FF9EBE]" />
                                    <span>Haarstruktur auf deinem Foto:</span>
                                  </div>
                                  <p className="text-xs text-brand-primary/80 leading-relaxed font-medium">
                                    {hairAnalysis.structureAndHealthSummary}
                                  </p>
                                </div>
                              )}

                              {/* Section 2: 3 Pflegetipps */}
                              {hairAnalysis.careTips && hairAnalysis.careTips.length > 0 && (
                                <div className="space-y-2">
                                  <h5 className="text-xs font-bold text-brand-primary flex items-center gap-1.5">
                                    <Lightbulb size={14} className="text-amber-500" />
                                    <span>3 KI-Pflegetipps für dich:</span>
                                  </h5>
                                  <div className="space-y-1.5">
                                    {hairAnalysis.careTips.map((tip, idx) => (
                                      <div key={idx} className="flex items-start gap-2.5 p-2.5 bg-white rounded-xl border border-black/5 text-xs text-brand-primary/90 font-medium shadow-2xs">
                                        <span className="w-5 h-5 rounded-full bg-[#FF9EBE]/15 text-[#FF9EBE] font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                                          {idx + 1}
                                        </span>
                                        <span className="leading-snug">{tip}</span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {/* Section 3: 3 Farbtipps */}
                              {hairAnalysis.colorTips && hairAnalysis.colorTips.length > 0 && (
                                <div className="space-y-2 pt-1">
                                  <h5 className="text-xs font-bold text-brand-primary flex items-center gap-1.5">
                                    <Sun size={14} className="text-[#FF9EBE]" />
                                    <span>3 Farbtipps, die ideal zu dir passen:</span>
                                  </h5>
                                  <div className="grid grid-cols-1 gap-2">
                                    {hairAnalysis.colorTips.map((color, idx) => (
                                      <div key={idx} className="p-3 bg-white rounded-xl border border-black/5 space-y-1 shadow-2xs">
                                        <div className="flex items-center gap-2">
                                          <span 
                                            className="w-4 h-4 rounded-full border border-black/10 shadow-sm shrink-0" 
                                            style={{ backgroundColor: color.colorHex || '#FF9EBE' }} 
                                          />
                                          <span className="text-xs font-bold text-brand-primary">{color.colorName}</span>
                                        </div>
                                        <p className="text-[11px] text-brand-primary/70 leading-relaxed pl-6">
                                          {color.whyItSuits}
                                        </p>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {/* Disclaimer Note */}
                              <div className="pt-2 border-t border-black/5 flex items-start gap-2 text-[10px] text-brand-primary/50 leading-normal">
                                <Info size={12} className="shrink-0 mt-0.5 text-brand-primary/40" />
                                <span>
                                  {hairAnalysis.disclaimer || "Hinweis: Dies ist keine medizinische oder dermatologische Analyse, sondern eine visuelle Stil- & Pflegeberatung auf Basis deines Fotos."}
                                </span>
                              </div>
                            </motion.div>
                          )
                        )}
                        </>
                      )}
                      </motion.div>

                      {/* Place Styling Studio directly under the 1st result card & Bonus-Analyse */}
                      {index === 0 && (
                        <div onClick={(e) => e.stopPropagation()} className="col-span-1 sm:col-span-2 lg:col-span-3 my-4">
                          <motion.div 
                            id="interactive-styling-studio"
                            initial={{ opacity: 0, y: 30 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="bg-white rounded-[3rem] p-4 sm:p-8 lg:p-10 border border-black/5 shadow-2xl space-y-6"
                          >
                            <div className="text-center space-y-3 max-w-2xl mx-auto pt-2">
                              <div className="inline-flex items-center gap-2 bg-[#FF9EBE]/10 text-[#FF9EBE] px-4 py-1.5 rounded-full text-xs font-black uppercase tracking-widest border border-[#FF9EBE]/20">
                                <Sparkles size={14} />
                                <span>INTERAKTIVES STYLING STUDIO</span>
                              </div>
                              <h2 className="text-2xl sm:text-3xl font-serif font-bold text-brand-primary">
                                Wunschfrisuren &amp; Farben direkt interaktiv an dir testen
                              </h2>
                              <p className="text-xs sm:text-sm text-brand-primary/70 leading-relaxed">
                                Wähle beliebige Längen, Farben und Färbetechniken aus und sieh die Skizze in Echtzeit auf deiner Gesichtsform.
                              </p>
                            </div>

                            {customResults.length > 0 && (
                              <div className="space-y-6 bg-[#FF9EBE]/5 border border-[#FF9EBE]/20 p-6 sm:p-8 rounded-[2.5rem]">
                                <div className="flex items-center justify-between">
                                  <div>
                                    <h3 className="text-xl sm:text-2xl font-serif font-bold italic text-brand-primary">Deine Studio Ergebnisse ({customResults.length})</h3>
                                    <p className="text-brand-primary/60 text-xs">Klicke auf ein Bild, um Details und Friseur-Tipps zu sehen.</p>
                                  </div>
                                  <button onClick={() => setCustomResults([])} className="text-[10px] font-black text-brand-primary/20 uppercase tracking-[0.2em] hover:text-red-500 transition-colors">Ergebnisse leeren</button>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                                  {customResults.map((res) => (
                                    <motion.div 
                                      key={res.id} 
                                      initial={{ opacity: 0, scale: 0.9 }}
                                      animate={{ opacity: 1, scale: 1 }}
                                      onClick={() => setSelectedResult(res)} 
                                      className="group cursor-pointer bg-white p-3.5 rounded-[2rem] border border-black/5 shadow-md hover:shadow-xl transition-all"
                                    >
                                      <div className="aspect-[3/4] rounded-[1.4rem] overflow-hidden shadow-md bg-black/5 relative">
                                        <img src={res.imageUrl || undefined} alt={res.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" referrerPolicy="no-referrer" />
                                        <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                          <span className="px-4 py-2 bg-white text-brand-primary text-xs font-black rounded-full uppercase tracking-widest shadow-lg">Ansehen</span>
                                        </div>
                                      </div>
                                      <div className="p-3">
                                        <h4 className="font-black italic text-brand-primary truncate text-base">{res.name}</h4>
                                      </div>
                                    </motion.div>
                                  ))}
                                </div>
                              </div>
                            )}

                            <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-[2.5rem] overflow-hidden border border-black/5 shadow-inner min-h-[650px]">
                              <StylingStudio 
                                image={image}
                                onTryOn={handleStudioTryOn}
                                isGenerating={isGenerating}
                                onImageUpload={handleStylingStudioImageUpload}
                                avatarSketch={avatarSketch}
                                isPremium={canUseStudio}
                                preGeneratedSketches={{ ...templateSketches, ...hairstyleSketches }}
                                onCategoryChange={setActiveCategory}
                                isGeneratingBackground={isGeneratingBackground}
                                onCheckout={handleCheckout}
                                onShowPricing={() => handleShowPricing('styling_studio')}
                                onOpenLegalModal={setActiveLegalModal}
                                isAutoGeneratingFromStripe={isAutoGeneratingFromStripe}
                                stripeGenerationError={stripeGenerationError}
                                onClearStripeError={() => setStripeGenerationError(null)}
                                userName={user?.displayName?.split(' ')[0] || null}
                                isCheckingOut={isCheckingOut}
                              />
                            </div>
                          </motion.div>
                        </div>
                      )}
                    </React.Fragment>
                  );
                })}
              {results.length < 4 && renderStylingStudioCard()}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Footer */}
      <footer className="py-12 px-4 md:px-8 bg-white border-t border-black/5">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-8">
          <div className="flex items-center gap-3 opacity-60 hover:opacity-100 transition-opacity duration-300">
            <div className="w-10 h-10 bg-brand-primary rounded-xl flex items-center justify-center text-[#FF9EBE] shadow-lg">
              <Scissors size={20} />
            </div>
            <div className="flex flex-col -gap-1 text-left">
              <div className="flex items-baseline gap-0.5">
                <span className="text-lg font-serif font-bold tracking-tight text-brand-primary">Frisuren</span>
                <span className="text-lg font-sans font-light text-[#FF9EBE] italic">.ai</span>
              </div>
              <span className="text-[7px] font-black tracking-[0.2em] text-brand-primary uppercase -mt-0.5">AI Styling Studio</span>
            </div>
          </div>
          
          <div className="flex flex-wrap justify-center gap-6 md:gap-10">
            <button onClick={() => { setSupportInitialCategory('general'); setShowSupportModal(true); }} className="text-xs font-bold uppercase tracking-widest text-[#FF9EBE] hover:underline transition-colors shrink-0">Support & Kontakt</button>
            <button onClick={() => { window.history.pushState({}, '', '/frisuren-simulator'); setCurrentPath('/frisuren-simulator'); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="text-xs font-bold uppercase tracking-widest text-brand-primary/60 hover:text-[#FF9EBE] transition-colors">Frisuren Simulator</button>
            <button onClick={() => { window.history.pushState({}, '', '/frisuren-auf-foto-testen'); setCurrentPath('/frisuren-auf-foto-testen'); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="text-xs font-bold uppercase tracking-widest text-brand-primary/60 hover:text-[#FF9EBE] transition-colors">Frisuren auf Foto testen</button>
            <button onClick={() => { window.history.pushState({}, '', '/kostenlos-frisuren-testen'); setCurrentPath('/kostenlos-frisuren-testen'); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="text-xs font-bold uppercase tracking-widest text-brand-primary/60 hover:text-[#FF9EBE] transition-colors">Kostenlos Frisuren testen</button>
            <button onClick={() => { window.history.pushState({}, '', '/frisuren-online-testen-ohne-app'); setCurrentPath('/frisuren-online-testen-ohne-app'); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="text-xs font-bold uppercase tracking-widest text-brand-primary/60 hover:text-[#FF9EBE] transition-colors">Online testen (Ohne App)</button>
            <button onClick={() => { window.history.pushState({}, '', '/test-welche-frisur-passt-zu-mir'); setCurrentPath('/test-welche-frisur-passt-zu-mir'); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="text-xs font-bold uppercase tracking-widest text-brand-primary/60 hover:text-[#FF9EBE] transition-colors">Frisuren Test</button>
            <button onClick={() => { window.history.pushState({}, '', '/kostenlose-frisuren-app'); setCurrentPath('/kostenlose-frisuren-app'); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="text-xs font-bold uppercase tracking-widest text-brand-primary/60 hover:text-[#FF9EBE] transition-colors">Kostenlose Frisuren App</button>
            <button onClick={() => { window.history.pushState({}, '', '/frisuren-am-bildschirm-ausprobieren'); setCurrentPath('/frisuren-am-bildschirm-ausprobieren'); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="text-xs font-bold uppercase tracking-widest text-brand-primary/60 hover:text-[#FF9EBE] transition-colors">Frisuren testen</button>
            <button onClick={() => setActiveLegalModal('about')} className="text-xs font-bold uppercase tracking-widest text-brand-primary/40 hover:text-[#FF9EBE] transition-colors">Über uns</button>
            <button onClick={() => setActiveLegalModal('impressum')} className="text-xs font-bold uppercase tracking-widest text-brand-primary/40 hover:text-[#FF9EBE] transition-colors">Impressum</button>
            <button onClick={() => setActiveLegalModal('datenschutz')} className="text-xs font-bold uppercase tracking-widest text-brand-primary/40 hover:text-[#FF9EBE] transition-colors">Datenschutz</button>
            <button onClick={() => setActiveLegalModal('agb')} className="text-xs font-bold uppercase tracking-widest text-brand-primary/40 hover:text-[#FF9EBE] transition-colors">AGB</button>
            <button onClick={() => setActiveLegalModal('widerruf')} className="text-xs font-bold uppercase tracking-widest text-brand-primary/40 hover:text-[#FF9EBE] transition-colors">Widerruf</button>
          </div>

          <p className="text-xs text-brand-primary/30 font-medium">
            © 2026 Frisuren.ai AI Solutions. Alle Rechte vorbehalten.
          </p>
        </div>
      </footer>

      {/* Legal Modals */}
      <LegalModal 
        isOpen={activeLegalModal === 'about'} 
        onClose={() => setActiveLegalModal(null)} 
        title="Über uns – die KI-Frisuren-App aus München" 
        icon={<Sparkles size={24} />}
        content={<AboutContent onCtaClick={() => {
          setActiveLegalModal(null);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }} />}
      />

      <LegalModal 
        isOpen={activeLegalModal === 'impressum'} 
        onClose={() => setActiveLegalModal(null)} 
        title="Impressum" 
        icon={<FileText size={24} />}
        content={<ImpressumContent />}
      />
      <LegalModal 
        isOpen={activeLegalModal === 'datenschutz'} 
        onClose={() => setActiveLegalModal(null)} 
        title="Datenschutzerklärung" 
        icon={<Shield size={24} />}
        content={<DatenschutzContent />}
      />
      <LegalModal 
        isOpen={activeLegalModal === 'agb'} 
        onClose={() => setActiveLegalModal(null)} 
        title="Allgemeine Geschäftsbedingungen" 
        icon={<Scale size={24} />}
        content={<AGBContent />}
      />
      <LegalModal 
        isOpen={activeLegalModal === 'widerruf'} 
        onClose={() => setActiveLegalModal(null)} 
        title="Widerrufsbelehrung" 
        icon={<RefreshCcw size={24} />}
        content={<WiderrufContent />}
      />

      {/* Cookie Banner */}
      <CookieBanner />
      
      {/* Account Deletion Confirmation Modal */}
      <AnimatePresence>
        {showDeleteConfirm && (
          <div className="fixed inset-0 z-[300] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => {
                if (!isDeletingAccount) {
                  setShowDeleteConfirm(false);
                  setDeleteConfirmationText('');
                }
              }}
              className="absolute inset-0 bg-black/80 backdrop-blur-md"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-md bg-white rounded-[2.5rem] shadow-2xl overflow-hidden"
            >
              <div className="p-8 md:p-10 space-y-8 text-center text-brand-primary">
                <div className="w-20 h-20 bg-red-50 text-red-500 rounded-3xl flex items-center justify-center mx-auto mb-6">
                  <AlertTriangle size={40} />
                </div>
                
                <div className="space-y-4">
                  <h3 className="text-2xl font-serif font-bold italic">Bist du dir sicher?</h3>
                  <p className="text-sm leading-relaxed opacity-60">
                    Diese Aktion ist <span className="font-bold text-red-500 italic">unwiderruflich</span>. 
                    Dein Konto, alle gespeicherten Frisuren, deine Galerie und deine Umfragen werden 
                    <span className="font-bold"> dauerhaft gelöscht</span>. 
                    Deine Daten können nicht wiederhergestellt werden.
                  </p>
                </div>

                <div className="space-y-4 pt-4">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase tracking-[0.2em] opacity-40">Tippe "LÖSCHEN" zur Bestätigung</label>
                    <input 
                      type="text" 
                      value={deleteConfirmationText}
                      onChange={(e) => setDeleteConfirmationText(e.target.value)}
                      placeholder="LÖSCHEN"
                      className="w-full px-6 py-4 bg-red-50 border-2 border-red-100 rounded-2xl focus:ring-4 focus:ring-red-500/10 transition-all outline-none text-center font-black tracking-widest text-red-600 placeholder:text-red-200"
                    />
                  </div>

                  <div className="flex flex-col gap-3">
                    <button 
                      onClick={handleDeleteAccount}
                      disabled={deleteConfirmationText !== 'LÖSCHEN' || isDeletingAccount}
                      className="w-full py-4 bg-red-500 text-white rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-red-600 transition-all shadow-xl shadow-red-500/20 disabled:opacity-30 disabled:shadow-none flex items-center justify-center gap-2"
                    >
                      {isDeletingAccount ? <Loader2 className="animate-spin" size={18} /> : <Trash2 size={18} />}
                      Konto Endgültig Löschen
                    </button>
                    <button 
                      onClick={() => {
                        setShowDeleteConfirm(false);
                        setDeleteConfirmationText('');
                      }}
                      disabled={isDeletingAccount}
                      className="w-full py-4 bg-black/5 text-brand-primary rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-black/10 transition-all"
                    >
                      Abbrechen
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Admin Dashboard */}
      <AnimatePresence>
        {showAdminDashboard && (
          <motion.div
            initial={{ opacity: 0, scale: 1.05 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.05 }}
            className="fixed inset-0 z-[300]"
          >
            <AdminDashboard onClose={() => setShowAdminDashboard(false)} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Support & Kontakt Modal */}
      <AnimatePresence>
        {showSupportModal && (
          <SupportModal 
            onClose={() => setShowSupportModal(false)} 
            user={user}
            userData={userData}
            initialCategory={supportInitialCategory}
          />
        )}
      </AnimatePresence>

      {/* Detail Modal */}
      <AnimatePresence>
        {selectedResult && (
          <div className="fixed inset-0 z-[100] overflow-y-auto flex items-center justify-center p-4 md:p-8 bg-black/80 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedResult(null)}
              className="fixed inset-0 cursor-default"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-5xl max-h-[90vh] md:max-h-[85vh] bg-white rounded-[1.5rem] md:rounded-[2.5rem] overflow-hidden shadow-2xl flex flex-col md:flex-row my-auto z-10"
            >
              <div 
                onClick={(e) => {
                  e.stopPropagation();
                  if (selectedResult.imageUrl) {
                    setIsFullscreenImageOpen(true);
                  }
                }}
                className="w-full md:w-1/2 h-64 md:h-auto min-h-[250px] relative cursor-zoom-in group/img overflow-hidden bg-black/5 shrink-0"
              >
                {selectedResult.imageUrl ? (
                  <img 
                    src={selectedResult.imageUrl} 
                    alt={selectedResult.name || "Frisur"} 
                    className="w-full h-full object-cover transition-transform duration-500 group-hover/img:scale-105" 
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center space-y-3 bg-gray-50">
                    <Sparkles className="text-[#FF9EBE] animate-pulse" size={40} />
                    <p className="text-sm font-bold text-brand-primary/60">Vorschau wird geladen...</p>
                  </div>
                )}
                
                {/* Desktop Hover Visual Tip Overlay */}
                {selectedResult.imageUrl && (
                  <div className="absolute inset-0 bg-black/0 hover:bg-black/20 transition-colors hidden md:flex items-center justify-center pointer-events-none group-hover/img:pointer-events-auto">
                    <div className="opacity-0 group-hover/img:opacity-100 bg-black/60 backdrop-blur-md text-white px-5 py-2.5 rounded-full flex items-center gap-2 text-xs font-bold tracking-wider uppercase transition-opacity shadow-lg">
                      <Maximize2 size={14} className="text-[#FF9EBE]" />
                      <span>Vergrößern</span>
                    </div>
                  </div>
                )}

                {/* Mobile visual cue */}
                {selectedResult.imageUrl && (
                  <div className="absolute bottom-4 left-4 md:hidden bg-black/30 backdrop-blur-md text-white p-2 rounded-full pointer-events-none flex items-center gap-1">
                    <Maximize2 size={14} className="text-[#FF9EBE]" />
                    <span className="text-[10px] font-bold uppercase tracking-wider pr-1">Tippen für Vollbild</span>
                  </div>
                )}

                <div className="absolute top-6 right-6 flex gap-3 md:hidden">
                  <button 
                    onClick={(e) => {
                      e.stopPropagation();
                      if (selectedResult.imageUrl) {
                        handleDownload(selectedResult.imageUrl, selectedResult.name);
                      }
                    }}
                    className="w-10 h-10 bg-white/20 backdrop-blur-md rounded-full flex items-center justify-center text-white hover:bg-white/40 transition-colors"
                  >
                    <Download size={20} />
                  </button>
                  <button 
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedResult(null);
                    }}
                    className="w-10 h-10 bg-white/20 backdrop-blur-md rounded-full flex items-center justify-center text-white hover:bg-white/40 transition-colors"
                    title="Schließen"
                  >
                    <X size={20} />
                  </button>
                </div>
                <button 
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedResult(null);
                  }}
                  className="absolute top-6 left-6 w-10 h-10 bg-white/20 backdrop-blur-md rounded-full flex items-center justify-center text-white hover:bg-white/40 transition-colors md:hidden"
                >
                  <ChevronRight className="rotate-180" size={24} />
                </button>
              </div>

              <div className="w-full md:w-1/2 p-6 md:p-10 overflow-y-auto space-y-8">
                <div className="flex flex-col sm:flex-row justify-between items-start gap-6">
                  <div className="space-y-2 w-full sm:w-auto">
                    <div className="flex items-center gap-3 flex-wrap">
                      <div className="flex items-center gap-2 text-[#FF9EBE] shrink-0">
                        <Star size={20} className="fill-[#FF9EBE]" />
                        <span className="font-bold text-lg">{selectedResult.rating ?? 95}% Match</span>
                      </div>
                      {selectedResult.emotionalEnhancer && (
                        <span className="text-sm font-bold text-[#FF9EBE] italic bg-[#FF9EBE]/10 px-3 py-1 rounded-full whitespace-normal">
                          {selectedResult.emotionalEnhancer}
                        </span>
                      )}
                    </div>
                    <h2 className="text-3xl md:text-4xl font-serif font-bold break-words">{selectedResult.name || "Frisuren-Style"}</h2>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <button 
                      onClick={() => generatePDF(selectedResult)}
                      className="hidden md:flex w-12 h-12 bg-brand-primary/5 text-brand-primary rounded-full items-center justify-center hover:bg-brand-primary/10 transition-colors"
                      title="Profi-Guide als PDF laden"
                    >
                      <FileText size={20} />
                    </button>
                    <button 
                      onClick={() => saveResult(selectedResult)}
                      disabled={isSaving === selectedResult.id}
                      className={`hidden md:flex w-12 h-12 bg-brand-primary/5 rounded-full items-center justify-center hover:bg-brand-primary/10 transition-colors ${isResultSaved(selectedResult.id) ? 'text-[#FF9EBE]' : 'text-brand-primary'}`}
                      title="Look speichern"
                    >
                      {isSaving === selectedResult.id ? <Loader2 className="animate-spin" size={20} /> : isResultSaved(selectedResult.id) ? <BookmarkCheck size={20} /> : <Bookmark size={20} />}
                    </button>
                    <button 
                      onClick={() => {
                        if (selectedResult.imageUrl) {
                          handleDownload(selectedResult.imageUrl, selectedResult.name);
                        }
                      }}
                      className="hidden md:flex w-12 h-12 bg-[#FF9EBE]/10 text-[#FF9EBE] rounded-full items-center justify-center hover:bg-[#FF9EBE]/20 transition-colors"
                      title="Bild herunterladen"
                    >
                      <Download size={20} />
                    </button>
                    <button 
                      onClick={() => setSelectedResult(null)}
                      className="hidden md:flex w-12 h-12 bg-black/5 rounded-full items-center justify-center hover:bg-black/10 transition-colors"
                      title="Schließen"
                    >
                      <X size={20} />
                    </button>
                  </div>
                </div>

                {/* Mobile-only Action Buttons */}
                <div className="grid grid-cols-2 gap-3 w-full md:hidden">
                  <button
                    onClick={() => generatePDF(selectedResult)}
                    className="flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl bg-[#FF9EBE]/5 text-brand-primary border border-brand-primary/5 hover:bg-brand-primary/5 active:scale-[0.98] transition-all font-bold text-sm"
                  >
                    <FileText size={18} className="text-[#FF9EBE]" />
                    <span>Profi-Guide (PDF)</span>
                  </button>
                  
                  <button
                    onClick={() => {
                      if (selectedResult.imageUrl) {
                        handleDownload(selectedResult.imageUrl, selectedResult.name);
                      }
                    }}
                    className="flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl bg-[#FF9EBE]/10 text-[#FF9EBE] hover:bg-[#FF9EBE]/20 active:scale-[0.98] transition-all font-bold text-sm"
                  >
                    <Download size={18} />
                    <span>Bild sichern</span>
                  </button>
                  
                  <button
                    onClick={() => saveResult(selectedResult)}
                    disabled={isSaving === selectedResult.id}
                    className={`col-span-2 flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl bg-black/5 text-brand-primary hover:bg-black/10 active:scale-[0.98] transition-all font-bold text-sm ${isResultSaved(selectedResult.id) ? 'text-[#FF9EBE] bg-[#FF9EBE]/5 border border-[#FF9EBE]/10' : ''}`}
                  >
                    {isSaving === selectedResult.id ? (
                      <Loader2 className="animate-spin" size={18} />
                    ) : isResultSaved(selectedResult.id) ? (
                      <BookmarkCheck size={18} className="text-[#FF9EBE]" />
                    ) : (
                      <Bookmark size={18} />
                    )}
                    <span>{isResultSaved(selectedResult.id) ? 'Look im Profil gesichert' : 'Look in "Meine Looks" speichern'}</span>
                  </button>
                </div>

                <div className="space-y-6">
                  {selectedResult.suitabilityReason && (
                    <section className="space-y-3">
                      <h4 className="text-xs font-bold uppercase tracking-widest text-brand-primary/40">Warum dieser Style?</h4>
                      <p className="text-brand-primary/80 leading-relaxed">{selectedResult.suitabilityReason}</p>
                    </section>
                  )}

                  {selectedResult.description && (
                    <section className="space-y-3">
                      <h4 className="text-xs font-bold uppercase tracking-widest text-brand-primary/40">Beschreibung</h4>
                      <p className="text-brand-primary/80 leading-relaxed">{selectedResult.description}</p>
                    </section>
                  )}

                  {selectedResult.barberInstructions && (
                    <div className="p-6 bg-[#FF9EBE]/5 rounded-3xl border border-[#FF9EBE]/20 space-y-4">
                      <div className="flex items-center gap-3 text-[#FF9EBE]">
                        <Scissors size={20} />
                        <h4 className="font-bold">Anweisungen für den Friseur</h4>
                      </div>
                      <p className="text-brand-primary/90 text-sm leading-relaxed italic">
                        "{selectedResult.barberInstructions}"
                      </p>
                    </div>
                  )}

                  {/* Recommended Products */}
                  {Array.isArray(selectedResult.recommendedProducts) && selectedResult.recommendedProducts.length > 0 && (
                    <section className="space-y-4">
                      <div className="flex items-center gap-2 text-brand-primary/60">
                        <ShoppingBag size={18} />
                        <h4 className="text-xs font-bold uppercase tracking-widest">Empfohlene Produkte</h4>
                      </div>
                      <div className="grid gap-4">
                        {selectedResult.recommendedProducts.map((product, i) => {
                          if (!product) return null;
                          const productName = typeof product === 'string' ? product : product.name || 'Empfohlenes Produkt';
                          const productType = typeof product === 'object' && product.type ? product.type : 'Pflege';
                          const productReason = typeof product === 'object' && product.reason ? product.reason : '';

                          return (
                            <div key={`${selectedResult.id}-product-${i}`} className="flex items-start gap-4 p-4 rounded-2xl bg-black/5 border border-black/5 relative overflow-hidden group">
                              <div className="absolute top-0 right-0 bg-black/5 px-2 py-0.5 text-[8px] font-bold uppercase tracking-widest text-brand-primary/40">
                                Werbelink
                              </div>
                              <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center shrink-0 shadow-sm">
                                <Sparkles size={18} className="text-[#FF9EBE]" />
                              </div>
                              <div className="space-y-1">
                                <p className="font-bold text-sm">{productName} <span className="text-xs font-normal opacity-50">({productType})</span></p>
                                {productReason && <p className="text-xs text-brand-primary/60">{productReason}</p>}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {/* Viral Loop Section */}
                  <section className="pt-6 border-t border-black/5 space-y-6">
                    <div className="flex flex-col items-center gap-4 text-center p-6 bg-emerald-50 rounded-[2.5rem] border border-emerald-100">
                      <div className="w-12 h-12 bg-emerald-500 text-white rounded-full flex items-center justify-center shadow-lg animate-bounce">
                        <Users size={24} />
                      </div>
                      <div className="space-y-2">
                        <h4 className="font-bold text-lg text-emerald-950">Lass deine Freunde entscheiden! 🗳️</h4>
                        <p className="text-sm text-emerald-900/60 max-w-sm mx-auto">
                          Unsicher? Erstelle eine Umfrage mit all deinen Looks und lass deine Freunde abstimmen, welche Frisur dir am besten steht.
                        </p>
                      </div>
                      <button 
                        onClick={() => {
                          if (selectedResult) {
                            if (!user) {
                              setPendingTab('polls');
                              setShowLoginModal(true);
                            } else {
                              setPollInitialSelectedIds([selectedResult.id]);
                              setShowPollCreator(true);
                              setSelectedResult(null);
                            }
                          }
                        }}
                        disabled={isCreatingPoll}
                        className="w-full py-4 bg-emerald-600 text-white rounded-2xl font-bold hover:bg-emerald-700 transition-all shadow-lg flex items-center justify-center gap-2"
                      >
                        {isCreatingPoll ? <Loader2 className="animate-spin" size={18} /> : <Users size={18} />}
                        Umfrage starten & Link teilen
                      </button>
                      {pollShareUrl && (
                        <div className="w-full p-3 bg-white border border-emerald-200 rounded-xl text-[10px] break-all font-mono text-emerald-900/40">
                          {pollShareUrl}
                        </div>
                      )}

                      <div className="pt-4 border-t border-emerald-200/50 w-full">
                        <p className="text-[10px] font-bold text-emerald-900/40 uppercase tracking-widest mb-3">Oder direkt posten:</p>
                        <button 
                          onClick={() => handleCreateInstagramStory(selectedResult!)}
                          className="w-full py-4 bg-white text-emerald-600 border-2 border-emerald-600 rounded-2xl font-bold hover:bg-emerald-50 transition-all flex items-center justify-center gap-2"
                        >
                          <Share2 size={18} />
                          Story-Bild erstellen (Vorher/Nachher) 📸
                        </button>
                      </div>
                    </div>
                  </section>

                  {!user && (
                    <div className="p-8 bg-black text-white rounded-[2rem] space-y-4 text-center">
                      <Bookmark className="mx-auto text-[#FF9EBE]" size={32} />
                      <div className="space-y-1">
                        <h4 className="font-bold text-xl">Diesen Look speichern?</h4>
                        <p className="text-white/60 text-sm">Melde dich an, um deine Favoriten dauerhaft in deiner persönlichen Galerie zu sichern.</p>
                      </div>
                      <button 
                        onClick={() => {
                          setIsRegistering(true);
                          setShowLoginModal(true);
                        }}
                        className="w-full py-3 bg-white text-black rounded-xl font-bold hover:bg-white/90 transition-all flex items-center justify-center gap-2"
                      >
                        <User size={18} />
                        Anmelden & Speichern
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Fullscreen Image Lightbox Modal */}
      <AnimatePresence>
        {isFullscreenImageOpen && selectedResult && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/95 backdrop-blur-md p-4 md:p-12">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsFullscreenImageOpen(false)}
              className="absolute inset-0 cursor-zoom-out"
            />
            
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative max-w-full max-h-full flex flex-col items-center justify-center z-10"
            >
              <img
                src={selectedResult.imageUrl || undefined}
                alt={selectedResult.name}
                className="max-w-full max-h-[80vh] md:max-h-[85vh] object-contain rounded-2xl md:rounded-[2rem] shadow-2xl select-none"
                referrerPolicy="no-referrer"
              />
              
              <div className="mt-4 text-center text-white">
                <h4 className="font-bold text-lg md:text-xl">{selectedResult.name}</h4>
              </div>

              {/* Action Floating Buttons inside Lightbox */}
              <div className="absolute -top-16 md:top-4 right-0 md:right-4 flex gap-3 z-20">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDownload(selectedResult.imageUrl, selectedResult.name);
                  }}
                  className="w-12 h-12 bg-white/10 hover:bg-white/20 hover:text-[#FF9EBE] active:scale-95 text-white backdrop-blur-md rounded-full flex items-center justify-center transition-all shadow-lg border border-white/10"
                  title="Bild sichern"
                >
                  <Download size={22} />
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsFullscreenImageOpen(false);
                  }}
                  className="w-12 h-12 bg-white/10 hover:bg-white/20 active:scale-95 text-white backdrop-blur-md rounded-full flex items-center justify-center transition-all shadow-lg border border-white/10"
                  title="Schließen"
                >
                  <X size={22} />
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Login Modal */}
      <AnimatePresence>
        {showLoginModal && (
          <div className="fixed inset-0 z-[150] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowLoginModal(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-md bg-white rounded-[2.5rem] shadow-2xl flex flex-col max-h-[90vh] overflow-hidden"
            >
              <button 
                onClick={() => setShowLoginModal(false)}
                className="absolute top-6 right-6 p-2 hover:bg-black/5 rounded-full transition-colors z-20 bg-white/80 backdrop-blur-sm"
              >
                <X size={20} />
              </button>

              <div className="overflow-y-auto p-8 sm:p-10 space-y-8">
                {isSyncingCheckout ? (
                  <div className="py-8 text-center space-y-6">
                    <div className="w-20 h-20 bg-[#FF9EBE]/10 text-[#FF9EBE] rounded-3xl flex items-center justify-center mx-auto animate-pulse">
                      <Loader2 size={40} className="animate-spin text-[#FF9EBE]" />
                    </div>
                    <div className="space-y-2">
                      <h3 className="text-2xl font-serif font-bold text-brand-primary">Account wird eingerichtet...</h3>
                      <p className="text-brand-primary/70 text-sm max-w-sm mx-auto leading-relaxed">
                        Deine Erstanalyse-Bilder und Looks werden sicher in deinem neuen Konto gespeichert. Du wirst in Kürze automatisch zur Bezahlung weitergeleitet.
                      </p>
                    </div>
                    <div className="flex items-center justify-center gap-2 text-xs font-bold text-[#FF9EBE] bg-[#FF9EBE]/10 py-2.5 px-4 rounded-full max-w-xs mx-auto border border-[#FF9EBE]/20">
                      <CheckCircle2 size={16} />
                      <span>Datenbank-Synchronisierung aktiv</span>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="text-center space-y-2">
                      <div className="w-16 h-16 bg-[#FF9EBE]/10 text-[#FF9EBE] rounded-2xl flex items-center justify-center mx-auto mb-4">
                        {pendingCheckoutPlan ? <ShoppingBag size={32} /> : <Sparkles size={32} />}
                      </div>
                      <h3 className="text-2xl font-serif font-bold">
                        {pendingCheckoutPlan ? 'Fast geschafft!' : isForgotPassword ? 'Passwort vergessen?' : isRegistering ? 'Konto erstellen' : 'Willkommen zurück'}
                      </h3>
                      <p className="text-brand-primary/60 text-sm">
                        {pendingCheckoutPlan 
                          ? 'Bitte logge dich ein oder erstelle ein Konto, um deine Styles dauerhaft zu speichern und die Zahlung abzuschließen.'
                          : isForgotPassword 
                            ? 'Gib deine E-Mail ein, um einen Link zum Zurücksetzen zu erhalten.' 
                            : 'Melde dich kostenlos an, um deine Looks zu speichern, Umfragen zu erstellen und exklusive Tipps zu erhalten.'}
                      </p>
                    </div>

                    {authMessage && (
                      <motion.div 
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className={`p-4 rounded-2xl flex items-start gap-3 text-sm ${
                          authMessage.type === 'success' ? 'bg-green-50 text-green-700 border border-green-100' :
                          authMessage.type === 'error' ? 'bg-red-50 text-red-700 border border-red-100' :
                          'bg-blue-50 text-blue-700 border border-blue-100'
                        }`}
                      >
                        {authMessage.type === 'error' ? <AlertCircle size={18} className="shrink-0" /> : <CheckCircle2 size={18} className="shrink-0" />}
                        <p>{authMessage.text}</p>
                      </motion.div>
                    )}

                    <form onSubmit={handleEmailAuth} className="space-y-4">
                      {isRegistering && !isForgotPassword && (
                        <div className="space-y-1">
                          <label className="text-xs font-bold uppercase tracking-widest text-brand-primary/40 ml-1">Name</label>
                          <div className="relative">
                            <User className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-primary/30" size={18} />
                            <input 
                              type="text" 
                              required
                              value={loginName}
                              onChange={(e) => setLoginName(e.target.value)}
                              placeholder="Dein Name"
                              className="w-full pl-12 pr-4 py-3 bg-black/5 border-none rounded-xl focus:ring-2 focus:ring-[#FF9EBE]/20 transition-all outline-none"
                            />
                          </div>
                        </div>
                      )}
                      <div className="space-y-1">
                        <label className="text-xs font-bold uppercase tracking-widest text-brand-primary/40 ml-1">E-Mail</label>
                        <div className="relative">
                          <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-primary/30" size={18} />
                          <input 
                            type="email" 
                            required
                            value={loginEmail}
                            onChange={(e) => setLoginEmail(e.target.value)}
                            placeholder="beispiel@mail.de"
                            className="w-full pl-12 pr-4 py-3 bg-black/5 border-none rounded-xl focus:ring-2 focus:ring-[#FF9EBE]/20 transition-all outline-none"
                          />
                        </div>
                      </div>
                      {!isForgotPassword && (
                        <div className="space-y-1">
                          <div className="flex justify-between items-center px-1">
                            <label className="text-xs font-bold uppercase tracking-widest text-brand-primary/40">Passwort</label>
                            {!isRegistering && (
                              <button 
                                type="button"
                                onClick={() => setIsForgotPassword(true)}
                                className="text-[10px] uppercase tracking-widest font-bold text-[#FF9EBE] hover:underline"
                              >
                                Vergessen?
                              </button>
                            )}
                          </div>
                          <div className="relative">
                            <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-primary/30" size={18} />
                            <input 
                              type={showPassword ? "text" : "password"} 
                              required
                              minLength={isRegistering ? 6 : undefined}
                              value={loginPassword}
                              onChange={(e) => setLoginPassword(e.target.value)}
                              placeholder="••••••••"
                              className="w-full pl-12 pr-12 py-3 bg-black/5 border-none rounded-xl focus:ring-2 focus:ring-[#FF9EBE]/20 transition-all outline-none"
                            />
                            <button 
                              type="button"
                              onClick={() => setShowPassword(!showPassword)}
                              className="absolute right-4 top-1/2 -translate-y-1/2 text-brand-primary/30 hover:text-brand-primary transition-colors"
                            >
                              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                          </div>
                        </div>
                      )}

                      <button 
                        type="submit"
                        disabled={authLoading}
                        className="w-full py-4 bg-brand-primary text-white rounded-xl font-bold hover:bg-brand-primary/90 transition-all shadow-lg shadow-brand-primary/20 flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        {authLoading ? (
                          <Loader2 className="animate-spin" size={20} />
                        ) : (
                          <>
                            {isForgotPassword ? <Mail size={20} /> : isRegistering ? <UserPlus size={20} /> : <ChevronRight size={20} />}
                            {isForgotPassword ? 'Link senden' : isRegistering ? 'Konto erstellen' : 'Anmelden'}
                          </>
                        )}
                      </button>
                    </form>

                    <div className="text-center pt-4 border-t border-black/5">
                      <button 
                        onClick={() => {
                          if (isForgotPassword) {
                            setIsForgotPassword(false);
                          } else {
                            setIsRegistering(!isRegistering);
                          }
                          setAuthMessage(null);
                        }}
                        className="text-sm font-medium text-brand-primary/60 hover:text-[#FF9EBE] transition-colors"
                      >
                        {isForgotPassword ? (
                          <span className="flex items-center justify-center gap-2">
                            <ChevronRight size={16} className="rotate-180" />
                            Zurück zum Login
                          </span>
                        ) : isRegistering ? (
                          <>Bereits ein Konto? <span className="text-[#FF9EBE] font-bold">Hier anmelden</span></>
                        ) : (
                          <>Noch kein Konto? <span className="text-[#FF9EBE] font-bold">Jetzt registrieren</span></>
                        )}
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-4 pt-4 border-t border-black/5">
                      <div className="flex items-center gap-2 text-[10px] text-brand-primary/40 uppercase tracking-widest font-bold">
                        <CheckCircle2 size={12} className="text-green-500" />
                        Looks speichern
                      </div>
                      <div className="flex items-center gap-2 text-[10px] text-brand-primary/40 uppercase tracking-widest font-bold">
                        <CheckCircle2 size={12} className="text-green-500" />
                        Profi-Anleitungen
                      </div>
                    </div>
                  </>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Footer */}


      {/* Pricing Modal */}
      <AnimatePresence>
        {showPricingModal && (
          <div className="fixed inset-0 z-[100] overflow-y-auto flex items-start justify-center p-4 py-8 bg-black/60 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowPricingModal(false)}
              className="fixed inset-0 cursor-default"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className={`relative w-full ${isQuickCheckout ? 'max-w-lg' : 'max-w-4xl'} bg-white rounded-[1.5rem] md:rounded-[2rem] shadow-2xl overflow-hidden flex flex-col my-auto`}
            >
              <button 
                onClick={() => setShowPricingModal(false)}
                className="absolute top-4 right-4 p-2 hover:bg-black/5 rounded-full transition-colors z-20 bg-white/80 backdrop-blur-sm shadow-sm"
              >
                <X size={20} />
              </button>

              <div className="overflow-y-auto flex-1">
                {isQuickCheckout ? (
                  <div className="p-6 md:p-8 bg-white flex flex-col space-y-5">
                    {/* Header */}
                    <div className="text-center space-y-2 pt-2">
                      <div className="inline-flex items-center justify-center p-3 rounded-2xl bg-gradient-to-tr from-[#FF9EBE] to-pink-400 text-white shadow-lg shadow-[#FF9EBE]/30 mb-1">
                        <Sparkles size={28} />
                      </div>
                      <h3 className="text-xl md:text-2xl font-serif font-black text-brand-primary">
                        Complete Style Report freischalten ✨
                      </h3>
                      <p className="text-xs text-brand-primary/60 max-w-sm mx-auto">
                        Erhalte alle 8 weiteren Frisuren-Styles in HD, deine persönliche Haaranalyse inkl. KI-Pflegetipps &amp; 24h vollen Studio-Zugriff.
                      </p>
                    </div>

                    {/* Price Tag Box */}
                    <div className="p-4 bg-gradient-to-r from-pink-500/10 via-purple-500/10 to-amber-500/10 rounded-2xl border-2 border-[#FF9EBE] flex items-center justify-between">
                      <div>
                        <span className="text-[10px] font-black uppercase tracking-widest text-[#FF9EBE] block">
                          Vollständiger KI-Style-Report
                        </span>
                        <span className="text-sm font-bold text-brand-primary">
                          8 HD-Styles + Haaranalyse + 24h Studio-Pass
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-2xl font-black text-brand-primary">6,99 €</span>
                        <span className="text-[10px] text-brand-primary/50 block font-bold">Einmalig • Kein Abo</span>
                      </div>
                    </div>

                    {/* Included Features List */}
                    <div className="p-4 bg-gray-50 rounded-2xl border border-black/5 space-y-2.5">
                      <span className="text-[11px] font-black text-brand-primary/70 uppercase tracking-wider block mb-1">
                        In deinem Complete Style Report enthalten:
                      </span>
                      {[
                        "Alle 8 weiteren personalisierten Frisuren-Styles in HD freischalten",
                        "🔥 24h Studio-Tagespass: Beliebige Frisuren & Farben am eigenen Foto testen",
                        "Bonus: Haarstruktur-Analyse & 3 KI-Pflegetipps",
                        "Bonus: 3 passende Farbtipps mit individueller Begründung",
                        "Detaillierte Styling- & Schnittanweisungen für den Friseur",
                        "HD-Downloads ohne Wasserzeichen & Speicherung in der Galerie"
                      ].map((item, idx) => (
                        <div key={idx} className="flex items-start gap-2.5 text-xs text-brand-primary/80 font-medium">
                          <div className="mt-0.5 p-0.5 rounded-full bg-[#FF9EBE]/20 text-[#FF9EBE] shrink-0">
                            <CheckCircle2 size={13} />
                          </div>
                          <span>{item}</span>
                        </div>
                      ))}
                    </div>

                    {/* Error message display if any */}
                    {error && (
                      <div className="p-3 bg-red-50 text-red-600 rounded-xl text-xs border border-red-100 flex items-center gap-2">
                        <AlertCircle size={16} className="shrink-0 text-red-500" />
                        <span>{error}</span>
                      </div>
                    )}

                    {/* Legal Checkboxes (AGB & Widerrufsrecht) */}
                    <div className="p-4 bg-pink-50/50 rounded-2xl border border-[#FF9EBE]/30 space-y-3">
                      <div className="flex items-start gap-2.5 select-none">
                        <input 
                          type="checkbox" 
                          id="quick_agb"
                          checked={agreedToTerms} 
                          onChange={(e) => {
                            setAgreedToTerms(e.target.checked);
                            if (error) setError(null);
                          }}
                          className="mt-0.5 w-4 h-4 rounded text-[#FF9EBE] focus:ring-[#FF9EBE] cursor-pointer shrink-0" 
                        />
                        <label htmlFor="quick_agb" className="text-xs text-brand-primary/80 leading-snug cursor-pointer">
                          Ich akzeptiere die{" "}
                          <span 
                            onClick={(e) => { e.preventDefault(); e.stopPropagation(); setActiveLegalModal('agb'); }} 
                            className="text-[#FF9EBE] underline font-bold hover:opacity-80"
                          >
                            AGB
                          </span>{" "}
                          und habe die{" "}
                          <span 
                            onClick={(e) => { e.preventDefault(); e.stopPropagation(); setActiveLegalModal('datenschutz'); }} 
                            className="text-[#FF9EBE] underline font-bold hover:opacity-80"
                          >
                            Datenschutzerklärung
                          </span>{" "}
                          gelesen.
                        </label>
                      </div>

                      <div className="flex items-start gap-2.5 select-none">
                        <input 
                          type="checkbox" 
                          id="quick_widerruf"
                          checked={agreedToWiderruf} 
                          onChange={(e) => {
                            setAgreedToWiderruf(e.target.checked);
                            if (error) setError(null);
                          }}
                          className="mt-0.5 w-4 h-4 rounded text-[#FF9EBE] focus:ring-[#FF9EBE] cursor-pointer shrink-0" 
                        />
                        <label htmlFor="quick_widerruf" className="text-xs text-brand-primary/80 leading-snug cursor-pointer">
                          Ich stimme zu, dass Frisuren.ai vor Ablauf der Widerrufsfrist mit der Ausführung des Vertrags beginnt und ich mein{" "}
                          <span 
                            onClick={(e) => { e.preventDefault(); e.stopPropagation(); setActiveLegalModal('widerruf'); }} 
                            className="text-[#FF9EBE] underline font-bold hover:opacity-80"
                          >
                            Widerrufsrecht
                          </span>{" "}
                          verliere.
                        </label>
                      </div>
                    </div>

                    {/* Direct Checkout CTA Button */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        if (!agreedToTerms || !agreedToWiderruf) {
                          setError("Bitte bestätige die AGB und die Widerrufsbelehrung, um fortzufahren.");
                          return;
                        }
                        handleCheckout('single');
                      }}
                      disabled={isCheckingOut}
                      className="w-full py-4 px-6 bg-gradient-to-r from-[#FF9EBE] to-[#ff75a0] hover:from-[#ff88af] hover:to-[#ff5c8e] text-white rounded-2xl font-black uppercase tracking-wider text-sm shadow-xl shadow-[#FF9EBE]/30 hover:scale-[1.01] active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isCheckingOut ? (
                        <>
                          <Loader2 className="animate-spin" size={18} />
                          <span>Weiterleitung zu Stripe...</span>
                        </>
                      ) : (
                        <>
                          <span>Jetzt für 6,99 € kostenpflichtig bestellen</span>
                          <Zap size={16} />
                        </>
                      )}
                    </button>

                    {/* Trust & Payment icons */}
                    <div className="text-center space-y-2 pt-1">
                      <div className="flex items-center justify-center gap-2 text-[10px] font-bold text-brand-primary/50">
                        <ShieldCheck size={14} className="text-emerald-500" />
                        <span>100% Sichere 256-Bit SSL-Zahlung über Stripe</span>
                      </div>
                      <div className="flex items-center justify-center gap-2 text-[10px] text-brand-primary/40 font-bold">
                        <span>PayPal</span> • <span>Klarna</span> • <span>Kreditkarte</span> • <span>Apple Pay</span> • <span>Google Pay</span>
                      </div>
                    </div>

                    {/* Switch to full pricing matrix */}
                    <div className="text-center pt-2 border-t border-black/5">
                      <button
                        type="button"
                        onClick={() => setIsQuickCheckout(false)}
                        className="text-xs font-bold text-[#FF9EBE] hover:underline cursor-pointer transition-colors"
                      >
                        Du möchtest stattdessen die Styling-Flatrate? Alle Abos &amp; Tarife anzeigen →
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2">
                  {/* Left Side: Benefits */}
                  <div className="p-8 lg:p-12 bg-brand-primary text-white">
                    <div className="flex items-center gap-3 mb-6 lg:mb-8">
                      <div className="w-10 h-10 bg-[#FF9EBE] rounded-xl flex items-center justify-center">
                        <Sparkles size={24} className="text-white" />
                      </div>
                      <div className="flex items-baseline gap-0.5">
                        <span className="text-2xl font-serif font-black text-white">Frisuren</span>
                        <span className="text-2xl font-sans font-extralight italic text-[#FF9EBE]">.ai</span>
                        <span className="ml-2 text-2xl font-serif font-bold italic text-white/40">Premium</span>
                      </div>
                    </div>
                    
                    <h2 className="text-2xl lg:text-4xl font-bold mb-6 leading-tight">
                      Dein stärkster Look wartet noch 😍
                    </h2>
                    
                    <p className="text-white/80 mb-6 text-sm lg:text-base">
                      Sichere dir jetzt deinen Vollständigen KI-Style-Report für nur 6,99 € einmalig – inkl. aller 8 HD-Styles, Haaranalyse &amp; 24h Tagespass für das Styling-Studio! 📅
                    </p>
                    
                    <p className="text-[#FF9EBE] font-bold mb-4 text-sm lg:text-base">
                      Oder werde zum eigenen Stylist mit der Styling-Flatrate:
                    </p>
                    
                    <ul className="space-y-3 lg:space-y-4 mb-8">
                      {[
                        "🎁 BONUS: Haaranalyse & KI-Pflegetipps inklusive",
                        "🎨 Alle 8 weiteren Styles einzeln freischalten & generieren",
                        "✅ Unbegrenzte KI-Analysen",
                        " Premium-Styling Studio (100+ Styles)",
                        "Jeden Monat neue Trend-Kollektionen 🆕",
                        "Dein persönlicher Profi-Friseur-Guide als PDF 📖",
                        "HD-Downloads ohne Wasserzeichen 💎",
                        "Alle Styles in deiner Galerie speichern 🛡️"
                      ].map((benefit, i) => (
                        <li key={i} className="flex items-start gap-3">
                          <div className="mt-1 w-5 h-5 rounded-full bg-[#FF9EBE]/20 flex items-center justify-center shrink-0">
                            <CheckCircle2 size={14} className="text-[#FF9EBE]" />
                          </div>
                          <span className="text-white/80 text-sm lg:text-base font-medium">{benefit}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="p-5 bg-white/5 rounded-2xl border border-white/10 hidden lg:block">
                      <p className="text-sm italic text-white/60">
                        "Ich war mir unsicher, ob mir kurze Haare stehen. Dank Frisuren.ai habe ich mich getraut und liebe meinen neuen Look!"
                      </p>
                      <p className="text-xs font-bold mt-3 text-[#FF9EBE] uppercase tracking-widest">— Sarah, 28</p>
                    </div>
                  </div>

                  {/* Right Side: Pricing Options */}
                  <div className="p-8 lg:p-12 flex flex-col justify-center bg-white">
                    <div className="text-center mb-6 lg:mb-8">
                      <h3 className="text-xl lg:text-2xl font-bold text-brand-primary mb-2">Wähle deinen Plan</h3>
                      <p className="text-sm text-brand-primary/60 mb-4">Keine versteckten Kosten. Jederzeit kündbar.</p>
                      
                      <div className="flex items-center justify-center gap-3 py-2 px-4 bg-[#FF9EBE]/5 rounded-xl border border-[#FF9EBE]/10 inline-flex mx-auto">
                        <span className="text-[10px] font-black uppercase tracking-widest text-[#FF9EBE]">Wir akzeptieren:</span>
                        <div className="flex items-center gap-3">
                          <span className="text-[10px] font-black text-white bg-[#003087] px-3 py-1 rounded border border-black/5 shadow-md flex items-center gap-1">
                            <span className="text-white italic">PayPal</span>
                          </span>
                          <span className="text-[10px] font-black text-brand-primary/60 bg-white px-2 py-0.5 rounded border border-black/5 shadow-sm">KREDITKARTE</span>
                          <span className="text-[10px] font-black text-brand-primary/60 bg-white px-2 py-0.5 rounded border border-black/5 shadow-sm">KLARNA</span>
                        </div>
                      </div>
                      
                      {error && (
                        <motion.div 
                          initial={{ opacity: 0, y: -10 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="mt-4 p-4 bg-red-50 text-red-600 rounded-xl text-xs border border-red-100 flex flex-col gap-2 items-center justify-center"
                        >
                          <div className="flex items-center gap-2">
                            <AlertCircle size={14} />
                            <span>{error}</span>
                          </div>
                          <button 
                            onClick={() => {
                              setSupportInitialCategory('payment');
                              setShowSupportModal(true);
                            }}
                            className="text-[10px] font-bold underline text-red-600/70 hover:text-red-700 flex items-center justify-center gap-1 w-full"
                          >
                            <HelpCircle size={10} />
                            Hier Hilfe erhalten (Support kontaktieren)
                          </button>
                        </motion.div>
                      )}
                    </div>

                    <div className="space-y-3 lg:space-y-4">


                      {/* Yearly Subscription - BEST DEAL */}
                      <div className="relative">
                        <div 
                          onClick={() => {
                            setSelectedPlanId('yearly');
                            setError(null);
                          }}
                          className={`w-full p-5 lg:p-6 border-4 rounded-[2rem] transition-all text-left flex flex-col group relative overflow-hidden shadow-lg cursor-pointer ${selectedPlanId === 'yearly' ? 'border-[#FF9EBE] ring-4 ring-[#FF9EBE]/20' : 'border-black/5 bg-white hover:border-black/10'}`}
                        >
                          <div className="absolute top-0 right-0 bg-[#FF9EBE] text-white text-[10px] lg:text-xs font-black px-3 lg:px-4 py-1.5 rounded-bl-2xl uppercase tracking-widest animate-pulse">
                            ★ Empfohlen ★
                          </div>
                          <div className="flex justify-between items-center mb-1">
                            <span className="font-black text-lg lg:text-xl text-brand-primary">Styling-Flatrate</span>
                            <div className="text-right">
                              <span className="text-xl lg:text-2xl font-black text-brand-primary block">39,99 € / Jahr</span>
                              <span className="text-[10px] lg:text-xs text-brand-primary/40 line-through">statt 119,88 €</span>
                            </div>
                          </div>
                          <div className="space-y-4">
                            <div className="flex flex-col gap-0.5">
                              <p className="text-xs lg:text-sm font-bold text-[#FF9EBE]">Spare 66% – entspricht 3,33 € / Monat</p>
                            </div>
                            
                            <ul className="space-y-0.5">
                              {["Unbegrenzt Styles testen", "Premium-Bibliothek", "HD-Downloads"].map((f, i) => (
                                <li key={i} className="flex items-center gap-2 text-[9px] lg:text-[10px] text-brand-primary/60">
                                  <Check size={9} className="text-emerald-500" /> {f}
                                </li>
                              ))}
                            </ul>

                            {selectedPlanId === 'yearly' && (
                              <motion.div 
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: 'auto' }}
                                className="pt-4 border-t border-black/5 space-y-4"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="space-y-2">
                                  <div className="flex items-start gap-2 select-none">
                                    <input 
                                      type="checkbox" 
                                      checked={agreedToTerms} 
                                      onChange={(e) => setAgreedToTerms(e.target.checked)}
                                      className="mt-1 w-3 h-3 rounded text-[#FF9EBE] cursor-pointer shrink-0" 
                                    />
                                    <span className="text-[9px] text-brand-primary/60 leading-tight">
                                      Ich akzeptiere die{" "}
                                      <span 
                                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setActiveLegalModal('agb'); }} 
                                        className="text-[#FF9EBE] underline font-bold cursor-pointer hover:opacity-80 inline-block"
                                      >
                                        AGB
                                      </span>{" "}
                                      und habe die{" "}
                                      <span 
                                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setActiveLegalModal('datenschutz'); }} 
                                        className="text-[#FF9EBE] underline font-bold cursor-pointer hover:opacity-80 inline-block"
                                      >
                                        Datenschutzerklärung
                                      </span>{" "}
                                      gelesen.
                                    </span>
                                  </div>
                                  <div className="flex items-start gap-2 select-none">
                                    <input 
                                      type="checkbox" 
                                      checked={agreedToWiderruf} 
                                      onChange={(e) => setAgreedToWiderruf(e.target.checked)}
                                      className="mt-1 w-3 h-3 rounded text-[#FF9EBE] cursor-pointer shrink-0" 
                                    />
                                    <span className="text-[9px] text-brand-primary/60 leading-tight">
                                      Ich stimme zu, dass Frisuren.ai vor Ablauf der Widerrufsfrist beginnt und ich mein{" "}
                                      <span 
                                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setActiveLegalModal('widerruf'); }} 
                                        className="text-[#FF9EBE] underline font-bold cursor-pointer hover:opacity-80 inline-block"
                                      >
                                        Widerrufsrecht
                                      </span>{" "}
                                      verliere.
                                    </span>
                                  </div>
                                </div>
                                <button 
                                  type="button"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    if (!agreedToTerms || !agreedToWiderruf) {
                                      setError("Bitte akzeptiere die AGB und die Widerrufsbelehrung.");
                                      return;
                                    }
                                    handleCheckout('yearly');
                                  }}
                                  disabled={isCheckingOut}
                                  className="w-full py-4 bg-[#FF9EBE] text-white rounded-xl font-black uppercase tracking-widest text-[10px] flex items-center justify-center gap-2 shadow-lg hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                  {isCheckingOut ? <Loader2 className="animate-spin" size={16} /> : <><span>Zahlungspflichtig bestellen</span> <Zap size={14} /></>}
                                </button>
                              </motion.div>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Monthly Subscription */}
                      <div 
                        onClick={() => {
                          setSelectedPlanId('monthly');
                          setError(null);
                        }}
                        className={`w-full p-5 lg:p-6 border-4 rounded-[2rem] transition-all text-left flex flex-col group relative cursor-pointer ${selectedPlanId === 'monthly' ? 'border-[#FF9EBE] ring-4 ring-[#FF9EBE]/20' : 'border-black/5 bg-white hover:border-black/10'}`}
                      >
                        <div className="flex justify-between items-center mb-1">
                          <div className="flex flex-col">
                            <span className="font-black text-lg lg:text-xl text-brand-primary">Monatsabo</span>
                            <p className="text-[10px] font-bold text-brand-primary/40 uppercase tracking-wider">Max. Flexibilität</p>
                          </div>
                          <span className="text-xl lg:text-2xl font-black text-brand-primary">14,99 € / Monat</span>
                        </div>
                        <div className="space-y-4">
                          <p className="text-xs lg:text-sm text-brand-primary/60">Flexibel monatlich kündbar.</p>
                          
                          {selectedPlanId === 'monthly' && (
                            <motion.div 
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: 'auto' }}
                              className="pt-4 border-t border-black/5 space-y-4"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="space-y-2">
                                <div className="flex items-start gap-2 select-none">
                                  <input 
                                    type="checkbox" 
                                    checked={agreedToTerms} 
                                    onChange={(e) => setAgreedToTerms(e.target.checked)}
                                    className="mt-1 w-3 h-3 rounded text-[#FF9EBE] cursor-pointer shrink-0" 
                                  />
                                  <span className="text-[9px] text-brand-primary/60 leading-tight">
                                    Ich akzeptiere die{" "}
                                    <span 
                                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); setActiveLegalModal('agb'); }} 
                                      className="text-[#FF9EBE] underline font-bold cursor-pointer hover:opacity-80 inline-block"
                                    >
                                      AGB
                                    </span>{" "}
                                    und habe die{" "}
                                    <span 
                                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); setActiveLegalModal('datenschutz'); }} 
                                      className="text-[#FF9EBE] underline font-bold cursor-pointer hover:opacity-80 inline-block"
                                    >
                                      Datenschutzerklärung
                                    </span>{" "}
                                    gelesen.
                                  </span>
                                </div>
                                <div className="flex items-start gap-2 select-none">
                                  <input 
                                    type="checkbox" 
                                    checked={agreedToWiderruf} 
                                    onChange={(e) => setAgreedToWiderruf(e.target.checked)}
                                    className="mt-1 w-3 h-3 rounded text-[#FF9EBE] cursor-pointer shrink-0" 
                                  />
                                  <span className="text-[9px] text-brand-primary/60 leading-tight">
                                    Ich stimme zu, dass Frisuren.ai vor Ablauf der Widerrufsfrist beginnt und ich mein{" "}
                                    <span 
                                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); setActiveLegalModal('widerruf'); }} 
                                      className="text-[#FF9EBE] underline font-bold cursor-pointer hover:opacity-80 inline-block"
                                    >
                                      Widerrufsrecht
                                    </span>{" "}
                                    verliere.
                                  </span>
                                </div>
                              </div>
                              <button 
                                type="button"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  if (!agreedToTerms || !agreedToWiderruf) {
                                    setError("Bitte akzeptiere die AGB und die Widerrufsbelehrung.");
                                    return;
                                  }
                                  handleCheckout('monthly');
                                }}
                                disabled={isCheckingOut}
                                className="w-full py-4 bg-[#FF9EBE] text-white rounded-xl font-black uppercase tracking-widest text-[10px] flex items-center justify-center gap-2 shadow-lg hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                {isCheckingOut ? <Loader2 className="animate-spin" size={16} /> : <><span>Zahlungspflichtig bestellen</span> <Zap size={14} /></>}
                              </button>
                            </motion.div>
                          )}
                        </div>
                      </div>

                      {/* Single Unlock / Complete Style Report */}
                      <div 
                        onClick={() => {
                          setSelectedPlanId('single');
                          setError(null);
                        }}
                        className={`w-full p-5 lg:p-6 border-4 rounded-[2rem] transition-all text-left flex flex-col group relative cursor-pointer ${selectedPlanId === 'single' ? 'border-[#FF9EBE] ring-4 ring-[#FF9EBE]/20' : 'border-black/5 bg-white hover:border-black/10'}`}
                      >
                        <div className="flex justify-between items-center mb-1">
                          <div className="flex flex-col">
                            <span className="font-black text-lg lg:text-xl text-brand-primary">Complete Style Report</span>
                            <p className="text-[10px] font-bold text-brand-primary/40 uppercase tracking-wider">Inkl. 24h Studio-Tagespass</p>
                          </div>
                          <span className="text-xl lg:text-2xl font-black text-brand-primary">6,99 €</span>
                        </div>
                        <div className="space-y-4">
                          <p className="text-xs lg:text-sm text-brand-primary/60">Alle 9 Styles, Haaranalyse &amp; 24h voller Studio-Zugriff.</p>

                          {selectedPlanId === 'single' && (
                            <motion.div 
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: 'auto' }}
                              className="pt-4 border-t border-black/5 space-y-4"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="space-y-2">
                                <div className="flex items-start gap-2 select-none">
                                  <input 
                                    type="checkbox" 
                                    checked={agreedToTerms} 
                                    onChange={(e) => setAgreedToTerms(e.target.checked)}
                                    className="mt-1 w-3 h-3 rounded text-[#FF9EBE] cursor-pointer shrink-0" 
                                  />
                                  <span className="text-[9px] text-brand-primary/60 leading-tight">
                                    Ich akzeptiere die{" "}
                                    <span 
                                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); setActiveLegalModal('agb'); }} 
                                      className="text-[#FF9EBE] underline font-bold cursor-pointer hover:opacity-80 inline-block"
                                    >
                                      AGB
                                    </span>{" "}
                                    und habe die{" "}
                                    <span 
                                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); setActiveLegalModal('datenschutz'); }} 
                                      className="text-[#FF9EBE] underline font-bold cursor-pointer hover:opacity-80 inline-block"
                                    >
                                      Datenschutzerklärung
                                    </span>{" "}
                                    gelesen.
                                  </span>
                                </div>
                                <div className="flex items-start gap-2 select-none">
                                  <input 
                                    type="checkbox" 
                                    checked={agreedToWiderruf} 
                                    onChange={(e) => setAgreedToWiderruf(e.target.checked)}
                                    className="mt-1 w-3 h-3 rounded text-[#FF9EBE] cursor-pointer shrink-0" 
                                  />
                                  <span className="text-[9px] text-brand-primary/60 leading-tight">
                                    Ich stimme zu, dass Frisuren.ai vor Ablauf der Widerrufsfrist beginnt und ich mein{" "}
                                    <span 
                                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); setActiveLegalModal('widerruf'); }} 
                                      className="text-[#FF9EBE] underline font-bold cursor-pointer hover:opacity-80 inline-block"
                                    >
                                      Widerrufsrecht
                                    </span>{" "}
                                    verliere.
                                  </span>
                                </div>
                              </div>
                              <button 
                                type="button"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  if (!agreedToTerms || !agreedToWiderruf) {
                                    setError("Bitte akzeptiere die AGB und die Widerrufsbelehrung.");
                                    return;
                                  }
                                  handleCheckout('single');
                                }}
                                disabled={isCheckingOut}
                                className="w-full py-4 bg-[#FF9EBE] text-white rounded-xl font-black uppercase tracking-widest text-[10px] flex items-center justify-center gap-2 shadow-lg hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                {isCheckingOut ? <Loader2 className="animate-spin" size={16} /> : <><span>Zahlungspflichtig bestellen</span> <Zap size={14} /></>}
                              </button>
                            </motion.div>
                          )}
                        </div>
                      </div>

                      {/* Studio Single Unlock */}
                      {pricingSource === 'styling_studio' && (
                        <div 
                          onClick={() => {
                            setSelectedPlanId('studio-single');
                            setError(null);
                          }}
                          className={`w-full p-5 lg:p-6 border-4 rounded-[2rem] transition-all text-left flex flex-col group relative cursor-pointer ${selectedPlanId === 'studio-single' ? 'border-[#FF9EBE] ring-4 ring-[#FF9EBE]/20' : 'border-black/5 bg-white hover:border-black/10'}`}
                        >
                          <div className="flex justify-between items-center mb-1">
                            <div className="flex flex-col">
                              <span className="font-black text-lg lg:text-xl text-brand-primary">Studio Einzel-Look</span>
                              <p className="text-[10px] font-bold text-brand-primary/40 uppercase tracking-wider">Sofort bereit</p>
                            </div>
                            <span className="text-xl lg:text-2xl font-black text-brand-primary">1,49 €</span>
                          </div>
                          <div className="space-y-4">
                            <p className="text-xs lg:text-sm text-brand-primary/60">Schalte einen Look im Styling Studio frei.</p>

                            {selectedPlanId === 'studio-single' && (
                              <motion.div 
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: 'auto' }}
                                className="pt-4 border-t border-black/5 space-y-4"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="space-y-2">
                                  <div className="flex items-start gap-2 select-none">
                                    <input 
                                      type="checkbox" 
                                      checked={agreedToTerms} 
                                      onChange={(e) => setAgreedToTerms(e.target.checked)}
                                      className="mt-1 w-3 h-3 rounded text-[#FF9EBE] cursor-pointer shrink-0" 
                                    />
                                    <span className="text-[9px] text-brand-primary/60 leading-tight">
                                      Ich akzeptiere die{" "}
                                      <span 
                                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setActiveLegalModal('agb'); }} 
                                        className="text-[#FF9EBE] underline font-bold cursor-pointer hover:opacity-80 inline-block"
                                      >
                                        AGB
                                      </span>{" "}
                                      und habe die{" "}
                                      <span 
                                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setActiveLegalModal('datenschutz'); }} 
                                        className="text-[#FF9EBE] underline font-bold cursor-pointer hover:opacity-80 inline-block"
                                      >
                                        Datenschutzerklärung
                                      </span>{" "}
                                      gelesen.
                                    </span>
                                  </div>
                                  <div className="flex items-start gap-2 select-none">
                                    <input 
                                      type="checkbox" 
                                      checked={agreedToWiderruf} 
                                      onChange={(e) => setAgreedToWiderruf(e.target.checked)}
                                      className="mt-1 w-3 h-3 rounded text-[#FF9EBE] cursor-pointer shrink-0" 
                                    />
                                    <span className="text-[9px] text-brand-primary/60 leading-tight">
                                      Ich stimme zu, dass Frisuren.ai vor Ablauf der Widerrufsfrist beginnt und ich mein{" "}
                                      <span 
                                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setActiveLegalModal('widerruf'); }} 
                                        className="text-[#FF9EBE] underline font-bold cursor-pointer hover:opacity-80 inline-block"
                                      >
                                        Widerrufsrecht
                                      </span>{" "}
                                      verliere.
                                    </span>
                                  </div>
                                </div>
                                <button 
                                  type="button"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    if (!agreedToTerms || !agreedToWiderruf) {
                                      setError("Bitte akzeptiere die AGB und die Widerrufsbelehrung.");
                                      return;
                                    }
                                    handleCheckout('studio-single');
                                  }}
                                  disabled={isCheckingOut}
                                  className="w-full py-4 bg-[#FF9EBE] text-white rounded-xl font-black uppercase tracking-widest text-[10px] flex items-center justify-center gap-2 shadow-lg hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                  {isCheckingOut ? <Loader2 className="animate-spin" size={16} /> : <><span>Zahlungspflichtig bestellen</span> <Zap size={14} /></>}
                                </button>
                              </motion.div>
                            )}
                          </div>
                        </div>
                      )}



                      <p className="text-[10px] text-center text-brand-primary/40 mt-2">
                        Die Freischaltung der digitalen Inhalte erfolgt sofort nach erfolgreichem Kauf.
                      </p>
                    </div>

                    <div className="mt-6 lg:mt-8 pt-6 border-t border-black/5 space-y-4">
                      <div className="flex items-center justify-center gap-6 opacity-60 grayscale hover:grayscale-0 transition-all">
                        <img src="https://upload.wikimedia.org/wikipedia/commons/b/ba/Stripe_Logo%2C_revised_2016.svg" alt="Stripe" className="h-4" referrerPolicy="no-referrer" />
                        <img src="https://upload.wikimedia.org/wikipedia/commons/5/5e/Visa_Inc._logo.svg" alt="Visa" className="h-3" referrerPolicy="no-referrer" />
                        <img src="https://upload.wikimedia.org/wikipedia/commons/2/2a/Mastercard-logo.svg" alt="Mastercard" className="h-5" referrerPolicy="no-referrer" />
                        <div className="flex items-center gap-1">
                          <img src="https://upload.wikimedia.org/wikipedia/commons/4/42/SEPA_logo.svg" alt="SEPA" className="h-3" referrerPolicy="no-referrer" />
                        </div>
                      </div>
                      <div className="flex flex-col gap-2">
                        <p className="text-[9px] lg:text-[10px] text-center text-brand-primary/40 uppercase tracking-widest font-bold">
                          Rechnung mit MwSt. wird automatisch per E-Mail versandt
                        </p>
                        <p className="text-[9px] lg:text-[10px] text-center text-brand-primary/40 uppercase tracking-widest font-bold flex items-center justify-center gap-2">
                          <ShieldCheck size={12} className="text-emerald-500" /> SSL Verschlüsselt
                        </p>
                        <p className="text-[9px] lg:text-[10px] text-center text-brand-primary/40 uppercase tracking-widest font-bold flex items-center justify-center gap-2">
                          <Users size={12} className="text-[#FF9EBE]" /> Über 1000+ zufriedene Nutzer weltweit
                        </p>
                        <div className="flex items-center justify-center gap-4 pt-2">
                          <button onClick={() => setActiveLegalModal('impressum')} className="text-[9px] text-brand-primary/40 hover:text-brand-primary underline">Impressum</button>
                          <button onClick={() => setActiveLegalModal('datenschutz')} className="text-[9px] text-brand-primary/40 hover:text-brand-primary underline">Datenschutz</button>
                          <button onClick={() => setActiveLegalModal('agb')} className="text-[9px] text-brand-primary/40 hover:text-brand-primary underline">AGB</button>
                          <button onClick={() => setActiveLegalModal('widerruf')} className="text-[9px] text-brand-primary/40 hover:text-brand-primary underline">Widerruf</button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
              </div>
            </motion.div>
          </div>
        )}

        {/* Post-Purchase Upsell Modal - Redesigned as Schnuppermonat Upgrade */}
        {showUpsellModal && (
          <div className="fixed inset-0 z-[110] overflow-y-auto flex items-start justify-center p-4 bg-black/80 backdrop-blur-md">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowUpsellModal(false)}
              className="fixed inset-0 cursor-default"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-lg bg-white rounded-[2rem] md:rounded-[2.5rem] shadow-2xl overflow-hidden p-8 md:p-10 text-center space-y-6 my-auto"
            >
              <button 
                onClick={() => setShowUpsellModal(false)}
                className="absolute top-6 right-6 p-2 hover:bg-black/5 rounded-full transition-colors"
              >
                <X size={20} />
              </button>

              <div className="w-16 h-16 bg-[#FF9EBE]/10 text-[#FF9EBE] rounded-2xl flex items-center justify-center mx-auto animate-bounce">
                <Sparkles size={32} />
              </div>

              <div className="space-y-3">
                <h2 className="text-2xl md:text-3xl font-serif font-bold leading-tight">
                  Upgrade auf Pro 🎉
                </h2>
                <p className="text-brand-primary/60 text-base md:text-lg px-4">
                  Sichere dir unbegrenzte Looks & Premium Styles zum Schnupperpreis!
                </p>
              </div>

              <div className="p-6 bg-[#FF9EBE]/5 rounded-3xl border-2 border-dashed border-[#FF9EBE]/30 space-y-4">
                <div className="space-y-1">
                  <div className="flex items-center justify-center gap-2">
                    <span className="text-lg line-through text-brand-primary/30">9,99€</span>
                    <span className="text-4xl font-black text-brand-primary">4,99€</span>
                  </div>
                  <p className="text-sm font-bold text-brand-primary/60 text-center uppercase tracking-widest">Für den ersten Monat</p>
                </div>

                <div className="pt-4 border-t border-[#FF9EBE]/20">
                  <p className="text-[10px] font-black uppercase tracking-widest text-[#FF9EBE] mb-2">Nutze diesen Gutscheincode:</p>
                  <div 
                    onClick={() => {
                      navigator.clipboard.writeText('UPGRADE');
                      setAuthMessage({ type: 'success', text: "Code UPGRADE kopiert! 📋" });
                      setTimeout(() => setAuthMessage(null), 3000);
                    }}
                    className="bg-white border-2 border-[#FF9EBE] rounded-xl py-3 px-4 flex items-center justify-between cursor-pointer hover:bg-[#FF9EBE] hover:text-white transition-all group"
                  >
                    <span className="font-mono font-black text-xl tracking-widest">UPGRADE</span>
                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-tighter">
                      <span>Klicken zum kopieren</span>
                      <Plus size={12} />
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-4 text-left max-w-sm mx-auto pt-2">
                <div className="space-y-2">
                  <div className="flex items-start gap-2 select-none group">
                    <input 
                      type="checkbox" 
                      checked={agreedToTerms} 
                      onChange={(e) => setAgreedToTerms(e.target.checked)}
                      className="mt-1 w-3.5 h-3.5 rounded text-[#FF9EBE] border-gray-300 focus:ring-[#FF9EBE] cursor-pointer shrink-0" 
                    />
                    <span className="text-[10px] leading-relaxed text-brand-primary/60 group-hover:text-brand-primary transition-colors">
                      Ich akzeptiere die{" "}
                      <span 
                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setActiveLegalModal('agb'); }} 
                        className="text-[#FF9EBE] underline font-bold cursor-pointer hover:opacity-80 inline-block"
                      >
                        AGB
                      </span>{" "}
                      und habe die{" "}
                      <span 
                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setActiveLegalModal('datenschutz'); }} 
                        className="text-[#FF9EBE] underline font-bold cursor-pointer hover:opacity-80 inline-block"
                      >
                        Datenschutz-erklärung
                      </span>{" "}
                      gelesen.
                    </span>
                  </div>
                  <div className="flex items-start gap-2 select-none group">
                    <input 
                      type="checkbox" 
                      checked={agreedToWiderruf} 
                      onChange={(e) => setAgreedToWiderruf(e.target.checked)}
                      className="mt-1 w-3.5 h-3.5 rounded text-[#FF9EBE] border-gray-300 focus:ring-[#FF9EBE] cursor-pointer shrink-0" 
                    />
                    <span className="text-[10px] leading-relaxed text-brand-primary/60 group-hover:text-brand-primary transition-colors">
                      Ich stimme zu, dass Frisuren.ai vor Ablauf der Widerrufsfrist beginnt und ich mein{" "}
                      <span 
                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setActiveLegalModal('widerruf'); }} 
                        className="text-[#FF9EBE] underline font-bold cursor-pointer hover:opacity-80 inline-block"
                      >
                        Widerrufsrecht
                      </span>{" "}
                      verliere.
                    </span>
                  </div>
                </div>

                <button 
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!agreedToTerms || !agreedToWiderruf) {
                      setAuthMessage({ type: 'error', text: "Bitte akzeptiere die AGB und die Widerrufsbelehrung." });
                      setTimeout(() => setAuthMessage(null), 3000);
                      return;
                    }
                    handleCheckout('monthly');
                  }}
                  disabled={isCheckingOut}
                  className="w-full py-5 bg-[#FF9EBE] text-white rounded-2xl font-black text-lg hover:brightness-105 active:scale-[0.98] transition-all shadow-xl shadow-[#FF9EBE]/20 flex items-center justify-center gap-3 group cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isCheckingOut ? <Loader2 className="animate-spin" /> : <Zap size={24} className="group-hover:scale-125 transition-transform" />}
                  <span>Upgrade einlösen</span>
                </button>
                
                <button 
                  onClick={() => setShowUpsellModal(false)}
                  className="w-full text-brand-primary/40 text-sm font-bold hover:text-brand-primary transition-colors text-center"
                >
                  Vielleicht später
                </button>
              </div>

              <div className="flex items-center justify-center gap-4 opacity-30 grayscale pt-2 border-t border-black/5">
                <img src="https://upload.wikimedia.org/wikipedia/commons/b/ba/Stripe_Logo%2C_revised_2016.svg" alt="Stripe" className="h-3" referrerPolicy="no-referrer" />
                <img src="https://upload.wikimedia.org/wikipedia/commons/5/5e/Visa_Inc._logo.svg" alt="Visa" className="h-2" referrerPolicy="no-referrer" />
                <img src="https://upload.wikimedia.org/wikipedia/commons/2/2a/Mastercard-logo.svg" alt="Mastercard" className="h-4" referrerPolicy="no-referrer" />
              </div>
            </motion.div>
          </div>
        )}

        {showPollCreator && (
          <PollCreator 
            userHistory={[...savedResults, ...customResults].filter((v, i, a) => a.findIndex(t => t.id === v.id) === i)}
            onClose={() => {
              setShowPollCreator(false);
              setPollInitialSelectedIds([]);
            }}
            onCreatePoll={handleCreateAdvancedPoll}
            isCreating={isCreatingPoll}
            initialSelectedIds={pollInitialSelectedIds}
          />
        )}
      </AnimatePresence>

      {/* Exit Confirmation Modal */}
      <AnimatePresence>
        {showExitConfirmation && (
          <div className="fixed inset-0 z-[160] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowExitConfirmation(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-md bg-white rounded-[2.5rem] shadow-2xl flex flex-col max-h-[90vh] overflow-hidden border border-black/5"
            >
              <button 
                onClick={() => setShowExitConfirmation(false)}
                className="absolute top-6 right-6 p-2 hover:bg-black/5 rounded-full transition-colors z-20 bg-white/80 backdrop-blur-sm"
              >
                <X size={20} />
              </button>

              <div className="overflow-y-auto p-8 sm:p-10 space-y-6">
                <div className="text-center space-y-4">
                  <div className="w-16 h-16 bg-[#FF9EBE]/10 text-[#FF9EBE] rounded-3xl flex items-center justify-center mx-auto mb-2 animate-pulse">
                    <AlertTriangle size={32} />
                  </div>
                  <h3 className="text-2xl font-serif font-bold text-brand-primary">
                    Ergebnisse wirklich verlassen?
                  </h3>
                  <p className="text-brand-primary/70 text-sm leading-relaxed">
                    Deine aktuelle Analyse und die generierten Frisuren gehen dabei verloren. Möchtest du deine Ergebnisse jetzt in deinem kostenlosen Profil speichern?
                  </p>
                </div>

                <div className="flex flex-col gap-3 pt-2">
                  <button 
                    onClick={() => {
                      if (user) {
                        setAuthMessage({ type: 'success', text: "Deine Ergebnisse sind bereits sicher in deinem kostenlosen Profil gespeichert! 🛡️" });
                        setShowExitConfirmation(false);
                      } else {
                        setIsRegistering(true);
                        setShowLoginModal(true);
                        setShowExitConfirmation(false);
                      }
                    }}
                    className="w-full py-4 bg-[#FF9EBE] text-white rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-[#FF9EBE]/90 transition-all shadow-xl shadow-[#FF9EBE]/20 flex items-center justify-center gap-2"
                  >
                    <Save size={16} />
                    Jetzt speichern & sichern
                  </button>

                  <button 
                    onClick={() => {
                      isExitingRef.current = true;
                      setShowExitConfirmation(false);
                      reset();
                      setShowGallery(false);
                      setDashboardTab('overview');
                      setActivePoll(null);
                      setVotedId(null);
                      setIsPollSyncing(false);
                      const url = new URL(window.location.href);
                      url.searchParams.delete('poll');
                      window.history.replaceState({}, '', url.toString());
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                      
                      // Go back once in history to clean up the dummy state
                      window.history.back();
                      
                      setTimeout(() => {
                        isExitingRef.current = false;
                      }, 500);
                    }}
                    className="w-full py-3 bg-red-50 hover:bg-red-100 text-red-600 rounded-2xl font-bold text-xs transition-colors text-center"
                  >
                    Trotzdem verlassen
                  </button>

                  <button 
                    onClick={() => setShowExitConfirmation(false)}
                    className="w-full py-3 bg-black/5 hover:bg-black/10 text-brand-primary rounded-2xl font-bold text-xs transition-colors text-center"
                  >
                    Abbrechen
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Global Notifications */}
      <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-[500] w-full max-w-sm px-4 pointer-events-none">
        <AnimatePresence>
          {authMessage && (
            <motion.div 
              initial={{ opacity: 0, y: 20, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.9 }}
              className={`p-4 rounded-2xl shadow-2xl flex items-center gap-3 pointer-events-auto ${
                authMessage.type === 'success' ? 'bg-green-600 text-white' :
                authMessage.type === 'error' ? 'bg-red-600 text-white' :
                'bg-brand-primary text-white'
              }`}
            >
              <div className="shrink-0">
                {authMessage.type === 'success' ? <CheckCircle2 size={20} /> : 
                 authMessage.type === 'error' ? <AlertCircle size={20} /> : <Bell size={20} />}
              </div>
              <p className="text-sm font-medium flex-1">{authMessage.text}</p>
              <button onClick={() => setAuthMessage(null)} className="p-1 hover:bg-white/20 rounded-lg transition-colors">
                <X size={16} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
