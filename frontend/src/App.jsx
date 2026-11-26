import React, { useState, useEffect } from 'react';
import Sidebar from './components/Sidebar';
import Navbar from './components/Navbar';
import Toast from './components/Toast';

import Dashboard from './pages/Dashboard';
import RateCalculatorPage from './pages/RateCalculatorPage';
import UploadPage from './pages/UploadPage';
import DocumentDetails from './pages/DocumentDetails';
import HistoryPage from './pages/HistoryPage';
import CalculationHistoryPage from './pages/CalculationHistoryPage';
import SettingsPage from './pages/SettingsPage';
import ProfilePage from './pages/ProfilePage';
import { api } from './api/client';

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard'); // dashboard, calculator, calc-history, upload, details, history, settings, profile
  const [selectedDocId, setSelectedDocId] = useState(null);
  const [pendingReviews, setPendingReviews] = useState(0);
  const [toasts, setToasts] = useState([]);

  // Fetch pending review counts for the badge
  const refreshReviewCount = async () => {
    try {
      const analytics = await api.getDashboardAnalytics();
      setPendingReviews(analytics.pending_reviews || 0);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    refreshReviewCount();
  }, [activeTab]);

  const showNotification = (message, type = 'info') => {
    const id = Date.now();
    setToasts((prev) => [...prev, { id, message, type }]);
  };

  const removeToast = (id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  return (
    <div className="app-container">
      {/* Fixed Sidebar */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={(tab) => {
          setActiveTab(tab);
        }}
        pendingReviews={pendingReviews}
      />

      {/* Main Content Layout */}
      <div className="main-wrapper">
        <Navbar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          onRefresh={refreshReviewCount}
        />

        {/* Dynamic Page Views */}
        <main>
          {activeTab === 'dashboard' && (
            <Dashboard
              setActiveTab={setActiveTab}
              setSelectedDocId={setSelectedDocId}
              onNotify={showNotification}
            />
          )}

          {activeTab === 'calculator' && (
            <RateCalculatorPage
              setActiveTab={setActiveTab}
              onNotify={showNotification}
            />
          )}

          {activeTab === 'calc-history' && (
            <CalculationHistoryPage
              setActiveTab={setActiveTab}
              onNotify={showNotification}
            />
          )}

          {activeTab === 'upload' && (
            <UploadPage
              setActiveTab={setActiveTab}
              setSelectedDocId={setSelectedDocId}
              onNotify={showNotification}
            />
          )}

          {activeTab === 'details' && (
            <DocumentDetails
              docId={selectedDocId}
              setActiveTab={setActiveTab}
              onNotify={showNotification}
            />
          )}

          {activeTab === 'history' && (
            <HistoryPage
              setActiveTab={setActiveTab}
              setSelectedDocId={setSelectedDocId}
              onNotify={showNotification}
              refreshReviewCount={refreshReviewCount}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsPage
              onNotify={showNotification}
            />
          )}

          {activeTab === 'profile' && (
            <ProfilePage
              onNotify={showNotification}
            />
          )}
        </main>
      </div>

      {/* Toast Notification Container */}
      <div className="toast-container">
        {toasts.map((toast) => (
          <Toast
            key={toast.id}
            message={toast.message}
            type={toast.type}
            onClose={() => removeToast(toast.id)}
          />
        ))}
      </div>
    </div>
  );
}
