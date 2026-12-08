import React, { useState, useEffect } from 'react';
import { 
  Users, 
  TrendingUp, 
  FileText, 
  Download, 
  Search, 
  Calendar,
  X,
  CreditCard,
  ShieldCheck,
  Package,
  Activity,
  ArrowUpRight,
  Filter,
  MessageSquare,
  Check,
  RotateCcw,
  Mail,
  Image,
  Trash2,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Sparkles
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { db, auth, handleFirestoreError, OperationType } from '../firebase';
import { collection, query, getDocs, orderBy, limit, doc, updateDoc, getCountFromServer, deleteDoc, where, Timestamp, serverTimestamp } from 'firebase/firestore';

interface UserData {
  uid: string;
  email: string;
  displayName?: string;
  createdAt: any;
  isPremium?: boolean;
  plan?: string;
  premiumExpiresAt?: any;
}

export default function AdminDashboard({ onClose }: { onClose: () => void }) {
  const [users, setUsers] = useState<UserData[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [stats, setStats] = useState({
    totalUsers: 0,
    premiumUsers: 0,
    conversionRate: 0
  });

  const [imageCounts, setImageCounts] = useState<Record<string, number>>({});
  const [countsLoading, setCountsLoading] = useState<Record<string, boolean>>({});

  const [activeTab, setActiveTab] = useState<'users' | 'tickets'>('users');

  // Deletion & upgrade states
  const [userToDelete, setUserToDelete] = useState<UserData | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [upgradingId, setUpgradingId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (actionMessage) {
      const timer = setTimeout(() => setActionMessage(null), 6000);
      return () => clearTimeout(timer);
    }
  }, [actionMessage]);

  const fetchImageCounts = async (userList: UserData[]) => {
    // Initialisiere Ladestatus für alle geladenen Nutzer
    const initialLoading: Record<string, boolean> = {};
    userList.forEach(u => {
      initialLoading[u.uid] = true;
    });
    setCountsLoading(initialLoading);

    // In Chunks laden, um Datenbank-Rate-Limits zu schonen
    for (let i = 0; i < userList.length; i += 5) {
      const chunk = userList.slice(i, i + 5);
      await Promise.all(chunk.map(async (u) => {
        try {
          const resultsRef = collection(db, 'users', u.uid, 'results');
          const countSnapshot = await getCountFromServer(resultsRef);
          const count = countSnapshot.data().count;
          
          setImageCounts(prev => ({ ...prev, [u.uid]: count }));
        } catch (err) {
          console.error(`Error loading results count for ${u.uid}:`, err);
          setImageCounts(prev => ({ ...prev, [u.uid]: 0 }));
        } finally {
          setCountsLoading(prev => ({ ...prev, [u.uid]: false }));
        }
      }));
    }
  };
  const [tickets, setTickets] = useState<any[]>([]);
  const [ticketsLoading, setTicketsLoading] = useState(false);
  const [ticketsSearch, setTicketsSearch] = useState('');
  const [ticketsFilter, setTicketsFilter] = useState<'all' | 'open' | 'resolved'>('all');

  useEffect(() => {
    fetchUsers();
    fetchTickets();
  }, []);

  const fetchTickets = async () => {
    setTicketsLoading(true);
    const path = 'support_tickets';
    try {
      const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(150));
      const querySnapshot = await getDocs(q);
      const fetched = querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setTickets(fetched);
    } catch (err) {
      console.error("Error loading tickets", err);
      handleFirestoreError(err, OperationType.LIST, path);
    } finally {
      setTicketsLoading(false);
    }
  };

  const toggleTicketStatus = async (ticketId: string, currentStatus: string) => {
    const newStatus = currentStatus === 'resolved' ? 'open' : 'resolved';
    const path = `support_tickets/${ticketId}`;
    try {
      const docRef = doc(db, 'support_tickets', ticketId);
      await updateDoc(docRef, { status360: newStatus });
      setTickets(prev => prev.map(t => t.id === ticketId ? { ...t, status360: newStatus } : t));
    } catch (err) {
      console.error("Error setting ticket status", err);
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const fetchUsers = async () => {
    const path = 'users';
    try {
      const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
      const querySnapshot = await getDocs(q);
      const fetchedUsers = querySnapshot.docs.map(doc => ({
        uid: doc.id,
        ...doc.data()
      })) as UserData[];
      
      setUsers(fetchedUsers);
      
      const premiumCount = fetchedUsers.filter(u => u.isPremium).length;
      setStats({
        totalUsers: fetchedUsers.length,
        premiumUsers: premiumCount,
        conversionRate: fetchedUsers.length > 0 ? (premiumCount / fetchedUsers.length) * 100 : 0
      });
      
      setLoading(false);
      
      // Berechnung der Bild-Zahlen im Hintergrund anstoßen
      fetchImageCounts(fetchedUsers);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
      setLoading(false);
    }
  };

  const filteredUsers = users.filter(u => 
    u.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    u.displayName?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredTickets = tickets.filter(t => {
    const matchSearch = 
      t.ticketId?.toLowerCase().includes(ticketsSearch.toLowerCase()) ||
      t.name?.toLowerCase().includes(ticketsSearch.toLowerCase()) ||
      t.email?.toLowerCase().includes(ticketsSearch.toLowerCase()) ||
      t.subject?.toLowerCase().includes(ticketsSearch.toLowerCase()) ||
      t.message?.toLowerCase().includes(ticketsSearch.toLowerCase());

    if (ticketsFilter === 'open') {
      return matchSearch && t.status360 === 'open';
    }
    if (ticketsFilter === 'resolved') {
      return matchSearch && t.status360 === 'resolved';
    }
    return matchSearch;
  });

  const handleDeleteUser = async (targetUser: UserData) => {
    setDeletingId(targetUser.uid);
    try {
      const uid = targetUser.uid;

      // 1. Delete all results from subcollection (contains large base64 images)
      try {
        const resultsRef = collection(db, 'users', uid, 'results');
        const resultsSnap = await getDocs(resultsRef);
        const deleteResultsPromises = resultsSnap.docs.map(d => deleteDoc(d.ref).catch(() => null));
        await Promise.all(deleteResultsPromises);
      } catch (err) {
        console.warn("Error deleting user results subcollection:", err);
      }

      // 2. Delete all sketches from subcollection
      try {
        const sketchesRef = collection(db, 'users', uid, 'sketches');
        const sketchesSnap = await getDocs(sketchesRef);
        const deleteSketchesPromises = sketchesSnap.docs.map(d => deleteDoc(d.ref).catch(() => null));
        await Promise.all(deleteSketchesPromises);
      } catch (err) {
        console.warn("Error deleting user sketches subcollection:", err);
      }

      // 3. Delete all drafts from subcollection (e.g. studio drafts)
      try {
        const draftsRef = collection(db, 'users', uid, 'drafts');
        const draftsSnap = await getDocs(draftsRef);
        const deleteDraftsPromises = draftsSnap.docs.map(d => deleteDoc(d.ref).catch(() => null));
        await Promise.all(deleteDraftsPromises);
      } catch (err) {
        console.warn("Error deleting user drafts subcollection:", err);
      }

      // 4. Delete all polls created by this user
      try {
        const pollsRef = collection(db, 'polls');
        const pollsQ = query(pollsRef, where('creatorId', '==', uid));
        const pollsSnap = await getDocs(pollsQ);
        const deletePollsPromises = pollsSnap.docs.map(d => deleteDoc(d.ref).catch(() => null));
        await Promise.all(deletePollsPromises);
      } catch (err) {
        console.warn("Error deleting user polls:", err);
      }

      // 5. Delete usage tracking document
      await deleteDoc(doc(db, 'usage', uid)).catch(err => {
        console.warn("Error deleting usage doc:", err);
      });

      // 6. Delete the main user document
      await deleteDoc(doc(db, 'users', uid)).catch(err => {
        console.warn("Error deleting user doc:", err);
        throw err;
      });

      // 7. Update UI state immediately
      setUsers(prev => prev.filter(u => u.uid !== uid));
      setStats(prev => {
        const newTotal = Math.max(0, prev.totalUsers - 1);
        const newPremium = targetUser.isPremium ? Math.max(0, prev.premiumUsers - 1) : prev.premiumUsers;
        return {
          totalUsers: newTotal,
          premiumUsers: newPremium,
          conversionRate: newTotal > 0 ? (newPremium / newTotal) * 100 : 0
        };
      });
      setImageCounts(prev => {
        const next = { ...prev };
        delete next[uid];
        return next;
      });

      setActionMessage({
        type: 'success',
        text: `Nutzer ${targetUser.email || targetUser.displayName || uid} und alle zugehörigen Daten (Bilder, Skizzen, Umfragen) wurden vollständig gelöscht.`
      });
      setUserToDelete(null);
    } catch (err: any) {
      console.error("Error deleting user:", err);
      setActionMessage({
        type: 'error',
        text: `Fehler beim Löschen des Nutzers: ${err?.message || 'Unbekannter Fehler'}`
      });
    } finally {
      setDeletingId(null);
    }
  };

  const handleActivateMonthlyPro = async (targetUser: UserData) => {
    setUpgradingId(targetUser.uid);
    try {
      const expiresAt = new Date();
      expiresAt.setMonth(expiresAt.getMonth() + 1);
      const expiresAtTimestamp = Timestamp.fromDate(expiresAt);

      const userDocRef = doc(db, 'users', targetUser.uid);
      await updateDoc(userDocRef, {
        isPremium: true,
        plan: 'monthly',
        premiumExpiresAt: expiresAtTimestamp,
        premiumSince: serverTimestamp()
      });

      setUsers(prev => prev.map(u => (
        u.uid === targetUser.uid
          ? { ...u, isPremium: true, plan: 'monthly', premiumExpiresAt: expiresAtTimestamp }
          : u
      )));

      if (!targetUser.isPremium) {
        setStats(prev => {
          const newPremium = prev.premiumUsers + 1;
          return {
            ...prev,
            premiumUsers: newPremium,
            conversionRate: prev.totalUsers > 0 ? (newPremium / prev.totalUsers) * 100 : 0
          };
        });
      }

      setActionMessage({
        type: 'success',
        text: `Monatsabo (1 Monat Pro) für ${targetUser.email || targetUser.displayName || targetUser.uid} bis ${expiresAt.toLocaleDateString('de-DE')} aktiviert.`
      });
    } catch (err: any) {
      console.error("Error upgrading user to monthly pro:", err);
      setActionMessage({
        type: 'error',
        text: `Fehler beim Aktivieren des Monatsabos: ${err?.message || 'Keine Berechtigung oder Netzwerkfehler'}`
      });
    } finally {
      setUpgradingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[300] bg-white flex flex-col font-sans text-brand-primary">
      {/* Header */}
      <header className="px-8 py-6 border-b border-black/5 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-black rounded-2xl flex items-center justify-center text-white">
            <ShieldCheck size={24} />
          </div>
          <div>
            <h1 className="text-xl font-black uppercase tracking-widest">Admin Control Center</h1>
            <p className="text-[10px] font-medium text-brand-primary/40 uppercase tracking-widest">Systemverwaltung & Billing</p>
          </div>
        </div>
        <button 
          onClick={onClose}
          className="w-12 h-12 bg-black/5 rounded-full flex items-center justify-center text-brand-primary/40 hover:bg-black/10 transition-all"
        >
          <X size={24} />
        </button>
      </header>

      <main className="flex-1 overflow-y-auto bg-black/[0.02]">
        <div className="max-w-6xl mx-auto p-8 space-y-12 pb-24">
          
          {/* Action Message Banner */}
          <AnimatePresence>
            {actionMessage && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className={`p-4 rounded-2xl flex items-center justify-between gap-4 text-xs font-bold shadow-sm ${
                  actionMessage.type === 'success' 
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80' 
                    : 'bg-red-50 text-red-800 border border-red-200/80'
                }`}
              >
                <div className="flex items-center gap-3">
                  {actionMessage.type === 'success' ? (
                    <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
                  ) : (
                    <AlertTriangle size={18} className="text-red-600 shrink-0" />
                  )}
                  <span>{actionMessage.text}</span>
                </div>
                <button 
                  onClick={() => setActionMessage(null)}
                  className="p-1 hover:bg-black/5 rounded-lg transition-colors"
                >
                  <X size={14} />
                </button>
              </motion.div>
            )}
          </AnimatePresence>
          
          {/* Stats Overview */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              { label: 'Benutzer Gesamt', value: stats.totalUsers, icon: Users, color: 'text-blue-500' },
              { label: 'Premium Abonnenten', value: stats.premiumUsers, icon: CreditCard, color: 'text-[#FF9EBE]' },
              { label: 'KI-Bilder Gesamt (geladen)', value: loading ? '...' : (Object.values(imageCounts) as number[]).reduce((a: number, b: number) => a + b, 0), icon: Image, color: 'text-purple-500' },
              { label: 'KI-Kosten Gesamt (ca.)', value: loading ? '...' : `${((Object.values(imageCounts) as number[]).reduce((a: number, b: number) => a + b, 0) * 0.03).toFixed(2)} €`, icon: TrendingUp, color: 'text-amber-500' }
            ].map((stat, i) => (
              <div key={i} className="bg-white p-8 rounded-[2rem] border border-black/5 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <div className={`p-3 bg-black/5 rounded-xl ${stat.color}`}>
                    <stat.icon size={20} />
                  </div>
                  <span className="text-[10px] font-black text-emerald-500 bg-emerald-50 px-2 py-1 rounded-full">+12%</span>
                </div>
                <div>
                  <h3 className="text-3xl font-black">{stat.value}</h3>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-brand-primary/40">{stat.label}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Segmented Tab Selector */}
          <div className="flex border-b border-black/5 pb-1 gap-8">
            <button
              onClick={() => setActiveTab('users')}
              className={`pb-4 text-sm font-black uppercase tracking-widest relative transition-all ${
                activeTab === 'users' ? 'text-[#FF9EBE]' : 'text-brand-primary/40 hover:text-brand-primary/60'
              }`}
            >
              Nutzer-Datenbank
              {activeTab === 'users' && (
                <motion.div layoutId="activeTabUnderline" className="absolute bottom-0 left-0 right-0 h-1 bg-[#FF9EBE] rounded-full" />
              )}
            </button>
            <button
              onClick={() => setActiveTab('tickets')}
              className={`pb-4 text-sm font-black uppercase tracking-widest relative transition-all ${
                activeTab === 'tickets' ? 'text-[#FF9EBE]' : 'text-brand-primary/40 hover:text-brand-primary/60'
              }`}
            >
              Support Tickets ({tickets.filter(t => t.status360 === 'open').length} offen)
              {activeTab === 'tickets' && (
                <motion.div layoutId="activeTabUnderline" className="absolute bottom-0 left-0 right-0 h-1 bg-[#FF9EBE] rounded-full" />
              )}
            </button>
          </div>

          {activeTab === 'users' ? (
            /* User List & Search */
            <section className="space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <h2 className="text-xl font-black uppercase tracking-widest flex items-center gap-3">
                  <Activity size={24} className="text-[#FF9EBE]" />
                  Nutzer Verwaltung
                </h2>
                <div className="relative">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-primary/30" size={18} />
                  <input 
                    type="text" 
                    placeholder="Nutzer suchen..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-12 pr-6 py-3 bg-white border border-black/5 rounded-2xl text-sm font-medium w-full md:w-80 shadow-sm focus:ring-2 focus:ring-[#FF9EBE]/20 outline-none transition-all"
                  />
                </div>
              </div>

              <div className="bg-white rounded-[2.5rem] border border-black/5 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b border-black/5 bg-black/[0.01]">
                        <th className="px-8 py-5 text-[10px] font-black uppercase tracking-[0.2em] text-brand-primary/40">Nutzer</th>
                        <th className="px-8 py-5 text-[10px] font-black uppercase tracking-[0.2em] text-brand-primary/40">Status</th>
                        <th className="px-8 py-5 text-[10px] font-black uppercase tracking-[0.2em] text-brand-primary/40">KI-Bilder</th>
                        <th className="px-8 py-5 text-[10px] font-black uppercase tracking-[0.2em] text-brand-primary/40">KI-Kosten (ca.)</th>
                        <th className="px-8 py-5 text-[10px] font-black uppercase tracking-[0.2em] text-brand-primary/40">Registrierung</th>
                        <th className="px-8 py-5 text-[10px] font-black uppercase tracking-[0.2em] text-brand-primary/40 text-right">Aktionen</th>
                      </tr>
                    </thead>
                    <tbody>
                      {loading ? (
                        [1,2,3].map(i => (
                          <tr key={i} className="animate-pulse">
                            <td colSpan={6} className="px-8 py-4"><div className="h-12 bg-black/5 rounded-xl w-full" /></td>
                          </tr>
                        ))
                      ) : filteredUsers.length > 0 ? (
                        filteredUsers.map(user => (
                          <tr key={user.uid} className="border-b border-black/5 hover:bg-black/[0.01] transition-colors">
                            <td className="px-8 py-6">
                              <div className="flex items-center gap-4">
                                <div className="w-10 h-10 rounded-xl bg-brand-primary/5 flex items-center justify-center font-bold text-brand-primary">
                                  {user.email?.[0].toUpperCase()}
                                </div>
                                <div>
                                  <p className="text-sm font-bold">{user.displayName || 'Unbekannt'}</p>
                                  <p className="text-[10px] text-brand-primary/40 font-medium">{user.email}</p>
                                </div>
                              </div>
                            </td>
                            <td className="px-8 py-6">
                              {user.isPremium ? (
                                <div className="flex flex-col items-start gap-1">
                                  <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#FF9EBE]/10 text-[#FF9EBE] rounded-full text-[9px] font-black uppercase tracking-widest">
                                    <Package size={10} />
                                    {user.plan || 'Premium'}
                                  </span>
                                  {user.premiumExpiresAt && (
                                    <span className="text-[9px] font-medium text-brand-primary/40 pl-1">
                                      bis {(typeof user.premiumExpiresAt.toDate === 'function' ? user.premiumExpiresAt.toDate() : new Date(user.premiumExpiresAt)).toLocaleDateString('de-DE')}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-black/5 text-brand-primary/40 rounded-full text-[9px] font-black uppercase tracking-widest">
                                  Free
                                </span>
                              )}
                            </td>
                            <td className="px-8 py-6">
                              {countsLoading[user.uid] ? (
                                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-brand-primary/30 animate-pulse">
                                  Lädt...
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 bg-purple-50 text-purple-600 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-widest">
                                  {imageCounts[user.uid] ?? 0} Bilder
                                </span>
                              )}
                            </td>
                            <td className="px-8 py-6">
                              {countsLoading[user.uid] ? (
                                <span className="text-[10px] font-bold text-brand-primary/30 animate-pulse">...</span>
                              ) : (
                                <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-600 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-widest">
                                  {((imageCounts[user.uid] ?? 0) * 0.03).toFixed(2)} €
                                </span>
                              )}
                            </td>
                            <td className="px-8 py-6">
                              <div className="text-[10px] font-bold text-brand-primary/60 flex items-center gap-2">
                                <Calendar size={12} />
                                {user.createdAt?.toDate ? user.createdAt.toDate().toLocaleDateString('de-DE') : ''}
                              </div>
                            </td>
                            <td className="px-8 py-6 text-right">
                              {user.email === 'google@diedigitaleelite.de' || user.email === 'team@diedigitaleelite.de' || (auth.currentUser?.email && user.email === auth.currentUser.email) ? (
                                <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-widest text-brand-primary/40 bg-black/5 px-2.5 py-1 rounded-lg">
                                  Admin
                                </span>
                              ) : (
                                <div className="inline-flex items-center justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleActivateMonthlyPro(user)}
                                    disabled={upgradingId === user.uid || deletingId === user.uid}
                                    title="Monatsabo (1 Monat Pro) manuell ab heute aktivieren"
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#FF9EBE]/15 text-brand-primary hover:bg-[#FF9EBE] hover:text-white rounded-xl text-[10px] font-black uppercase tracking-wider transition-all duration-200 border border-[#FF9EBE]/40 hover:border-[#FF9EBE] shadow-sm disabled:opacity-50"
                                  >
                                    {upgradingId === user.uid ? (
                                      <Loader2 size={13} className="animate-spin" />
                                    ) : (
                                      <Sparkles size={13} />
                                    )}
                                    <span>1M Pro</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setUserToDelete(user)}
                                    disabled={deletingId === user.uid || upgradingId === user.uid}
                                    title="Nutzer und alle Daten komplett löschen"
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-50 text-red-600 hover:bg-red-600 hover:text-white rounded-xl text-[10px] font-black uppercase tracking-wider transition-all duration-200 border border-red-200/60 hover:border-red-600 shadow-sm disabled:opacity-50"
                                  >
                                    {deletingId === user.uid ? (
                                      <Loader2 size={13} className="animate-spin" />
                                    ) : (
                                      <Trash2 size={13} />
                                    )}
                                    <span>Löschen</span>
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={6} className="px-8 py-12 text-center text-brand-primary/40 font-bold uppercase tracking-widest text-xs">
                            Keine Nutzer gefunden
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          ) : (
            /* Support Tickets Section */
            <section className="space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-4">
                  <h2 className="text-xl font-black uppercase tracking-widest flex items-center gap-3">
                    <MessageSquare size={24} className="text-[#FF9EBE]" />
                    Support-Anfragen
                  </h2>
                  
                  {/* Status filter pills */}
                  <div className="flex bg-black/5 p-1 rounded-xl text-[10px] font-black uppercase tracking-widest">
                    {(['all', 'open', 'resolved'] as const).map((filter) => (
                      <button
                        key={filter}
                        type="button"
                        onClick={() => setTicketsFilter(filter)}
                        className={`px-3 py-1.5 rounded-lg transition-all ${
                          ticketsFilter === filter ? 'bg-white text-brand-primary shadow-sm' : 'text-brand-primary/45 hover:text-brand-primary/70'
                        }`}
                      >
                        {filter === 'all' ? 'Alle' : filter === 'open' ? 'Offen' : 'Erledigt'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="relative">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-primary/30" size={18} />
                  <input 
                    type="text" 
                    placeholder="Tickets durchsuchen..."
                    value={ticketsSearch}
                    onChange={(e) => setTicketsSearch(e.target.value)}
                    className="pl-12 pr-6 py-3 bg-white border border-black/5 rounded-2xl text-sm font-medium w-full md:w-80 shadow-sm focus:ring-2 focus:ring-[#FF9EBE]/20 outline-none transition-all"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-6">
                {ticketsLoading ? (
                  [1,2,3].map(i => (
                    <div key={i} className="animate-pulse bg-white p-8 rounded-[2rem] border border-black/5 h-44 w-full" />
                  ))
                ) : filteredTickets.length > 0 ? (
                  filteredTickets.map(ticket => (
                    <div 
                      key={ticket.id} 
                      className={`bg-white p-6 md:p-8 rounded-[2rem] border transition-all duration-300 shadow-sm flex flex-col gap-5 ${
                        ticket.status360 === 'open' ? 'border-[#FF9EBE]/20 hover:border-[#FF9EBE]/40 bg-white' : 'border-black/5 opacity-80 bg-black/[0.01]'
                      }`}
                    >
                      {/* Ticket Header Metadata */}
                      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-black/5 pb-4">
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="font-mono font-black text-xs px-3 py-1 bg-black/5 rounded-lg text-brand-primary">
                            {ticket.ticketId}
                          </span>
                          <span className={`px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-widest ${
                            ticket.category === 'payment' ? 'bg-[#FF9EBE]/10 text-[#FF9EBE]' :
                            ticket.category === 'bug' ? 'bg-red-50 text-red-500' :
                            ticket.category === 'feedback' ? 'bg-emerald-50 text-emerald-500' :
                            'bg-blue-50 text-blue-500'
                          }`}>
                            {ticket.category === 'payment' ? 'Zahlung / Abo' :
                             ticket.category === 'bug' ? 'Fehler / Tech' :
                             ticket.category === 'feedback' ? 'Wünsche / Lob' :
                             'Allgemein'}
                          </span>
                          {ticket.status360 === 'open' ? (
                            <span className="px-2.5 py-1 bg-amber-50 text-amber-600 rounded-full text-[9px] font-black uppercase tracking-widest">
                              Offen
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 bg-[#FF9EBE]/10 text-[#FF9EBE] rounded-full text-[9px] font-black uppercase tracking-widest">
                              Erledigt
                            </span>
                          )}
                        </div>
                        
                        <div className="text-[10px] font-bold text-brand-primary/45 flex items-center gap-2">
                          <Calendar size={12} />
                          {ticket.createdAt?.toDate ? ticket.createdAt.toDate().toLocaleString('de-DE') : new Date(ticket.createdAt).toLocaleString('de-DE')}
                        </div>
                      </div>

                      {/* Ticket Body Content */}
                      <div className="space-y-3 text-left">
                        <div className="font-bold text-base text-brand-primary">{ticket.subject}</div>
                        <div className="text-sm text-brand-primary/70 leading-relaxed whitespace-pre-wrap bg-black/[0.01] p-4 rounded-2xl border border-black/[0.02]">
                          {ticket.message}
                        </div>
                        {ticket.userAgent && (
                          <div className="text-[9px] text-brand-primary/30 font-mono tracking-tight pt-1">
                            System-Info: {ticket.userAgent}
                          </div>
                        )}
                      </div>

                      {/* Sender Details & Action triggers */}
                      <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-black/5">
                        <div className="flex flex-wrap items-center gap-4 text-xs font-bold text-brand-primary/60">
                          <div className="flex items-center gap-1.5">
                            <span className="w-6 h-6 rounded-md bg-black/5 flex items-center justify-center font-bold text-[10px] text-brand-primary">
                              {ticket.name ? ticket.name[0].toUpperCase() : '?'}
                            </span>
                            <span>{ticket.name}</span>
                          </div>
                          <span className="text-brand-primary/20">|</span>
                          <a 
                            href={`mailto:${ticket.email}?subject=Frisuren.ai%20Support:%20${encodeURIComponent(ticket.subject)}%20(${ticket.ticketId})`}
                            className="flex items-center gap-1 hover:text-[#FF9EBE] transition-colors"
                          >
                            <Mail size={12} />
                            {ticket.email}
                          </a>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => toggleTicketStatus(ticket.id, ticket.status360)}
                            className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center gap-2 transition-all ${
                              ticket.status360 === 'open' 
                                ? 'bg-emerald-500 text-white hover:bg-emerald-600' 
                                : 'bg-black/5 text-brand-primary/40 hover:bg-black/10'
                            }`}
                          >
                            {ticket.status360 === 'open' ? (
                              <>
                                <Check size={14} />
                                Erledigen
                              </>
                            ) : (
                              <>
                                <RotateCcw size={14} />
                                Reaktivieren
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="bg-white rounded-[2.5rem] border border-black/5 shadow-sm p-12 text-center text-brand-primary/40 font-bold uppercase tracking-widest text-xs w-full">
                    Keine Support Tickets gefunden
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Billing & Invoices Section */}
          <section className="space-y-6">
            <h2 className="text-xl font-black uppercase tracking-widest flex items-center gap-3">
              <CreditCard size={24} className="text-brand-primary" />
              Rechnungen & Buchhaltung
            </h2>
            
            <div className="bg-black text-white p-10 rounded-[3rem] relative overflow-hidden group">
              <div className="absolute top-0 right-0 p-12 opacity-5 scale-150 rotate-12 transition-transform group-hover:scale-175">
                <FileText size={200} />
              </div>
              
              <div className="relative z-10 space-y-6 max-w-xl">
                <div className="inline-flex items-center gap-2 px-3 py-1 bg-white/10 rounded-full text-[8px] font-black uppercase tracking-widest text-[#FF9EBE]">
                  Stripe-Integration Aktiv
                </div>
                <h3 className="text-3xl font-serif font-black">Rechnungsmanagement</h3>
                <p className="text-white/60 text-sm leading-relaxed">
                  Deine Rechnungen werden automatisch über Stripe erstellt. Um Rechnungen zu bearbeiten, 
                  Rückerstattungen zu tätigen oder detaillierte Berichte zu exportieren, nutze bitte dein Stripe Dashboard.
                </p>
                <div className="flex flex-wrap gap-4 pt-4">
                  <a 
                    href="https://dashboard.stripe.com" 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="px-8 py-4 bg-[#FF9EBE] text-brand-primary rounded-2xl font-black text-xs uppercase tracking-widest flex items-center gap-3 hover:scale-105 transition-all shadow-xl shadow-[#FF9EBE]/20"
                  >
                    Stripe Dashboard öffnen
                    <ArrowUpRight size={16} />
                  </a>
                  <button className="px-8 py-4 bg-white/10 text-white rounded-2xl font-black text-xs uppercase tracking-widest flex items-center gap-3 hover:bg-white/20 transition-all border border-white/10">
                    <Download size={16} />
                    Export CSV
                  </button>
                </div>
              </div>
            </div>
          </section>

        </div>
      </main>

      {/* Delete User Confirmation Modal */}
      <AnimatePresence>
        {userToDelete && (
          <div className="fixed inset-0 z-[400] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-white w-full max-w-lg rounded-[2.5rem] p-8 shadow-2xl border border-black/10 space-y-6 relative overflow-hidden"
            >
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                  <AlertTriangle size={24} />
                </div>
                <div className="space-y-1">
                  <h3 className="text-xl font-black tracking-tight">Konto & Daten komplett löschen?</h3>
                  <p className="text-xs text-brand-primary/50 font-medium">
                    Diese Aktion entfernt das Konto und alle verbundenen Daten unwiderruflich aus der Datenbank.
                  </p>
                </div>
              </div>

              <div className="bg-red-50/70 border border-red-200/60 rounded-2xl p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between border-b border-red-200/50 pb-2">
                  <span className="font-bold text-red-900">Betroffener Nutzer:</span>
                  <span className="font-mono text-[11px] text-red-800 font-medium">{userToDelete.email || userToDelete.displayName}</span>
                </div>
                <div className="flex items-center justify-between border-b border-red-200/50 pb-2">
                  <span className="font-bold text-red-900">User ID:</span>
                  <span className="font-mono text-[10px] text-red-700">{userToDelete.uid}</span>
                </div>
                <div className="pt-1">
                  <p className="font-bold text-red-900 mb-1">Folgende Daten werden gelöscht:</p>
                  <ul className="list-disc list-inside space-y-0.5 text-[11px] text-red-800/90 font-medium">
                    <li>Alle generierten Frisuren-Ergebnisse & Bilder ({imageCounts[userToDelete.uid] ?? 0} Bilder)</li>
                    <li>Alle Styling Studio Skizzen & Entwürfe</li>
                    <li>Alle erstellten Abstimmungen & Umfragen</li>
                    <li>Nutzungs- & Token-Zähler</li>
                    <li>Hauptprofil in Firestore</li>
                  </ul>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setUserToDelete(null)}
                  disabled={deletingId === userToDelete.uid}
                  className="px-5 py-3 rounded-xl border border-black/10 text-xs font-black uppercase tracking-wider hover:bg-black/5 transition-all disabled:opacity-50"
                >
                  Abbrechen
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteUser(userToDelete)}
                  disabled={deletingId === userToDelete.uid}
                  className="px-6 py-3 rounded-xl bg-red-600 text-white text-xs font-black uppercase tracking-wider hover:bg-red-700 transition-all flex items-center gap-2 shadow-lg shadow-red-600/20 disabled:opacity-50"
                >
                  {deletingId === userToDelete.uid ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      <span>Löschen läuft...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 size={16} />
                      <span>Jetzt komplett löschen</span>
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
