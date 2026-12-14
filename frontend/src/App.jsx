import { useState, useRef, useEffect } from 'react';
import axios from 'axios';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts';
import './App.css';

// قاعدة بيانات وهمية لحسابات الدكاترة (Mock Users DB)
const DOCTORS_DB = {
  'demo': { password: 'demo', name: 'Dr. Guest Reviewer', role: 'Visiting Consultant' },
  'omar': { password: '1234', name: 'Dr. Omar Tarek', role: 'Lead AI Engineer & Diagnostician' },
  'ahmed': { password: '1234', name: 'Dr. Ahmed Sherif', role: 'Senior Radiologist' }
};

// ---------------- Dynamic Backend URL Config ----------------
const BACKEND_URL_STORAGE_KEY = 'mediscan_backend_url';
const DEFAULT_BACKEND_URL = 'http://127.0.0.1:8000';

const loadSavedBackendUrl = () => {
  try {
    return localStorage.getItem(BACKEND_URL_STORAGE_KEY) || DEFAULT_BACKEND_URL;
  } catch (e) {
    return DEFAULT_BACKEND_URL;
  }
};

function App() {
  // ---------------- Authentication State ----------------
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [loginId, setLoginId] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  // ---------------- Backend Connection State ----------------
  const [backendUrl, setBackendUrl] = useState(loadSavedBackendUrl);
  const [backendUrlInput, setBackendUrlInput] = useState(loadSavedBackendUrl);
  const [connectionStatus, setConnectionStatus] = useState('idle'); // idle | checking | connected | error

  // ---------------- Navigation State ----------------
  const [activeTab, setActiveTab] = useState('dashboard'); 
  const [theme, setTheme] = useState('theme-dark'); 
  
  // ---------------- Single Scan State ----------------
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [camOpacity, setCamOpacity] = useState(1);
  
  // ---------------- Compare Scans State ----------------
  const [oldFile, setOldFile] = useState(null);
  const [oldPreviewUrl, setOldPreviewUrl] = useState(null);
  const [oldResult, setOldResult] = useState(null);
  const [oldOpacity, setOldOpacity] = useState(1);

  const [newFile, setNewFile] = useState(null);
  const [newPreviewUrl, setNewPreviewUrl] = useState(null);
  const [newResult, setNewResult] = useState(null);
  const [newOpacity, setNewOpacity] = useState(1);
  const [compareLoading, setCompareLoading] = useState(false);

  // ---------------- Batch Processing State ----------------
  const [batchItems, setBatchItems] = useState([]);
  const [isBatchProcessing, setIsBatchProcessing] = useState(false);

  // ---------------- Shared State ----------------
  const [patientName, setPatientName] = useState('');
  const [patientAge, setPatientAge] = useState('');
  const [patientNotes, setPatientNotes] = useState('');
  
  const [historyData, setHistoryData] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterPrediction, setFilterPrediction] = useState('All');



  const reportRef = useRef(null);
  const compareReportRef = useRef(null);
  const todayDate = new Date().toLocaleDateString('en-GB');

  useEffect(() => {
    if (isAuthenticated) {
      fetchHistory();
    }
  }, [isAuthenticated]);

  const fetchHistory = async () => {
    setLoadingHistory(true);
    setConnectionStatus('checking');
    try {
      const response = await axios.get(`${backendUrl}/patients/`);
      setHistoryData(response.data.reverse());
      setConnectionStatus('connected');
    } catch (error) {
      console.error('Error fetching history:', error);
      setConnectionStatus('error');
    } finally {
      setLoadingHistory(false);
    }
  };

  // --- Backend Connect Handler ---
  const handleConnect = async () => {
    const cleanUrl = backendUrlInput.trim().replace(/\/+$/, '');
    if (!cleanUrl) return;

    setBackendUrl(cleanUrl);
    setBackendUrlInput(cleanUrl);
    try {
      localStorage.setItem(BACKEND_URL_STORAGE_KEY, cleanUrl);
    } catch (e) {
      console.error('Could not save backend URL:', e);
    }

    setConnectionStatus('checking');
    setLoadingHistory(true);
    try {
      // Use cleanUrl directly: the backendUrl state has not updated yet in this render.
      const response = await axios.get(`${cleanUrl}/patients/`);
      setHistoryData(response.data.reverse());
      setConnectionStatus('connected');
    } catch (error) {
      console.error('Backend connection failed:', error);
      setConnectionStatus('error');
    } finally {
      setLoadingHistory(false);
    }
  };

  // --- Auth Handlers ---
  const handleLogin = (e) => {
    e.preventDefault();
    const user = DOCTORS_DB[loginId.toLowerCase()];
    if (user && user.password === loginPassword) {
      setIsAuthenticated(true);
      setCurrentUser(user);
      setLoginError('');
    } else {
      setLoginError('Invalid Doctor ID or Password');
    }
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    setCurrentUser(null);
    setLoginId('');
    setLoginPassword('');
    setActiveTab('dashboard');
  };

  // --- Single Scan Handlers ---
  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
      setPreviewUrl(URL.createObjectURL(e.target.files[0]));
      setResult(null);
      setCamOpacity(1);
    }
  };

  const handleUpload = async () => {
    if (!selectedFile) return;
    setLoading(true);
    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('name', patientName || 'Unknown');
    formData.append('age', patientAge || 'N/A');
    formData.append('notes', patientNotes || '');

    try {
      const response = await axios.post(`${backendUrl}/predict/`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setResult(response.data);
      fetchHistory();
    } catch (error) {
      alert('Connection failed. Please ensure backend is running.');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setSelectedFile(null); setPreviewUrl(null); setResult(null); setCamOpacity(1);
    setPatientName(''); setPatientAge(''); setPatientNotes('');
  };

  // --- Compare Scans Handlers ---
  const handleOldFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setOldFile(e.target.files[0]); setOldPreviewUrl(URL.createObjectURL(e.target.files[0]));
      setOldResult(null); setOldOpacity(1);
    }
  };
  const handleNewFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setNewFile(e.target.files[0]); setNewPreviewUrl(URL.createObjectURL(e.target.files[0]));
      setNewResult(null); setNewOpacity(1);
    }
  };

  const handleCompareUpload = async () => {
    if (!oldFile || !newFile) return alert('Please upload both Old and New scans to compare.');
    setCompareLoading(true);

    const formOld = new FormData();
    formOld.append('file', oldFile); formOld.append('name', `${patientName || 'Unknown'} (Old)`);
    formOld.append('age', patientAge || 'N/A'); formOld.append('notes', 'Old Scan Comparison');

    const formNew = new FormData();
    formNew.append('file', newFile); formNew.append('name', `${patientName || 'Unknown'} (New)`);
    formNew.append('age', patientAge || 'N/A'); formNew.append('notes', 'New Scan Comparison');

    try {
      const [resOld, resNew] = await Promise.all([
        axios.post(`${backendUrl}/predict/`, formOld, { headers: { 'Content-Type': 'multipart/form-data' } }),
        axios.post(`${backendUrl}/predict/`, formNew, { headers: { 'Content-Type': 'multipart/form-data' } })
      ]);
      setOldResult(resOld.data);
      setNewResult(resNew.data);
      fetchHistory();
    } catch (error) {
      alert('Comparison failed. Ensure backend is running.');
    } finally {
      setCompareLoading(false);
    }
  };

  const handleCompareReset = () => {
    setOldFile(null); setOldPreviewUrl(null); setOldResult(null); setOldOpacity(1);
    setNewFile(null); setNewPreviewUrl(null); setNewResult(null); setNewOpacity(1);
  };

  // --- Batch Processing Handlers ---
  const handleBatchSelect = (e) => {
    if (e.target.files) {
      const filesArray = Array.from(e.target.files);
      const newBatch = filesArray.map((file, index) => ({
        id: Date.now() + index,
        file: file,
        preview: URL.createObjectURL(file),
        name: `Patient ${batchItems.length + index + 1}`,
        age: '',
        status: 'pending', 
        result: null
      }));
      setBatchItems([...batchItems, ...newBatch]);
    }
  };

  const updateBatchItem = (id, field, value) => {
    setBatchItems(items => items.map(item => item.id === id ? { ...item, [field]: value } : item));
  };

  const removeBatchItem = (id) => {
    setBatchItems(items => items.filter(item => item.id !== id));
  };

  const processBatch = async () => {
    if (batchItems.length === 0) return;
    setIsBatchProcessing(true);
    const updatedItems = [...batchItems];
    
    for (let i = 0; i < updatedItems.length; i++) {
      if (updatedItems[i].status === 'success') continue; 
      updatedItems[i].status = 'loading';
      setBatchItems([...updatedItems]);

      const formData = new FormData();
      formData.append('file', updatedItems[i].file);
      formData.append('name', updatedItems[i].name || 'Unknown');
      formData.append('age', updatedItems[i].age || 'N/A');
      formData.append('notes', 'Batch Processed');

      try {
        const response = await axios.post(`${backendUrl}/predict/`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        updatedItems[i].status = 'success';
        updatedItems[i].result = response.data;
      } catch (error) {
        updatedItems[i].status = 'error';
      }
      setBatchItems([...updatedItems]);
    }
    
    setIsBatchProcessing(false);
    fetchHistory();
  };

  const clearBatch = () => setBatchItems([]);

  // --- AI Chat Handler ---
  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    
    const userMsg = chatInput;
    setChatMessages(prev => [...prev, { sender: 'user', text: userMsg }]);
    setChatInput('');
    setIsChatLoading(true);

    try {
      const response = await axios.post(`${backendUrl}/chat/`, { message: userMsg });
      setChatMessages(prev => [...prev, { sender: 'ai', text: response.data.reply }]);
    } catch (error) {
      setChatMessages(prev => [...prev, { sender: 'ai', text: 'Connection Error. Please ensure backend is running with a valid API key.' }]);
    } finally {
      setIsChatLoading(false);
    }
  };

  // --- Helpers ---
  const downloadPDF = async (isCompare = false) => {
    const element = isCompare ? compareReportRef.current : reportRef.current;
    const canvas = await html2canvas(element, { scale: 2, useCORS: true });
    const pdf = new jsPDF('p', 'mm', 'a4');
    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
    pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, pdfWidth, pdfHeight);
    pdf.save(`MediScan_Report_${patientName || 'Patient'}.pdf`);
  };

  const exportToCSV = () => {
    if (filteredHistory.length === 0) {
      alert('No data to export!');
      return;
    }
    const headers = ['ID', 'Patient Name', 'Age', 'Diagnosis', 'Confidence (%)', 'Date'];
    const rows = filteredHistory.map(record => [
      record.id, `"${record.name}"`, record.age, record.prediction, record.confidence, new Date(record.scan_date).toLocaleDateString('en-GB')
    ]);
    const csvContent = [headers.join(','), ...rows.map(row => row.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', `MediScan_Records_${todayDate.replace(/\//g, '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getStatusColor = (prediction) => {
    if (prediction === 'Normal') return '#22c55e'; 
    if (prediction === 'Tumor') return '#ef4444'; 
    if (prediction === 'Cyst') return '#a855f7'; 
    if (prediction === 'Stone') return '#3b82f6'; 
    return '#94a3b8';
  };

  const getChartData = () => {
    const counts = { Tumor: 0, Normal: 0, Cyst: 0, Stone: 0 };
    historyData.forEach(record => { if (counts[record.prediction] !== undefined) counts[record.prediction] += 1; });
    return [
      { name: 'Tumor', value: counts.Tumor, color: '#ef4444' },
      { name: 'Normal', value: counts.Normal, color: '#22c55e' },
      { name: 'Cyst', value: counts.Cyst, color: '#a855f7' },
      { name: 'Stone', value: counts.Stone, color: '#3b82f6' }
    ].filter(item => item.value > 0);
  };

  const filteredHistory = historyData.filter((record) => {
    const matchesSearch = record.name.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesFilter = filterPrediction === 'All' || record.prediction === filterPrediction;
    return matchesSearch && matchesFilter;
  });

  const UploadIcon = () => (
    <svg className="upload-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
      <polyline points="17 8 12 3 7 8"></polyline>
      <line x1="12" y1="3" x2="12" y2="15"></line>
    </svg>
  );

  // ---------------- Connection Status Indicator Helpers ----------------
  const connectionColor =
    connectionStatus === 'connected' ? '#22c55e' :
    connectionStatus === 'error' ? '#ef4444' :
    connectionStatus === 'checking' ? '#f59e0b' : '#94a3b8';

  const connectionLabel =
    connectionStatus === 'connected' ? 'Connected' :
    connectionStatus === 'error' ? 'Disconnected' :
    connectionStatus === 'checking' ? 'Checking...' : 'Not checked';

  // ---------------- Dashboard Metrics ----------------
  const totalScans = historyData.length;
  const tumorCases = historyData.filter(r => r.prediction === 'Tumor').length;
  const recentScans = historyData.slice(0, 5);

  // ---------------- Login Screen Render ----------------
  if (!isAuthenticated) {
    return (
      <div className={`login-container ${theme}`}>
        <div className="login-card">
          <div className="login-header">
            <h2>MediScan AI</h2>
            <p>Clinical Analytics Platform</p>
          </div>
          <form onSubmit={handleLogin} className="login-form">
            <div className="input-group">
              <label>Doctor ID</label>
              <input type="text" value={loginId} onChange={(e) => setLoginId(e.target.value)} placeholder="Enter Doctor ID" required />
            </div>
            <div className="input-group">
              <label>Password</label>
              <input type="password" value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} placeholder="Enter Password" required />
            </div>
            {loginError && <p className="error-text">{loginError}</p>}
            <button type="submit" className="btn-primary" style={{width: '100%', marginTop: '10px'}}>Secure Login</button>
          </form>
          <div className="login-footer">
            <p style={{marginBottom: '5px'}}>System access is restricted.</p>
            <p style={{fontSize: '11px', color: 'var(--primary)'}}>Demo Access: ID: <strong>demo</strong> | Pass: <strong>demo</strong></p>
          </div>
        </div>
      </div>
    );
  }

  // ---------------- Main App Render ----------------
  return (
    <div className={`dashboard-container ${theme}`}>
      <aside className="sidebar">
        <div className="logo">
          <h2>MediScan AI</h2>
          <span className="badge">v4.5</span>
        </div>

        <div className="doctor-profile" style={{marginTop: '20px', paddingBottom: '20px', borderBottom: '1px solid var(--border)'}}>
          <p style={{fontSize: '12px', color: 'var(--text-muted)', margin: '0 0 5px 0'}}>Logged in as:</p>
          <h4 style={{margin: '0 0 5px 0', color: 'var(--primary)'}}>{currentUser?.name}</h4>
          <p style={{fontSize: '11px', color: 'var(--text-muted)', margin: '0'}}>{currentUser?.role}</p>
        </div>
        
        <div className="theme-switcher">
          <button onClick={() => setTheme('theme-light')} className={theme === 'theme-light' ? 'active' : ''}>Light</button>
          <button onClick={() => setTheme('theme-dark')} className={theme === 'theme-dark' ? 'active' : ''}>Dark</button>
          <button onClick={() => setTheme('theme-black')} className={theme === 'theme-black' ? 'active' : ''}>Onyx</button>
        </div>
        
        <nav className="nav-menu">
          <button className={`nav-btn ${activeTab === 'dashboard' ? 'active' : ''}`} onClick={() => setActiveTab('dashboard')}>
            Home Dashboard
          </button>
          <button className={`nav-btn ${activeTab === 'scan' ? 'active' : ''}`} onClick={() => setActiveTab('scan')}>
            Single Scan
          </button>
          <button className={`nav-btn ${activeTab === 'batch' ? 'active' : ''}`} onClick={() => setActiveTab('batch')}>
            Batch Processing
          </button>
          <button className={`nav-btn ${activeTab === 'compare' ? 'active' : ''}`} onClick={() => setActiveTab('compare')}>
            Compare Scans
          </button>
          <button className={`nav-btn ${activeTab === 'history' ? 'active' : ''}`} onClick={() => setActiveTab('history')}>
            Patient Records
          </button>
        </nav>
        
        {(activeTab === 'scan' || activeTab === 'compare') && (
          <div className="patient-form">
            <h3>Patient Information</h3>
            <div className="input-group">
              <label>Full Name</label>
              <input type="text" placeholder="e.g. Ahmed Ali" value={patientName} onChange={(e) => setPatientName(e.target.value)} />
            </div>
            <div className="input-group">
              <label>📅 Age</label>
              <input type="number" placeholder="e.g. 45" value={patientAge} onChange={(e) => setPatientAge(e.target.value)} />
            </div>
            <div className="input-group">
              <label>📝 Clinical Notes</label>
              <textarea placeholder="Symptoms, previous conditions..." value={patientNotes} onChange={(e) => setPatientNotes(e.target.value)}></textarea>
            </div>
          </div>
        )}

        <button onClick={handleLogout} className="btn-secondary logout-btn" style={{marginTop: 'auto'}}>Sign Out</button>
      </aside>

      <main className="main-workspace">
        <header className="topbar" style={{flexWrap: 'wrap', gap: '12px'}}>
          <div>
            <h1>
              {activeTab === 'dashboard' ? 'Clinical Dashboard' :
               activeTab === 'scan' ? 'Kidney Cancer Diagnostic AI' : 
               activeTab === 'batch' ? 'High-Throughput Batch Processing' :
               activeTab === 'compare' ? 'Disease Progression Monitor' : 
               'Clinical Analytics & Records'}
            </h1>
            <p>
              {activeTab === 'dashboard' ? 'Overview of hospital scanning metrics and recent activity' :
               activeTab === 'scan' ? 'Advanced Computer Vision & XAI for Radiology' : 
               activeTab === 'batch' ? 'Analyze multiple patient scans simultaneously' :
               activeTab === 'compare' ? 'Side-by-side analysis for tumor growth and treatment monitoring' :
               'Review previous AI analyses and diagnostic distribution'}
            </p>
          </div>

          {/* -------- Backend Connection Controls -------- */}
          <div className="backend-connect" style={{display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap'}}>
            <span
              title={`${connectionLabel} — ${backendUrl}`}
              style={{display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--text-muted)', whiteSpace: 'nowrap'}}
            >
              <span style={{width: '10px', height: '10px', borderRadius: '50%', backgroundColor: connectionColor, display: 'inline-block', boxShadow: `0 0 6px ${connectionColor}`}}></span>
              {connectionLabel}
            </span>
            <input
              type="text"
              value={backendUrlInput}
              onChange={(e) => setBackendUrlInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleConnect(); }}
              placeholder="https://xxxx.trycloudflare.com"
              spellCheck={false}
              style={{width: '230px', padding: '6px 10px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--panel-bg)', color: 'var(--text-main)'}}
            />
            <button
              onClick={handleConnect}
              className="btn-secondary"
              disabled={connectionStatus === 'checking'}
              style={{padding: '6px 12px', fontSize: '12px'}}
            >
              {connectionStatus === 'checking' ? 'Connecting...' : 'Connect'}
            </button>
          </div>

          {activeTab === 'scan' && result && (
            <div className="action-buttons">
              <button onClick={handleReset} className="btn-secondary">New Scan</button>
              <button onClick={() => downloadPDF(false)} className="btn-primary">Download PDF</button>
            </div>
          )}
          {activeTab === 'compare' && oldResult && newResult && (
            <div className="action-buttons">
              <button onClick={handleCompareReset} className="btn-secondary">New Comparison</button>
              <button onClick={() => downloadPDF(true)} className="btn-primary">Download PDF</button>
            </div>
          )}
        </header>

        {/* -------------------- TAB 0: DASHBOARD -------------------- */}
        {activeTab === 'dashboard' && (
          <div className="dashboard-content">
            <div className="metrics-grid">
              <div className="metric-card">
                <h3>Total Scans Processed</h3>
                <div className="metric-value">{totalScans}</div>
                <p>System lifetime records</p>
              </div>
              <div className="metric-card" style={{borderLeftColor: '#ef4444'}}>
                <h3>Detected Tumors</h3>
                <div className="metric-value" style={{color: '#ef4444'}}>{tumorCases}</div>
                <p>Requires immediate radiologist review</p>
              </div>
              <div className="metric-card" style={{borderLeftColor: '#22c55e'}}>
                <h3>Normal Results</h3>
                <div className="metric-value" style={{color: '#22c55e'}}>{historyData.filter(r => r.prediction === 'Normal').length}</div>
                <p>Cleared patient scans</p>
              </div>
            </div>

            <div className="dashboard-layout">
              <div className="panel chart-panel">
                <h3 style={{marginBottom: '20px'}}>Diagnostic Overview</h3>
                <div style={{height: '300px'}}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={getChartData()}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                      <XAxis dataKey="name" stroke="var(--text-muted)" />
                      <YAxis stroke="var(--text-muted)" />
                      <Tooltip contentStyle={{ backgroundColor: 'var(--panel-bg)', borderColor: 'var(--border)' }} />
                      <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                        {getChartData().map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="panel recent-panel">
                <h3 style={{marginBottom: '20px'}}>Recent Scans</h3>
                {recentScans.length === 0 ? (
                  <p style={{color: 'var(--text-muted)'}}>No recent activity.</p>
                ) : (
                  <ul className="recent-list">
                    {recentScans.map(scan => (
                      <li key={scan.id} className="recent-item">
                        <div>
                          <strong>{scan.name}</strong>
                          <span style={{display: 'block', fontSize: '12px', color: 'var(--text-muted)'}}>{new Date(scan.scan_date).toLocaleDateString()}</span>
                        </div>
                        <span className={`status-badge status-${scan.prediction}`}>{scan.prediction}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <button className="btn-secondary" style={{width: '100%', marginTop: '15px'}} onClick={() => setActiveTab('history')}>View All Records</button>
              </div>
            </div>
          </div>
        )}

        {/* -------------------- TAB 1: SINGLE SCAN -------------------- */}
        {activeTab === 'scan' && (
          !result ? (
            <div className="panel upload-panel">
              <div className="upload-area">
                <input type="file" accept="image/*" onChange={handleFileChange} id="file-upload" className="file-input" />
                <label htmlFor="file-upload" className="upload-placeholder">
                  {previewUrl ? (
                    <img src={previewUrl} alt="Scan Preview" className="preview-image" />
                  ) : (
                    <div className="upload-instructions">
                      <UploadIcon />
                      <p>Click to browse or drag and drop CT Scan</p>
                    </div>
                  )}
                </label>
              </div>
              <button onClick={handleUpload} disabled={!selectedFile || loading} className={`analyze-btn ${loading ? 'loading' : ''}`}>
                {loading ? 'Analyzing Scan with AI...' : 'Analyze CT Scan'}
              </button>
            </div>
          ) : (
            <div className="report-container" ref={reportRef}>
              <div className="report-header" style={{display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start'}}>
                <div>
                  <h2>MediScan Radiology Report</h2>
                  <p>System Ref: #{Math.floor(Math.random() * 10000)}</p>
                </div>
                <div style={{textAlign: 'right'}}>
                  <p style={{margin: '0 0 5px 0', color: 'var(--text-main)'}}>📅 Date: {todayDate}</p>
                  <p style={{margin: '0', color: 'var(--primary)', fontWeight: 'bold'}}>Attending: {currentUser?.name}</p>
                </div>
              </div>
              <div className="report-patient-details">
                <p><strong>Name:</strong> {patientName || 'N/A'}</p>
                <p><strong>📅 Age:</strong> {patientAge || 'N/A'}</p>
                <p><strong>📝 Notes:</strong> {patientNotes || 'None provided.'}</p>
              </div>
              <div className="diagnosis-banner" style={{ borderLeftColor: getStatusColor(result.prediction) }}>
                <div>
                  <span className="banner-label">AI Classification</span>
                  <h3 style={{ color: getStatusColor(result.prediction) }}>{result.prediction}</h3>
                </div>
                <div>
                  <span className="banner-label">Confidence Score</span>
                  <h3>{result.confidence}%</h3>
                </div>
              </div>
              <div className="report-images">
                <div className="image-box">
                  <h4>Original CT Scan</h4>
                  <img src={previewUrl} alt="Original Scan" />
                </div>
                <div className="image-box">
                  <h4>Interactive Grad-CAM</h4>
                  <div style={{ position: 'relative' }}>
                    <img src={previewUrl} alt="Base" style={{ width: '100%', display: 'block', borderRadius: '6px' }} />
                    <img 
                      src={`${backendUrl}${result.gradcam_image_url}`} 
                      alt="Grad-CAM" crossOrigin="anonymous"
                      style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', opacity: camOpacity, transition: 'opacity 0.1s ease-out', borderRadius: '6px' }}
                    />
                  </div>
                  <div style={{ marginTop: '15px', textAlign: 'left' }}>
                    <label style={{ fontSize: '13px', color: 'var(--text-muted)', display: 'block', marginBottom: '8px', fontWeight: 'bold' }}>
                      Heatmap Opacity: {Math.round(camOpacity * 100)}%
                    </label>
                    <input type="range" min="0" max="1" step="0.05" value={camOpacity} onChange={(e) => setCamOpacity(parseFloat(e.target.value))} style={{ width: '100%', cursor: 'pointer', accentColor: 'var(--primary)' }} />
                  </div>
                </div>
              </div>
            </div>
          )
        )}

        {/* -------------------- TAB 2: BATCH PROCESSING -------------------- */}
        {activeTab === 'batch' && (
          <div className="panel batch-panel">
            <div className="batch-header" style={{display: 'flex', justifyContent: 'space-between', marginBottom: '20px'}}>
              <div>
                <input type="file" multiple accept="image/*" onChange={handleBatchSelect} id="batch-upload" className="file-input" />
                <label htmlFor="batch-upload" className="btn-secondary" style={{cursor: 'pointer', display: 'inline-block'}}>
                  + Add Scans
                </label>
              </div>
              {batchItems.length > 0 && (
                <div style={{display: 'flex', gap: '10px'}}>
                  <button onClick={clearBatch} className="btn-secondary" disabled={isBatchProcessing}>Clear All</button>
                  <button onClick={processBatch} className={`btn-primary ${isBatchProcessing ? 'loading' : ''}`} disabled={isBatchProcessing}>
                    {isBatchProcessing ? 'Processing...' : 'Analyze All Scans'}
                  </button>
                </div>
              )}
            </div>

            {batchItems.length === 0 ? (
              <div className="upload-placeholder" style={{height: '200px', border: '1px dashed var(--border)'}}>
                <p style={{color: 'var(--text-muted)'}}>No scans added. Select multiple images to start batch processing.</p>
              </div>
            ) : (
              <div className="batch-grid">
                {batchItems.map(item => (
                  <div key={item.id} className={`batch-card status-${item.status}`}>
                    <button className="remove-btn" onClick={() => removeBatchItem(item.id)} disabled={isBatchProcessing || item.status === 'success'}>×</button>
                    <img src={item.preview} alt="Preview" className="batch-img" />
                    
                    {item.status === 'success' && item.result ? (
                      <div className="batch-result" style={{ borderLeftColor: getStatusColor(item.result.prediction) }}>
                        <strong style={{color: getStatusColor(item.result.prediction)}}>{item.result.prediction}</strong>
                        <span>{item.result.confidence}%</span>
                      </div>
                    ) : (
                      <div className="batch-inputs">
                        <input type="text" placeholder="Patient Name" value={item.name} onChange={(e) => updateBatchItem(item.id, 'name', e.target.value)} disabled={isBatchProcessing} />
                        <input type="number" placeholder="📅 Age" value={item.age} onChange={(e) => updateBatchItem(item.id, 'age', e.target.value)} disabled={isBatchProcessing} />
                      </div>
                    )}

                    <div className="batch-status-bar">
                      {item.status === 'pending' && <span style={{color: 'var(--text-muted)'}}>Ready to process</span>}
                      {item.status === 'loading' && <span style={{color: 'var(--primary)'}}>Analyzing...</span>}
                      {item.status === 'success' && <span style={{color: '#10b981'}}>Completed</span>}
                      {item.status === 'error' && <span style={{color: '#ef4444'}}>Failed</span>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* -------------------- TAB 3: COMPARE SCANS -------------------- */}
        {activeTab === 'compare' && (
          !(oldResult && newResult) ? (
            <div className="panel compare-upload-panel">
              <div className="compare-grid">
                <div className="compare-col">
                  <h3 style={{textAlign: 'center', marginBottom: '15px', color: 'var(--text-muted)'}}>Old Scan (Baseline)</h3>
                  <div className="upload-area" style={{height: '250px'}}>
                    <input type="file" accept="image/*" onChange={handleOldFileChange} id="old-upload" className="file-input" />
                    <label htmlFor="old-upload" className="upload-placeholder" style={{height: '100%'}}>
                      {oldPreviewUrl ? <img src={oldPreviewUrl} alt="Old Scan" className="preview-image" /> : 
                       <div className="upload-instructions"><UploadIcon /><p>Upload Old Scan</p></div>}
                    </label>
                  </div>
                </div>
                <div className="compare-col">
                  <h3 style={{textAlign: 'center', marginBottom: '15px', color: 'var(--text-muted)'}}>New Scan (Follow-up)</h3>
                  <div className="upload-area" style={{height: '250px'}}>
                    <input type="file" accept="image/*" onChange={handleNewFileChange} id="new-upload" className="file-input" />
                    <label htmlFor="new-upload" className="upload-placeholder" style={{height: '100%'}}>
                      {newPreviewUrl ? <img src={newPreviewUrl} alt="New Scan" className="preview-image" /> : 
                       <div className="upload-instructions"><UploadIcon /><p>Upload New Scan</p></div>}
                    </label>
                  </div>
                </div>
              </div>
              <button onClick={handleCompareUpload} disabled={!oldFile || !newFile || compareLoading} className={`analyze-btn ${compareLoading ? 'loading' : ''}`} style={{marginTop: '20px'}}>
                {compareLoading ? 'Analyzing Both Scans...' : 'Analyze & Compare'}
              </button>
            </div>
          ) : (
            <div className="report-container" ref={compareReportRef} style={{maxWidth: '1000px'}}>
              <div className="report-header" style={{display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start'}}>
                <div>
                  <h2>Disease Progression Report</h2>
                  <p>System Ref: #{Math.floor(Math.random() * 10000)}</p>
                </div>
                <div style={{textAlign: 'right'}}>
                  <p style={{margin: '0 0 5px 0', color: 'var(--text-main)'}}>📅 Date: {todayDate}</p>
                  <p style={{margin: '0', color: 'var(--primary)', fontWeight: 'bold'}}>Attending: {currentUser?.name}</p>
                </div>
              </div>
              
              <div className="compare-results-grid">
                <div className="compare-result-col">
                  <h3 style={{textAlign: 'center', color: 'var(--text-muted)', borderBottom: '1px solid var(--border)', paddingBottom: '10px'}}>Old Scan</h3>
                  <div className="diagnosis-banner" style={{ borderLeftColor: getStatusColor(oldResult.prediction), padding: '15px', flexDirection: 'column', gap: '10px' }}>
                    <span className="banner-label">Classification: <strong>{oldResult.prediction}</strong></span>
                    <span className="banner-label">Confidence: <strong>{oldResult.confidence}%</strong></span>
                  </div>
                  <div className="image-box">
                    <h4>Interactive Grad-CAM</h4>
                    <div style={{ position: 'relative' }}>
                      <img src={oldPreviewUrl} alt="Base" style={{ width: '100%', borderRadius: '6px' }} />
                      <img src={`${backendUrl}${oldResult.gradcam_image_url}`} alt="Grad-CAM" crossOrigin="anonymous" style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', opacity: oldOpacity, borderRadius: '6px' }}/>
                    </div>
                    <input type="range" min="0" max="1" step="0.05" value={oldOpacity} onChange={(e) => setOldOpacity(parseFloat(e.target.value))} style={{ width: '100%', marginTop: '10px' }} />
                  </div>
                </div>

                <div className="compare-result-col">
                  <h3 style={{textAlign: 'center', color: 'var(--text-main)', borderBottom: '1px solid var(--border)', paddingBottom: '10px'}}>New Scan</h3>
                  <div className="diagnosis-banner" style={{ borderLeftColor: getStatusColor(newResult.prediction), padding: '15px', flexDirection: 'column', gap: '10px' }}>
                    <span className="banner-label">Classification: <strong>{newResult.prediction}</strong></span>
                    <span className="banner-label">Confidence: <strong>{newResult.confidence}%</strong></span>
                  </div>
                  <div className="image-box">
                    <h4>Interactive Grad-CAM</h4>
                    <div style={{ position: 'relative' }}>
                      <img src={newPreviewUrl} alt="Base" style={{ width: '100%', borderRadius: '6px' }} />
                      <img src={`${backendUrl}${newResult.gradcam_image_url}`} alt="Grad-CAM" crossOrigin="anonymous" style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', opacity: newOpacity, borderRadius: '6px' }}/>
                    </div>
                    <input type="range" min="0" max="1" step="0.05" value={newOpacity} onChange={(e) => setNewOpacity(parseFloat(e.target.value))} style={{ width: '100%', marginTop: '10px' }} />
                  </div>
                </div>
              </div>
            </div>
          )
        )}

        {/* -------------------- TAB 4: HISTORY -------------------- */}
        {activeTab === 'history' && (
          <div className="panel history-panel" style={{ padding: '30px' }}>
            {loadingHistory ? (
              <p style={{textAlign: 'center', color: 'var(--text-muted)'}}>Loading records...</p>
            ) : historyData.length === 0 ? (
              <p style={{textAlign: 'center', color: 'var(--text-muted)'}}>No records found in DB.</p>
            ) : (
              <>
                <div style={{ marginBottom: '40px', height: '300px' }}>
                  <h3 style={{ margin: '0 0 20px 0', color: 'var(--text-main)', fontSize: '18px' }}>Diagnostic Distribution</h3>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={getChartData()} cx="50%" cy="50%" innerRadius={60} outerRadius={90} paddingAngle={5} dataKey="value">
                        {getChartData().map((entry, index) => <Cell key={`cell-${index}`} fill={entry.color} />)}
                      </Pie>
                      <Tooltip contentStyle={{ backgroundColor: 'var(--panel-bg)', border: '1px solid var(--border)', borderRadius: '8px', color: 'var(--text-main)' }} />
                      <Legend verticalAlign="bottom" height={36}/>
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <div className="filter-controls">
                  <input type="text" placeholder="Search by name..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="search-input" />
                  <select value={filterPrediction} onChange={(e) => setFilterPrediction(e.target.value)} className="filter-select">
                    <option value="All">All Diagnoses</option>
                    <option value="Tumor">Tumor</option>
                    <option value="Normal">Normal</option>
                    <option value="Cyst">Cyst</option>
                    <option value="Stone">Stone</option>
                  </select>
                  <button onClick={exportToCSV} className="btn-secondary" style={{marginLeft: 'auto'}}>Export CSV</button>
                </div>

                <table className="history-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Patient Name</th>
                      <th>Age</th>
                      <th>Diagnosis</th>
                      <th>Confidence</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredHistory.length > 0 ? (
                      filteredHistory.map((record) => (
                        <tr key={record.id}>
                          <td>#{record.id}</td>
                          <td style={{fontWeight: 'bold'}}>{record.name}</td>
                          <td>{record.age}</td>
                          <td><span className={`status-badge status-${record.prediction}`}>{record.prediction}</span></td>
                          <td>{record.confidence}%</td>
                          <td style={{color: 'var(--text-muted)'}}>{new Date(record.scan_date).toLocaleDateString()}</td>
                        </tr>
                      ))
                    ) : (
                      <tr><td colSpan="6" style={{textAlign: 'center', padding: '20px'}}>No match found.</td></tr>
                    )}
                  </tbody>
                </table>
              </>
            )}
          </div>
        )}


      </main>
    </div>
  );
}

export default App;
