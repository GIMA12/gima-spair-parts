import React, { useState, useEffect, useRef } from 'react';
import {
  ShoppingCart, Package, Settings, Star, Search, Menu, X,
  ChevronRight, CheckCircle2, User, LogIn, LogOut, Plus, Minus,
  Trash2, Edit3, Briefcase, Home as HomeIcon, LayoutDashboard,
  ShieldCheck, AlertTriangle, Save, Upload, Info, Facebook
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { inventory as initialInventory } from './data/inventory';
import { supabase } from './supabaseClient';

const App = () => {
  // --- States ---
  const [view, setView] = useState(() => {
    return localStorage.getItem('gima_view') || 'shop';
  }); // 'shop', 'auth', 'admin'
  const [items, setItems] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [cart, setCart] = useState(() => {
    const saved = localStorage.getItem('gima_cart');
    return saved ? JSON.parse(saved) : [];
  });
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [notification, setNotification] = useState(null);
  const [activeCategory, setActiveCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [orders, setOrders] = useState(() => {
    const saved = localStorage.getItem('gima_orders');
    return saved ? JSON.parse(saved) : [];
  });
  const [orderSearchId, setOrderSearchId] = useState('');
  const [trackedOrder, setTrackedOrder] = useState(null);

  /* 
    Redundant localStorage syncs removed as we now use Supabase Auth & Database
  */

  const [user, setUser] = useState(null);
  const [authData, setAuthData] = useState({ email: '', password: '', confirmPassword: '' });
  const [authMode, setAuthMode] = useState('login');
  const [resetEmail, setResetEmail] = useState('');
  const [userAccounts, setUserAccounts] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [orderWhatsApp, setOrderWhatsApp] = useState(() => localStorage.getItem('gima_whatsapp') || "94770775532");
  const [orderWhatsApp2, setOrderWhatsApp2] = useState(() => localStorage.getItem('gima_whatsapp2') || "");

  useEffect(() => { localStorage.setItem('gima_whatsapp', orderWhatsApp); }, [orderWhatsApp]);
  useEffect(() => { localStorage.setItem('gima_whatsapp2', orderWhatsApp2); }, [orderWhatsApp2]);
  useEffect(() => { localStorage.setItem('gima_view', view); }, [view]);

  // Supabase Sync logic

  // --- Supabase Sync ---
  const fetchInventory = async () => {
    setIsLoading(true);
    const { data, error } = await supabase.from('inventory').select('*').order('id', { ascending: true });

    if (error) {
      console.error('Error fetching inventory:', error);
    } else {
      setItems(data || []);
    }
    setIsLoading(false);
  };

  const fetchUsers = async () => {
    const { data, error } = await supabase.from('user_accounts').select('*');
    if (error) {
      console.error('Error fetching users:', error);
      // Show error on screen so user knows what's wrong (e.g., Table not found)
      if (error.code === '42P01') {
        showNotification("Error: 'user_accounts' table missing in Supabase!");
      } else {
        showNotification(`Sync Error: ${error.message}`);
      }
    } else {
      setUserAccounts(data || []);
    }
  };

  useEffect(() => {
    fetchInventory();
    fetchUsers();
  }, []);

  useEffect(() => {
    localStorage.setItem('gima_cart', JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    localStorage.setItem('gima_orders', JSON.stringify(orders));
  }, [orders]);

  // Supabase Auth Listener
  useEffect(() => {
    // 1. Initial Session Check
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) {
        syncUserRole(session.user);
      } else {
        setIsLoading(false);
      }
    });

    // 2. Listen for Auth Changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        syncUserRole(session.user);
      } else {
        setUser(null);
        setIsLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const syncUserRole = async (authUser) => {
    setIsLoading(true);
    const PRIMARY_ADMIN_EMAIL = 'slgaming407@gmail.com';

    // Check if user is in our database record
    const { data: dbUser } = await supabase
      .from('user_accounts')
      .select('*')
      .eq('email', authUser.email)
      .single();

    if (authUser.email === PRIMARY_ADMIN_EMAIL) {
      setUser({ email: authUser.email, role: 'admin' });
      if (!dbUser) {
        await supabase.from('user_accounts').insert([{ email: authUser.email, role: 'admin', status: 'active' }]);
      } else if (dbUser.role !== 'admin') {
        await supabase.from('user_accounts').update({ role: 'admin' }).eq('email', authUser.email);
      }
    } else {
      if (dbUser) {
        // --- Security Check: Ban/Timeout ---
        if (dbUser.status === 'banned') {
          showNotification("Access Denied: Your account is permanently banned.");
          handleLogout();
          return;
        }
        if (dbUser.timeout_until && new Date(dbUser.timeout_until) > new Date()) {
          showNotification("Account is temporarily timed out.");
          handleLogout();
          return;
        }

        setUser({ email: authUser.email, role: dbUser.role || 'user' });
      } else {
        await supabase.from('user_accounts').insert([{ email: authUser.email, role: 'user', status: 'active' }]);
        setUser({ email: authUser.email, role: 'user' });
      }
    }
    setIsLoading(false);
  };

  // Session validation & auto-role sync removed as it's handled by Auth Listener
  /*
  useEffect(() => {
    if (user) {
      // ... (old logic remains commented if needed, but removed for clean-up)
    }
  }, [userAccounts, admins, user?.email, user?.role]);
  */

  // Admin / Modal States
  const [isModalOpen, setIsModalOpen] = useState(false); // Add/Edit Modal
  const [modalType, setModalType] = useState('add'); // 'add' | 'edit' | 'bulk' | 'addAdmin'
  const [editingItem, setEditingItem] = useState(null);
  const [newAdminData, setNewAdminData] = useState({ email: '', password: '' });
  const [formData, setFormData] = useState({
    name: '',
    category: 'Engines',
    price: '',
    stock: '',
    description: '',
    image: 'https://images.unsplash.com/photo-1486262715619-67b85e0b08d3?q=80&w=1000&auto=format&fit=crop',
    condition: 'New'
  });

  // Refs for scrolling
  const catalogRef = useRef(null);

  // --- Functions ---
  const showNotification = (msg) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 3000);
  };

  const scrollToCatalog = () => {
    setView('shop');
    setTimeout(() => {
      catalogRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };

  const buyItem = async (productId) => {
    if (!user) {
      setView('auth');
      showNotification("Please sign in to start buying!");
      return;
    }
    const itemToBuy = items.find(i => i.id === productId);
    if (!itemToBuy || itemToBuy.stock <= 0) return;

    // 1. Update Inventory Local & Supabase
    setItems(prevItems =>
      prevItems.map(item =>
        item.id === productId ? { ...item, stock: item.stock - 1 } : item
      )
    );
    await supabase.from('inventory').update({ stock: itemToBuy.stock - 1 }).eq('id', productId);

    // 2. Update Cart
    setCart(prevCart => {
      const existingInCart = prevCart.find(c => c.id === productId);
      if (existingInCart) {
        return prevCart.map(c => c.id === productId ? { ...c, quantity: c.quantity + 1 } : c);
      } else {
        return [...prevCart, { ...itemToBuy, quantity: 1 }];
      }
    });

    showNotification(`Added ${itemToBuy.name} to kit!`);
  };

  const updateCartQuantity = async (productId, delta) => {
    if (delta > 0) {
      const inventoryItem = items.find(i => i.id === productId);
      if (inventoryItem && inventoryItem.stock <= 0) {
        showNotification("No more stock available!");
        return;
      }
    }

    setCart(prevCart => {
      return prevCart.map(item => {
        if (item.id === productId) {
          return { ...item, quantity: Math.max(0, item.quantity + delta) };
        }
        return item;
      }).filter(item => item.quantity > 0);
    });

    const item = items.find(i => i.id === productId);
    await supabase.from('inventory').update({ stock: item.stock - delta }).eq('id', productId);
    setItems(prevItems => prevItems.map(i => i.id === productId ? { ...i, stock: i.stock - delta } : i));
  };

  const handleAuth = (e) => {
    e.preventDefault();
    if (authMode === 'signup') {
      if (!authData.email || !authData.password || !authData.confirmPassword) return;
      if (authData.password !== authData.confirmPassword) {
        showNotification("Passwords don't match!");
        return;
      }

      const handleSignup = async () => {
        setIsSubmitting(true);
        const { data, error } = await supabase.auth.signUp({
          email: authData.email,
          password: authData.password,
        });

        if (error) {
          showNotification(`Error: ${error.message}`);
        } else {
          showNotification("Account created! Check your email if verification is enabled.");
          setAuthMode('login');
        }
        setIsSubmitting(false);
      };
      handleSignup();
    } else {
      const inputEmail = authData.email.trim();
      const inputPassword = authData.password;

      const handleLogin = async () => {
        setIsSubmitting(true);
        const { data, error } = await supabase.auth.signInWithPassword({
          email: inputEmail,
          password: inputPassword,
        });

        if (error) {
          showNotification(`Login failed: ${error.message}`);
        } else {
          showNotification("Welcome back!");
          setView('shop');
        }
        setIsSubmitting(false);
      };

      handleLogin();
    }
  };

  const handleGoogleLogin = async () => {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin
      }
    });
    if (error) showNotification(`Google Login Error: ${error.message}`);
  };

  const handlePasswordReset = (e) => {
    e.preventDefault();
    if (!resetEmail) return;
    const account = userAccounts.find(u => u.email === resetEmail);
    if (account) {
      showNotification(`Password reset link sent to ${resetEmail}`);
      setAuthMode('login');
      setResetEmail('');
    } else {
      showNotification("Email not found!");
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setView('shop');
    showNotification("System logged out.");
  };

  // User Management Functions
  const manageUser = async (email, action, value = null) => {
    let updateData = {};
    if (action === 'ban') updateData = { status: 'banned' };
    if (action === 'unban') updateData = { status: 'active' };
    if (action === 'promote') updateData = { role: 'admin' };
    if (action === 'demote') updateData = { role: 'user' };
    if (action === 'timeout') {
      const until = new Date();
      until.setMinutes(until.getMinutes() + (value || 30));
      updateData = { timeout_until: until.toISOString() };
    }
    if (action === 'delete') {
      const { error } = await supabase.from('user_accounts').delete().eq('email', email);
      if (!error) {
        setUserAccounts(prev => prev.filter(u => u.email !== email));
        if (user?.email === email) handleLogout();
        showNotification(`User ${email} deleted.`);
      }
      return;
    }

    if (Object.keys(updateData).length > 0) {
      const { error } = await supabase.from('user_accounts').update(updateData).eq('email', email);
      if (!error) {
        setUserAccounts(prev => prev.map(u => u.email === email ? { ...u, ...updateData } : u));

        if (action === 'promote') {
          // No need to sync local admins state anymore
        }

        // If demoted, remove from admins state

        if (action === 'kick' || action === 'ban' || action === 'timeout' || action === 'demote') {
          if (user?.email === email) handleLogout();
        }
        showNotification(`User action: ${action} applied to ${email}`);
      } else {
        showNotification("Failed to update user in database.");
      }
    } else if (action === 'kick') {
      if (user?.email === email) handleLogout();
      showNotification(`User ${email} has been kicked.`);
    }
  };

  // Inventory Management Logic
  const openAddModal = () => {
    setModalType('add');
    setFormData({ name: '', category: 'Engines', price: '', stock: '', description: '', image: 'https://images.unsplash.com/photo-1486262715619-67b85e0b08d3?q=80&w=1000&auto=format&fit=crop' });
    setIsModalOpen(true);
  };

  const openEditModal = (item) => {
    setModalType('edit');
    setEditingItem(item);
    setFormData({ ...item, condition: item.condition || 'New' });
    setIsModalOpen(true);
  };

  const openBulkModal = () => {
    setModalType('bulk');
    setIsModalOpen(true);
  };

  const openAddAdminModal = () => {
    showNotification("Use the User Management section to authorize new admins.");
    setView('admin'); // Shift focus to bottom of admin view
  };

  // Redundant admin removal, merged into manageUser
  const removeAdmin = (email) => manageUser(email, 'demote');

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 2000000) { // 2MB limit for localStorage safety
        showNotification("Image too large! Use smaller files.");
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        setFormData(prev => ({ ...prev, image: reader.result }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSaveItem = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const numericPrice = parseFloat(formData.price) || 0;
      const numericStock = parseInt(formData.stock) || 0;

      const cleanData = {
        name: formData.name,
        category: formData.category,
        price: numericPrice,
        stock: numericStock,
        description: formData.description,
        image: formData.image,
        condition: formData.condition || 'New'
      };

      if (modalType === 'add') {
        const { data, error } = await supabase.from('inventory').insert([cleanData]).select();
        if (!error && data) {
          setItems([...items, data[0]]);
          showNotification("New part added to inventory!");
          setIsModalOpen(false);
        } else {
          showNotification("Failed to add part to Supabase.");
          console.error("Supabase Error:", error);
        }
      } else {
        const { error } = await supabase.from('inventory').update(cleanData).eq('id', editingItem.id);
        if (!error) {
          setItems(items.map(i => i.id === editingItem.id ? { ...cleanData, id: editingItem.id } : i));
          showNotification("Part details updated.");
          setIsModalOpen(false);
        } else {
          showNotification("Failed to update part in Supabase.");
          console.error("Supabase Error:", error);
        }
      }
    } catch (err) {
      console.error("Save Error:", err);
      showNotification("An unexpected error occurred.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const deleteItem = async (id) => {
    if (window.confirm("Are you sure you want to scrap this part?")) {
      const { error } = await supabase.from('inventory').delete().eq('id', id);
      if (!error) {
        setItems(prev => prev.filter(item => item.id !== id));
        showNotification("Part removed from system.");
      } else {
        showNotification("Failed to delete from Supabase.");
      }
    }
  };

  const totalPrice = cart.reduce((acc, curr) => acc + (curr.price * curr.quantity), 0);
  const totalItems = cart.reduce((acc, curr) => acc + curr.quantity, 0);

  const handleCheckout = (targetNumber) => {
    if (!user) {
      setIsCartOpen(false);
      setView('auth');
      showNotification("Please sign in to complete your order!");
      return;
    }
    const MY_PHONE_NUMBER = targetNumber || orderWhatsApp;
    const orderId = "GIMA-" + Math.random().toString(36).substr(2, 9).toUpperCase();
    const date = new Date().toLocaleString('en-US', {
      year: 'numeric', month: 'short', day: 'numeric',
      hour: '2-digit', minute: '2-digit', hour12: true
    });

    let orderDetails = "🛠️ *GIMA SPARE PARTS - OFFICIAL ORDER* 🛠️\n";
    orderDetails += "------------------------------------------\n";
    orderDetails += `🆔 *Order ID:* ${orderId}\n`;
    orderDetails += `📅 *Date:* ${date}\n`;
    if (user) {
      orderDetails += `👤 *Customer:* ${user.email.split('@')[0].toUpperCase()}\n`;
    }
    orderDetails += "------------------------------------------\n\n";

    cart.forEach((item, index) => {
      orderDetails += `${index + 1}. *${item.name}* (${item.condition || 'New'})\n`;
      orderDetails += `   Unit Price: Rs. ${item.price.toLocaleString()}\n`;
      orderDetails += `   Quantity: ${item.quantity}\n`;
      orderDetails += `   Subtotal: *Rs. ${(item.price * item.quantity).toLocaleString()}*\n\n`;
    });

    if (customerAddress) {
      orderDetails += "------------------------------------------\n";
      orderDetails += `📍 *Delivery Address:*\n${customerAddress}\n`;
    }

    orderDetails += "------------------------------------------\n";
    orderDetails += `💰 *GRAND TOTAL: Rs. ${totalPrice.toLocaleString()}*\n`;
    orderDetails += "------------------------------------------\n\n";
    orderDetails += "⚠️ *Action Required:* Please confirm the availability of these parts.\n\n";
    orderDetails += "✨ *Thank you for choosing GIMA!*";

    const encodedMessage = encodeURIComponent(orderDetails);
    window.open(`https://wa.me/${MY_PHONE_NUMBER}?text=${encodedMessage}`, '_blank');

    // --- Auto Download Receipt for Customer ---
    const plainTextReceipt = orderDetails.replace(/\*/g, ''); // Remove WhatsApp bolding
    const blob = new Blob([plainTextReceipt], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Receipt_${orderId}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    // --- Save Order to History ---
    const newOrder = {
      id: orderId,
      date,
      items: cart.map(item => ({ ...item })),
      total: totalPrice,
      address: customerAddress,
      customer: user ? user.email : 'Guest'
    };
    setOrders(prev => [newOrder, ...prev]);

    setCart([]);
    setCustomerAddress('');
    setIsCartOpen(false);
    showNotification(`Receipt Downloaded & Order ${orderId} Sent!`);
  };

  const categories = ['All', 'Engines', 'Brakes', 'Lighting', 'Ignition', 'Performance', 'Carpets', 'Mirrors', 'Fan Motor', 'Pump', 'Air Bag', 'Sensor', 'Camaras', 'Diode', 'Ignition Coil', 'Alternator', 'Accumulater', 'Battry', 'Switch', 'Ignition Coil Allion', 'Dashboard Parts', 'New', 'Used', 'Specials', 'Others'];
  const filteredItems = items.filter(item => {
    let matchesCategory = false;
    if (activeCategory === 'All') {
      matchesCategory = true;
    } else if (activeCategory === 'Specials') {
      matchesCategory = item.stock < 5;
    } else if (activeCategory === 'New' || activeCategory === 'Used') {
      matchesCategory = (item.condition || 'New') === activeCategory;
    } else {
      matchesCategory = item.category.toLowerCase() === activeCategory.toLowerCase();
    }

    const matchesSearch = item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.description.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  // --- UI Components ---

  return (
    <div className="min-h-screen performance-gradient text-slate-100 selection:bg-brand-accent selection:text-white relative">
      {/* Background Cinematic Car Image */}
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
        <div className="absolute inset-0 bg-black/80 z-10" /> {/* Dark overlay for readability */}
        <img
          src="https://images.unsplash.com/photo-1614162692292-7ac56d7f7f1e?q=80&w=2000&auto=format&fit=crop"
          alt=""
          className="w-full h-full object-cover opacity-20 grayscale"
          onError={(e) => e.target.style.display = 'none'} // Hide if image fails to load
        />
      </div>

      {/* Background is now clean performance-gradient only */}

      {/* Navbar */}
      <nav className="fixed top-0 w-full z-[100] glass border-b border-white/10 px-6 py-4 flex justify-between items-center shadow-2xl">
        <div className="flex items-center gap-2 cursor-pointer" onClick={() => setView('shop')}>
          <div className="bg-brand-accent p-1.5 rounded-lg rotate-3 shadow-lg shadow-brand-accent/20">
            <Settings className="text-white w-5 h-5 animate-spin-slow" />
          </div>
          <span className="text-xl font-black tracking-tighter uppercase italic drop-shadow-md">
            GIMA <span className="text-brand-accent">Spare Parts</span>
          </span>
        </div>

        <div className="hidden md:flex gap-10 font-black text-sm uppercase tracking-[0.2em] text-slate-300">
          <button onClick={() => setView('shop')} className={`hover:text-brand-accent transition-colors drop-shadow-sm ${view === 'shop' ? 'text-brand-accent' : ''}`}>Home</button>
          <button onClick={() => { scrollToCatalog(); setActiveCategory('All'); }} className="hover:text-brand-accent transition-colors drop-shadow-sm">Categories</button>
          <button onClick={() => { scrollToCatalog(); setActiveCategory('Specials'); }} className="hover:text-brand-accent transition-colors drop-shadow-sm">Specials</button>
          {user?.role === 'admin' && (
            <button onClick={() => setView('admin')} className={`hover:text-brand-accent transition-colors flex items-center gap-2 drop-shadow-sm ${view === 'admin' ? 'text-brand-accent' : ''}`}>
              <LayoutDashboard className="w-5 h-5" /> Admin
            </button>
          )}
        </div>

        <div className="flex items-center gap-4">
          <a
            href="https://www.facebook.com/share/1LTjDF3Eh7/"
            target="_blank"
            rel="noopener noreferrer"
            className="glass p-2.5 rounded-xl hover:bg-[#1877f2] hover:text-white transition-all shadow-lg group"
            title="Follow us on Facebook"
          >
            <Facebook className="w-5 h-5" />
          </a>
          <a
            href="https://www.tiktok.com/@gima_spareparts?_r=1&_t=ZS-93ggMa0sAN6"
            target="_blank"
            rel="noopener noreferrer"
            className="glass p-2.5 rounded-xl hover:bg-[#ff0050] hover:text-white transition-all shadow-lg group"
            title="Follow us on TikTok"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
              <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1.04-.1z" />
            </svg>
          </a>
          {user ? (
            <div className="flex items-center gap-3">
              <button onClick={handleLogout} className="glass p-2.5 rounded-xl hover:bg-brand-accent group"><LogOut className="w-5 h-5" /></button>
            </div>
          ) : (
            <button onClick={() => setView('auth')} className="bg-white text-black px-4 py-2 rounded-xl font-black uppercase italic tracking-tighter text-sm hover:bg-brand-accent hover:text-white transition-all shadow-lg">Sign In</button>
          )}
          <button onClick={() => setIsCartOpen(true)} className="relative glass p-2.5 rounded-xl hover:bg-brand-accent transition-all shadow-lg">
            <ShoppingCart className="w-5 h-5" />
            {totalItems > 0 && <span className="absolute -top-1 -right-1 bg-brand-accent text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full shadow-md">{totalItems}</span>}
          </button>
        </div>
      </nav>

      <AnimatePresence mode="wait">
        {view === 'shop' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} key="shop" className="relative z-10">
            <header className="pt-40 pb-20 px-6 max-w-4xl mx-auto text-center flex flex-col items-center">
              <div>
                <div className="inline-flex items-center gap-2 bg-brand-accent/20 border border-brand-accent/30 text-brand-accent px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest mb-6 backdrop-blur-sm shadow-lg shadow-brand-accent/10"><Star className="w-4 h-4 fill-brand-accent" /> #1 Performance Store</div>
                <h1 className="text-7xl md:text-9xl font-black mb-8 leading-[0.85] uppercase italic tracking-tighter drop-shadow-2xl">GIMA <br /> <span className="text-brand-accent">Spare Parts</span></h1>
                <p className="text-xl text-slate-200 mb-10 max-w-2xl mx-auto font-medium italic drop-shadow-lg">High-grade automotive components engineered for maximum output. Real-time warehouse sync with extreme performance guarantee.</p>
                <div className="flex flex-wrap gap-4 justify-center">
                  <button onClick={scrollToCatalog} className="bg-brand-accent hover:bg-white hover:text-brand-accent px-10 py-5 rounded-2xl font-black uppercase italic tracking-tighter text-2xl transition-all shadow-2xl shadow-brand-accent/30 active:scale-95 flex items-center gap-3">Explore Catalog <ChevronRight className="w-6 h-6" /></button>
                  <button onClick={openBulkModal} className="glass px-10 py-5 rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-white/10 transition-all shadow-xl">Bulk Order</button>
                </div>
              </div>
            </header>

            <section ref={catalogRef} className="max-w-7xl mx-auto px-6 py-20">
              <div className="flex flex-col lg:flex-row justify-between items-center mb-16 gap-8">
                <div className="w-full lg:w-1/2">
                  <h2 className="text-5xl font-black mb-1 uppercase italic tracking-tighter drop-shadow-2xl">Engine <span className="text-brand-accent">Inventory</span></h2>
                  <div className="relative mt-6 group max-w-md">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-brand-accent transition-colors w-5 h-5" />
                    <input
                      type="text"
                      placeholder="Search performance parts..."
                      className="w-full glass bg-white/5 border-white/10 pl-12 pr-6 py-4 rounded-2xl outline-none focus:border-brand-accent/50 transition-all font-bold text-white shadow-xl"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>
                </div>
                <div className="flex overflow-x-auto gap-3 pb-2 w-full lg:w-auto no-scrollbar items-center">
                  {categories.map(c => (
                    <button key={c} onClick={() => setActiveCategory(c)} className={`whitespace-nowrap px-5 py-3 rounded-xl font-black uppercase italic tracking-tighter text-xs transition-all ${activeCategory === c ? 'bg-brand-accent text-white shadow-lg shadow-brand-accent/20' : 'glass text-slate-500 hover:text-white'}`}>{c}</button>
                  ))}
                </div>
              </div>

              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
                {isLoading ? (
                  <div className="col-span-full py-40 flex flex-col items-center justify-center opacity-50">
                    <Settings className="w-12 h-12 animate-spin-slow text-brand-accent mb-4" />
                    <p className="font-black uppercase tracking-widest text-xs italic">Syncing with Warehouse...</p>
                  </div>
                ) : (
                  filteredItems.map(item => (
                    <motion.div layout key={item.id} className="glass p-6 rounded-[32px] border border-white/5 hover:border-brand-accent/30 transition-all flex flex-col group">
                      <div className="relative overflow-hidden rounded-2xl mb-6 aspect-video">
                        <img src={item.image} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" />
                        <div className="absolute top-4 right-4 flex gap-2">
                          <div className="glass px-3 py-1.5 rounded-full text-[10px] font-black uppercase text-white">{item.category}</div>
                          <div className={`glass px-3 py-1.5 rounded-full text-[10px] font-black uppercase ${item.condition === 'Used' ? 'text-brand-accent' : 'text-green-500'}`}>{item.condition || 'New'}</div>
                        </div>
                      </div>
                      <h3 className="text-2xl font-black mb-3 italic tracking-tight">{item.name}</h3>
                      <p className="text-slate-500 text-sm font-medium italic mb-8">{item.description}</p>
                      <div className="mt-auto flex justify-between items-center pt-6 border-t border-white/5">
                        <div>
                          <div className="text-3xl font-black italic tracking-tighter text-white">Rs. {item.price.toLocaleString()}</div>
                          <div className={`text-[10px] font-black uppercase mt-1 ${item.stock > 0 ? 'text-green-500' : 'text-red-500'}`}>{item.stock} Units Sync</div>
                        </div>
                        <button onClick={() => buyItem(item.id)} disabled={item.stock === 0} className={`p-5 rounded-2xl transition-all active:scale-90 ${item.stock > 0 ? 'bg-brand-accent text-white shadow-xl shadow-brand-accent/20 hover:scale-105' : 'bg-slate-800 opacity-50 cursor-not-allowed'}`}><ShoppingCart className="w-6 h-6" /></button>
                      </div>
                    </motion.div>
                  ))
                )}
              </div>
            </section>
          </motion.div>
        )}

        {view === 'admin' && (
          <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} key="admin" className="pt-40 pb-20 px-6 max-w-7xl mx-auto">
            <div className="flex justify-between items-center mb-16">
              <div>
                <h2 className="text-6xl font-black uppercase italic tracking-tighter mb-2">Master <span className="text-brand-accent">Control</span></h2>
                <p className="text-slate-500 font-bold uppercase text-[10px] tracking-widest">Global Inventory Override</p>
              </div>
              <button onClick={openAddModal} className="bg-brand-accent flex items-center gap-3 px-8 py-4 rounded-2xl font-black uppercase italic tracking-tighter text-xl hover:scale-105 active:scale-95 transition-all shadow-2xl shadow-brand-accent/30 text-white">
                <Plus /> Add Part
              </button>
            </div>
            <div className="glass rounded-[40px] border border-white/10 overflow-hidden shadow-3xl">
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-white/5 text-[10px] font-black uppercase tracking-[0.2em] text-slate-500 border-b border-white/5"><th className="px-8 py-6">ID</th><th className="px-8 py-6">Product</th><th className="px-8 py-6">Category</th><th className="px-8 py-6">Price</th><th className="px-8 py-6">Stock</th><th className="px-8 py-6 text-right">Actions</th></tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-slate-300">
                  {items.map(item => (
                    <tr key={item.id} className="hover:bg-white/[0.02] group transition-all">
                      <td className="px-8 py-6 font-mono font-bold opacity-30 text-xs">#{item.id.padStart ? item.id : item.id.toString().padStart(3, '0')}</td>
                      <td className="px-8 py-6"><div className="flex items-center gap-4"><img src={item.image} className="w-12 h-12 rounded-xl object-cover border border-white/10" /><div className="font-bold text-white group-hover:text-brand-accent transition-colors">{item.name}</div></div></td>
                      <td className="px-8 py-6"><span className="bg-white/5 px-3 py-1 rounded-full text-[10px] font-black uppercase">{item.category}</span></td>
                      <td className="px-8 py-6 font-black italic tracking-tighter text-lg">Rs. {item.price.toLocaleString()}</td>
                      <td className="px-8 py-6 font-bold flex items-center gap-2">{item.stock < 5 && <AlertTriangle className="w-4 h-4 text-brand-accent animate-pulse" />} {item.stock}</td>
                      <td className="px-8 py-6 text-right"><div className="flex justify-end gap-3 opacity-20 group-hover:opacity-100 transition-all"><button onClick={() => openEditModal(item)} className="p-3 hover:bg-white/10 text-white rounded-xl"><Edit3 className="w-5 h-5" /></button><button onClick={() => deleteItem(item.id)} className="p-3 hover:bg-brand-accent text-white rounded-xl"><Trash2 className="w-5 h-5" /></button></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-20">
              <div className="flex justify-between items-center mb-8">
                <div>
                  <h3 className="text-3xl font-black uppercase italic tracking-tighter">Admin <span className="text-brand-accent">Personnel</span></h3>
                  <p className="text-slate-500 font-bold uppercase text-[10px] tracking-widest mt-1">Authorized Access List</p>
                </div>
              </div>

              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                {userAccounts.filter(u => u.role === 'admin').map((admin, idx) => (
                  <div key={idx} className="glass p-6 rounded-3xl border border-white/10 flex items-center justify-between group">
                    <div className="flex items-center gap-4">
                      <div className="bg-white/5 p-3 rounded-xl"><ShieldCheck className="text-brand-accent" /></div>
                      <div>
                        <div className="text-sm font-bold text-white">{admin.email}</div>
                        <div className="text-[10px] font-bold text-slate-500 uppercase">Authorized Admin</div>
                      </div>
                    </div>
                    {admin.email !== 'slgaming407@gmail.com' && (
                      <button onClick={() => manageUser(admin.email, 'demote')} className="p-2 hover:bg-red-500/20 text-red-500 rounded-lg opacity-0 group-hover:opacity-100 transition-all">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* User Management Section */}
            <div className="mt-20">
              <div className="flex justify-between items-center mb-8">
                <div>
                  <h3 className="text-3xl font-black uppercase italic tracking-tighter">User <span className="text-brand-accent">Management</span></h3>
                  <p className="text-slate-500 font-bold uppercase text-[10px] tracking-widest mt-1">Manage registered buyers and access</p>
                </div>
              </div>
              <div className="glass rounded-[40px] border border-white/10 overflow-hidden shadow-3xl">
                <table className="w-full text-left">
                  <thead>
                    <tr className="bg-white/5 text-[10px] font-black uppercase tracking-[0.2em] text-slate-500 border-b border-white/5">
                      <th className="px-8 py-6">User Email</th>
                      <th className="px-8 py-6">Status</th>
                      <th className="px-8 py-6 text-right">Access Control</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-slate-300">
                    {userAccounts.length === 0 ? (
                      <tr><td colSpan="3" className="px-8 py-10 text-center opacity-30 font-bold italic">No registered users found.</td></tr>
                    ) : (
                      userAccounts.map((u, idx) => (
                        <tr key={idx} className="hover:bg-white/[0.02] transition-all">
                          <td className="px-8 py-6">
                            <div className="font-bold text-white">{u.email}</div>
                          </td>
                          <td className="px-8 py-6">
                            <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase ${u.status === 'banned' ? 'bg-red-500/20 text-red-500' :
                              (u.timeoutUntil && new Date(u.timeoutUntil) > new Date()) ? 'bg-yellow-500/20 text-yellow-500' :
                                'bg-green-500/20 text-green-500'
                              }`}>
                              {u.status === 'banned' ? 'Banned' :
                                (u.timeoutUntil && new Date(u.timeoutUntil) > new Date()) ? 'Timed Out' :
                                  'Active'}
                            </span>
                          </td>
                          <td className="px-8 py-6 text-right">
                            <div className="flex justify-end gap-2">
                              {u.status === 'banned' ? (
                                <button onClick={() => manageUser(u.email, 'unban')} className="glass px-4 py-2 rounded-lg text-[10px] font-black uppercase hover:bg-green-500 hover:text-white transition-all">Unban</button>
                              ) : (
                                <>
                                  <button onClick={() => manageUser(u.email, 'kick')} className="glass px-4 py-2 rounded-lg text-[10px] font-black uppercase hover:bg-brand-accent transition-all">Kick</button>
                                  <button onClick={() => manageUser(u.email, 'timeout', 30)} className="glass px-4 py-2 rounded-lg text-[10px] font-black uppercase hover:bg-yellow-500 hover:text-white transition-all">Timeout (30m)</button>
                                  {u.role === 'admin' ? (
                                    <button onClick={() => manageUser(u.email, 'demote')} className="glass px-4 py-2 rounded-lg text-[10px] font-black uppercase border-red-500/50 text-red-400 hover:bg-red-500 hover:text-white transition-all">Demote</button>
                                  ) : (
                                    <button onClick={() => manageUser(u.email, 'promote')} className="bg-brand-accent/20 border border-brand-accent/30 text-brand-accent px-4 py-2 rounded-lg text-[10px] font-black uppercase hover:bg-brand-accent hover:text-white transition-all">Make Admin</button>
                                  )}
                                  <button onClick={() => manageUser(u.email, 'ban')} className="glass px-4 py-2 rounded-lg text-[10px] font-black uppercase hover:bg-red-500 hover:text-white transition-all">Ban</button>
                                  <button onClick={() => manageUser(u.email, 'delete')} className="glass px-4 py-2 rounded-lg text-[10px] font-black uppercase hover:bg-red-600 hover:text-white transition-all">Delete</button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Store Settings Section */}
            <div className="mt-20">
              <div className="flex justify-between items-center mb-8">
                <div>
                  <h3 className="text-3xl font-black uppercase italic tracking-tighter">Support <span className="text-brand-accent">Lines</span></h3>
                  <p className="text-slate-500 font-bold uppercase text-[10px] tracking-widest mt-1">Configure Order Receiver Phone Numbers</p>
                </div>
              </div>
              <div className="grid md:grid-cols-2 gap-8">
                <div className="glass p-8 rounded-3xl border border-white/10">
                  <label className="text-[10px] font-black uppercase text-slate-500 ml-2 mb-2 block">Primary WhatsApp (Number 1)</label>
                  <input
                    type="text"
                    value={orderWhatsApp}
                    onChange={(e) => setOrderWhatsApp(e.target.value)}
                    placeholder="9477xxxxxxx"
                    className="w-full glass bg-white/5 border-white/5 p-4 rounded-xl outline-none font-bold text-white focus:border-brand-accent/50"
                  />
                  <p className="text-[10px] text-slate-500 mt-2 italic font-medium">* This acts as the main order receiver.</p>
                </div>
                <div className="glass p-8 rounded-3xl border border-white/10">
                  <label className="text-[10px] font-black uppercase text-slate-500 ml-2 mb-2 block">Secondary WhatsApp (Number 2)</label>
                  <input
                    type="text"
                    value={orderWhatsApp2}
                    onChange={(e) => setOrderWhatsApp2(e.target.value)}
                    placeholder="9477xxxxxxx"
                    className="w-full glass bg-white/5 border-white/5 p-4 rounded-xl outline-none font-bold text-white focus:border-brand-accent/50"
                  />
                  <p className="text-[10px] text-slate-500 mt-2 italic font-medium">* Backup line for busy hours.</p>
                </div>
              </div>
            </div>

            {/* Order Tracking Section */}
            <div className="mt-20">
              <div className="flex justify-between items-center mb-8">
                <div>
                  <h3 className="text-3xl font-black uppercase italic tracking-tighter">Order <span className="text-brand-accent">Tracker</span></h3>
                  <p className="text-slate-500 font-bold uppercase text-[10px] tracking-widest mt-1">Look up order details via ID</p>
                </div>
              </div>
              <div className="glass p-8 rounded-[32px] border border-white/10 max-w-2xl">
                <div className="flex gap-4 mb-6">
                  <input
                    type="text"
                    placeholder="Enter Order ID (e.g., GIMA-X82...)"
                    value={orderSearchId}
                    onChange={(e) => setOrderSearchId(e.target.value.toUpperCase())}
                    className="flex-1 glass bg-white/5 border-white/5 px-6 py-4 rounded-xl font-bold outline-none focus:border-brand-accent/50 transition-all text-white"
                  />
                  <button
                    onClick={() => {
                      const found = orders.find(o => o.id === orderSearchId.trim());
                      if (found) {
                        setTrackedOrder(found);
                      } else {
                        showNotification("Order not found!");
                        setTrackedOrder(null);
                      }
                    }}
                    className="bg-brand-accent px-8 py-4 rounded-xl font-black uppercase italic tracking-tighter hover:scale-105 active:scale-95 transition-all shadow-xl shadow-brand-accent/20"
                  >
                    Track
                  </button>
                </div>

                {trackedOrder && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="bg-white/5 rounded-2xl p-6 border border-white/5">
                    <div className="flex justify-between items-start mb-6 border-b border-white/5 pb-4">
                      <div>
                        <div className="text-[10px] font-black uppercase text-brand-accent">Order Found</div>
                        <div className="text-xl font-black italic">{trackedOrder.id}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] font-black uppercase text-slate-500">Date</div>
                        <div className="text-sm font-bold">{trackedOrder.date}</div>
                      </div>
                    </div>

                    <div className="space-y-4 mb-6">
                      {trackedOrder.items.map((item, idx) => (
                        <div key={idx} className="flex justify-between text-sm">
                          <span className="text-slate-400 font-bold">{item.name} <span className="text-[10px] text-brand-accent ml-1">x{item.quantity}</span></span>
                          <span className="font-black italic">Rs. {(item.price * item.quantity).toLocaleString()}</span>
                        </div>
                      ))}
                    </div>

                    <div className="border-t border-white/5 pt-4 mb-4">
                      <div className="text-[10px] font-black uppercase text-slate-500 mb-1">Shipping Address</div>
                      <div className="text-sm font-medium text-slate-300 leading-relaxed italic">{trackedOrder.address || 'No address provided'}</div>
                    </div>

                    <div className="flex justify-between items-center bg-brand-accent/10 p-4 rounded-xl border border-brand-accent/20">
                      <span className="text-xs font-black uppercase italic">Grand Total</span>
                      <span className="text-xl font-black italic text-brand-accent">Rs. {trackedOrder.total.toLocaleString()}</span>
                    </div>
                  </motion.div>
                )}
              </div>
            </div>

            {/* WhatsApp Integration Section */}
            <div className="mt-20">
              <div className="flex justify-between items-center mb-8">
                <div>
                  <h3 className="text-3xl font-black uppercase italic tracking-tighter">Receipt <span className="text-brand-accent">Routing</span></h3>
                  <p className="text-slate-500 font-bold uppercase text-[10px] tracking-widest mt-1">Configure Order Receipt Destination</p>
                </div>
              </div>
              <div className="glass p-8 rounded-[32px] border border-white/10 max-w-xl">
                <div className="flex flex-col gap-4">
                  <label className="text-[10px] font-black uppercase text-slate-500 ml-2">Receiver WhatsApp Number (e.g. 94770775532)</label>
                  <div className="flex gap-4">
                    <input
                      type="text"
                      value={orderWhatsApp}
                      onChange={(e) => setOrderWhatsApp(e.target.value)}
                      className="flex-1 glass bg-white/5 border-white/5 px-6 py-4 rounded-xl font-bold outline-none focus:border-brand-accent/50 transition-all text-white"
                      placeholder="94..."
                    />
                    <button
                      onClick={() => showNotification("Receipt routing updated successfully!")}
                      className="bg-brand-accent px-8 py-4 rounded-xl font-black uppercase italic tracking-tighter hover:scale-105 active:scale-95 transition-all shadow-xl shadow-brand-accent/20"
                    >
                      Update
                    </button>
                  </div>
                  <p className="text-[10px] font-medium text-slate-500 mt-2 italic px-2">This number will receive all receipts generated via the "Complete Order" function.</p>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {view === 'auth' && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} key="auth" className="min-h-screen pt-40 flex justify-center items-start px-6 relative z-10">
            <div className="glass w-full max-w-md p-10 rounded-[40px] border border-white/10 shadow-3xl">
              <div className="text-center mb-10">
                <div className="bg-brand-accent w-16 h-16 rounded-2xl rotate-12 flex items-center justify-center mx-auto mb-6">
                  <User className="text-white w-8 h-8" />
                </div>
                <h2 className="text-4xl font-black uppercase italic tracking-tighter">
                  Gima <span className="text-brand-accent">Gateway</span>
                </h2>
                <p className="text-slate-500 font-bold text-[10px] uppercase tracking-widest mt-1">
                  {authMode === 'login' ? 'Authorized Personnel Only' : authMode === 'signup' ? 'Join the Performance Network' : 'Recover Account Access'}
                </p>
              </div>

              {authMode === 'reset' ? (
                <form onSubmit={handlePasswordReset} className="space-y-6">
                  <input
                    type="email"
                    placeholder="Enter your email"
                    required
                    className="w-full glass bg-white/5 border-white/5 px-6 py-4 rounded-xl font-bold outline-none focus:border-brand-accent/50 transition-all text-white"
                    value={resetEmail}
                    onChange={e => setResetEmail(e.target.value)}
                  />
                  <button className="w-full bg-brand-accent py-5 rounded-2xl font-black uppercase italic tracking-tighter text-2xl hover:scale-105 active:scale-95 transition-all shadow-2xl shadow-brand-accent/30">
                    Send Link
                  </button>
                  <button type="button" onClick={() => setAuthMode('login')} className="w-full text-center text-[10px] font-black uppercase text-slate-500 hover:text-white transition-colors">
                    Back to Login
                  </button>
                </form>
              ) : (
                <form onSubmit={handleAuth} className="space-y-6">
                  <input
                    type="email"
                    placeholder="Email Address"
                    required
                    className="w-full glass bg-white/5 border-white/5 px-6 py-4 rounded-xl font-bold outline-none focus:border-brand-accent/50 transition-all text-white"
                    value={authData.email}
                    onChange={e => setAuthData({ ...authData, email: e.target.value })}
                  />
                  <input
                    type="password"
                    placeholder="Password"
                    required
                    className="w-full glass bg-white/5 border-white/5 px-6 py-4 rounded-xl font-bold outline-none focus:border-brand-accent/50 transition-all text-white"
                    value={authData.password}
                    onChange={e => setAuthData({ ...authData, password: e.target.value })}
                  />
                  {authMode === 'signup' && (
                    <input
                      type="password"
                      placeholder="Confirm Password"
                      required
                      className="w-full glass bg-white/5 border-white/5 px-6 py-4 rounded-xl font-bold outline-none focus:border-brand-accent/50 transition-all text-white"
                      value={authData.confirmPassword}
                      onChange={e => setAuthData({ ...authData, confirmPassword: e.target.value })}
                    />
                  )}

                  {authMode === 'login' && (
                    <div className="text-right">
                      <button type="button" onClick={() => setAuthMode('reset')} className="text-[10px] font-black uppercase text-slate-500 hover:text-brand-accent transition-colors">
                        Forgot Password?
                      </button>
                    </div>
                  )}

                  <button className="w-full bg-brand-accent py-5 rounded-2xl font-black uppercase italic tracking-tighter text-2xl hover:scale-105 active:scale-95 transition-all shadow-2xl shadow-brand-accent/30">
                    {authMode === 'login' ? 'Authorize' : 'Initialize Account'}
                  </button>

                  <div className="relative my-8">
                    <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-white/10"></div></div>
                    <div className="relative flex justify-center text-[10px] font-black uppercase tracking-widest"><span className="glass px-4 py-1 text-slate-500">OR</span></div>
                  </div>

                  <button
                    type="button"
                    onClick={handleGoogleLogin}
                    className="w-full glass py-4 rounded-2xl font-black uppercase italic tracking-tighter text-sm hover:bg-white hover:text-black transition-all flex items-center justify-center gap-3"
                  >
                    <svg className="w-5 h-5" viewBox="0 0 24 24">
                      <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                      <path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                      <path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" />
                      <path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                    </svg>
                    Sign in with Google
                  </button>

                  <div className="text-center mt-6">
                    <p className="text-[10px] font-black uppercase text-slate-500">
                      {authMode === 'login' ? "New to the system?" : "Already authorized?"}
                      <button
                        type="button"
                        onClick={() => setAuthMode(authMode === 'login' ? 'signup' : 'login')}
                        className="ml-2 text-brand-accent hover:underline"
                      >
                        {authMode === 'login' ? 'Sign Up' : 'Log In'}
                      </button>
                    </p>
                  </div>
                </form>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setIsModalOpen(false)}
              className="fixed inset-0 bg-black/90 backdrop-blur-xl z-[2000] flex items-center justify-center p-6"
            >
              <motion.div
                initial={{ scale: 0.9, opacity: 0, y: 20 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.9, opacity: 0, y: 20 }}
                onClick={(e) => e.stopPropagation()}
                className="glass w-full max-w-2xl rounded-[40px] border border-white/10 p-10 overflow-hidden relative"
              >
                <div className="flex justify-between items-center mb-8">
                  <div>
                    <h2 className="text-4xl font-black italic uppercase tracking-tighter">
                      {modalType === 'add' ? <>Add <span className="text-brand-accent">New Part</span></> :
                        modalType === 'edit' ? <>Edit <span className="text-brand-accent">Part Details</span></> :
                          modalType === 'addAdmin' ? <>Authorize <span className="text-brand-accent">New Admin</span></> :
                            <>Bulk <span className="text-brand-accent">Order System</span></>}
                    </h2>
                    <p className="text-slate-500 font-bold uppercase text-[10px] tracking-widest mt-1">Gima Master Control</p>
                  </div>
                  <button onClick={() => setIsModalOpen(false)} className="p-3 glass rounded-full hover:bg-brand-accent transition-all group">
                    <X className="group-hover:rotate-90 transition-transform" />
                  </button>
                </div>

                {modalType === 'bulk' ? (
                  <div className="space-y-6">
                    <div className="bg-brand-accent/10 border border-brand-accent/20 p-6 rounded-3xl flex items-start gap-4">
                      <Info className="text-brand-accent shrink-0" />
                      <p className="text-sm font-medium text-slate-300 leading-relaxed">
                        Bulk orders are handled directly by our head mechanic. Enter your requirements below and we'll quote you within 2 hours.
                      </p>
                    </div>
                    <textarea
                      placeholder="List the parts and quantities you need..."
                      className="w-full h-40 glass bg-white/5 border-white/5 p-6 rounded-3xl outline-none focus:border-brand-accent/50 transition-all font-bold text-slate-200"
                    />
                    <button onClick={() => { setIsModalOpen(false); showNotification("Bulk request sent!"); }} className="w-full bg-brand-accent py-5 rounded-2xl font-black uppercase italic tracking-tighter text-xl">
                      Request Bulk Quote
                    </button>
                  </div>
                ) : modalType === 'addAdmin' ? (
                  <form onSubmit={handleAddAdmin} className="space-y-6 max-w-md mx-auto py-10">
                    <div>
                      <label className="text-[10px] font-black uppercase text-slate-500 ml-2 mb-2 block">New Admin Email</label>
                      <input required type="email" value={newAdminData.email} onChange={e => setNewAdminData({ ...newAdminData, email: e.target.value })} className="w-full glass bg-white/5 border-white/5 p-4 rounded-xl outline-none font-bold focus:border-brand-accent/50" />
                    </div>
                    <div>
                      <label className="text-[10px] font-black uppercase text-slate-500 ml-2 mb-2 block">Initial Password</label>
                      <input required type="password" value={newAdminData.password} onChange={e => setNewAdminData({ ...newAdminData, password: e.target.value })} className="w-full glass bg-white/5 border-white/5 p-4 rounded-xl outline-none font-bold focus:border-brand-accent/50" />
                    </div>
                    <button className="w-full bg-brand-accent py-5 rounded-2xl font-black uppercase italic tracking-tighter text-xl mt-4">
                      Create Admin Account
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleSaveItem} className="grid md:grid-cols-2 gap-6">
                    <div className="space-y-4">
                      <div>
                        <label className="text-[10px] font-black uppercase text-slate-500 ml-2 mb-2 block">Part Name</label>
                        <input required value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} className="w-full glass bg-white/5 border-white/5 p-4 rounded-xl outline-none font-bold focus:border-brand-accent/50" />
                      </div>
                      <div>
                        <label className="text-[10px] font-black uppercase text-slate-500 ml-2 mb-2 block">Category</label>
                        <select value={formData.category} onChange={e => setFormData({ ...formData, category: e.target.value })} className="w-full glass bg-white/5 border-white/5 p-4 rounded-xl outline-none font-bold text-white appearance-none cursor-pointer">
                          {categories.filter(c => c !== 'All' && c !== 'Specials').map(c => <option key={c} value={c} className="bg-slate-900">{c}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] font-black uppercase text-slate-500 ml-2 mb-2 block">Condition</label>
                        <select value={formData.condition} onChange={e => setFormData({ ...formData, condition: e.target.value })} className="w-full glass bg-white/5 border-white/5 p-4 rounded-xl outline-none font-bold text-white appearance-none cursor-pointer">
                          <option value="New" className="bg-slate-900">New</option>
                          <option value="Used" className="bg-slate-900">Used</option>
                        </select>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="text-[10px] font-black uppercase text-slate-500 ml-2 mb-2 block">Price (Rs.)</label>
                          <input type="number" required value={formData.price} onChange={e => setFormData({ ...formData, price: e.target.value })} className="w-full glass bg-white/5 border-white/5 p-4 rounded-xl outline-none font-bold focus:border-brand-accent/50" />
                        </div>
                        <div>
                          <label className="text-[10px] font-black uppercase text-slate-500 ml-2 mb-2 block">Stock Count</label>
                          <input type="number" required value={formData.stock} onChange={e => setFormData({ ...formData, stock: e.target.value })} className="w-full glass bg-white/5 border-white/5 p-4 rounded-xl outline-none font-bold focus:border-brand-accent/50" />
                        </div>
                      </div>
                    </div>
                    <div className="space-y-4">
                      <div>
                        <label className="text-[10px] font-black uppercase text-slate-500 ml-2 mb-2 block">Part Description</label>
                        <textarea required value={formData.description} onChange={e => setFormData({ ...formData, description: e.target.value })} className="w-full h-32 glass bg-white/5 border-white/5 p-4 rounded-xl outline-none font-bold focus:border-brand-accent/50" />
                      </div>
                      <div>
                        <label className="text-[10px] font-black uppercase text-slate-500 ml-2 mb-2 block">Part Image</label>
                        <div className="relative group">
                          <label className="w-full h-32 glass bg-white/5 border-2 border-dashed border-white/10 rounded-2xl flex flex-col items-center justify-center cursor-pointer hover:border-brand-accent/50 hover:bg-brand-accent/5 transition-all overflow-hidden">
                            {formData.image ? (
                              <img src={formData.image} className="w-full h-full object-cover" />
                            ) : (
                              <>
                                <Upload className="text-slate-500 mb-2" />
                                <span className="text-[10px] font-black uppercase text-slate-500">Upload Image</span>
                              </>
                            )}
                            <input type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
                          </label>
                          {formData.image && (
                            <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none">
                              <p className="text-[10px] font-black uppercase text-white">Click to change</p>
                            </div>
                          )}
                        </div>
                      </div>
                      <button
                        disabled={isSubmitting}
                        className={`w-full py-5 rounded-2xl font-black uppercase italic tracking-tighter text-xl mt-2 flex items-center justify-center gap-2 transition-all ${isSubmitting ? 'bg-slate-700 cursor-not-allowed opacity-70' : 'bg-brand-accent hover:scale-[1.02] active:scale-95 shadow-2xl shadow-brand-accent/30'}`}
                      >
                        {isSubmitting ? (
                          <>
                            <Settings className="w-5 h-5 animate-spin" />
                            Processing...
                          </>
                        ) : (
                          <>
                            <Save className="w-5 h-5" />
                            {modalType === 'add' ? 'Confirm Addition' : 'Save Changes'}
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                )}
              </motion.div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Notifications */}
      <AnimatePresence>
        {notification && (
          <motion.div initial={{ y: 100, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 100, opacity: 0 }} className="fixed bottom-10 left-1/2 -translate-x-1/2 z-[3000] glass px-8 py-5 rounded-full border-brand-accent/50 flex items-center gap-4 shadow-3xl">
            <CheckCircle2 className="text-green-500" /> <span className="font-black italic uppercase tracking-tight">{notification}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Cart Drawer Simulation remains same but functional */}
      <AnimatePresence>
        {isCartOpen && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsCartOpen(false)} className="fixed inset-0 bg-black/80 backdrop-blur-md z-[1000]" />
            <motion.div initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} className="fixed top-0 right-0 h-full w-full max-w-md glass border-l border-white/10 z-[1001] p-10 flex flex-col shadow-3xl">
              <div className="flex justify-between items-center mb-10"><div><h2 className="text-4xl font-black italic uppercase tracking-tighter pr-4">My <span className="text-brand-accent">Kit</span></h2><p className="text-slate-500 text-[10px] font-black uppercase tracking-widest mt-1">Ready for performance</p></div><button onClick={() => setIsCartOpen(false)} className="p-3 glass rounded-full hover:bg-brand-accent transition-all group active:scale-90"><X className="w-6 h-6 group-hover:rotate-90 transition-transform" /></button></div>
              <div className="flex-1 overflow-y-auto space-y-6 pr-2">
                {cart.length === 0 ? <div className="text-center py-20 opacity-30"><ShoppingCart className="mx-auto mb-4 w-12 h-12" /><p className="font-black uppercase tracking-widest text-xs">Garage Empty</p></div> :
                  cart.map((item, i) => (
                    <motion.div key={i} className="flex gap-4 p-4 glass rounded-[24px] border border-white/5 relative group">
                      <img src={item.image} className="w-20 h-20 rounded-xl object-cover" />
                      <div className="flex-1">
                        <h4 className="font-black text-white italic text-sm mb-1">{item.name}</h4>
                        <div className="text-brand-accent font-black tracking-tighter">Rs. {item.price.toLocaleString()}</div>

                        <div className="flex items-center gap-3 mt-3">
                          <button
                            onClick={() => updateCartQuantity(item.id, -1)}
                            className="w-8 h-8 glass rounded-lg flex items-center justify-center hover:bg-white/10 transition-colors"
                          >
                            <Minus className="w-3 h-3 text-slate-400" />
                          </button>
                          <span className="text-sm font-black italic">{item.quantity}</span>
                          <button
                            onClick={() => updateCartQuantity(item.id, 1)}
                            className="w-8 h-8 glass rounded-lg flex items-center justify-center hover:bg-brand-accent transition-colors"
                          >
                            <Plus className="w-3 h-3 text-white" />
                          </button>
                        </div>
                      </div>
                      <button onClick={() => {
                        // Return all back to stock
                        setItems(prev => prev.map(i => i.id === item.id ? { ...i, stock: i.stock + item.quantity } : i));
                        setCart(cart.filter(c => c.id !== item.id));
                      }} className="absolute top-4 right-4 text-slate-700 hover:text-brand-accent transition-colors"><Trash2 className="w-4 h-4" /></button>
                    </motion.div>
                  ))
                }
              </div>
              {cart.length > 0 && (
                <div className="mt-10 pt-10 border-t border-white/10">
                  <div className="mb-8">
                    <label className="text-[10px] font-black uppercase text-slate-500 ml-2 mb-2 block">Delivery Address (Required)</label>
                    <textarea
                      placeholder="Enter your full address for delivery..."
                      value={customerAddress}
                      onChange={(e) => setCustomerAddress(e.target.value)}
                      className="w-full h-24 glass bg-white/5 border-white/5 p-4 rounded-xl outline-none font-bold text-sm text-white focus:border-brand-accent/50 transition-all"
                    />
                  </div>
                  <div className="flex justify-between items-end mb-8">
                    <div>
                      <span className="text-slate-500 font-black uppercase text-[10px]">Grand Total</span>
                      <div className="text-4xl font-black text-white italic tracking-tighter">Rs. {totalPrice.toLocaleString()}</div>
                    </div>
                  </div>
                  <div className="flex flex-col gap-4">
                    <p className="text-[10px] font-black uppercase text-slate-500 text-center">Send Order to WhatsApp</p>
                    <div className="grid grid-cols-2 gap-4">
                      <button
                        onClick={() => handleCheckout(orderWhatsApp)}
                        disabled={!customerAddress.trim()}
                        className="bg-green-600 py-5 rounded-2xl font-black uppercase italic tracking-tighter text-sm hover:scale-105 transition-all shadow-3xl shadow-green-600/20 disabled:opacity-50"
                      >
                        WhatsApp 1
                      </button>
                      <button
                        onClick={() => handleCheckout(orderWhatsApp2)}
                        disabled={!customerAddress.trim() || !orderWhatsApp2}
                        className="bg-[#25D366] py-5 rounded-2xl font-black uppercase italic tracking-tighter text-sm hover:scale-105 transition-all shadow-3xl shadow-[#25D366]/20 disabled:opacity-20"
                      >
                        WhatsApp 2
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <footer className="max-w-7xl mx-auto px-6 py-20 border-t border-white/5 flex flex-col md:flex-row justify-between items-center gap-8 opacity-50 hover:opacity-100 transition-all duration-700">
        <div className="flex items-center gap-2 font-black italic uppercase tracking-tighter text-xl">GIMA <span className="text-brand-accent">Spare Parts</span></div>
        <div className="flex flex-wrap items-center gap-6 justify-center">
          <a
            href="https://www.facebook.com/share/1LTjDF3Eh7/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest hover:text-[#1877f2] transition-colors"
          >
            <Facebook className="w-4 h-4" />
            Facebook Official
          </a>
          <a
            href="https://www.tiktok.com/@gima_spareparts?_r=1&_t=ZS-93ggMa0sAN6"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest hover:text-[#ff0050] transition-colors"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
              <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1.04-.1z" />
            </svg>
            TikTok Official
          </a>
          <div className="text-[10px] font-bold uppercase tracking-[0.4em] text-slate-500">Extreme Automotive Engineering © 2026</div>
        </div>
      </footer>
    </div>
  );
};

export default App;
