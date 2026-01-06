import React, { useState, useEffect } from 'react';
import './App.css';
import Dashboard from './components/Dashboard';
import Schedules from './components/Schedules';
import Incidents from './components/Incidents';
import Users from './components/Users';
import Login from './components/Login';
import { isAuthenticated, getUser, setAuth, clearAuth } from './utils/auth';

function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [authenticated, setAuthenticated] = useState(isAuthenticated());
  const [user, setUser] = useState(getUser());

  useEffect(() => {
    // Check authentication on mount
    if (isAuthenticated()) {
      setAuthenticated(true);
      setUser(getUser());
    }
  }, []);

  const handleLogin = (userData, token) => {
    setAuth(userData, token);
    setUser(userData);
    setAuthenticated(true);
  };

  const handleLogout = () => {
    clearAuth();
    setUser(null);
    setAuthenticated(false);
  };

  if (!authenticated) {
    return <Login onLogin={handleLogin} />;
  }

  return (
    <div className="App">
      <header className="App-header">
        <div className="header-content">
          <h1>On-Call Incident Management System</h1>
          <div className="user-info">
            <span className="user-name">{user?.name}</span>
            <span className="user-role">({user?.role})</span>
            <button onClick={handleLogout} className="logout-btn">Logout</button>
          </div>
        </div>
        <nav className="nav-tabs">
          <button 
            className={activeTab === 'dashboard' ? 'active' : ''}
            onClick={() => setActiveTab('dashboard')}
          >
            Dashboard
          </button>
          <button 
            className={activeTab === 'schedules' ? 'active' : ''}
            onClick={() => setActiveTab('schedules')}
          >
            Schedules
          </button>
          <button 
            className={activeTab === 'incidents' ? 'active' : ''}
            onClick={() => setActiveTab('incidents')}
          >
            Incidents
          </button>
          <button 
            className={activeTab === 'users' ? 'active' : ''}
            onClick={() => setActiveTab('users')}
          >
            Users
          </button>
        </nav>
      </header>
      <main className="App-main">
        {activeTab === 'dashboard' && <Dashboard />}
        {activeTab === 'schedules' && <Schedules />}
        {activeTab === 'incidents' && <Incidents />}
        {activeTab === 'users' && <Users />}
      </main>
    </div>
  );
}

export default App;

