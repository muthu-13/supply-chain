import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ShieldAlert, TrendingUp, Map, Radio,
  BarChart3, CloudRain, Cpu, Activity, Zap, CheckCircle2,
  Navigation, Globe, ArrowRight, Truck, Server
} from 'lucide-react';
import { MapContainer, TileLayer } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';

const fadeIn = {
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.6 }
};

const staggerContainer = {
  animate: {
    transition: {
      staggerChildren: 0.1
    }
  }
};

const HomePage = () => {
  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-800 overflow-x-hidden selection:bg-blue-200">
      
      {/* 1. Navbar */}
      <nav className="fixed w-full z-50 top-0 transition-all duration-300 bg-white/80 backdrop-blur-md border-b border-slate-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-20">
            <div className="flex items-center space-x-2">
              <div className="bg-blue-600 p-2 rounded-lg">
                <Globe className="h-6 w-6 text-white" />
              </div>
              <span className="font-bold text-xl text-slate-900 tracking-tight">AI Supply Chain</span>
            </div>
            <div className="hidden md:flex space-x-8">
              <a href="#home" className="text-slate-600 hover:text-blue-600 font-medium transition-colors">Home</a>
              <a href="#features" className="text-slate-600 hover:text-blue-600 font-medium transition-colors">Features</a>
              <a href="#how-it-works" className="text-slate-600 hover:text-blue-600 font-medium transition-colors">How It Works</a>
              <a href="#dashboard" className="text-slate-600 hover:text-blue-600 font-medium transition-colors">Dashboard</a>
              <a href="#about" className="text-slate-600 hover:text-blue-600 font-medium transition-colors">About</a>
            </div>
            <div className="hidden md:flex items-center space-x-4">
              <Link to="/login" className="text-slate-900 font-medium hover:text-blue-600 transition-colors px-4 py-2">Login</Link>
              <Link to="/register" className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2.5 rounded-full font-medium transition-all shadow-md hover:shadow-lg transform hover:-translate-y-0.5">
                Register
              </Link>
            </div>
          </div>
        </div>
      </nav>

      {/* 2. Hero Section */}
      <section id="home" className="relative pt-32 pb-20 lg:pt-48 lg:pb-32 overflow-hidden">
        {/* Background Gradients */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-blue-100 via-white to-slate-50 opacity-70 -z-10"></div>
        <div className="absolute top-0 right-0 -mr-48 -mt-48 w-96 h-96 rounded-full bg-blue-300 blur-3xl opacity-30 animate-pulse"></div>
        
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            
            {/* Left Content */}
            <motion.div 
              initial="initial" animate="animate" variants={staggerContainer}
              className="text-left"
            >
              <motion.div variants={fadeIn} className="inline-flex items-center space-x-2 bg-blue-50 text-blue-700 px-4 py-2 rounded-full font-semibold text-sm mb-6 border border-blue-200">
                <span className="relative flex h-3 w-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-blue-500"></span>
                </span>
                <span>Enterprise Supply Chain Intelligence</span>
              </motion.div>
              
              <motion.h1 variants={fadeIn} className="text-5xl lg:text-6xl font-extrabold text-slate-900 leading-tight mb-6 tracking-tight">
                AI-Driven Supply Chain <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600">Disruption Management</span> Platform
              </motion.h1>
              
              <motion.p variants={fadeIn} className="text-lg text-slate-600 mb-8 max-w-xl leading-relaxed">
                Predict shipment delays before they happen using Artificial Intelligence, Real-Time Tracking, Weather Intelligence, News Analysis, and Smart Risk Prediction.
              </motion.p>
              
              <motion.div variants={fadeIn} className="flex flex-col sm:flex-row space-y-4 sm:space-y-0 sm:space-x-4">
                <Link to="/register" className="bg-slate-900 hover:bg-slate-800 text-white px-8 py-4 rounded-full font-semibold text-lg transition-all shadow-xl flex items-center justify-center space-x-2 group">
                  <span>Get Started</span>
                  <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                </Link>
                <a href="#dashboard" className="bg-white hover:bg-slate-50 text-slate-900 border border-slate-200 px-8 py-4 rounded-full font-semibold text-lg transition-all shadow-sm flex items-center justify-center space-x-2 group">
                  <Activity className="w-5 h-5 text-blue-600 group-hover:rotate-12 transition-transform" />
                  <span>Watch Demo</span>
                </a>
              </motion.div>
            </motion.div>

            {/* Right Content - Map Animation */}
            <motion.div 
              initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.8 }}
              className="relative hidden lg:block h-[500px] rounded-2xl bg-slate-900 shadow-2xl border border-slate-700 overflow-hidden"
            >
              {/* Map abstract background */}
              <div className="absolute inset-0 opacity-20" style={{ backgroundImage: 'radial-gradient(#475569 1px, transparent 1px)', backgroundSize: '24px 24px' }}></div>
              
              {/* Animated Routes & Vehicles */}
              <div className="absolute top-1/4 left-1/4 w-3 h-3 bg-blue-500 rounded-full shadow-[0_0_15px_#3b82f6]"></div>
              <div className="absolute top-2/3 right-1/4 w-3 h-3 bg-green-500 rounded-full shadow-[0_0_15px_#22c55e]"></div>
              <svg className="absolute inset-0 w-full h-full" style={{ filter: 'drop-shadow(0 0 4px rgba(59,130,246,0.5))' }}>
                <path d="M 120 125 C 200 100, 300 200, 450 330" fill="none" stroke="#3b82f6" strokeWidth="2" strokeDasharray="4 4" className="animate-[dash_20s_linear_infinite]" />
              </svg>
              <div className="absolute top-[45%] left-[50%] bg-white p-2 rounded-full shadow-lg animate-bounce">
                <Truck className="w-5 h-5 text-blue-600" />
              </div>

              {/* Floating Status Cards */}
              <div className="absolute top-8 right-8 bg-white/10 backdrop-blur-md border border-white/20 p-4 rounded-xl text-white w-48 shadow-2xl transform hover:scale-105 transition-transform cursor-default">
                <div className="flex items-center space-x-2 mb-2">
                  <ShieldAlert className="w-4 h-4 text-red-400" />
                  <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider">AI Prediction</span>
                </div>
                <div className="text-lg font-bold text-white">High Risk</div>
                <div className="mt-2 text-sm text-slate-300">ETA: 12 Hours</div>
              </div>

              <div className="absolute bottom-12 left-8 bg-white/10 backdrop-blur-md border border-white/20 p-4 rounded-xl text-white w-56 shadow-2xl transform hover:scale-105 transition-transform cursor-default">
                <div className="flex items-center space-x-2 mb-2">
                  <CloudRain className="w-4 h-4 text-blue-400" />
                  <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider">Weather Alert</span>
                </div>
                <div className="text-lg font-bold text-white">Heavy Rain</div>
                <div className="mt-2 text-sm text-slate-300 flex items-center"><CheckCircle2 className="w-3 h-3 text-green-400 mr-1"/> Route Status: Active</div>
              </div>

            </motion.div>
          </div>
        </div>
      </section>

      {/* 3. Statistics Section */}
      <section className="py-12 bg-slate-900 relative">
        <div className="absolute inset-0 bg-blue-900/20"></div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 divide-x divide-slate-700/50">
            {[
              { label: "Shipments Managed", value: "5,000+" },
              { label: "Prediction Accuracy", value: "98%" },
              { label: "Real-Time Monitoring", value: "24/7" },
              { label: "Reduced Delivery Delays", value: "40%" }
            ].map((stat, idx) => (
              <motion.div 
                key={idx}
                initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: idx * 0.1 }}
                className="text-center px-4"
              >
                <div className="text-4xl md:text-5xl font-bold text-white mb-2">{stat.value}</div>
                <div className="text-slate-400 font-medium text-sm md:text-base">{stat.label}</div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Why Choose Our Platform */}
      <section id="features" className="py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <h2 className="text-sm font-bold text-blue-600 uppercase tracking-widest mb-2">Features</h2>
            <h3 className="text-3xl md:text-4xl font-extrabold text-slate-900 mb-4">Why Choose Our Platform</h3>
            <p className="text-lg text-slate-600">Proactive supply chain management powered by state-of-the-art technologies and real-time intelligence.</p>
          </div>
          
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[
              { title: "Live Shipment Tracking", icon: Map, color: "text-blue-500", bg: "bg-blue-50" },
              { title: "AI Risk Prediction", icon: BrainCircuitIcon, color: "text-purple-500", bg: "bg-purple-50" },
              { title: "Weather Intelligence", icon: CloudRain, color: "text-cyan-500", bg: "bg-cyan-50" },
              { title: "News Impact Analysis", icon: Radio, color: "text-orange-500", bg: "bg-orange-50" },
              { title: "Smart Route Optimization", icon: Navigation, color: "text-green-500", bg: "bg-green-50" },
              { title: "Analytics Dashboard", icon: BarChart3, color: "text-indigo-500", bg: "bg-indigo-50" }
            ].map((feature, idx) => {
              const Icon = feature.icon;
              return (
                <motion.div 
                  key={idx}
                  initial={{ opacity: 0, scale: 0.95 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }} transition={{ delay: idx * 0.1 }}
                  className="bg-white border border-slate-100 p-8 rounded-2xl shadow-sm hover:shadow-xl transition-all duration-300 group cursor-pointer"
                >
                  <div className={`w-14 h-14 rounded-xl ${feature.bg} flex items-center justify-center mb-6 group-hover:scale-110 transition-transform`}>
                    <Icon className={`w-7 h-7 ${feature.color}`} />
                  </div>
                  <h4 className="text-xl font-bold text-slate-900 mb-3">{feature.title}</h4>
                  <p className="text-slate-600 leading-relaxed">
                    Gain unparalleled visibility and control over your logistics with automated intelligence that anticipates challenges before they arise.
                  </p>
                </motion.div>
              )
            })}
          </div>
        </div>
      </section>

      {/* 5. How It Works */}
      <section id="how-it-works" className="py-24 bg-slate-50 border-t border-slate-200 overflow-hidden relative">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-sm font-bold text-blue-600 uppercase tracking-widest mb-2">Workflow</h2>
            <h3 className="text-3xl md:text-4xl font-extrabold text-slate-900 mb-4">How It Works</h3>
          </div>

          <div className="relative">
            <div className="hidden lg:block absolute top-1/2 left-0 w-full h-0.5 bg-slate-200 -translate-y-1/2"></div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
              {[
                { title: "Create Shipment", desc: "Customer inputs logistics details.", icon: Truck },
                { title: "Data Collection", desc: "Gather Weather, Route & News data.", icon: Server },
                { title: "AI Processing", desc: "Random Forest analyzes risks.", icon: Cpu },
                { title: "Dashboard Alerts", desc: "Real-time updates and mitigation.", icon: Zap }
              ].map((step, idx) => (
                <motion.div 
                  key={idx}
                  initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: idx * 0.2 }}
                  className="relative bg-white p-6 rounded-2xl shadow-md border border-slate-100 z-10 flex flex-col items-center text-center group hover:-translate-y-2 transition-transform"
                >
                  <div className="w-16 h-16 bg-blue-600 text-white rounded-full flex items-center justify-center mb-6 shadow-lg shadow-blue-200 border-4 border-white group-hover:scale-110 transition-transform">
                    <step.icon className="w-8 h-8" />
                  </div>
                  <h4 className="text-lg font-bold text-slate-900 mb-2">Step {idx + 1}: {step.title}</h4>
                  <p className="text-slate-600 text-sm">{step.desc}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 6. Dashboard Preview */}
      <section id="dashboard" className="py-24 bg-slate-900 relative">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-blue-900/40 via-slate-900 to-slate-900"></div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="text-center mb-16">
            <h2 className="text-sm font-bold text-blue-400 uppercase tracking-widest mb-2">Interface</h2>
            <h3 className="text-3xl md:text-4xl font-extrabold text-white mb-4">Command Center Dashboard</h3>
            <p className="text-lg text-slate-400 max-w-2xl mx-auto">A unified interface providing complete visibility into your supply chain with actionable AI insights.</p>
          </div>

          <motion.div 
            initial={{ opacity: 0, y: 40 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.8 }}
            className="rounded-2xl overflow-hidden shadow-2xl border border-slate-700 bg-slate-800"
          >
            {/* Mock Window Header */}
            <div className="bg-slate-950 px-4 py-3 flex items-center space-x-2">
              <div className="w-3 h-3 rounded-full bg-red-500"></div>
              <div className="w-3 h-3 rounded-full bg-yellow-500"></div>
              <div className="w-3 h-3 rounded-full bg-green-500"></div>
            </div>
            {/* Mock Content */}
            <div className="p-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left Column */}
              <div className="lg:col-span-2 space-y-6">
                <div className="bg-slate-900 rounded-xl p-6 border border-slate-700">
                  <div className="flex justify-between items-center mb-6">
                    <h4 className="text-white font-semibold">Active Shipments Overview</h4>
                    <span className="text-xs bg-blue-500/20 text-blue-400 px-2 py-1 rounded">Live Map</span>
                  </div>
                  <div className="h-64 bg-slate-800 rounded-lg border border-slate-700 relative overflow-hidden flex items-center justify-center z-0">
                    <MapContainer 
                      center={[39.8283, -98.5795]} 
                      zoom={4} 
                      scrollWheelZoom={false} 
                      zoomControl={false}
                      className="w-full h-full z-0"
                    >
                      <TileLayer
                        attribution='&amp;copy <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &amp;copy <a href="https://carto.com/">CARTO</a>'
                        url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
                      />
                    </MapContainer>
                    <div className="absolute top-1/4 left-1/3 w-3 h-3 bg-green-500 rounded-full animate-ping z-10 pointer-events-none"></div>
                    <div className="absolute top-2/3 right-1/3 w-3 h-3 bg-red-500 rounded-full animate-ping z-10 pointer-events-none"></div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-6">
                  <div className="bg-slate-900 rounded-xl p-6 border border-slate-700">
                    <h4 className="text-slate-400 font-medium text-sm mb-2">Total Shipments</h4>
                    <div className="text-3xl font-bold text-white">1,248</div>
                    <div className="text-green-400 text-sm mt-2 flex items-center"><TrendingUp className="w-4 h-4 mr-1"/> +12% this week</div>
                  </div>
                  <div className="bg-slate-900 rounded-xl p-6 border border-slate-700">
                    <h4 className="text-slate-400 font-medium text-sm mb-2">High Risk Alerts</h4>
                    <div className="text-3xl font-bold text-red-400">23</div>
                    <div className="text-red-400 text-sm mt-2 flex items-center"><TrendingUp className="w-4 h-4 mr-1"/> +2% this week</div>
                  </div>
                </div>
              </div>
              {/* Right Column */}
              <div className="space-y-6">
                <div className="bg-slate-900 rounded-xl p-6 border border-slate-700 h-full">
                  <h4 className="text-white font-semibold mb-4 flex items-center"><ShieldAlert className="w-5 h-5 mr-2 text-yellow-500" /> Recent Alerts</h4>
                  <div className="space-y-4">
                    {[
                      { type: 'Weather', msg: 'Heavy Snowfall in Route', time: '10m ago', color: 'text-blue-400' },
                      { type: 'Traffic', msg: 'Major Congestion on I-95', time: '1h ago', color: 'text-orange-400' },
                      { type: 'Risk', msg: 'Delay Probability: 85%', time: '2h ago', color: 'text-red-400' }
                    ].map((alert, i) => (
                      <div key={i} className="flex flex-col bg-slate-800 p-3 rounded-lg border border-slate-700">
                        <span className={`text-xs font-semibold ${alert.color}`}>{alert.type}</span>
                        <span className="text-sm text-white mt-1">{alert.msg}</span>
                        <span className="text-xs text-slate-500 mt-2">{alert.time}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>


      {/* 8. About Section */}
      <section id="about" className="py-24 bg-slate-50">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <Globe className="w-12 h-12 text-blue-600 mx-auto mb-6 opacity-80" />
          <h3 className="text-2xl md:text-3xl font-bold text-slate-900 mb-6">Our Mission</h3>
          <p className="text-lg md:text-xl text-slate-600 leading-relaxed font-light">
            Our AI-Driven Supply Chain Disruption Management Platform helps logistics companies proactively identify disruptions before they impact deliveries. By integrating machine learning with real-time weather, mapping, and news intelligence, the platform improves shipment visibility, minimizes delays, and enables smarter logistics decisions.
          </p>
        </div>
      </section>

      {/* 9. Call-to-Action Section */}
      <section className="py-24 relative overflow-hidden bg-blue-600">
        <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyMCIgaGVpZ2h0PSIyMCI+PHBhdGggZD0iTTEgMWgxOHYxOEgxeiIgZmlsbD0ibm9uZSIgc3Ryb2tlPSJyZ2JhKDI1NSwyNTUsMjU1LDAuMSkiIHN0cm9rZS13aWR0aD0iMSIvPjwvc3ZnPg==')] opacity-30"></div>
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 text-center">
          <h2 className="text-4xl md:text-5xl font-extrabold text-white mb-8 leading-tight">
            Transform Your Supply Chain with Artificial Intelligence
          </h2>
          <div className="flex flex-col sm:flex-row justify-center space-y-4 sm:space-y-0 sm:space-x-6">
            <Link to="/register" className="bg-white text-blue-700 hover:bg-slate-50 px-8 py-4 rounded-full font-bold text-lg transition-all shadow-xl hover:shadow-2xl transform hover:-translate-y-1">
              Start Free
            </Link>
            <a href="#dashboard" className="bg-blue-700/50 hover:bg-blue-700 text-white border border-blue-400 px-8 py-4 rounded-full font-bold text-lg transition-all shadow-xl hover:shadow-2xl transform hover:-translate-y-1 backdrop-blur-sm">
              Explore Dashboard
            </a>
          </div>
        </div>
      </section>

      {/* 10. Footer */}
      <footer className="bg-slate-950 pt-16 pb-8 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-12 mb-12">
            <div className="md:col-span-1">
              <div className="flex items-center space-x-2 mb-6">
                <Globe className="h-8 w-8 text-blue-500" />
                <span className="font-bold text-2xl text-white tracking-tight">AI Supply Chain</span>
              </div>
              <p className="text-slate-400 text-sm leading-relaxed mb-6">
                Next-generation predictive intelligence for modern logistics and supply chain operations.
              </p>
            </div>
            
            <div>
              <h4 className="text-white font-semibold mb-4">Quick Links</h4>
              <ul className="space-y-3">
                <li><a href="#home" className="text-slate-400 hover:text-blue-400 transition-colors text-sm">Home</a></li>
                <li><a href="#about" className="text-slate-400 hover:text-blue-400 transition-colors text-sm">About</a></li>
                <li><Link to="/login" className="text-slate-400 hover:text-blue-400 transition-colors text-sm">Login</Link></li>
                <li><Link to="/register" className="text-slate-400 hover:text-blue-400 transition-colors text-sm">Register</Link></li>
              </ul>
            </div>

            <div>
              <h4 className="text-white font-semibold mb-4">Features</h4>
              <ul className="space-y-3">
                <li><a href="#" className="text-slate-400 hover:text-blue-400 transition-colors text-sm">Live Tracking</a></li>
                <li><a href="#" className="text-slate-400 hover:text-blue-400 transition-colors text-sm">AI Prediction</a></li>
                <li><a href="#" className="text-slate-400 hover:text-blue-400 transition-colors text-sm">Weather Intelligence</a></li>
                <li><a href="#" className="text-slate-400 hover:text-blue-400 transition-colors text-sm">News Analysis</a></li>
              </ul>
            </div>

            <div>
              <h4 className="text-white font-semibold mb-4">Contact</h4>
              <ul className="space-y-3">
                <li className="text-slate-400 text-sm">hello@aisupplychain.com</li>
                <li><a href="#" className="text-slate-400 hover:text-blue-400 transition-colors text-sm">GitHub</a></li>
                <li><a href="#" className="text-slate-400 hover:text-blue-400 transition-colors text-sm">LinkedIn</a></li>
              </ul>
            </div>
          </div>
          
          <div className="border-t border-slate-800 pt-8 flex flex-col md:flex-row justify-between items-center">
            <p className="text-slate-500 text-sm">
              &copy; 2026 AI Supply Chain Platform. All rights reserved.
            </p>
            <div className="flex space-x-4 mt-4 md:mt-0">
              <a href="#" className="text-slate-500 hover:text-white transition-colors text-sm">Privacy Policy</a>
              <a href="#" className="text-slate-500 hover:text-white transition-colors text-sm">Terms of Service</a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};

// Custom icon since brain-circuit is a bit specific
const BrainCircuitIcon = (props) => (
  <svg
    {...props}
    xmlns="http://www.w3.org/2000/svg"
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18Z" />
    <path d="M9 13a4.5 4.5 0 0 0 3-4" />
    <path d="M6.003 5.125A3 3 0 0 0 6.401 6.5" />
    <path d="M3.477 10.896a4 4 0 0 1 .585-.396" />
    <path d="M6 18a4 4 0 0 1-1.967-.516" />
    <path d="M12 13h4" />
    <path d="M12 18h6a2 2 0 0 1 2 2v1" />
    <path d="M12 8h8" />
    <path d="M16 8V5a2 2 0 0 1 2-2" />
    <circle cx="16" cy="13" r=".5" />
    <circle cx="18" cy="3" r=".5" />
    <circle cx="20" cy="21" r=".5" />
    <circle cx="20" cy="8" r=".5" />
  </svg>
)

export default HomePage;
